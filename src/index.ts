// @uhero/feasim — public entry point.
// Everything the package offers is exported from this file, and nothing else
// is part of its API.

// the model: pathway pro formas, inputs/outputs types, defaults, zone helpers
export * from "./calculations";

// default assumptions, set once (src/defaults.ts): FEASIM_DEFAULTS, then each
// pathway's overrides; the dashboard reads its slider defaults from these
export {
  BILL6_DEFAULTS,
  BILL7_DEFAULTS,
  defaultsFor,
  EXAMPLE_LOTS,
  FALLBACK_LOTS,
  FEASIM_DEFAULTS,
  H201_DEFAULTS,
  PATHWAY_DEFAULTS,
  STANDARD_DEFAULTS,
  statutoryGrant,
  TOD_DEFAULTS,
  type DefaultInputs,
} from "./defaults";

// constants and helpers the gauge and calculator use directly
// the fixed choices the inputs take; their types derive from these
export { BUSINESS_HOUSING_OPTIONS } from "./calculations/shared/zoning";
export {
  FEE_BASES,
  GRANT_TYPES,
  GRANT_UNITS,
  OPEN_SPACE_BONUS_MODES,
  PARK_OPTIONS,
  PROGRAM_IDS,
  TOD_PERMITS,
  type TodPermit,
} from "./calculations/shared/types";

export {
  BILL7_AFFORDABLE_SHARE,
  BILL7_ELIGIBLE_DISTRICTS,
  BILL7_TAX_EXEMPT_MAX_AMI,
  DEFAULT_CAP_RATE,
  DEFAULT_TARGET_RETURN,
  exitCapRate,
  FINANCING,
  GRANT,
  TAX_EXEMPTION_YEARS,
} from "./calculations/shared/constants";
export { zoneName } from "./calculations/shared/zoning";
export { type SoftCostBreakdown } from "./calculations/shared/types";

// TOD rules (§ 21-9.100-5, -8, -10): eligibility, PD-T / IPD-T FAR and height,
// station area plan ceilings, the IMX-1 unit cap; and the open-space bonus
// (§ 21-3.120-2(c)), which Standard, Before Ord. 26-7 and 201H also apply
export {
  MAX_GROUND_LOBBY_SQFT,
  minNonresidentialSqft,
  NONRESIDENTIAL_REQUIRED_ZONES,
  nonresidentialRequired,
} from "./calculations/shared/zoning";
export {
  calcFarPdt,
  calcFarTod,
  IMX1_PDT_MAX_UNITS,
  IPDT_STATION_AREAS,
  PDT_LADDER,
  PDT_STATION_AREAS,
  residentialUse,
  TOD_ELIGIBLE_DISTRICTS,
  TOD_MAX_FAR,
  TOD_MAX_HEIGHT_FT,
  TOD_MIN_LOT_SQFT,
  TOD_PLAN_STANDARDS,
  todEligible,
  todHeightLimit,
  todHeightPdt,
  todPlanCeiling,
  todUseZone,
  type ResidentialUse,
  type TodPermitRoute,
  type TodPlanStandards,
} from "./calculations/shared/tod";
export {
  baseFar,
  lotAfterOpenSpace,
  openSpaceRatio,
  OPEN_SPACE_FLOOR_PER_SQFT,
  zoneHeightCap,
  BMX4_TALL_HEIGHT,
  BMX4_TALL_MIN_LOT_SQFT,
  OPEN_SPACE_FAR_CEILING,
  openSpaceBonus,
  openSpaceBonusOver,
  todPermitFees,
} from "./calculations/shared/zoning";

// BWS water charges: Water System Facilities Charge (WSFC) and new meter cost
export {
  BATHS_BY_UNIT_TYPE,
  calcWaterFees,
  COMMON_AREA_FU,
  FIRE_METER_CHARGE,
  fireMeterSize,
  FU_PER_UNIT,
  livingStories,
  mixFixtureUnits,
  WSFC_MIN_FU,
  WSFC_PER_FU,
  WSFC_WAIVER_UNIT_CAP,
  wsfcCategory,
} from "./calculations/shared/water-charges";

// selling costs: the 3.5% disposition cost plus the conveyance tax (HRS § 247-2)
export {
  CONVEYANCE_TAX,
  conveyanceTax,
  sellingCosts,
} from "./calculations/shared/constants";

// parking (surface lot, ground floor, podium) and height step-backs; the
// Article 6 minimums (§ 21-6.20), joint use, loading (§ 21-6.110) and bicycle
// parking (§ 21-6.40); the TOD special district front strip (§ 21-9.100-8(c))
export { roundHalfUp } from "./calculations/shared/helpers";
export {
  article6Parking,
  BICYCLE_PARKING,
  bicycleRequired,
  bicycleSpaces,
  legalParkingRatio,
  LOADING,
  loadingSpaces,
  loadingSqft,
  PARKING,
  PARKING_MINIMUM,
} from "./calculations/shared/parking";
export { DEFAULT_RETAIL_SHARE } from "./calculations/shared/zoning";
export {
  floorPlates,
  podiumEnvelope,
  stepBackOf,
  zoneStepBack,
  type StepBack,
} from "./calculations/shared/massing";
export {
  calcBicycleParkingCost,
  calcParkingIncome,
} from "./calculations/shared/pipeline";
export {
  frontStripSqft,
  PDT_FRONT_NO_PARKING_FT,
  yardFootprint,
} from "./calculations/shared/zoning";

// real parcels: pathway envelope rules and default assumptions
export * from "./parcels";

// the calculator (Project View): a hypothetical lot turned into model inputs
export * from "./calculator";

// the pathways' names and summaries, and what each result field means
export * from "./pathways";
export * from "./outputs";

// feasibility classifier applied to a model output
export * from "./feasibility";

// input validation and JSON Schemas, built from one spec per input
export * from "./validation";
