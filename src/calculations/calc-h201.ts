// 201H (HRS Chapter 201H) calculator
//
// Key rules:
//   - Current (Ord. 26-7) zoning: FAR plus the open-space bonus, lot coverage
//   - 10 ft floors
//   - 100% rental; at least 50% + 1 of units affordable (throws below that)
//   - Article 6 car parking, surface or podium, with its cost and income
//   - Ground-floor retail only where the zone allows it
//   - Permit, plan-review and park fees on market units only
//   - Full property tax from year 1 (no exemption, unlike Bill 7)
//   - Flat 5.1% cap rate unless set
//
// Runs on the shared pathway pipeline (calc-pathway.ts).
import { calcFarBill6 } from "./shared/zoning";
import { type ParcelOutput, type SliderInputs } from "./shared/types";
import { lotCoverageBill6 } from "./shared/zoning";
import { runPathway, zoningEnvelope } from "./calc-pathway";
import { H201_DEFAULTS, FALLBACK_LOTS } from "../defaults";

// 201H regulatory floors
const H201_MIN_AFD_FRAC = 0.5;

/** affordable units: at least 50% + 1 of the units */
function h201AffordableUnits(max_units: number, sliders: SliderInputs) {
  const affordability = sliders.affordability ?? H201_DEFAULTS.affordability;
  const min_affordable = Math.floor(max_units * H201_MIN_AFD_FRAC) + 1;
  const affordable_units = Math.ceil(max_units * affordability);
  if (affordable_units < min_affordable) {
    throw new Error(
      `201H: affordability=${affordability} too low. Need ≥${min_affordable} affordable units (50%+1 of ${max_units}), have ${affordable_units}. Min affordability = ${(min_affordable / max_units).toFixed(3)}.`,
    );
  }
  return affordable_units;
}

export function calcH201Single(sliders: SliderInputs): ParcelOutput {
  return runPathway(sliders, {
    inputs: H201_DEFAULTS,
    lot: FALLBACK_LOTS.h201,
    envelope: zoningEnvelope(
      (zone_class) => calcFarBill6(zone_class),
      (zone_class) => lotCoverageBill6(zone_class),
      10,
    ),
    affordableUnits: h201AffordableUnits,
    roundTotals: true,
  });
}
