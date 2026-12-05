// Model constants: rates, fees, costs, parking, park dedication and the other fixed assumptions.
// Part of the shared model (re-exported by ../calc-shared.ts).

import { getAffordablePrice, INCOME_LIMITS } from "./hhfdc-prices";
import { type SliderInputs } from "./types";

// =========================================================
// CONSTANTS
// Shared constants, types, and helper functions used by all program calculators.
// =========================================================

// currrently unused as of 2026-08-05, zone-specific hard construction cost per sqft
export const COST_PER_ZONE: Record<string, number> = {
  "A-1": 170.5,
  "A-2": 161.21,
  "A-3": 183.7,
  "AMX-1": 200.0,
  "AMX-2": 266.91,
  "AMX-3": 231.18,
  "R-5": 170.5,
  "B-1": 200.0,
  "B-2": 161.21,
  "BMX-3": 231.18,
  "BMX-4": 231.18,
  Apart: 161.21,
  ApartMix: 161.21,
};

// the industrial districts (TOD rules for them are in tod.ts)
export const INDUSTRIAL_ZONES = ["I-1", "I-2", "I-3", "IMX-1"];

// zone classes that share a low-density treatment (FAR, Bill 6 FAR, excavation depth)
// note: permitting and construction duration use different groupings, see those functions
export const ZONE_GROUPS = {
  lowDensity: ["A-1", "AMX-1", "R-5"],
  // zones permitting ground floor commercial use
  mixedUse: [
    "AMX-1",
    "AMX-2",
    "AMX-3",
    "B-1",
    "B-2",
    "BMX-3",
    "BMX-4",
    "ApartMix",
  ],
  // Waikiki Special District: Apartment Precinct and Apartment Mixed Use Subprecinct
  waikiki: ["Apart", "ApartMix"],
} satisfies Record<string, string[]>;

// official names for the zone codes above that are shorthand; every other
// code (A-2, BMX-3, …) is already the official district name
const ZONE_NAMES: Record<string, string> = {
  Apart: "Apartment Precinct",
  ApartMix: "Apartment Mixed Use Subprecinct",
};

export function zoneName(zone_class: string): string {
  return ZONE_NAMES[zone_class] ?? zone_class;
}

// function that checks if the selected zone permits ground floor retail
export function permitsGroundFloorRetail(zone_class: string): boolean {
  return ZONE_GROUPS.mixedUse.includes(zone_class);
}

// ground floor commercial fraction of lot area, by zone (ROH Table 21-3.3)
export function commercialFracByZone(zone_class: string): number {
  if (zone_class === "AMX-1") return COMMERCIAL_COVERAGE.commercial1;
  if (zone_class === "AMX-2") return COMMERCIAL_COVERAGE.commercial2;
  // business districts don't cap commercial floor area; B-1 and B-2 take the
  // same share as BMX, and the retail share lever governs in practice
  if (
    ["AMX-3", "B-1", "B-2", "BMX-3", "BMX-4", "ApartMix"].includes(zone_class)
  )
    return COMMERCIAL_COVERAGE.commercial3;
  return 0;
}

// § 21-5.50-1(c): housing in B-1 and B-2 needs nonresidential space, either
// (A) "above": all housing on the floors above at least one nonresidential
// use, with a ground-floor lobby of up to 1,500 sqft; or (B)
// "min_floor_area": a minimum nonresidential floor area, housing anywhere
export const NONRESIDENTIAL_REQUIRED_ZONES = ["B-1", "B-2"];
export const MAX_GROUND_LOBBY_SQFT = 1500;
export const BUSINESS_HOUSING_OPTIONS = ["above", "min_floor_area"] as const;
export type BusinessHousing = (typeof BUSINESS_HOUSING_OPTIONS)[number];

/** § 21-5.50-1(c)(1)(B): nonresidential floor area a B-1 or B-2 lot must build.
 *  The law leaves exactly 7 acres undefined; it takes the larger tier. */
export function minNonresidentialSqft(lot_sqft: number): number {
  const acres = lot_sqft / 43560;
  if (acres <= 3) return 0.2 * lot_sqft;
  return Math.max(acres < 7 ? 10000 : 40000, 0.05 * lot_sqft);
}

/** whether § 21-5.50-1(c) applies. An approved IPD-T project takes BMX-3 uses,
 *  which have no such rule (§ 21-9.100-5(d)(1)). */
