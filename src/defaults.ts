// The model's default assumptions:
// A value is set once and a pathway overrides it only where it differs.
// A key whose value is undefined is still a model input, it's derived from
// other inputs unless the caller sets it (`grant_amount` follows `grant_type`,
// for example). It's listed so that every input the model reads appears here.

import {
  DEFAULT_PROFIT_MARGIN,
  DEFAULT_TARGET_RETURN,
  DEFAULT_TARGET_SPREAD,
  FEES,
  FINANCING,
  HOLD,
  PREVAILING_WAGE,
  BILL7_FAR,
  statutoryGrant,
} from "./calculations/shared/constants";
import { DEFAULT_RETAIL_SHARE } from "./calculations/shared/zoning";
import { type ProgramId, type SliderInputs } from "./calculations/shared/types";
import {
  DEFAULT_CONST_MONTHS,
  DEFAULT_PERMITTING_MONTHS,
} from "./calculations/shared/zoning";

/** a pathway's inputs, without the pathway itself */
export type DefaultInputs = Omit<SliderInputs, "program">;

/** Defaults shared by every pathway. */
export const FEASIM_DEFAULTS = {
  // ── program ───────────────────────────────────────────────────────────────
  unit_type: "studio50_1br50",
  // 100% rental; for-sale is deferred to Chapter 29
  rental_split: 1,
  sale_split: 0,
  affordable_ami: "ami_80",
  market_ami: "ami_120",
  // B-2, BMX-3 and BMX-4 (§ 21-3.120-2(c)): taken where it raises the land value
  open_space_bonus_mode: "auto",
  // B-1 and B-2 (§ 21-5.50-1(c)): the better of the two nonresidential options
  business_housing: "auto",
  // ── retail ────────────────────────────────────────────────────────────────
  include_retail: false,
  retail_rent: 5,
  retail_share: DEFAULT_RETAIL_SHARE,
  // ── building ──────────────────────────────────────────────────────────────
  setback: 10,
  floor_height: 10,
  hard_cost_per_sqft: 450,
  // set on parking-exempt parcels too; left unset (undefined), Standard, Before
  // Ord. 26-7 and 201H apply the Article 6 minimum instead
  parking_ratio: 0.95,
  // ── fees ──────────────────────────────────────────────────────────────────
  waivable_fee_basis: "market_units",
  impact_fee: FEES.impact.per_dwelling,
  park: "in_lieu",
  // ── land and timing ───────────────────────────────────────────────────────
  land_cost: 130,
  permitting_months: DEFAULT_PERMITTING_MONTHS,
  const_months: DEFAULT_CONST_MONTHS,
  leaseup_months: 9,
  // ── operations and value ──────────────────────────────────────────────────
  // market projects, before property tax (taxed separately in NOI)
  opex_ratio: 0.3,
  // unset: the model's own rate, a flat DEFAULT_CAP_RATE (5.1%); set it to
  // use another
  cap_rate: undefined,
  // ── financing ─────────────────────────────────────────────────────────────
  equity: 0.3,
  construction_rate: FINANCING.construction_rate,
  permanent_rate: 0.0675,
  amort_years: HOLD.amort_years,
  min_dscr: 1.2,
  hold_years: 8,
  // ── developer returns ─────────────────────────────────────────────────────
  target_return: DEFAULT_TARGET_RETURN,
  profit_margin: DEFAULT_PROFIT_MARGIN,
  target_spread: DEFAULT_TARGET_SPREAD,
} as const satisfies DefaultInputs;

/** Standard (post Ord. 26-7, program id `bill6`): the shared defaults. */
export const BILL6_DEFAULTS = {
  ...FEASIM_DEFAULTS,
  program: "bill6",
} as const satisfies SliderInputs;

/** Before Ord. 26-7 (program id `standard`): the shared defaults. */
export const STANDARD_DEFAULTS = {
  ...FEASIM_DEFAULTS,
  program: "standard",
} as const satisfies SliderInputs;

/** Transit-oriented development. */
export const TOD_DEFAULTS = {
  ...FEASIM_DEFAULTS,
  program: "tod",
  // stalled (hawaii appleseed 2025): discretionary rentals average 0.90
  parking_ratio: 0.9,
} as const satisfies SliderInputs;

/** 201H. */
export const H201_DEFAULTS = {
  ...FEASIM_DEFAULTS,
  program: "h201",
  // 50% + 1 of units affordable at or below 140% AMI (HHFDC)
  affordability: 0.51,
  // GET-exempt, so opex matches Bill 7
  opex_ratio: 0.19,
  // stalled (hawaii appleseed 2025): discretionary rentals average 0.90
  parking_ratio: 0.9,
  // no impact fee is charged on 201H projects in the model
  impact_fee: 0,
} as const satisfies SliderInputs;

