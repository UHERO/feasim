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

import {
  calcFAR,
  lotCoverage,
  type ParcelOutput,
  type SliderInputs,
} from "./calc-shared";
import { runFarPathwaySingle } from "./calc-far-pathway";
import { STANDARD_DEFAULTS, FALLBACK_LOTS } from "../defaults";

export function calcStandardSingle(sliders: SliderInputs): ParcelOutput {
  return runFarPathwaySingle(sliders, {
    calcFar: calcFAR,
    calcCoverage: lotCoverage,
    inputs: STANDARD_DEFAULTS,
    lot: FALLBACK_LOTS.standard,
  });
}