export function nonresidentialRequired(
  zone_class: string,
  bmx3_uses = false,
): boolean {
  return NONRESIDENTIAL_REQUIRED_ZONES.includes(zone_class) && !bmx3_uses;
}

/** Retail inputs to podiumEnvelope: what the Use Mix toggle asks for, and in
 *  B-1 and B-2 what § 21-5.50-1(c) requires whether or not it is on. */
export function retailProgram(
  i: Pick<
    SliderInputs,
    "include_retail" | "retail_share" | "bmx3_uses" | "business_housing"
  > & {
    zone_class: string;
    lot_sqft: number;
    // the district whose commercial share applies, if not the lot's own
    use_zone?: string;
  },
) {
  const required = nonresidentialRequired(i.zone_class, i.bmx3_uses);
  const share = i.retail_share ?? DEFAULT_RETAIL_SHARE;
  // a 0% share asks for no retail, so only what the law requires is built
  const on = (i.include_retail ?? false) && share > 0;
  // "auto" is settled in calcSingle; a pathway run directly takes (A)
  const by_area = required && i.business_housing === "min_floor_area";
  const above = required && !by_area;
  const has_retail = on || required;
  const zone_cap =
    commercialFracByZone(i.use_zone ?? i.zone_class) * i.lot_sqft;
  return {
    has_retail,
    retail_cap: has_retail ? zone_cap : 0,
    // the retail share lever when retail is on. (A) sets no size for its
    // nonresidential use, so without the lever it takes the default share
    retail_share: on ? share : above ? DEFAULT_RETAIL_SHARE : 0,
    retail_min: by_area ? minNonresidentialSqft(i.lot_sqft) : 0,
    housing_above: above,
  };
}

// PARK DEDICATION CONSTANTS
// currrently unused as of 2026-08-05, but may be used in future versions of the calculator
// private park build cost per sqft (ground-level amenity)
export const PARK_BUILD_COST_PER_SQFT = 145;
// park dedication minimum land area rule for apartments
export const PARK_SQFT_PER_UNIT = 110;
// park dedication minimum land area rule for special districts
export const PARK_FLOOR_AREA_FRACTION = 0.1;
// park dedication minimum land area = lesser of 110 sqft/unit or 10% of floor area
export function calcParkArea(
  max_units: number,
  buildable_sqft: number,
): number {
  return Math.min(
    PARK_SQFT_PER_UNIT * max_units,
    PARK_FLOOR_AREA_FRACTION * buildable_sqft,
  );
}
// construction management fee
export const CONSTRUCTION_MGMT_RATE = 0.03;

// retail construction cost premium over residential rate
export const RETAIL_PREMIUM = 15;

// 80% efficiency factor for building
export const EFFICIENCY = 0.8;

// unit mix presets: each maps a mix key to component types + weights (must sum to 1) no longer UNIT_SIZE function
export const UNIT_MIX: Record<string, { type: string; weight: number }[]> = {
  studio_100: [{ type: "studio", weight: 1.0 }],
  studio75_1br25: [
    { type: "studio", weight: 0.75 },
    { type: "one_bb", weight: 0.25 },
  ],
  studio50_1br50: [
    { type: "studio", weight: 0.5 },
    { type: "one_bb", weight: 0.5 },
  ],
  studio25_1br75: [
    { type: "studio", weight: 0.25 },
    { type: "one_bb", weight: 0.75 },
  ],
  one_bb_100: [{ type: "one_bb", weight: 1.0 }],
  one_br50_2br50: [
    { type: "one_bb", weight: 0.5 },
    { type: "two_bb", weight: 0.5 },
  ],
  two_bb_100: [{ type: "two_bb", weight: 1.0 }],
  third_each: [
    { type: "studio", weight: 1 / 3 },
    { type: "one_bb", weight: 1 / 3 },
    { type: "two_bb", weight: 1 / 3 },
  ],
};

// blended average unit size for a mix key (sqft)
export function mixUnitSize(mix_key: string): number {
  const mix = UNIT_MIX[mix_key] ?? UNIT_MIX["one_bb_100"];
  return mix.reduce((sum, m) => sum + (UNIT_SIZE[m.type] ?? 500) * m.weight, 0);
}

// blended rent for a mix key (weighted avg of each component's rentByAmi)
export function mixRentByAmi(ami: string | number, mix_key: string): number {
  const mix = UNIT_MIX[mix_key] ?? UNIT_MIX["one_bb_100"];
  return Math.floor(
    mix.reduce((sum, m) => sum + rentByAmi(ami, m.type) * m.weight, 0),
  );
}