/** Bill 7 (ROH Chapter 32). */
export const BILL7_DEFAULTS = {
  ...FEASIM_DEFAULTS,
  program: "bill7",
  market_ami: "ami_100",
  retail_rent: 3,
  // one unit per 800 sq ft of permitted floor area (ROH Ch. 32)
  building_area_per_unit: 800,
  // Bill 7's own 80% lot coverage (ROH Ch. 32)
  coverage: 0.8,
  grant_type: "post_construct",
  // follows grant_type unless set: $12,000 post-construction, $50,000
  // pre-construction (GRANT)
  grant_amount: undefined,
  grant_units: "all",
  // the pre-construction subsidy pays prevailing wages (ROH 32-5.2(c)(3))
  prevailing_wage_premium: PREVAILING_WAGE.labor_premium,
  onsite_labor_share: PREVAILING_WAGE.onsite_labor_share,
  opex_ratio: 0.19,
  // fees and park dedication waived (ROH 43-10.8)
  waivable_fee_basis: "none",
  impact_fee: 0,
  park: "exempt",
  // stalled: bill 7 rentals average 0.27; 0.35 also from developer interviews
  parking_ratio: 0.35,
  permanent_rate: 0.07,
  min_dscr: 1.15,
  hold_years: 10,
} as const satisfies SliderInputs;

/** Every pathway's defaults, by program id. */
export const PATHWAY_DEFAULTS: Record<ProgramId, SliderInputs> = {
  bill6: BILL6_DEFAULTS,
  standard: STANDARD_DEFAULTS,
  tod: TOD_DEFAULTS,
  h201: H201_DEFAULTS,
  bill7: BILL7_DEFAULTS,
};

/** a pathway's defaults (Standard for an unknown id) */
export const defaultsFor = (program: string): SliderInputs =>
  PATHWAY_DEFAULTS[program as ProgramId] ?? BILL6_DEFAULTS;

// the grant a grant type pays per unit when none is set (GRANT in calculations/shared/constants.ts)
export { statutoryGrant };

/** The hypothetical lot each pathway opens on when there is no parcel (the
 *  dashboard's Project View): an example, not an assumption of the model. */
export const EXAMPLE_LOTS: Record<
  ProgramId,
  Required<Pick<SliderInputs, "lot_sqft" | "height_limit" | "zone_class">>
> = {
  bill6: { lot_sqft: 10000, height_limit: 30, zone_class: "A-1" },
  standard: { lot_sqft: 10000, height_limit: 30, zone_class: "A-1" },
  h201: { lot_sqft: 10000, height_limit: 30, zone_class: "A-2" },
  bill7: { lot_sqft: 10000, height_limit: 30, zone_class: "A-1" },
  tod: { lot_sqft: 20000, height_limit: 30, zone_class: "AMX-1" },
};

/** The lot each pathway's calculator falls back to when `calcSingle` is called
 *  without one. `calcParcel` always sets these from the parcel, so they matter
 *  only to direct calls; they are not EXAMPLE_LOTS (the Project View's opening
 *  lot), and changing them changes those calls' results. Bill 7 has no zone of
 *  its own (it follows the height: low_rise at 30 ft or less, else mid_rise)
 *  and builds to its statutory 4.0 FAR. */
export const FALLBACK_LOTS = {
  bill6: { lot_sqft: 5000, height_limit: 30, zone_class: "AMX-1" },
  standard: { lot_sqft: 5000, height_limit: 30, zone_class: "AMX-1" },
  h201: { lot_sqft: 5000, height_limit: 30, zone_class: "A-2" },
  tod: { lot_sqft: 5000, height_limit: 60, zone_class: "AMX-1" },
  bill7: { lot_sqft: 5000, height_limit: 30, max_far: BILL7_FAR },
} as const satisfies Record<
  ProgramId,
  Pick<SliderInputs, "lot_sqft" | "height_limit" | "zone_class" | "max_far">
>;

// =========================================================================
// Legacy named constants. Each is one field of the objects above, kept so
// code that imports them keeps working; new code reads the objects instead.
// =========================================================================

/** @deprecated use `BILL6_DEFAULTS.equity` */
export const BILL6_DEFAULT_EQUITY = BILL6_DEFAULTS.equity;
/** @deprecated use `FALLBACK_LOTS.bill6.height_limit` */
export const BILL6_DEFAULT_HEIGHT_LIMIT = FALLBACK_LOTS.bill6.height_limit;
/** @deprecated use `BILL6_DEFAULTS.floor_height` */
export const BILL6_DEFAULT_FLOOR_HEIGHT = BILL6_DEFAULTS.floor_height;
/** @deprecated use `BILL6_DEFAULTS.land_cost` */
export const BILL6_DEFAULT_LAND_COST = BILL6_DEFAULTS.land_cost;
/** @deprecated use `BILL6_DEFAULTS.permanent_rate` */
export const BILL6_DEFAULT_PERMANENT_RATE = BILL6_DEFAULTS.permanent_rate;
/** @deprecated use `BILL6_DEFAULTS.hold_years` */
export const BILL6_DEFAULT_HOLD_YEARS = BILL6_DEFAULTS.hold_years;

