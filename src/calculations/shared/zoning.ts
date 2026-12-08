// Zoning: base FAR, open-space bonus, heights, lot coverage, yards, ground-floor retail, and permit fees.
// Part of the shared model.

import { FEES } from "./constants";
import { type SliderInputs, type TodPermit } from "./types";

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
export const ZONE_NAMES: Record<string, string> = {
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
// ground-floor retail share of the floor plate
export const DEFAULT_RETAIL_SHARE = 0.1;
// =========================================================
// HELPER FUNCTIONS
// =========================================================

// zone-based FAR formula
export function calcFAR(zone_class: string, lot_sqft: number): number {
  if (ZONE_GROUPS.lowDensity.includes(zone_class)) {
    if (lot_sqft < 10000) return 0.00003 * lot_sqft + 0.3;
    if (lot_sqft <= 40000) return 0.00001 * lot_sqft + 0.5;
    return 0.9;
  }
  if (zone_class === "A-2" || zone_class === "AMX-2") {
    if (lot_sqft < 10000) return 0.00009 * lot_sqft + 0.4;
    if (lot_sqft <= 40000) return 0.00002 * lot_sqft + 1.1;
    return 1.9;
  }
  if (zone_class === "A-3" || zone_class === "AMX-3") {
    if (lot_sqft < 10000) return 0.00014 * lot_sqft + 0.6;
    if (lot_sqft <= 20000) return 0.00004 * lot_sqft + 1.6;
    if (lot_sqft <= 40000) return 0.00002 * lot_sqft + 2.0;
    return 2.8;
  }
  if (ZONE_GROUPS.waikiki.includes(zone_class)) {
    if (lot_sqft < 20000) return 0.00003 * lot_sqft + 1.3;
    return 1.9;
  }
  // Resort, Table 21-3.4
  if (
    zone_class === "Resort" ||
    zone_class === "ResMix" ||
    zone_class === "ResCom"
  ) {
    if (lot_sqft < 10000) return 0.00006 * lot_sqft + 0.4;
    if (lot_sqft <= 30000) return 0.00002 * lot_sqft + 0.8;
    return 1.4;
  }
  // Industrial, Table 21-3.5
  if (zone_class === "I-1") return 1.0;
  if (zone_class === "I-2" || zone_class === "I-3") return 2.5;
  // IMX-1 § 21-3.140-1(c)(1) scales with the use mix; a residential model
  // takes the base rung.
  if (zone_class === "IMX-1") return 1.5;
  // Table 21-3.4 (BUSINESS_FAR, shared with calcFarBill6); the open-space
  // bonus (§ 21-3.120-2(c)) is added by each pathway that allows it
  // (openSpaceBonusOver)
  if (zone_class in BUSINESS_FAR) return BUSINESS_FAR[zone_class];
  return 0;
}
// § 21-3.120-2(c) ceilings; the bonus is the gap from base FAR
export const OPEN_SPACE_FAR_CEILING: Record<string, number> = {
  "B-2": 3.5,
  "BMX-3": 3.5,
  "BMX-4": 7.5,
};
/**
 * Base FAR by district family: Table 21-3.3 for the apartment districts,
 * calcFAR (Table 21-3.4 and the others) for the rest.
 */
export function baseFar(zone_class: string, lot_sqft = 0): number {
  // calcFAR still holds the older lot-scaled formulas other pathways depend
  // on, so calcFarBill6 supplies Table 21-3.3's current flat figures
  if (APARTMENT_ZONES.includes(zone_class)) return calcFarBill6(zone_class);
  return calcFAR(zone_class, lot_sqft);
}
/** largest open-space bonus the district allows, in FAR */
export function openSpaceBonus(zone_class: string): number {
  return openSpaceBonusOver(zone_class, baseFar(zone_class));
}
/** open-space bonus on top of a pathway's own FAR, up to the district ceiling */
export function openSpaceBonusOver(zone_class: string, far: number): number {
  const ceiling = OPEN_SPACE_FAR_CEILING[zone_class];
  return ceiling == null ? 0 : Math.max(0, ceiling - far);
}
// floor area earned per sq ft of public open space: 5 in B-2 and BMX-3
// (§ 21-3.110-1(c)(5), § 21-3.120-2(c)(7)), 10 in BMX-4 (§ 21-3.120-2(c)(8)).
// Arcades (3:1, 5:1 in BMX-4) are not modeled.
export const OPEN_SPACE_FLOOR_PER_SQFT: Record<string, number> = {
  "B-2": 5,
  "BMX-3": 5,
  "BMX-4": 10,
};
/** floor area earned per sq ft of public open space in the district (5 elsewhere) */
export function openSpaceRatio(zone_class?: string): number {
  return (zone_class && OPEN_SPACE_FLOOR_PER_SQFT[zone_class]) || 5;
}
/** lot left for the building once the bonus's public open space is set aside */
export function lotAfterOpenSpace(
  lot_sqft: number,
  bonus = 0,
  zone_class?: string,
): number {
  return (
    lot_sqft -
    Math.min(lot_sqft, (bonus * lot_sqft) / openSpaceRatio(zone_class))
  );
}
// § 21-3.120-1(a)(1): BMX-4 above 350 ft needs a project of at least 35,000
// sq ft (and a major special district permit and 35% public open space, which
// are not modeled). B-1's 40 ft (Table 21-3.4) is in the parcel data as its
// zoned height, like every other district's; it is a starting point the Max
// Height lever can raise, not a cap.
export const BMX4_TALL_HEIGHT = 350;
export const BMX4_TALL_MIN_LOT_SQFT = 35000;
/** the zoned height the district's own rules allow on this lot (the starting
 *  height; levers can still set another) */
export function zoneHeightCap(
  zone_class: string,
  lot_sqft: number,
  height: number,
): number {
  if (zone_class === "BMX-4" && lot_sqft < BMX4_TALL_MIN_LOT_SQFT)
    return Math.min(height, BMX4_TALL_HEIGHT);
  return height;
}
// calculate FAR based on bill 6 ordinanace (ONLY USE FOR BILL 6 PATH)
export function calcFarBill6(zone_class: string): number {
  // Ord. 26-7 changed the apartment districts only; business districts keep
  // Table 21-3.4
  if (zone_class in BUSINESS_FAR) return BUSINESS_FAR[zone_class];
  if (ZONE_GROUPS.lowDensity.includes(zone_class)) return 2.0;
  if (zone_class === "A-2" || zone_class === "AMX-2") return 3.0;
  if (
    zone_class === "A-3" ||
    zone_class === "AMX-3" ||
    ZONE_GROUPS.waikiki.includes(zone_class)
  )
    return 4.0;
  return 0;
}
// ROH Table 21-3.4 base FAR
export const BUSINESS_FAR: Record<string, number> = {
  "B-1": 1.0,
  "B-2": 2.5,
  "BMX-3": 2.5,
  "BMX-4": 4.0,
};
// the apartment and apartment mixed-use districts (Table 21-3.3)
export const APARTMENT_ZONES = ["A-1", "A-2", "A-3", "AMX-1", "AMX-2", "AMX-3"];
// get lot coverage by zone class, tiered max building area
export function lotCoverage(zone_class: string, lot_sqft?: number): number {
  if (lot_sqft != null && APARTMENT_ZONES.includes(zone_class)) {
    if (lot_sqft < 7500) return 0.6;
    if (lot_sqft <= 20000) return 0.5;
    return 0.4;
  }
  return LOT_COVERAGE[zone_class] ?? 0.6;
}
// ord. 26-7 replaced lot coverage tiers with a flat 60%
export function lotCoverageBill6(zone_class: string): number {
  return APARTMENT_ZONES.includes(zone_class)
    ? 0.6
    : (LOT_COVERAGE[zone_class] ?? 0.6);
}
// waikiki open space requirement
export const WAIKIKI_OPEN_SPACE = {
  low_far: 0.35,
  high_far: 0.5,
  far_threshold: 1.5,
};
export function waikikiOpenSpaceFrac(zone_class: string, far: number): number {
  if (!ZONE_GROUPS.waikiki.includes(zone_class)) return 0;
  return far < WAIKIKI_OPEN_SPACE.far_threshold
    ? WAIKIKI_OPEN_SPACE.low_far
    : WAIKIKI_OPEN_SPACE.high_far;
}
// lot coverage & open space don't stack, so the effective coverage is the minimum of the two
export function envelopeCoverage(
  zone_class: string,
  far: number,
  coverage: number,
): number {
  return Math.min(coverage, 1 - waikikiOpenSpaceFrac(zone_class, far));
}
// default timing in months, all pathways
export const DEFAULT_PERMITTING_MONTHS = 18;
export const DEFAULT_CONST_MONTHS = 12;
// setback-limited footprint (sqft), assuming a 2:1 depth:width lot
export function setbackFootprint(
  lot_sqft: number,
  setback: number,
  ratio = 2,
): number {
  const width = Math.sqrt(lot_sqft / ratio);
  const depth = ratio * width;
  const usable_width = Math.max(0, width - 2 * setback);
  const usable_depth = Math.max(0, depth - 2 * setback);
  return usable_width * usable_depth;
}
// footprint with separate yards, on the same 2:1 lot fronting its short side
export function yardFootprint(
  lot_sqft: number,
  front: number,
  rear: number,
  side: number,
  ratio = 2,
): number {
  const width = Math.sqrt(lot_sqft / ratio);
  const depth = ratio * width;
  return Math.max(0, width - 2 * side) * Math.max(0, depth - front - rear);
}
// § 21-9.100-8(c)(1): no at-grade or ground-floor parking within this many
// feet of the front lot line in a TOD special district
export const PDT_FRONT_NO_PARKING_FT = 40;
// ground inside the yards within `depth` ft of the front lot line, on the
// same 2:1 lot fronting its short side
export function frontStripSqft(
  lot_sqft: number,
  setback: number,
  depth: number,
  ratio = 2,
): number {
  const width = Math.sqrt(lot_sqft / ratio);
  return Math.max(0, width - 2 * setback) * Math.max(0, depth - setback);
}
// excavation depth by zone class
export function excavationDepthByZone(zone_class: string): number {
  if (ZONE_GROUPS.lowDensity.includes(zone_class)) return 3;
  if (zone_class === "A-2" || zone_class === "AMX-2" || zone_class === "B-2")
    return 5;
  if (
    zone_class === "A-3" ||
    zone_class === "AMX-3" ||
    ZONE_GROUPS.waikiki.includes(zone_class) ||
    zone_class === "BMX-4"
  )
    return 9;
  return 4;
}
// building permit fee
export function buildingPermitFee(total_valuation: number): number {
  if (total_valuation <= 500) return 20;
  if (total_valuation <= 1000) return 8 + (total_valuation * 2.5) / 100;
  if (total_valuation <= 20000) return 12 + (total_valuation * 2.2) / 100;
  if (total_valuation <= 50000)
    return 82 + ((total_valuation - 20000) * 18) / 1000;
  if (total_valuation <= 100000)
    return 286 + ((total_valuation - 50000) * 14) / 1000;
  if (total_valuation <= 500000)
    return 700 + ((total_valuation - 100000) * 10) / 1000;
  if (total_valuation <= 2000000)
    return 3200 + ((total_valuation - 500000) * 5) / 1000;
  return 4300 + ((total_valuation - 2000000) * 4.5) / 1000;
}
// plan review fee
export function planReviewFee(original_permit_fee: number): number {
  const fee = original_permit_fee * 0.1;
  if (fee < 200) return 200;
  if (fee > 25000) return 25000;
  return fee;
}
// major special district permit processing fee: acres round up at .45, as
// in DPP's examples (0.44 acre -> 0, 4.46 -> 5)
export function specialDistrictFee(lot_sqft: number): number {
  const sd = FEES.special_district;
  const acres = lot_sqft / 43560;
  const decimal_part = acres - Math.floor(acres);
  const acres_rounded =
    decimal_part >= 0.45 ? Math.ceil(acres) : Math.floor(acres);
  const fee = sd.major_processing + sd.major_per_acre * acres_rounded;
  return Math.min(fee, sd.major_processing_cap);
}
// major special district permit, review fee included
export function specialDistrictTotal(lot_sqft: number): number {
  return FEES.special_district.major_review + specialDistrictFee(lot_sqft);
}
/**
 * a TOD project's permit fees (soft costs), by the permits it needs:
 * Table 21-9.8 for the special district permits; PD-T approval needs a
 * major special district permit too (DPP's PD-T instructions); IPD-T lots
 * are outside the special districts, so IPD-T approval needs none
 */
export function todPermitFees(
  permit: TodPermit,
  lot_sqft: number,
): { zoning_application: number; special_district: number } {
  switch (permit) {
    case "none":
      return { zoning_application: 0, special_district: 0 };
    case "sd_minor":
      return {
        zoning_application: 0,
        special_district: FEES.special_district.minor,
      };
    case "sd_major":
      return {
        zoning_application: 0,
        special_district: specialDistrictTotal(lot_sqft),
      };
    case "pdt":
      return {
        zoning_application: FEES.zoning.tod_application,
        special_district: specialDistrictTotal(lot_sqft),
      };
    case "ipdt":
      return {
        zoning_application: FEES.zoning.tod_application,
        special_district: 0,
      };
  }
}
// wastewater system facility charge
export function wastewaterFee(
  total_units: number,
  chargeable_units: number = total_units,
): number {
  const esdu_per_unit = total_units >= 5 ? 0.7 : 1.0;
  return chargeable_units * esdu_per_unit * FEES.wastewater_charge_per_esdu;
}
// grubbing permit
export function grubbingPermit(sqft: number): number {
  if (sqft < 15001) return 0;
  if (sqft <= 16000) return 125;
  return 125 + Math.ceil((sqft - 16000) / 1000) * 15;
}
// grading permit
export function gradingPermit(cubic_yards: number): number {
  if (cubic_yards <= 1000) return 505 + Math.ceil(cubic_yards / 100) * 55;
  if (cubic_yards < 10000)
    return 1000 + Math.ceil((cubic_yards - 1000) / 1000) * 55;
  return 1495 + Math.ceil((cubic_yards - 10000) / 1000) * 35;
}
// stockpiling permit
export function stockpilingPermit(cubic_yards: number): number {
  if (cubic_yards < 101) return 0;
  if (cubic_yards <= 1100) return 70;
  return 70 + Math.ceil((cubic_yards - 1100) / 1000) * 15;
}