// blended sale price for a mix key (weighted avg of each component's getAffordablePrice)
export function mixAffordablePrice(
  mix_key: string,
  ami: number,
  rate: number,
): number {
  const mix = UNIT_MIX[mix_key] ?? UNIT_MIX["one_bb_100"];
  return Math.round(
    mix.reduce(
      (sum, m) => sum + getAffordablePrice(m.type, ami, rate) * m.weight,
      0,
    ),
  );
}

// unit sizes by type (sqft)
export const UNIT_SIZE: Record<string, number> = {
  studio: 300,
  one_bb: 500,
  two_bb: 700,
  three_bb: 900,
  four_bb: 1200,
};

// map unit type for rent functions
const RENT_HOUSEHOLD: Record<string, number[]> = {
  studio: [1],
  one_bb: [1, 2],
  two_bb: [3],
  three_bb: [4, 5],
  four_bb: [6],
};

// affordable rent = 30% of household income, utilities included (HHFDC guideline)
export const AFFORDABLE_RENT_INCOME_SHARE = 0.3;

export function rentByAmi(ami: string | number, unit_type: string): number {
  const raw = Number(String(ami).replace("ami_", ""));
  const pct = Number.isFinite(raw) ? raw : 50;
  // exact bracket if published; otherwise scale the 50% row (it's linear)
  const row =
    INCOME_LIMITS[pct] ?? INCOME_LIMITS[50].map((v) => (v * pct) / 50);
  const sizes = RENT_HOUSEHOLD[unit_type] ?? RENT_HOUSEHOLD[DEFAULT_UNIT_TYPE];
  const income = sizes.reduce((sum, p) => sum + row[p - 1], 0) / sizes.length;
  // HHFDC publishes these floored, not rounded
  return Math.floor((income * AFFORDABLE_RENT_INCOME_SHARE) / 12);
}

// default unit type
export const DEFAULT_UNIT_TYPE = "one_bb";

// vacancy rates
export const VACANCY = {
  default: 0.126,
  rental: 0.074,
  home: 0.01,
};

// admin income
export const INCOME = {
  application_fee: 50,
  lease_renewal: 200,
  // each year, 30% of units turn over (application fee) and 70% renew
  turnover_share: 0.3,
  renewal_share: 0.7,
};

/** annual admin income: application fees on turnover plus renewal fees */
export function adminIncome(units: number): number {
  return (
    units * INCOME.turnover_share * INCOME.application_fee +
    units * INCOME.renewal_share * INCOME.lease_renewal
  );
}

// operating expense rates
export const EXPENSES = {
  property_mgmt_rate: 0.15,
  property_insurance_unit: 1000,
  liability_insurance_unit: 150,
  monitor_unit: 60,
};

// timing assumptions
export const TIMING = {
  stabilization: 3,
  absorption_units_per_month: 20,
  monthly_sale_cap: 20,
  target_occupancy: 0.9,
};

// finance assumptions
export const FINANCING = {
  loan_fee: 0.0075,
  construction_rate: 0.08,
  contingency: 1.1,
  cost_carried: 0.1,
  equity: 0.1,
  // 4%/yr AMI growth (2015 to 2026 Honolulu MFI CAGR); escalates AMI-capped rents & sale prices to lease-up/sale
  ami_escalation: 1.04,
  // 5.6%/yr construction hard-cost escalation; applied to construction midpoint
  cost_inflation: 1.056,
  // 3.5% disposition cost on the sale price, charged with the conveyance tax;
  // below hawaii studies' 4-5.5%, which include the conveyance tax and get
  disposition_cost: 0.035,
  rpt_residential: 0.0035,
};

// hrs § 247-2 conveyance tax, paid by the seller: the bracket's rate (per
// $100) applies to the whole price, not marginally. condo_sfr is § 247-2(2),
// a condo or single-family home whose buyer can't take a home exemption
export const CONVEYANCE_TAX: {
  below: number;
  general: number;
  condo_sfr: number;
}[] = [
  { below: 600_000, general: 0.1, condo_sfr: 0.15 },
  { below: 1_000_000, general: 0.2, condo_sfr: 0.25 },
  { below: 2_000_000, general: 0.3, condo_sfr: 0.4 },
  { below: 4_000_000, general: 0.5, condo_sfr: 0.6 },
  { below: 6_000_000, general: 0.7, condo_sfr: 0.85 },
  { below: 10_000_000, general: 0.9, condo_sfr: 1.1 },
  { below: Infinity, general: 1.0, condo_sfr: 1.25 },
];

