// The model's types: inputs, outputs and the choice lists they take.
// Part of the shared model.

import { type BusinessHousing } from "./zoning";

// =========================================================
// TYPES
// =========================================================

// the pathways, by program id; the ids are historical: bill6 is current
// zoning and standard is the rules before Ord. 26-7
export const PROGRAM_IDS = [
  "bill6",
  "standard",
  "tod",
  "h201",
  "bill7",
] as const;
export type ProgramId = (typeof PROGRAM_IDS)[number];
// the fixed choices some inputs take; the input types below derive from these
export const GRANT_TYPES = ["none", "pre_construct", "post_construct"] as const;
export const GRANT_UNITS = ["all", "affordable"] as const;
export const PARK_OPTIONS = ["exempt", "in_lieu"] as const;
// TOD: a parcel's permit route, its distance band from the station, and the
// permit tiers calcParcel runs
export const TOD_REGIMES = ["pdt", "ipdt"] as const;
export const TOD_PRECINCTS = ["core", "tiz"] as const;
export const TOD_TIERS = [
  "base",
  "minor_sd",
  "major_sd",
  "with_benefits",
] as const;
// the zoning permits a TOD project needs, for their fees: none (exempt), a
// minor or major special district permit, PD-T approval (with a major
// special district permit) or IPD-T approval
export const TOD_PERMITS = [
  "none",
  "sd_minor",
  "sd_major",
  "pdt",
  "ipdt",
] as const;
export type TodPermit = (typeof TOD_PERMITS)[number];
export interface SliderInputs {
  program: ProgramId;
  lot_sqft?: number;
  height_limit?: number;
  floor_height?: number;
  zone_class?: string;
  rental_split?: number;
  sale_split?: number;
  market_price?: number;
  target_return?: number;
  profit_margin?: number;
  affordable_ami?: string;
  open_space_bonus?: number;
  far_without_bonus?: number;
  open_space_bonus_mode?: OpenSpaceBonusMode;
  market_ami?: string;
  construction_rate?: number;
  equity?: number;
  grant_type?: (typeof GRANT_TYPES)[number];
  grant_amount?: number;
  grant_units?: (typeof GRANT_UNITS)[number];
  prevailing_wage_premium?: number;
  onsite_labor_share?: number;
  land_cost?: number;
  permanent_rate?: number;
  hold_years?: number;
  amort_years?: number;
  leaseup_months?: number;
  min_dscr?: number;
  include_retail?: boolean;
  // § 21-5.50-1(c), B-1 and B-2: which option the project takes. "auto" (the
  // default) keeps the better of the two
  business_housing?: "auto" | BusinessHousing;
  // an approved IPD-T project, which takes BMX-3 uses (§ 21-9.100-5(d)(1))
  bmx3_uses?: boolean;
  retail_rent?: number;
  retail_share?: number;
  parking_ratio?: number;
  parking_exempt?: boolean;
  // § 21-9.100-8(c)(1): no ground-floor parking within this many feet of
  // the front lot line (TOD special districts)
  front_no_parking_ft?: number;
  // TOD: the permits the project needs, for their fees; unset charges PD-T
  // approval (the standalone calculator models an approved project)
  tod_permit?: TodPermit;
  max_units?: number;
  stepback_trigger_ft?: number;
  stepback_above_ft?: number;
  stepback_ft_per_10ft?: number;
  /** @deprecated not read by the model; the permanent loan rate is `permanent_rate` */
  mortgage?: number;
  park?: (typeof PARK_OPTIONS)[number];
  permitting_months?: number;
  const_months?: number;
  unit_type?: string;
  impact_fee?: number;
  affordability?: number;
  cap_rate?: number;
  target_spread?: number;
  setback?: number;
  coverage?: number;
  opex_ratio?: number;
  hard_cost_per_sqft?: number;
  building_area_per_unit?: number;
  max_far?: number;
  waivable_fee_basis?: FeeBasis;
}
export interface ParcelOutput {
  tmk: string;
  zone_class: string;
  lot_sqft: number;
  // effective height limit the envelope was built to
  height_limit: number;
  // open-space FAR bonus taken; 0 when the project does better without it
  open_space_bonus?: number;
  // B-1 and B-2: the § 21-5.50-1(c) option the project takes
  business_housing?: BusinessHousing;
  buildable_sqft: number;
  net_residential_sqft: number;
  net_commercial_sqft: number;
  max_units: number;
  parking_stalls: number;
  // § 21-6.110 loading spaces, in the parking area
  loading_spaces?: number;
  // § 21-6.40 bicycle parking spaces, short- and long-term
  bicycle_spaces?: number;
  bicycle_short_term?: number;
  bicycle_long_term?: number;
  // where the stalls go: a surface lot, the ground floor, or podium floors
  surface_stalls?: number;
  ground_floor_stalls?: number;
  podium_stalls?: number;
  // parking levels above the ground floor
  podium_levels: number;
  // storeys actually built, parking included, and their height in ft; can be
  // under height_limit when FAR or the unit count stops the building first
  built_floors: number;
  built_height: number;
  parking_sqft: number;
  // share of the building's gross area used for parking
  parking_share: number;
  affordable_units: number;
  afd_rent_units: number;
  mkt_rent_units: number;
  afd_sale_units: number;
  mkt_sale_units: number;
  hard_cost: number;
  soft_cost: number;
  // soft_cost by line item (fees, permits, water charges, construction
  // management); absent when nothing is built
  soft_cost_breakdown?: SoftCostBreakdown;
  dev_cost: number;
  total_financing_cost: number;
  // financing cost of the construction-only loan that RLV is computed on;
  // total_financing_cost above is the deal loan, sized with land in the base
  rlv_financing_cost: number;
  pre_construction_subsidy: number;
  // bill 7 pre-construction: wage premium in hard_cost, and the subsidy cap
  pw_premium_cost?: number;
  subsidy_labor_cap?: number;
  subsidy_cap_binds?: boolean;
  equity_amount: number;
  loan_balance_at_stab: number;
  permitting_months: number;
  const_months: number;
  leaseup_months: number;
  sales_months: number;
  total_carry_months: number;
  total_months: number;
  project_years: number;
  pri: number;
  pgi: number;
  residential_egi: number;
  retail_pgi: number;
  retail_egi: number;
  egi: number;
  gross_sales: number;
  afd_sales: number;
  mkt_sales: number;
  residential_opex: number;
  retail_opex: number;
  operating_expenses: number;
  property_tax: number;
  noi: number;
  cap_rate: number;
  gdv: number;
  dev_strategy: "dev_flip" | "hold";
  dev_hold_years: number;
  dev_post_grant: number;
  dev_land_cost: number;
  dev_total_dev_cost: number;
  // capital subsidy netted out of the ROC basis (grants that fund the build)
  dev_capital_subsidy: number;
  dev_net_dev_cost: number;
  dev_levered_irr: number;
  dev_equity_multiple: number;
  dev_profit: number;
  dev_roc: number;
  dev_equity_invested: number;
  dev_equity_out: number;
  dev_gdv: number;
  dev_selling_costs: number;
  dev_loan_payoff: number;
  dev_perm_principal: number | null;
  dev_perm_rate: number | null;
  dev_annual_debt_svc: number | null;
  dev_dscr: number | null;
  // equity share of the amount financed after the construction loan is sized
  // to the DSCR (the slider is a floor)
  dev_equity_pct_realized: number;
  dev_dscr_binds: boolean;
  dev_is_bankable: boolean | null;
  dev_cash_on_cash: number | null;
  dev_entry_cap: number | null;
  dev_exit_cap: number | null;
  dev_yr1_prop_tax: number | null;
  dev_investment_spread: number;
  dev_target_roc: number;
  dev_is_feasible: boolean;
  total_predev_cost: number;
  construction_equity: number;
  rlv_selling_costs: number;
  // grants discounted to the land purchase at the target return
  rlv_grants_pv: number;
  // (1 + target return) ^ years to stabilization
  rlv_land_carry: number;
  rlv_profit: number;
  rlv_project_cost: number;
  rlv: number;
  rlv_sqft: number;
  dev_roi: number;
}
// soft cost waiver types
export const FEE_BASES = ["all_units", "market_units", "none"] as const;
export type FeeBasis = (typeof FEE_BASES)[number];
export const OPEN_SPACE_BONUS_MODES = ["auto", "on", "off"] as const;
export type OpenSpaceBonusMode = (typeof OPEN_SPACE_BONUS_MODES)[number];
// soft cost inputs (shared across all pathways)
export type SoftCostInputs = {
  hard_cost: number;
  lot_sqft: number;
  max_units: number;
  affordable_units: number;
  excavation_depth: number;
  park: "exempt" | "in_lieu" | "none";
  park_area: number;
  land_cost_per_sqft: number;
  waivable_fee_basis: FeeBasis;
  // school impact fees don't include in waivable_fee_basis as it's a state fee not city
  impact_fee_per_unit: number;
  zoning_application_fee?: number;
  special_district_fee?: number;
  // BWS water charges
  living_stories: number;
  fu_per_unit: number;
};
// soft cost line items (shared across all pathways)
export type SoftCostBreakdown = {
  environmental: number;
  building_permit: number;
  plan_review: number;
  wastewater: number;
  wsfc: number;
  water_meter: number;
  temp_occupancy: number;
  park_dedication: number;
  escp: number;
  utilities: number;
  grubbing: number;
  stockpiling: number;
  grading: number;
  impact: number;
  construction_mgmt: number;
  zoning_application: number;
  special_district: number;
  total: number;
};
