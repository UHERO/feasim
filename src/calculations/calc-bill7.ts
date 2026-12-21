// Bill 7 (ROH Chapter 32) Calculator
// Key Bill 7 rules:
// - FAR=4, lot coverage=80% (ROH Chp 32), 10 ft floors
// - one unit per building_area_per_unit of permitted floor area
// - 80% affordable rental, no sale units
// - exempt from off-street parking (ROH 32-2.3): stalls come from the parking
//   lever; no loading or bicycle requirement
// - Permit fees waived, park dedication waived, wastewater waived
// - grants: $12k post-construction per affordable unit ($40/sqft under 300
//   sqft), or a $50k pre-construction subsidy per unit with prevailing wages
// - 15-year property tax exemption on improvements at 80% AMI or below
// - no height step-backs (ROH Chp 32); excavation follows the zone; timing is
//   18/12 months unless set
//
// Runs on the shared pathway pipeline (calc-pathway.ts).

import {
  BILL7_AFFORDABLE_SHARE,
  BILL7_TAX_EXEMPT_MAX_AMI,
  statutoryGrant,
} from "./shared/constants";
import { mixUnitSize } from "./shared/units";
import { COMMERCIAL_COVERAGE, commercialFracByZone } from "./shared/zoning";
import { floorPlates, podiumEnvelope, stepBackOf } from "./shared/massing";
import { type ParcelOutput, type SliderInputs } from "./shared/types";
import { envelopeCoverage } from "./shared/zoning";
import {
  runPathway,
  type Incentives,
  type IncentiveContext,
  type PathwayRules,
} from "./calc-pathway";
import { BILL7_DEFAULTS, FALLBACK_LOTS } from "../defaults";

const bill7Envelope: PathwayRules["envelope"] = ({
  sliders,
  inputs,
  zone_class,
  lot_sqft,
  height_limit,
  unit_type,
  setback,
}) => {
  const max_far = sliders.max_far ?? FALLBACK_LOTS.bill7.max_far;
  // bill 7's own 80% lot-coverage cap (ROH Chp 32); overridable for testing
  const coverage = sliders.coverage ?? BILL7_DEFAULTS.coverage;
  const plates = floorPlates({
    floors: Math.floor(height_limit / 10),
    floor_height: 10,
    height_limit,
    lot_sqft,
    coverage_plate: envelopeCoverage(zone_class, max_far, coverage) * lot_sqft,
    setback,
    // chapter 32 sets no height setbacks, so only a set lever steps back
    stepback: stepBackOf(sliders),
  });
  // ground-floor retail is only permitted where the base zone allows it
  const include_retail = sliders.include_retail ?? inputs.include_retail;
  const commercial_frac = !include_retail
    ? 0
    : sliders.zone_class
      ? commercialFracByZone(sliders.zone_class)
      : height_limit <= 30
        ? COMMERCIAL_COVERAGE.commercial1
        : COMMERCIAL_COVERAGE.commercial2;
  const building_area_per_unit =
    sliders.building_area_per_unit ?? BILL7_DEFAULTS.building_area_per_unit;
  const env = podiumEnvelope({
    plates,
    far_cap: max_far * lot_sqft,
    retail_cap: commercial_frac * lot_sqft,
    retail_share: sliders.retail_share ?? inputs.retail_share,
    unit_size: mixUnitSize(unit_type),
    parking_ratio: sliders.parking_ratio ?? inputs.parking_ratio,
    // only the floor area the units the law allows need is built
    unit_cap: Math.floor((lot_sqft * max_far) / building_area_per_unit),
  });
  return {
    env,
    has_retail: include_retail,
    floor_height: 10,
    omit_loading_bicycle: true,
  };
};

/** the post-construction grant, or the pre-construction subsidy and the
 *  prevailing wages it comes with */
function bill7Incentives({
  sliders,
  unit_type,
  max_units,
  affordable_units,
  hard_cost,
}: IncentiveContext): Incentives {
  const grant_type = sliders.grant_type ?? BILL7_DEFAULTS.grant_type;
  // per affordable unit; post-construction pays $40/sqft below 300 sqft
  const grant_amount =
    sliders.grant_amount ?? statutoryGrant(grant_type, unit_type);
  // post-construction pays per affordable unit, pre-construction per unit
  const post_construction_grant =
    grant_type === "post_construct" ? affordable_units * grant_amount : 0;
  const is_pre = grant_type === "pre_construct";
  // prevailing wage premium on on-site labor, pre-construction only
  const pw_premium = is_pre
    ? (sliders.prevailing_wage_premium ??
      BILL7_DEFAULTS.prevailing_wage_premium)
    : 0;
  const onsite_labor =
    (sliders.onsite_labor_share ?? BILL7_DEFAULTS.onsite_labor_share) *
    hard_cost;
  const pw_premium_cost = onsite_labor * pw_premium;
  // subsidy can only pay on-site prevailing wages (ROH 32-5.2(c)(3))
  const subsidy_labor_cap = onsite_labor + pw_premium_cost;
  const subsidy_units =
    sliders.grant_units === "affordable" ? affordable_units : max_units;
  const subsidy_requested = is_pre ? subsidy_units * grant_amount : 0;
  return {
    pre_construction_subsidy: Math.min(subsidy_requested, subsidy_labor_cap),
    post_construction_grant,
    added_hard_cost: pw_premium_cost,
    output: {
      pw_premium_cost,
      subsidy_labor_cap: is_pre ? subsidy_labor_cap : 0,
      subsidy_cap_binds: subsidy_requested > subsidy_labor_cap,
    },
  };
}

export function calcBill7Single(sliders: SliderInputs): ParcelOutput {
  return runPathway(sliders, {
    inputs: BILL7_DEFAULTS,
    lot: FALLBACK_LOTS.bill7,
    // bill 7 applies in A, AMX, BMX and waikiki districts; excavation follows
    // the zone, or the height without one
    unzoned: (height_limit) =>
      height_limit <= 30
        ? { zone_class: "low_rise", excavation_depth: 3 }
        : { zone_class: "mid_rise", excavation_depth: 5 },
    envelope: bill7Envelope,
    affordableUnits: (max_units) =>
      Math.ceil(max_units * BILL7_AFFORDABLE_SHARE),
    // bill 7 waives park dedication (roh 43-10.8), so exempt costs nothing;
    // in_lieu charges market units, as in every pathway. No impact fee.
    feeWaivers: (s) => ({
      park: s.park === "in_lieu" ? "in_lieu" : "none",
      impact_fee_per_unit: 0,
    }),
    incentives: bill7Incentives,
    // the improvement exemption applies only while the affordable rent is at
    // or below BILL7_TAX_EXEMPT_MAX_AMI
    improvementsExempt: (affordable_ami) =>
      Number(String(affordable_ami).replace("ami_", "")) <=
      BILL7_TAX_EXEMPT_MAX_AMI,
    reportUnleveredPerm: true,
  });
}