/** conveyance tax on a sale; a whole rental building is neither a condo nor a
 *  single-family home, so it takes the general schedule */
export function conveyanceTax(
  price: number,
  schedule: "general" | "condo_sfr" = "general",
): number {
  if (!(price > 0)) return 0;
  const bracket = CONVEYANCE_TAX.find((b) => price < b.below)!;
  return (price * bracket[schedule]) / 100;
}

/** selling costs on a sale: the 3.5% disposition cost plus the conveyance tax */
export function sellingCosts(price: number): number {
  return price * FINANCING.disposition_cost + conveyanceTax(price);
}

// hold strategy assumptions
export const HOLD = {
  amort_years: 30,
  // hold-period rent growth for all units: affordable caps track ami (4%/yr,
  // honolulu mfi 2015-2025), and market rents grew about as fast (zillow
  // honolulu 3.6%/yr since 2016, 4.2%/yr over the last 5 years)
  annual_rent_growth: 0.04,
  // operating expenses trend on their own series rather than as a fixed share of EGI
  annual_opex_growth: 0.035,
  // a building's market rents fall behind new buildings' as it ages: 0.5%/yr
  // off rent growth is about a 0.7%/yr noi decline (egi is ~1.45x noi), what
  // bokhari & geltner's land-scarce coastal metros (la, sd, seattle, sf, nyc,
  // boston) show for new buildings: about 0.8%/yr, 92% of it from income.
  // their national 1.38%/yr would be a 1% drag. affordable rents follow ami,
  // not age. The same in every county
  age_rent_drag: 0.005,
  // 2%/yr is the property-tax escalation
  annual_assessment_growth: 0.02,
  // exit cap widens 7.5 bps per year held, up to 75 bps (cbre's typical
  // going-in to exit spread is 50-60 bps)
  exit_cap_spread_per_year: 0.00075,
  exit_cap_spread_max: 0.0075,
  tax_exemption_years: 15,
};

/** egi in a hold year (0 = the stabilized year): affordable rent grows with
 *  ami; market rent, parking and retail grow at rent growth less the age drag */
export function holdEgi(
  egi: number,
  affordable_egi: number,
  years: number,
): number {
  const afd = Math.min(Math.max(0, affordable_egi), egi);
  return (
    afd * (1 + HOLD.annual_rent_growth) ** years +
    (egi - afd) * (1 + HOLD.annual_rent_growth - HOLD.age_rent_drag) ** years
  );
}

/** cap rate at sale after a hold: the entry cap plus the spread for the years held */
export function exitCapRate(entry_cap: number, hold_years: number): number {
  const spread = Math.min(
    HOLD.exit_cap_spread_max,
    HOLD.exit_cap_spread_per_year * Math.max(0, hold_years),
  );
  return entry_cap + spread;
}

// market cap rate, the same for every zone
export const DEFAULT_CAP_RATE = 0.051;

// required return-on-cost spread over cap rate (150 bps)
export const DEFAULT_TARGET_SPREAD = 0.015;

// land carry rate: annual cost of capital on the land purchase
export const DEFAULT_TARGET_RETURN = 0.115;

// developer profit as a margin on total project cost (dev cost + finance)
export const DEFAULT_PROFIT_MARGIN = 0.15;

// slider override if provided, else the market cap rate
export function resolveCapRate(override?: number): number {
  if (override != null && override > 0) return override;
  return DEFAULT_CAP_RATE;
}

// retail cap rate spread above residential cap rate
export const RETAIL_CAP_SPREAD = 0.015;

// lot coverage fraction by zone class
export const LOT_COVERAGE: Record<string, number> = {
  "A-1": 0.6,
  "AMX-1": 0.6,
  "R-5": 0.6,
  "B-1": 1.0,
  "A-2": 0.5,
  "AMX-2": 0.5,
  "A-3": 0.4,
  "AMX-3": 0.4,
  Apart: 1.0,
  ApartMix: 1.0,
  "B-2": 1.0,
  "BMX-3": 1.0,
  "BMX-4": 1.0,
};

// commercial coverage fraction of lot_sqft
export const COMMERCIAL_COVERAGE = {
  commercial1: 0.3,
  commercial2: 0.4,
  commercial3: 0.6,
};

// bill 7 grant amounts: post-construction per affordable unit (units under
// 300 sf get $40/sf of floor area), pre-construction per unit
export const GRANT = {
  pre_construct: 50000,
  post_construct: 12000,
  small_unit_sqft: 300,
  small_unit_per_sqft: 40,
};

