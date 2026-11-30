// The model's default assumptions:
// A value is set once and a pathway overrides it only where it differs.
// A key whose value is undefined is still a model input, it's derived from
// other inputs unless the caller sets it (`grant_amount` follows `grant_type`,
// for example). It's listed so that every input the model reads appears here.

import {
  DEFAULT_CONST_MONTHS,
  DEFAULT_PERMITTING_MONTHS,
  DEFAULT_PROFIT_MARGIN,
  DEFAULT_RETAIL_SHARE,
  DEFAULT_TARGET_RETURN,
  DEFAULT_TARGET_SPREAD,
  FEES,
  FINANCING,
  GRANT,
  HOLD,
  PREVAILING_WAGE,
  type ProgramId,
  type SliderInputs,
} from "./calculations/calc-shared";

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
  // market projects, property tax included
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

/** the grant amount a grant type pays per unit when none is set */
export const statutoryGrant = (grant_type?: SliderInputs["grant_type"]) =>
  grant_type === "pre_construct" ? GRANT.pre_construct : GRANT.post_construct;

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
