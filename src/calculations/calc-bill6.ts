// Bill 6 Development calculator:
//
// Key Bill 6 rules:
// - Same Standard Development rules except:
// - AMI is now zone-based, with user-selectable AMI levels for affordable units (still 5% rental, 15% sale)
// - Minimum lot area is 5,000 sqft for all zoning values
// - Maximum building area is 60% for all zoning values
//
// Runs on the shared pathway pipeline (calc-pathway.ts) — Bill 6 and
// Standard Development differ only in which FAR and lot-coverage rule applies.

import { calcFarBill6 } from "./shared/zoning";
import { type ParcelOutput, type SliderInputs } from "./shared/types";
import { lotCoverageBill6 } from "./shared/zoning";
import { runPathway, zoningEnvelope } from "./calc-pathway";
import { BILL6_DEFAULTS, FALLBACK_LOTS } from "../defaults";

export function calcbill6Single(sliders: SliderInputs): ParcelOutput {
  return runPathway(sliders, {
    inputs: BILL6_DEFAULTS,
    lot: FALLBACK_LOTS.bill6,
    envelope: zoningEnvelope(
      (zone_class) => calcFarBill6(zone_class),
      (zone_class) => lotCoverageBill6(zone_class),
    ),
  });
}