/** @deprecated use `STANDARD_DEFAULTS.equity` */
export const STD_DEFAULT_EQUITY = STANDARD_DEFAULTS.equity;
/** @deprecated use `FALLBACK_LOTS.standard.height_limit` */
export const STD_DEFAULT_HEIGHT_LIMIT = FALLBACK_LOTS.standard.height_limit;
/** @deprecated use `STANDARD_DEFAULTS.floor_height` */
export const STD_DEFAULT_FLOOR_HEIGHT = STANDARD_DEFAULTS.floor_height;
/** @deprecated use `STANDARD_DEFAULTS.land_cost` */
export const STD_DEFAULT_LAND_COST = STANDARD_DEFAULTS.land_cost;
/** @deprecated use `STANDARD_DEFAULTS.permanent_rate` */
export const STD_DEFAULT_PERMANENT_RATE = STANDARD_DEFAULTS.permanent_rate;
/** @deprecated use `STANDARD_DEFAULTS.hold_years` */
export const STD_DEFAULT_HOLD_YEARS = STANDARD_DEFAULTS.hold_years;

/** @deprecated use `FALLBACK_LOTS.tod.height_limit` */
export const TOD_DEFAULT_HEIGHT_LIMIT = FALLBACK_LOTS.tod.height_limit;
/** @deprecated use `FALLBACK_LOTS.tod.zone_class` */
export const TOD_DEFAULT_ZONE_CLASS = FALLBACK_LOTS.tod.zone_class;
/** @deprecated use `TOD_DEFAULTS.equity` */
export const TOD_DEFAULT_EQUITY = TOD_DEFAULTS.equity;
/** @deprecated use `TOD_DEFAULTS.land_cost` */
export const TOD_DEFAULT_LAND_COST = TOD_DEFAULTS.land_cost;
/** @deprecated use `TOD_DEFAULTS.permanent_rate` */
export const TOD_DEFAULT_PERMANENT_RATE = TOD_DEFAULTS.permanent_rate;
/** @deprecated use `TOD_DEFAULTS.hold_years` */
export const TOD_DEFAULT_HOLD_YEARS = TOD_DEFAULTS.hold_years;

/** @deprecated use `FALLBACK_LOTS.h201.height_limit` */
export const H201_DEFAULT_HEIGHT_LIMIT = FALLBACK_LOTS.h201.height_limit;
/** @deprecated not used by the model: 201H is 100% rental (`H201_DEFAULTS.sale_split` is 0) */
export const H201_DEFAULT_SALE_SPLIT = 0.4;
/** @deprecated use `H201_DEFAULTS.affordability` */
export const H201_DEFAULT_AFFORDABILITY = H201_DEFAULTS.affordability;
/** @deprecated use `H201_DEFAULTS.equity` */
export const H201_DEFAULT_EQUITY = H201_DEFAULTS.equity;
/** @deprecated use `H201_DEFAULTS.land_cost` */
export const H201_DEFAULT_LAND_COST = H201_DEFAULTS.land_cost;
/** @deprecated use `H201_DEFAULTS.permitting_months` */
export const H201_DEFAULT_PERMITTING_MO = H201_DEFAULTS.permitting_months;
/** @deprecated use `H201_DEFAULTS.permanent_rate` */
export const H201_DEFAULT_PERMANENT_RATE = H201_DEFAULTS.permanent_rate;
/** @deprecated use `H201_DEFAULTS.hold_years` */
export const H201_DEFAULT_HOLD_YEARS = H201_DEFAULTS.hold_years;

// Bill 7's carry no prefix
/** @deprecated use `BILL7_DEFAULTS.retail_rent` */
export const DEFAULT_RETAIL_RENT = BILL7_DEFAULTS.retail_rent;
/** @deprecated use `FALLBACK_LOTS.bill7.height_limit` */
export const DEFAULT_HEIGHT_LIMIT = FALLBACK_LOTS.bill7.height_limit;
/** @deprecated use `BILL7_DEFAULTS.permanent_rate` */
export const DEFAULT_PERMANENT_RATE = BILL7_DEFAULTS.permanent_rate;
/** @deprecated use `BILL7_DEFAULTS.hold_years` */
export const DEFAULT_HOLD_YEARS = BILL7_DEFAULTS.hold_years;
/** @deprecated use `BILL7_DEFAULTS.land_cost` */
export const DEFAULT_LAND_COST = BILL7_DEFAULTS.land_cost;
/** @deprecated use `BILL7_DEFAULTS.grant_type` */
export const DEFAULT_GRANT_TYPE = BILL7_DEFAULTS.grant_type;
/** @deprecated use `BILL7_DEFAULTS.include_retail` */
export const DEFAULT_INCLUDE_RETAIL = BILL7_DEFAULTS.include_retail;
/** @deprecated use `BILL7_DEFAULTS.affordable_ami` */
export const DEFAULT_AFFORDABLE_AMI = BILL7_DEFAULTS.affordable_ami;
/** @deprecated use `BILL7_DEFAULTS.market_ami` */
export const DEFAULT_MARKET_AMI = BILL7_DEFAULTS.market_ami;
