// BWS water charges: one-time soft costs paid at building permit.
// Part of the shared model (re-exported by ../calc-shared.ts).

import { UNIT_MIX } from "./constants";

// =========================================================
// BWS WATER CHARGES (one-time soft costs, paid at building permit)
// =========================================================

// Water System Facilities Charge, $/fixture unit; flat, never escalated.
// Multi-family rates only (single-family is not used).
export const WSFC_PER_FU = {
  // up to 3 living stories
  multi_low_rise: 271.27,
  // higher than 3 living stories
  multi_high_rise: 204.12,
} as const;

// per application
export const WSFC_MIN_FU = 20;
// affordable-unit waiver cap, applied per project (BWS's is 500/yr islandwide)
export const WSFC_WAIVER_UNIT_CAP = 500;

// fixture units per dwelling unit, low-flow; no dishwasher or hose bibb,
// in-unit washer
export const FU_PER_UNIT = {
  bath_1: 7.5,
  bath_1_5: 9.8,
  bath_2: 11.4,
} as const;

// baths assumed for each unit type
export const BATHS_BY_UNIT_TYPE: Record<string, keyof typeof FU_PER_UNIT> = {
  studio: "bath_1",
  one_bb: "bath_1",
  two_bb: "bath_1_5",
  three_bb: "bath_2",
  four_bb: "bath_2",
};

// matches BWS's worked examples
export const COMMON_AREA_FU = 0;

// new meter cost: fire service connection charge by meter size (inches)
export const FIRE_METER_CHARGE: Record<string, number> = {
  "5/8": 500,
  "3/4": 600,
  "1": 700,
  "1.5": 1100,
  "2": 1700,
  "4": 5600,
  "6": 12100,
  "8": 21100,
};

export function wsfcCategory(
  living_stories: number,
): "multi_low_rise" | "multi_high_rise" {
  return living_stories <= 3 ? "multi_low_rise" : "multi_high_rise";
}

// blended fixture units per dwelling unit for a mix key
export function mixFixtureUnits(mix_key: string): number {
  const mix = UNIT_MIX[mix_key] ?? UNIT_MIX["one_bb_100"];
  return mix.reduce(
    (sum, m) =>
      sum + FU_PER_UNIT[BATHS_BY_UNIT_TYPE[m.type] ?? "bath_1"] * m.weight,
    0,
  );
}

// assumed fire meter size by residential stories
export function fireMeterSize(living_stories: number): string {
  if (living_stories <= 3) return "4";
  if (living_stories <= 6) return "6";
  return "8";
}

// residential stories built: residential floor area over the floor plate
export function livingStories(
  gross_residential_sqft: number,
  coverage_cap: number,
  setback_cap: number,
  floors: number,
): number {
  const plate = Math.min(coverage_cap, setback_cap) / Math.max(floors, 1);
  if (plate <= 0 || gross_residential_sqft <= 0) return 0;
  return Math.ceil(gross_residential_sqft / plate - 1e-9);
}

// WSFC and new meter cost on the units the Impact Fees toggle doesn't waive
export function calcWaterFees(i: {
  max_units: number;
  water_chargeable_units: number;
  living_stories: number;
  fu_per_unit: number;
}): { wsfc: number; water_meter: number; total_fu: number } {
  if (i.max_units <= 0) return { wsfc: 0, water_meter: 0, total_fu: 0 };
  const rate = WSFC_PER_FU[wsfcCategory(i.living_stories)];
  const total_fu = Math.max(
    i.max_units * i.fu_per_unit + COMMON_AREA_FU,
    WSFC_MIN_FU,
  );
  const waived_units = i.max_units - i.water_chargeable_units;
  // WSFC is waived on the fixture units of the waived units
  const wsfc =
    i.water_chargeable_units > 0
      ? (total_fu - waived_units * i.fu_per_unit) * rate
      : 0;
  // the meter waiver is the waived units' share of all units
  const meter_gross = FIRE_METER_CHARGE[fireMeterSize(i.living_stories)];
  const water_meter = (meter_gross * i.water_chargeable_units) / i.max_units;
  return { wsfc, water_meter, total_fu };
}