// prevailing wages (HRS 104), required for the pre-construction subsidy only
export const PREVAILING_WAGE = {
  // on-site labor share of hard cost (2022 economic census, DBEDT data book
  // tables 21.05-21.06: 22-27%)
  onsite_labor_share: 0.25,
  // prevailing wage premium on that labor: median of 11 trades, dlir bulletin
  // 509 (basic + fringe) vs bls oews honolulu median wage plus 30% benefits
  // (27-83% by trade; test 35% and 55%)
  labor_premium: 0.45,
};

/** Bill 7's height cap, ft, and statutory FAR (ROH Chapter 32). */
export const BILL7_MAX_HEIGHT = 60;
export const BILL7_FAR = 4.0;

// post-construction grant for one affordable unit of the given floor area
export function postGrantPerUnit(unit_sqft: number): number {
  return unit_sqft < GRANT.small_unit_sqft
    ? unit_sqft * GRANT.small_unit_per_sqft
    : GRANT.post_construct;
}

// blended post-construction grant per affordable unit for a mix key, sized
// unit type by unit type
export function mixPostGrant(mix_key: string): number {
  const mix = UNIT_MIX[mix_key] ?? UNIT_MIX["one_bb_100"];
  return mix.reduce(
    (sum, m) => sum + postGrantPerUnit(UNIT_SIZE[m.type] ?? 500) * m.weight,
    0,
  );
}

/** the grant a Bill 7 grant type pays per unit when no amount is set:
 *  $50,000 pre-construction; post-construction $12,000 per affordable unit,
 *  or $40/sqft for units under 300 sqft, blended over the unit mix */
export function statutoryGrant(
  grant_type?: SliderInputs["grant_type"],
  unit_type = "studio50_1br50",
): number {
  return grant_type === "pre_construct"
    ? GRANT.pre_construct
    : mixPostGrant(unit_type);
}

// parking
export const PARKING = {
  /** @deprecated not read by the model; each pathway's parking default is
   *  `parking_ratio` in src/defaults.ts (TOD and 201H 0.9) */
  stalls_per_unit: 0.9,
  // gross sqft per stall incl. drive aisles (Ulupono 2020)
  stall_sqft: 330,
  monthly_rent_per_stall: 100,
  // RLB Q2 2026 Honolulu above-ground parking, low end of $190–245
  cost_per_sqft: 190,
  // surface lot: Ulupono 2020 on-grade construction, adjusted to 2026 + margin
  surface_stall_sqft: 360,
  surface_cost_per_sqft: 30,
};

// ground-floor retail share of the floor plate
export const DEFAULT_RETAIL_SHARE = 0.1;

// § 21-6.20 minimum off-street parking (Table 21-6.1) and § 21-6.30(g) joint
// use (Table 21-6.2), for pathways that must provide parking
export const PARKING_MINIMUM = {
  // 1 stall per 1,000 sqft of private dwelling area, common areas excluded
  residential_sqft_per_stall: 1000,
  // Commercial 1 (retail and sales, eating and drinking, offices): 1 per 500
  retail_sqft_per_stall: 500,
  // housing and retail sharing the stalls and loading
  joint_use: 0.9,
};

// § 21-6.110 off-street loading (Table 21-6.5) and § 21-6.130 space sizes
export const LOADING = {
  // lots of this size or less need no loading space
  min_lot_sqft: 7500,
  // 19 ft x 8 ft 6 in
  small_sqft: 19 * 8.5,
  // 35 ft x 12 ft, for a third of the spaces when more than one is required
  large_sqft: 35 * 12,
};

// § 21-6.20(b)(1), § 21-6.110(b)(3): a fraction of 0.5 or more rounds up
export function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5 + 1e-9);
}

/** legal minimum stalls per unit: 1 per 1,000 sqft of private dwelling area;
 *  exempt parcels (§ 21-6.20(a)) pass `parking_exempt` instead */
export function legalParkingRatio(unit_type: string): number {
  return mixUnitSize(unit_type) / PARKING_MINIMUM.residential_sqft_per_stall;
}

/** Table 21-6.5: loading spaces for multifamily (by units) and retail (by
 *  floor area), with the joint-use rate when both need one */
