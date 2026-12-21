// What each result field means (ParcelOutput), for apps and APIs to show,
// select from and document. OUTPUT_FIELDS' type is tied to ParcelOutput, so a
// field added, removed or retyped without updating its spec fails the
// typecheck.

import type { ParcelOutput } from "./calculations/shared/types";
import { BUSINESS_HOUSING_OPTIONS } from "./calculations/shared/zoning";

/** The units result fields are in. */
export const OUTPUT_UNITS = {
  $: "dollars",
  "$/yr": "dollars a year (the first stabilized year)",
  "$/sq ft": "dollars per sq ft of lot",
  "sq ft": "square feet",
  ft: "feet",
  count: "a whole number: units, stalls, spaces, storeys",
  months: "months",
  years: "years",
  rate: "an annual rate, as a fraction (0.058 = 5.8%)",
  fraction: "a share or a total return, as a fraction (0.25 = 25%)",
  ratio: "a ratio or a multiple (2.1 = 2.1x)",
  FAR: "floor area ratio",
  text: "text",
  flag: "true or false",
  breakdown: "an object of dollar amounts",
} as const;
export type OutputUnit = keyof typeof OUTPUT_UNITS;

type OutputKind<T> = [T] extends [number]
  ? "number"
  : [T] extends [boolean]
    ? "boolean"
    : [T] extends [string]
      ? "string"
      : "object";
type IsOptional<T, K extends keyof T> =
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  {} extends Pick<T, K> ? true : false;

/** A result field's spec: its kind and unit, whether it can be absent
 *  (`optional`) or null (`nullable`), and what it means. */
export type OutputFieldSpec<T, K extends keyof T> = {
  type: OutputKind<Exclude<T[K], null | undefined>>;
  unit: OutputUnit;
  description: string;
  /** the values a text field takes */
  enum?: readonly string[];
} & (IsOptional<T, K> extends true
  ? { optional: true }
  : { optional?: never }) &
  (null extends T[K] ? { nullable: true } : { nullable?: never });

export type OutputFieldSpecs = {
  [K in keyof ParcelOutput]-?: OutputFieldSpec<ParcelOutput, K>;
};

const $ = { type: "number", unit: "$" } as const;
const $YR = { type: "number", unit: "$/yr" } as const;
const SQFT = { type: "number", unit: "sq ft" } as const;
const COUNT = { type: "number", unit: "count" } as const;
const MONTHS = { type: "number", unit: "months" } as const;
const RATE = { type: "number", unit: "rate" } as const;
const FRACTION = { type: "number", unit: "fraction" } as const;
const RATIO = { type: "number", unit: "ratio" } as const;
const FLAG = { type: "boolean", unit: "flag" } as const;

/** Every result field (ParcelOutput): its kind, unit and meaning. Dollar
 *  totals are nominal, escalated to when they are paid or earned. Where
 *  nothing is built, every number is 0. */
