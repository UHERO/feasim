// Before Ord. 26-7 calculator (program id "standard"):
//
// Key Standard rules:
// - Base FAR (no bonus), zone-based lot coverage
// - Surface car parking required (no bicycle)
// - 5% affordable rental, 15% affordable sale
// - User-selectable AMI levels
// - No grants/subsidies
// - Full property tax from year 1 (NO exemption period)
// - Retail allowed for AMX/BMX zones only
// - Zone-based permitting months
// - Parking income included in PGI
//
// Runs on the shared FAR-pathway pipeline (calc-far-pathway.ts) — Standard
// and Bill 6 differ only in which FAR and lot-coverage rule applies.

import { calcFAR, lotCoverage, ParcelOutput, SliderInputs } from "./calc-shared";
import { runFarPathwaySingle } from "./calc-far-pathway";
import { STANDARD_DEFAULTS } from "../defaults";

// =========================================================
// DEFAULTS
// =========================================================

export const STD_DEFAULT_EQUITY = STANDARD_DEFAULTS.equity;
export const STD_DEFAULT_HEIGHT_LIMIT = 30;
export const STD_DEFAULT_FLOOR_HEIGHT = STANDARD_DEFAULTS.floor_height;
export const STD_DEFAULT_LAND_COST = STANDARD_DEFAULTS.land_cost;
export const STD_DEFAULT_PERMANENT_RATE = STANDARD_DEFAULTS.permanent_rate;
// every pathway but Bill 7 holds 8 years (DEFAULT_INPUTS)
export const STD_DEFAULT_HOLD_YEARS = STANDARD_DEFAULTS.hold_years;

export function calcStandardSingle(sliders: SliderInputs): ParcelOutput {
  return runFarPathwaySingle(sliders, {
    calcFar: calcFAR,
    calcCoverage: lotCoverage,
    inputs: STANDARD_DEFAULTS,
    defaults: {
      equity: STD_DEFAULT_EQUITY,
      height_limit: STD_DEFAULT_HEIGHT_LIMIT,
      floor_height: STD_DEFAULT_FLOOR_HEIGHT,
      land_cost: STD_DEFAULT_LAND_COST,
      permanent_rate: STD_DEFAULT_PERMANENT_RATE,
      hold_years: STD_DEFAULT_HOLD_YEARS,
    },
  });
}