export function loadingSpaces(
  units: number,
  retail_sqft: number,
  joint_use = 1,
): number {
  const multifamily =
    units < 20
      ? 0
      : units <= 150
        ? 1
        : units <= 300
          ? 2
          : 2 + roundHalfUp((units - 300) / 200);
  const retail =
    retail_sqft < 2000
      ? 0
      : retail_sqft <= 10000
        ? 1
        : retail_sqft <= 20000
          ? 2
          : retail_sqft <= 40000
            ? 3
            : retail_sqft <= 60000
              ? 4
              : 4 + roundHalfUp((retail_sqft - 60000) / 50000);
  const joint = multifamily > 0 && retail > 0 ? joint_use : 1;
  return roundHalfUp(joint * (multifamily + retail));
}

/** § 21-6.130(a): ground area the loading spaces take, sqft */
export function loadingSqft(spaces: number): number {
  if (spaces <= 0) return 0;
  if (spaces === 1) return LOADING.small_sqft;
  const large = roundHalfUp(spaces / 3);
  return large * LOADING.large_sqft + (spaces - large) * LOADING.small_sqft;
}

/** Article 6 inputs to podiumEnvelope for a pathway that must provide
 *  parking: retail stalls, the joint-use rate and loading. An exempt lot
 *  (§ 21-6.20(a)) needs no stalls but still needs loading (§ 21-6.110). */
export function article6Parking(lot_sqft: number, parking_exempt = false) {
  return {
    retail_stalls_per_sqft: parking_exempt
      ? 0
      : 1 / PARKING_MINIMUM.retail_sqft_per_stall,
    joint_use: PARKING_MINIMUM.joint_use,
    loading: lot_sqft > LOADING.min_lot_sqft,
    bicycle: true,
  };
}

// bicycle parking
// § 21-6.40, Table 21-6.3. Costs are installed costs per space (GoodLockers,
// Nov 2025): a U-rack for short-term, a locker for long-term.
export const BICYCLE_PARKING = {
  short_term: {
    // residential: 1 per 10 units; commercial: 1 per 2,000 sqft or portion,
    // or 1 per 10 vehicle spaces or portion, whichever is greater
    units_per_space: 10,
    retail_sqft_per_space: 2000,
    stalls_per_space: 10,
    cost_per_space: 225,
  },
  long_term: {
    // residential: 1 per 2 units; commercial: 1 per 12,000 sqft, or 1 per 30
    // vehicle spaces or portion, whichever is greater
    units_per_space: 2,
    retail_sqft_per_space: 12000,
    stalls_per_space: 30,
    cost_per_space: 1250,
  },
  // § 21-6.40(d)(1): 2 ft x 6 ft, plus 5 ft clear on the 2 ft access side
  sqft_per_space: 2 * 6 + 2 * 5,
};

/** § 21-6.40(a): the districts that require bicycle parking (apartment,
 *  AMX, business, BMX, resort and Waikiki; not industrial) */
export function bicycleRequired(zone_class: string): boolean {
  return !INDUSTRIAL_ZONES.includes(zone_class);
}

/** Table 21-6.3: short- and long-term spaces for the housing and the retail,
 *  with a fraction of 0.5 or more rounded up (§ 21-6.40(b)) */
export function bicycleSpaces(
  units: number,
  retail_sqft: number,
  retail_stalls: number,
): { short_term: number; long_term: number } {
  const st = BICYCLE_PARKING.short_term;
  const lt = BICYCLE_PARKING.long_term;
  const up = (x: number) => Math.ceil(x - 1e-9);
  const retail = retail_sqft > 0;
  const short_retail = retail
    ? Math.max(
        up(retail_sqft / st.retail_sqft_per_space),
        up(retail_stalls / st.stalls_per_space),
      )
    : 0;
  const long_retail = retail
    ? Math.max(
        retail_sqft / lt.retail_sqft_per_space,
        up(retail_stalls / lt.stalls_per_space),
      )
    : 0;
  return {
    short_term: roundHalfUp(units / st.units_per_space + short_retail),
    long_term: roundHalfUp(units / lt.units_per_space + long_retail),
  };
}

// fee constants
export const FEES = {
  environment: { ea: 600, eis: 1200 },
  administrative: { temp_occupancy_cert: 200 },
  park_dedication: { exempt: 0, in_lieu: 200 },
  // school impact fee (HRS Ch. 302A),this is a state assessment, so this
  // does not trigger the city's waivable impact fees set to 0 for now instead of $1836
  impact: { per_dwelling: 0 },
  civil: { escp: 250, installation_trench: 195, service_connection: 50 },
  zoning: { tod_application: 15000 },
  wastewater_charge_per_esdu: 7539,
};
