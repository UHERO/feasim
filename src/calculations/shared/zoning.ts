// Zoning envelope (base FAR, lot coverage, yards) and permit fees.
// Part of the shared model (re-exported by ../calc-shared.ts).

import { FEES, LOT_COVERAGE, ZONE_GROUPS } from "./constants";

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

// special district processing fee
export function specialDistrictFee(lot_sqft: number): number {
  const acres = lot_sqft / 43560;
  const decimal_part = acres - Math.floor(acres);
  const acres_rounded =
    decimal_part >= 0.45 ? Math.ceil(acres) : Math.floor(acres);
  const fee = 800 + 300 * acres_rounded;
  return Math.min(fee, 15000);
}

// special district total application fee
export function specialDistrictTotal(lot_sqft: number): number {
  return 400 + specialDistrictFee(lot_sqft);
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
