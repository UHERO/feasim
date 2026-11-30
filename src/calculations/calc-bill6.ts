// Bill 6 Development calculator:
//
// Key Bill 6 rules:
// - Same Standard Development rules except:
// - AMI is now zone-based, with user-selectable AMI levels for affordable units (still 5% rental, 15% sale)
// - Minimum lot area is 5,000 sqft for all zoning values
// - Maximum building area is 60% for all zoning values
//
// Runs on the shared FAR-pathway pipeline (calc-far-pathway.ts) — Bill 6 and
// Standard Development differ only in which FAR and lot-coverage rule applies.

import { calcFarBill6, lotCoverageBill6, ParcelOutput, SliderInputs } from "./calc-shared";
import { runFarPathwaySingle } from "./calc-far-pathway";
import { BILL6_DEFAULTS } from "../defaults";

// =========================================================
// DEFAULTS
// =========================================================

export const BILL6_DEFAULT_EQUITY = BILL6_DEFAULTS.equity;
export const BILL6_DEFAULT_HEIGHT_LIMIT = 30;
export const BILL6_DEFAULT_FLOOR_HEIGHT = BILL6_DEFAULTS.floor_height;
export const BILL6_DEFAULT_LAND_COST = BILL6_DEFAULTS.land_cost;
export const BILL6_DEFAULT_PERMANENT_RATE = BILL6_DEFAULTS.permanent_rate;
// every pathway but Bill 7 holds 8 years (DEFAULT_INPUTS)
export const BILL6_DEFAULT_HOLD_YEARS = BILL6_DEFAULTS.hold_years;

export function calcbill6Single(sliders: SliderInputs): ParcelOutput {
  return runFarPathwaySingle(sliders, {
    calcFar: (zone_class) => calcFarBill6(zone_class),
    calcCoverage: (zone_class) => lotCoverageBill6(zone_class),
    inputs: BILL6_DEFAULTS,
    defaults: {
      equity: BILL6_DEFAULT_EQUITY,
      height_limit: BILL6_DEFAULT_HEIGHT_LIMIT,
      floor_height: BILL6_DEFAULT_FLOOR_HEIGHT,
      land_cost: BILL6_DEFAULT_LAND_COST,
      permanent_rate: BILL6_DEFAULT_PERMANENT_RATE,
      hold_years: BILL6_DEFAULT_HOLD_YEARS,
    },
  });
}