export const OUTPUT_FIELDS: OutputFieldSpecs = {
  // ── the lot ──────────────────────────────────────────────────────────
  tmk: {
    type: "string",
    unit: "text",
    description:
      'The parcel\'s ID, as calcParcel was given it; "hypothetical" from calcSingle.',
  },
  zone_class: {
    type: "string",
    unit: "text",
    description:
      'Zoning district. Bill 7 without one reports "low_rise" or "mid_rise".',
  },
  lot_sqft: { ...SQFT, description: "Lot area." },
  height_limit: {
    type: "number",
    unit: "ft",
    description: "Height limit the building envelope was built to.",
  },
  open_space_bonus: {
    type: "number",
    unit: "FAR",
    optional: true,
    description:
      "Open-space FAR bonus taken (§ 21-3.120-2); 0 when the project does better without it.",
  },
  business_housing: {
    type: "string",
    unit: "text",
    enum: BUSINESS_HOUSING_OPTIONS,
    optional: true,
    description:
      'B-1 and B-2: the § 21-5.50-1(c) option the project takes, "above" or "min_floor_area".',
  },

  // ── the building ─────────────────────────────────────────────────────
  buildable_sqft: {
    ...SQFT,
    description: "Floor area built that counts toward FAR (parking excluded).",
  },
  net_residential_sqft: {
    ...SQFT,
    description:
      "Rentable residential floor area, after the efficiency factor.",
  },
  net_commercial_sqft: {
    ...SQFT,
    description:
      "Rentable ground-floor retail area, after the efficiency factor.",
  },
  max_units: { ...COUNT, description: "Units built." },
  parking_stalls: { ...COUNT, description: "Car parking stalls built." },
  loading_spaces: {
    ...COUNT,
    optional: true,
    description:
      "Loading spaces (§ 21-6.110), in the parking area. Absent under Bill 7.",
  },
  bicycle_spaces: {
    ...COUNT,
    optional: true,
    description:
      "Bicycle parking spaces (§ 21-6.40), short- and long-term. Absent under Bill 7.",
  },
  bicycle_short_term: {
    ...COUNT,
    optional: true,
    description: "Short-term bicycle parking spaces. Absent under Bill 7.",
  },
  bicycle_long_term: {
    ...COUNT,
    optional: true,
    description: "Long-term bicycle parking spaces. Absent under Bill 7.",
  },
  surface_stalls: {
    ...COUNT,
    optional: true,
    description: "Stalls in a surface lot.",
  },
  ground_floor_stalls: {
    ...COUNT,
    optional: true,
    description: "Stalls on the building's ground floor.",
  },
  podium_stalls: {
    ...COUNT,
    optional: true,
    description: "Stalls on podium floors above the ground floor.",
  },
  podium_levels: {
    ...COUNT,
    description: "Parking levels above the ground floor.",
  },
  built_floors: {
    ...COUNT,
    description:
      "Storeys built, parking included; can be fewer than the height allows when FAR or the unit count stops the building first.",
  },
  built_height: {
    type: "number",
    unit: "ft",
    description: "Height of the storeys built.",
  },
  parking_sqft: { ...SQFT, description: "Floor area given to parking." },
  parking_share: {
    ...FRACTION,
    description: "Share of the building's gross floor area used for parking.",
  },

  // ── units ────────────────────────────────────────────────────────────
  affordable_units: {
    ...COUNT,
    description:
      "Affordable units (Bill 7 and 201H; the other pathways build none).",
  },
  afd_rent_units: { ...COUNT, description: "Affordable rental units." },
  mkt_rent_units: { ...COUNT, description: "Market rental units." },
  afd_sale_units: {
    ...COUNT,
    description:
      "Affordable for-sale units; always 0 (every pathway is 100% rental).",
  },
  mkt_sale_units: {
    ...COUNT,
    description:
      "Market for-sale units; always 0 (every pathway is 100% rental).",
  },

  // ── costs ────────────────────────────────────────────────────────────
  hard_cost: {
    ...$,
    description:
      "Construction cost, inflated to mid-construction; includes Bill 7's prevailing wage cost.",
  },
  soft_cost: {
    ...$,
    description:
      "Fees, permits, water charges, site work and construction management.",
  },
  soft_cost_breakdown: {
    type: "object",
    unit: "breakdown",
    optional: true,
    description:
      "soft_cost by line item, with their total. Absent when nothing is built.",
  },
  dev_cost: {
    ...$,
    description:
      "Development cost before land and financing: hard cost with contingency, plus soft cost.",
  },
  total_financing_cost: {
    ...$,
    description:
      "Loan fee and construction and lease-up interest on the deal loan, sized with land in its base.",
  },
  rlv_financing_cost: {
    ...$,
    description:
      "Financing cost of the construction-only loan the residual land value is computed on.",
  },
  pre_construction_subsidy: {
    ...$,
    description:
      "Bill 7 pre-construction subsidy, after its labor cap; 0 otherwise.",
  },
  pw_premium_cost: {
    ...$,
    optional: true,
    description:
      "Bill 7: prevailing wage premium on on-site labor, included in hard_cost (pre-construction only).",
  },
  subsidy_labor_cap: {
    ...$,
    optional: true,
    description:
      "Bill 7 pre-construction: the most the subsidy can pay, on-site labor at prevailing wages.",
  },
  subsidy_cap_binds: {
    ...FLAG,
    optional: true,
    description: "Bill 7: whether the labor cap cut the subsidy.",
  },

  // ── financing ────────────────────────────────────────────────────────
  equity_amount: {
    ...$,
    description: "Developer equity in the deal, land included.",
  },
  loan_balance_at_stab: {
    ...$,
    description: "Construction loan balance at stabilization.",
  },
  total_predev_cost: {
    ...$,
    description:
      "Predevelopment spending over the permitting period, paid in equity.",
  },
  construction_equity: {
    ...$,
    description: "Equity left for loan closing once predevelopment is paid.",
  },
  dev_equity_pct_realized: {
    ...FRACTION,
    description:
      "Equity as a share of the deal once the loan is sized to the DSCR (the equity input is a floor).",
  },
  dev_dscr_binds: {
    ...FLAG,
    description:
      "Whether the debt service coverage test, not loan-to-cost, sized the loan.",
  },

  // ── timing ───────────────────────────────────────────────────────────
  permitting_months: { ...MONTHS, description: "Permitting period." },
  const_months: { ...MONTHS, description: "Construction period." },
  leaseup_months: { ...MONTHS, description: "Lease-up period." },
  sales_months: {
    ...MONTHS,
    description: "Sell-out period; 0, as no pathway builds for sale.",
  },
  total_carry_months: {
    ...MONTHS,
    description: "Months from completion to stabilization.",
  },
  total_months: {
    ...MONTHS,
    description: "Months from land purchase to stabilization.",
  },
  project_years: {
    type: "number",
    unit: "years",
    description: "total_months in years.",
  },

  // ── income and value ─────────────────────────────────────────────────
  pri: { ...$YR, description: "Potential rental income from the units." },
  pgi: {
    ...$YR,
    description: "Potential gross income: rent plus parking and other income.",
  },
  residential_egi: {
    ...$YR,
    description: "Residential effective gross income, after vacancy.",
  },
  retail_pgi: { ...$YR, description: "Retail potential gross income." },
  retail_egi: { ...$YR, description: "Retail income after vacancy." },
  egi: {
    ...$YR,
    description: "Effective gross income, residential and retail.",
  },
  gross_sales: {
    ...$,
    description: "Unit sale revenue; 0, as no pathway builds for sale.",
  },
  afd_sales: { ...$, description: "Affordable unit sale revenue; 0." },
  mkt_sales: { ...$, description: "Market unit sale revenue; 0." },
  residential_opex: { ...$YR, description: "Residential operating expenses." },
  retail_opex: { ...$YR, description: "Retail operating expenses." },
  operating_expenses: {
    ...$YR,
    description: "Operating expenses, before property tax.",
  },
  property_tax: { ...$YR, description: "Real property tax." },
  noi: { ...$YR, description: "Net operating income, after property tax." },
  cap_rate: { ...RATE, description: "Cap rate the building is valued at." },
  gdv: {
    ...$,
    description:
      "Gross development value: stabilized NOI capitalized, retail at a higher cap rate.",
  },

  // ── developer returns ────────────────────────────────────────────────
  dev_strategy: {
    type: "string",
    unit: "text",
    enum: ["dev_flip", "hold"],
    description:
      '"dev_flip" (sell at stabilization; hold_years 0) or "hold" (refinance, hold, then sell).',
  },
  dev_hold_years: {
    type: "number",
    unit: "years",
    description: "Hold period; 0 for a dev flip.",
  },
  dev_post_grant: {
    ...$,
    description: "Bill 7 post-construction grant; 0 otherwise.",
  },
  dev_land_cost: { ...$, description: "Land price for the lot." },
  dev_total_dev_cost: {
    ...$,
    description: "Total development cost: dev_cost plus land and financing.",
  },
  dev_capital_subsidy: {
    ...$,
    description:
      "Grants that fund the build, netted out of the return-on-cost basis.",
  },
  dev_net_dev_cost: {
    ...$,
    description:
      "Total development cost less the capital subsidy: the return-on-cost basis.",
  },
  dev_levered_irr: {
    ...RATE,
    description: "Levered IRR on the developer's equity.",
  },
  dev_equity_multiple: {
    ...RATIO,
    description: "Cash returned to equity over equity invested.",
  },
  dev_profit: { ...$, description: "Developer profit." },
  dev_roc: {
    ...RATE,
    description:
      "Return on cost: stabilized NOI over dev_net_dev_cost, at face value.",
  },
  dev_roi: {
    ...FRACTION,
    description:
      "Return on equity over the whole project: profit over equity invested.",
  },
  dev_equity_invested: { ...$, description: "Equity the developer puts in." },
  dev_equity_out: {
    ...$,
    description: "Cash returned to equity, grants included.",
  },
  dev_gdv: {
    ...$,
    description: "Gross development value the strategy sells at.",
  },
  dev_selling_costs: {
    ...$,
    description: "Disposition costs and conveyance tax at the sale.",
  },
  dev_loan_payoff: {
    ...$,
    description: "Loan balance repaid at the sale.",
  },
  dev_perm_principal: {
    ...$,
    nullable: true,
    description:
      "Permanent loan amount; null for a dev flip or without a permanent loan.",
  },
  dev_perm_rate: {
    ...RATE,
    nullable: true,
    description:
      "Permanent loan rate; null for a dev flip or without a permanent loan.",
  },
  dev_annual_debt_svc: {
    ...$YR,
    nullable: true,
    description:
      "Permanent loan debt service; null for a dev flip or without a permanent loan.",
  },
  dev_dscr: {
    ...RATIO,
    nullable: true,
    description:
      "Debt service coverage ratio; null for a dev flip or without a permanent loan.",
  },
  dev_is_bankable: {
    ...FLAG,
    nullable: true,
    description:
      "Whether the permanent loan meets the minimum DSCR; null for a dev flip or without a permanent loan.",
  },
  dev_cash_on_cash: {
    ...RATE,
    nullable: true,
    description:
      "First-year levered cash flow over equity invested; null for a dev flip.",
  },
  dev_entry_cap: {
    ...RATE,
    nullable: true,
    description: "Cap rate at stabilization; null for a dev flip.",
  },
  dev_exit_cap: {
    ...RATE,
    nullable: true,
    description: "Cap rate at the sale after the hold; null for a dev flip.",
  },
  dev_yr1_prop_tax: {
    ...$YR,
    nullable: true,
    description: "First-year property tax in the hold; null for a dev flip.",
  },
  dev_investment_spread: {
    ...RATE,
    description: "Return on cost less the cap rate.",
  },
  dev_target_roc: {
    ...RATE,
    description: "The return-on-cost target: the cap rate plus target_spread.",
  },
  dev_is_feasible: {
    ...FLAG,
    description: "Whether return on cost meets dev_target_roc.",
  },

  // ── residual land value ──────────────────────────────────────────────
  rlv_selling_costs: {
    ...$,
    description: "Disposition costs and conveyance tax on the stabilized sale.",
  },
  rlv_grants_pv: {
    ...$,
    description: "Grants discounted to the land purchase at the target return.",
  },
  rlv_land_carry: {
    ...RATIO,
    description:
      "(1 + target_return) ^ years to stabilization: the land's discount factor.",
  },
  rlv_profit: {
    ...$,
    description:
      "Developer profit the residual allows for: profit_margin of the project cost.",
  },
  rlv_project_cost: {
    ...$,
    description: "Project cost before land: dev_cost plus rlv_financing_cost.",
  },
  rlv: {
    ...$,
    description:
      "Residual land value: the most a developer could pay for the land and still hit the target return. (gdv - rlv_selling_costs - rlv_project_cost - rlv_profit) / rlv_land_carry + rlv_grants_pv.",
  },
  rlv_sqft: {
    type: "number",
    unit: "$/sq ft",
    description: "Residual land value per sq ft of lot.",
  },
};

/** Every result field's name, in OUTPUT_FIELDS order. */
export const OUTPUT_FIELD_NAMES = Object.keys(
  OUTPUT_FIELDS,
) as (keyof ParcelOutput)[];
