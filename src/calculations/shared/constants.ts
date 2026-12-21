// Model constants: rates, costs, financing, operations and grants.
// Part of the shared model.

import { type SliderInputs } from "./types";
import { UNIT_MIX, UNIT_SIZE } from "./units";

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
/** Years the improvements are exempt from real property tax, for the
 *  pathways with an exemption (Bill 7, TOD). */
export const TAX_EXEMPTION_YEARS = 15;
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
  tax_exemption_years: TAX_EXEMPTION_YEARS,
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
/** The share of a Bill 7 project's units that must rent as affordable (ROH
 *  Chapter 32), rounded up to whole units; the rest may rent at market. */
export const BILL7_AFFORDABLE_SHARE = 0.8;
/** The highest AMI, %, Bill 7's affordable rent can be for the project's
 *  improvements to be exempt from real property tax (ROH Chapter 32). */
export const BILL7_TAX_EXEMPT_MAX_AMI = 80;
/** The districts Bill 7 applies in (ROH Chapter 32): apartment, apartment
 *  mixed-use, business mixed-use and the Waikiki apartment precincts. On any
 *  other district the pathway builds nothing (pathwayEnvelope). */
export const BILL7_ELIGIBLE_DISTRICTS: readonly string[] = [
  "A-1",
  "A-2",
  "A-3",
  "AMX-1",
  "AMX-2",
  "AMX-3",
  "BMX-3",
  "BMX-4",
  "Apart",
  "ApartMix",
];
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
// fee constants
export const FEES = {
  environment: { ea: 600, eis: 1200 },
  administrative: { temp_occupancy_cert: 200 },
  park_dedication: { exempt: 0, in_lieu: 200 },
  // school impact fee (HRS Ch. 302A),this is a state assessment, so this
  // does not trigger the city's waivable impact fees set to 0 for now instead of $1836
  impact: { per_dwelling: 0 },
  civil: { escp: 250, installation_trench: 195, service_connection: 50 },
  // PD-T or IPD-T permit: $400 initial review + $14,600 processing (DPP
  // PD-T and IPD-T instructions, Nov 2025)
  zoning: { tod_application: 15000 },
  // TOD special district permits (DPP instructions, Nov 2025). Minor: $200
  // review + $400 processing. Major: $400 review + $800 processing + $300 per
  // acre or major fraction, processing capped at $15,000 (ROH 6-41.1(a)(4))
  special_district: {
    minor: 600,
    major_review: 400,
    major_processing: 800,
    major_per_acre: 300,
    major_processing_cap: 15000,
  },
  wastewater_charge_per_esdu: 7539,
};
