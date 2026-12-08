// TOD (Transit-Oriented Development) calculator:
//
// Key TOD rules:
//   - FAR and height from the regime's tier (todEnvelope in parcels.ts); Base
//     uses the underlying zone. The open-space bonus takes ground but adds no
//     FAR here
//   - the underlying zone's lot coverage
//   - no affordable units: Ch. 29 applies only to for-sale projects
//   - no car parking minimum near rail (§ 21-6.20(a)): stalls come from the
//     parking lever; loading and bicycle parking still apply
//   - soft costs add the permit fees the tier needs (todPermitFees)
//   - permit and plan-review fees on market units only by default
//   - 15-year improvement-tax exemption
//   - 18 months of permitting unless set
//
// Runs on the shared pathway pipeline (calc-pathway.ts).

import { bicycleRequired, LOADING, PARKING_MINIMUM } from "./shared/parking";
import { mixUnitSize } from "./shared/units";
import { retailProgram } from "./shared/zoning";
import {
  floorPlates,
  podiumEnvelope,
  stepBackOf,
  zoneStepBack,
} from "./shared/massing";
import { calcFarTod, todUseZone } from "./shared/tod";
import { lotAfterOpenSpace } from "./shared/zoning";
import { type ParcelOutput, type SliderInputs } from "./shared/types";
import {
  envelopeCoverage,
  frontStripSqft,
  lotCoverage,
  todPermitFees,
} from "./shared/zoning";
import { runPathway, type PathwayRules } from "./calc-pathway";
import { TOD_DEFAULTS, FALLBACK_LOTS } from "../defaults";

const todEnvelope: PathwayRules["envelope"] = ({
  sliders,
  inputs,
  zone_class,
  lot_sqft,
  height_limit,
  unit_type,
  setback,
}) => {
  const floor_height = sliders.floor_height ?? inputs.floor_height;
  const far = sliders.max_far ?? calcFarTod(zone_class, lot_sqft);
  // the bonus is earned at the district's open-space ratio (5:1, 10:1 in
  // BMX-4), so it consumes ground
  const plates = floorPlates({
    floors: Math.floor(height_limit / floor_height),
    floor_height,
    height_limit,
    lot_sqft,
    coverage_plate:
      envelopeCoverage(zone_class, far, lotCoverage(zone_class)) *
      lotAfterOpenSpace(lot_sqft, sliders.open_space_bonus ?? 0, zone_class),
    setback,
    stepback: stepBackOf(sliders, zoneStepBack(zone_class)),
  });
  // IPD-T imports BMX-3 uses into every district but BMX-4
  // (§ 21-9.100-5(d)(1)), so ground-floor commercial follows the use
  // district, not the base district
  const retail = retailProgram({
    ...sliders,
    zone_class,
    lot_sqft,
    use_zone: todUseZone(zone_class),
  });
  const env = podiumEnvelope({
    plates,
    far_cap: far * lot_sqft,
    retail_cap: retail.retail_cap,
    retail_share: retail.retail_share,
    retail_min: retail.retail_min,
    housing_above: retail.housing_above,
    unit_size: mixUnitSize(unit_type),
    parking_ratio: sliders.parking_ratio ?? inputs.parking_ratio,
    // no parking minimum near rail (§ 21-6.20(a)); loading still applies
    joint_use: PARKING_MINIMUM.joint_use,
    loading: lot_sqft > LOADING.min_lot_sqft,
    // § 21-6.40(a): not required in the industrial districts
    bicycle: bicycleRequired(zone_class),
    front_strip_sqft: frontStripSqft(
      lot_sqft,
      setback,
      sliders.front_no_parking_ft ?? 0,
    ),
    unit_cap: sliders.max_units,
  });
  return { env, has_retail: retail.has_retail, floor_height };
};

export function calcTodSingle(sliders: SliderInputs): ParcelOutput {
  return runPathway(sliders, {
    inputs: TOD_DEFAULTS,
    lot: FALLBACK_LOTS.tod,
    envelope: todEnvelope,
    // the tier's permits (Table 21-9.8); unset is PD-T approval
    extraSoftCosts: (lot_sqft, sliders) => {
      const fees = todPermitFees(sliders.tod_permit ?? "pdt", lot_sqft);
      return {
        zoning_application_fee: fees.zoning_application,
        special_district_fee: fees.special_district,
      };
    },
    improvementsExempt: () => true,
    roundTotals: true,
  });
}
