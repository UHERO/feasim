// The pipeline every pathway runs on: envelope, units, hard and soft costs,
// financing, revenue, NOI and value, loan sizing, land value and the
// developer's returns. A pathway passes in only the rules where it differs
// (PathwayRules); everything else is the same code for all of them.

import {
  calcParkArea,
  EFFICIENCY,
  FINANCING,
  adminIncome,
  resolveCapRate,
  RETAIL_CAP_SPREAD,
  RETAIL_PREMIUM,
  VACANCY,
} from "./shared/constants";
import { article6Parking, legalParkingRatio } from "./shared/parking";
import { mixAffordablePrice, mixRentByAmi, mixUnitSize } from "./shared/units";
import { retailProgram } from "./shared/zoning";
import {
  floorPlates,
  podiumEnvelope,
  stepBackOf,
  zoneStepBack,
} from "./shared/massing";
import {
  allocatePropertyTax,
  calcBicycleParkingCost,
  calcConstructionInterest,
  calcDevRLV,
  calcDscrMaxLoan,
  calcLeaseupCarry,
  calcParkingIncome,
  calcPredevEquity,
  calcPropertyTax,
  calcSoftCosts,
  sizeConstructionLoan,
} from "./shared/pipeline";
import {
  improvementExemptHoldTax,
  runDevFlipStrategy,
  runHoldStrategy,
  zeroOutput,
} from "./shared/strategies";
import { lotAfterOpenSpace } from "./shared/zoning";
import {
  type ParcelOutput,
  type SliderInputs,
  type SoftCostInputs,
} from "./shared/types";
import { mixFixtureUnits } from "./shared/water-charges";
import { envelopeCoverage, excavationDepthByZone } from "./shared/zoning";
import type { FEASIM_DEFAULTS } from "../defaults";

/** a pathway's default assumptions (src/defaults.ts), every one set */
export type PathwayInputs = {
  readonly [
    K in Exclude<keyof typeof FEASIM_DEFAULTS, "cap_rate">
  ]: NonNullable<SliderInputs[K]>;
};

/** what a pathway's envelope rule is given */
export interface EnvelopeContext {
  sliders: SliderInputs;
  inputs: PathwayInputs;
  zone_class: string;
  lot_sqft: number;
  height_limit: number;
  unit_type: string;
  setback: number;
}

/** the building a pathway's rules allow */
export interface Envelope {
  env: ReturnType<typeof podiumEnvelope>;
  // whether there is ground-floor retail earning rent
  has_retail: boolean;
  floor_height: number;
  // no loading or bicycle requirement, so the output leaves them out
  omit_loading_bicycle?: boolean;
}

/** what a pathway's incentives are given */
export interface IncentiveContext {
  sliders: SliderInputs;
  unit_type: string;
  max_units: number;
  affordable_units: number;
  // hard cost before any incentive changes it
  hard_cost: number;
}

/** public money toward the project, and what it costs */
export interface Incentives {
  // paid evenly over construction
  pre_construction_subsidy: number;
  // paid when construction ends
  post_construction_grant: number;
  // added to the hard cost (not to its taxable value)
  added_hard_cost: number;
  // reported as they are
  output: Partial<ParcelOutput>;
}

/** where a pathway differs from the shared pipeline */
export interface PathwayRules {
  // the pathway's default assumptions and the lot it falls back to when a
  // direct call sets none (src/defaults.ts)
  inputs: PathwayInputs;
  lot: { lot_sqft: number; height_limit: number; zone_class?: string };
  /** a call that sets no zone: the zone to report and the excavation depth
   *  (ft); without it, lot.zone_class stands in */
  unzoned?: (height_limit: number) => {
    zone_class: string;
    excavation_depth: number;
  };
  /** floor plates, parking and units under the pathway's zoning */
  envelope: (c: EnvelopeContext) => Envelope;
  /** affordable rental units out of max_units; none unless set. Throws when
   *  the pathway's minimum is not met */
  affordableUnits?: (max_units: number, sliders: SliderInputs) => number;
  /** fees only this pathway pays */
  extraSoftCosts?: (
    lot_sqft: number,
    sliders: SliderInputs,
  ) => Pick<SoftCostInputs, "zoning_application_fee" | "special_district_fee">;
  /** fees the pathway waives, whatever the call sets */
  feeWaivers?: (
    sliders: SliderInputs,
  ) => Pick<SoftCostInputs, "park" | "impact_fee_per_unit">;
  /** grants and subsidies */
  incentives?: (c: IncentiveContext) => Incentives;
  /** improvements exempt from property tax (15 years): land-only tax */
  improvementsExempt?: (affordable_ami: string) => boolean;
  /** round the dollar totals in the output to whole dollars */
  roundTotals?: boolean;
  /** a hold with no permanent loan still reports its unlevered figures */
  reportUnleveredPerm?: boolean;
}

// =========================================================
// ENVELOPE RULE: zoning FAR and coverage, Article 6 parking
// =========================================================

/** The envelope for a pathway that follows the zoning code: FAR (plus any
 *  open-space bonus) and lot coverage from the rules given, the zone's height
 *  step-backs, and the Article 6 parking minimum unless the lever is set
 *  (§ 21-6.20). fixed_floor_height ignores the floor-height lever. */
export function zoningEnvelope(
  calcFar: (zone_class: string, lot_sqft: number) => number,
  calcCoverage: (zone_class: string, lot_sqft: number) => number,
  fixed_floor_height?: number,
): PathwayRules["envelope"] {
  return ({
    sliders,
    inputs,
    zone_class,
    lot_sqft,
    height_limit,
    unit_type,
    setback,
  }) => {
    const floor_height =
      fixed_floor_height ?? sliders.floor_height ?? inputs.floor_height;
    const open_space_bonus = sliders.open_space_bonus ?? 0;
    const far =
      sliders.max_far ?? calcFar(zone_class, lot_sqft) + open_space_bonus;
    // waikiki precincts must keep 35–50% of the lot open; that and the
    // coverage cap are both measured on the zoning lot, so the stricter one
    // governs
    const plates = floorPlates({
      floors: Math.floor(height_limit / floor_height),
      floor_height,
      height_limit,
      lot_sqft,
      coverage_plate:
        envelopeCoverage(zone_class, far, calcCoverage(zone_class, lot_sqft)) *
        lotAfterOpenSpace(lot_sqft, open_space_bonus, zone_class),
      setback,
      stepback: stepBackOf(sliders, zoneStepBack(zone_class)),
    });
    const parking_ratio =
      sliders.parking_ratio ??
      (sliders.parking_exempt ? 0 : legalParkingRatio(unit_type));
    const retail = retailProgram({ ...sliders, zone_class, lot_sqft });
    const env = podiumEnvelope({
      plates,
      far_cap: far * lot_sqft,
      retail_cap: retail.retail_cap,
      retail_share: retail.retail_share,
      retail_min: retail.retail_min,
      housing_above: retail.housing_above,
      unit_size: mixUnitSize(unit_type),
      parking_ratio,
      legal_ratio: sliders.parking_ratio == null,
      ...article6Parking(lot_sqft, sliders.parking_exempt),
    });
    return { env, has_retail: retail.has_retail, floor_height };
  };
}

// =========================================================
// SALE VALUE
// =========================================================

// unreachable today: no pathway has sale units, so gross_sales stays 0. Kept
// as-is, unmodified, since reconciling that is a product decision.
// Exported (not re-exported from the package) so noUnusedLocals allows it.
export function farPathwaySale(
  afd_sale_units: number,
  mkt_sale_units: number,
  const_months: number,
  permitting_months: number,
  total_carry_months: number,
  unit_type: string,
  affordable_ami_pct: number,
  market_ami_pct: number,
  permanent_rate: number,
) {
  const afd_sale_multiplier =
    FINANCING.ami_escalation ** ((const_months + total_carry_months) / 12);
  const mkt_sale_multiplier =
    FINANCING.ami_escalation **
    ((permitting_months + const_months + total_carry_months) / 12);

  const afd_price =
    mixAffordablePrice(unit_type, affordable_ami_pct, permanent_rate) *
    afd_sale_multiplier;
  const mkt_price =
    mixAffordablePrice(unit_type, market_ami_pct, permanent_rate) *
    mkt_sale_multiplier;

  const afd_sales = afd_sale_units * afd_price;
  const mkt_sales = mkt_sale_units * mkt_price;

  return { gross_sales: afd_sales + mkt_sales, afd_sales, mkt_sales };
}

// =========================================================
// MAIN ENTRY
// =========================================================

export function runPathway(
  sliders: SliderInputs,
  rules: PathwayRules,
): ParcelOutput {
  const { inputs } = rules;
  const lot_sqft = sliders.lot_sqft ?? rules.lot.lot_sqft;
  const height_limit = sliders.height_limit ?? rules.lot.height_limit;
  const unzoned =
    sliders.zone_class == null ? rules.unzoned?.(height_limit) : undefined;
  const zone_class =
    sliders.zone_class ?? unzoned?.zone_class ?? rules.lot.zone_class ?? "";
  const unit_type = sliders.unit_type ?? inputs.unit_type;
  const leaseup_override = sliders.leaseup_months;
  const equity = sliders.equity ?? inputs.equity;
  const land_cost = sliders.land_cost ?? inputs.land_cost;
  const permanent_rate = sliders.permanent_rate ?? inputs.permanent_rate;
  const hold_years = sliders.hold_years ?? inputs.hold_years;
  const amort_years = sliders.amort_years ?? inputs.amort_years;
  const min_dscr = sliders.min_dscr ?? inputs.min_dscr;
  // park dedication is only waived under Bill 7 (ROH 43-10.8); every other
  // pathway pays the in-lieu fee unless the caller says otherwise
  const park = sliders.park ?? inputs.park;
  const retail_rent = sliders.retail_rent ?? inputs.retail_rent;
  const affordable_ami = sliders.affordable_ami ?? inputs.affordable_ami;
  const market_ami = sliders.market_ami ?? inputs.market_ami;
  const construction_rate =
    sliders.construction_rate ?? inputs.construction_rate;
  const impact_fee_per_unit = sliders.impact_fee ?? inputs.impact_fee;
  const waivable_fee_basis =
    sliders.waivable_fee_basis ?? inputs.waivable_fee_basis;
  const permitting_months =
    sliders.permitting_months ?? inputs.permitting_months;
  const const_months = sliders.const_months || inputs.const_months;
  const opex_ratio = sliders.opex_ratio ?? inputs.opex_ratio;
  const hard_cost_per_sqft =
    sliders.hard_cost_per_sqft ?? inputs.hard_cost_per_sqft;
  const setback = sliders.setback ?? inputs.setback;

  // 1. ENVELOPE
  const { env, has_retail, floor_height, omit_loading_bicycle } =
    rules.envelope({
      sliders,
      inputs,
      zone_class,
      lot_sqft,
      height_limit,
      unit_type,
      setback,
    });
  const gross_residential_sqft = env.residential_sqft;
  const gross_commercial_sqft = env.retail_sqft;
  // floor area counted toward FAR; parking is excluded
  const buildable_sqft = gross_residential_sqft + gross_commercial_sqft;
  const net_residential_sqft = gross_residential_sqft * EFFICIENCY;
  const net_commercial_sqft = gross_commercial_sqft * EFFICIENCY;
  const max_units = env.units;

  if (max_units <= 0)
    return zeroOutput("hypothetical", zone_class, lot_sqft, height_limit);

  // 2. UNITS: 100% rental (for-sale discarded 8/26/26). Without a rule there
  // are no affordable units (Standard, Before Ord. 26-7, TOD); the old set-aside
  // was 5% rental: Math.ceil(max_units * 0.05)
  const afd_rent_units = rules.affordableUnits?.(max_units, sliders) ?? 0;
  const mkt_rent_units = Math.max(0, max_units - afd_rent_units);
  const afd_sale_units = 0;
  const mkt_sale_units = 0;
  const affordable_units = afd_rent_units;

  // 3. HARD COSTS
  const residential_rate = hard_cost_per_sqft;
  const retail_rate = residential_rate + RETAIL_PREMIUM;
  const building_cost =
    (gross_residential_sqft + env.lobby_sqft) * residential_rate +
    gross_commercial_sqft * retail_rate;
  const parking_cost =
    env.parking_cost +
    calcBicycleParkingCost(env.bicycle_short_term, env.bicycle_long_term);
  // construction cost inflation: costs are spent throughout the build, so
  // the average dollar lands at permitting + const/2
  const cost_inflation_multiplier =
    FINANCING.cost_inflation ** ((permitting_months + const_months / 2) / 12);
  // before incentives; the property tax is assessed on this
  const base_hard_cost =
    (building_cost + parking_cost) * cost_inflation_multiplier;
  const incentives = rules.incentives?.({
    sliders,
    unit_type,
    max_units,
    affordable_units,
    hard_cost: base_hard_cost,
  });
  const hard_cost = base_hard_cost + (incentives?.added_hard_cost ?? 0);

  // 4. SOFT COSTS
  // park land is charged on market units only; affordable units are exempt
  // (§ 22-7.3(j))
  const park_area = calcParkArea(max_units - affordable_units, buildable_sqft);
  const soft = calcSoftCosts({
    hard_cost,
    lot_sqft,
    max_units,
    affordable_units,
    excavation_depth:
      unzoned?.excavation_depth ?? excavationDepthByZone(zone_class),
    park,
    park_area,
    land_cost_per_sqft: land_cost,
    waivable_fee_basis,
    impact_fee_per_unit,
    ...rules.feeWaivers?.(sliders),
    ...rules.extraSoftCosts?.(lot_sqft, sliders),
    living_stories: env.living_stories,
    fu_per_unit: mixFixtureUnits(unit_type),
  });
  const soft_cost = soft.total;

  // 5. FINANCING
  const construct_cost = hard_cost + soft_cost;
  const dev_cost = hard_cost * FINANCING.contingency + soft_cost;
  // financing runs in two passes: the RLV leaves land out, the rest include it
  const financeAt = (land_in_base: number, loan_principal: number) => {
    const base = dev_cost + land_in_base;
    const loan_fee = loan_principal * FINANCING.loan_fee;
    // the loan fee is due at closing and paid in equity
    const equity_amount = Math.max(0, base + loan_fee - loan_principal);
    // pre-dev equity (no compounding, IRR handles time cost), drawn from the
    // equity left after the land purchase
    const predev = calcPredevEquity(
      construct_cost,
      permitting_months,
      equity_amount - land_in_base,
    );
    const const_int = calcConstructionInterest(
      loan_principal,
      const_months,
      construction_rate,
    );
    const leaseup = calcLeaseupCarry(
      const_int.final_principal,
      max_units,
      0,
      construction_rate,
      leaseup_override,
    );
    // real debt costs only (no predev carry)
    const total_financing_cost =
      loan_fee + const_int.total_interest + leaseup.carry_interest;
    return { equity_amount, predev, leaseup, total_financing_cost };
  };
  const land_cost_total = land_cost * lot_sqft;
  const ltc_pass = financeAt(0, dev_cost * (1 - equity));
  const total_carry_months = ltc_pass.leaseup.total_carry_months;
  const total_months = permitting_months + const_months + total_carry_months;
  const project_years = total_months / 12;

  // grant cash by month: pre-construction evenly over construction
  // (ROH 32-5.2(8)), post-construction when construction ends (32-4.2(c))
  const grants = incentives && {
    flows: new Array<number>(total_months + 1).fill(0),
    post_grant: incentives.post_construction_grant,
    pre_construction_subsidy: incentives.pre_construction_subsidy,
  };
  if (grants) {
    const construction_end = permitting_months + const_months;
    for (let m = permitting_months + 1; m <= construction_end; m++)
      grants.flows[m] += grants.pre_construction_subsidy / const_months;
    grants.flows[construction_end] += grants.post_grant;
  }

  // 6. REVENUE
  // affordable rent caps reset with each year's hud limits (roh 32-1.1 uses
  // the current ami), so they escalate over permitting like market rents
  const rent_multiplier = FINANCING.ami_escalation ** (total_months / 12);
  const affordable_rent =
    mixRentByAmi(affordable_ami, unit_type) * rent_multiplier;
  const market_rent = mixRentByAmi(market_ami, unit_type) * rent_multiplier;
  const pri =
    affordable_rent * afd_rent_units * 12 + market_rent * mkt_rent_units * 12;
  const pgi = pri + calcParkingIncome(env.stalls) + adminIncome(max_units);
  const residential_egi = pgi - pgi * VACANCY.rental;
  const retail_pgi = has_retail
    ? net_commercial_sqft * retail_rent * 12 * rent_multiplier
    : 0;
  const retail_egi = retail_pgi - retail_pgi * VACANCY.default;
  const egi = residential_egi + retail_egi;
  // affordable rent income, which grows with ami in a hold
  const affordable_egi =
    pgi > 0
      ? residential_egi * ((affordable_rent * afd_rent_units * 12) / pgi)
      : 0;
  // for-sale units are discarded (8/26/26)
  const gross_sales = 0;

  // 7. OPEX, NOI AND GDV (gross; the conveyance tax is taken at sale)
  const residential_opex = residential_egi * opex_ratio;
  const retail_opex = retail_egi * opex_ratio;
  const operating_expenses = residential_opex + retail_opex;
  // NOI is after property tax (the buyer pays it, so value reflects it)
  const exempt = rules.improvementsExempt?.(affordable_ami) ?? false;
  const property_tax = calcPropertyTax(land_cost_total, base_hard_cost, exempt);
  const tax = allocatePropertyTax(property_tax, residential_egi, retail_egi);
  const residential_noi =
    residential_egi - residential_opex - tax.residential_tax;
  const retail_noi = retail_egi - retail_opex - tax.retail_tax;
  const noi = residential_noi + retail_noi;
  const cap_rate = resolveCapRate(sliders.cap_rate);
  const retail_gdv =
    retail_egi > 0 ? retail_noi / (cap_rate + RETAIL_CAP_SPREAD) : 0;
  const gdv = residential_noi / cap_rate + retail_gdv + gross_sales;

  // 8. LOAN SIZING
  // size the construction loan to the DSCR take-out; a hold has one, a flip
  // doesn't
  const take_out =
    hold_years > 0
      ? calcDscrMaxLoan(noi, permanent_rate, amort_years, min_dscr)
      : null;
  // two loans, one for each framework the card reports
  // loan A (RLV basis): sized on construction cost only
  // loan B (deal basis): sized on construction cost plus land
  // where the DSCR binds the two coincide; they differ only when LTC binds
  const rlv_sizing = sizeConstructionLoan(
    dev_cost,
    equity,
    ltc_pass.leaseup.final_principal,
    take_out,
  );
  const rlv_financing_cost = (
    rlv_sizing.dscr_binds ? financeAt(0, rlv_sizing.loan_principal) : ltc_pass
  ).total_financing_cost;

  const deal_base = dev_cost + land_cost_total;
  const deal_ltc = financeAt(land_cost_total, deal_base * (1 - equity));
  const sizing = sizeConstructionLoan(
    deal_base,
    equity,
    deal_ltc.leaseup.final_principal,
    take_out,
  );
  const { equity_amount, predev, leaseup, total_financing_cost } =
    sizing.dscr_binds
      ? financeAt(land_cost_total, sizing.loan_principal)
      : deal_ltc;

  // 9. DEVELOPER RLV
  const rlv = calcDevRLV(
    gdv,
    dev_cost,
    rlv_financing_cost,
    grants?.flows ?? [],
    lot_sqft,
    total_months,
    sliders.target_return ?? inputs.target_return,
    sliders.profit_margin ?? inputs.profit_margin,
  );

  // 10. DEVELOPER FEASIBILITY: hold or flip (shared/strategies.ts)
  const round_totals = rules.roundTotals ?? false;
  const shared = {
    equity_amount,
    loan_balance: leaseup.final_principal,
    gdv,
    noi,
    dev_cost,
    total_financing_cost,
    total_months,
    permitting_months,
    monthly_predev_spend: predev.monthly_predev_spend,
    land_cost_sqft: land_cost,
    lot_sqft,
    round_totals,
    grants,
  };
  const dev: Partial<ParcelOutput> =
    hold_years === 0
      ? runDevFlipStrategy(shared)
      : runHoldStrategy({
          ...shared,
          egi,
          operating_expenses,
          hard_cost: base_hard_cost,
          permanent_rate,
          hold_years,
          amort_years,
          min_dscr,
          cap_rate,
          gross_sales,
          affordable_egi,
          taxRule: exempt ? improvementExemptHoldTax : undefined,
          report_unlevered_perm: rules.reportUnleveredPerm,
        });

  const roc = dev.dev_roc ?? 0;
  const target_spread = sliders.target_spread ?? inputs.target_spread;
  const target_roc = cap_rate + target_spread;
  const $ = round_totals ? Math.round : (x: number) => x;

  return {
    tmk: "hypothetical",
    zone_class,
    lot_sqft,
    height_limit,
    buildable_sqft,
    net_residential_sqft,
    net_commercial_sqft,
    max_units,
    parking_stalls: env.stalls,
    ...(!omit_loading_bicycle && {
      loading_spaces: env.loading_spaces,
      bicycle_spaces: env.bicycle_short_term + env.bicycle_long_term,
      bicycle_short_term: env.bicycle_short_term,
      bicycle_long_term: env.bicycle_long_term,
    }),
    surface_stalls: env.surface_stalls,
    ground_floor_stalls: env.ground_floor_stalls,
    podium_stalls: env.podium_stalls,
    podium_levels: env.podium_levels,
    built_floors: env.built_floors,
    built_height: env.built_floors * floor_height,
    parking_sqft: env.parking_sqft,
    parking_share: env.parking_share,
    affordable_units,
    afd_rent_units,
    mkt_rent_units,
    afd_sale_units,
    mkt_sale_units,
    hard_cost: $(hard_cost),
    soft_cost: $(soft_cost),
    soft_cost_breakdown: soft,
    dev_cost: $(dev_cost),
    total_financing_cost: $(total_financing_cost),
    rlv_financing_cost: $(rlv_financing_cost),
    pre_construction_subsidy: incentives?.pre_construction_subsidy ?? 0,
    ...incentives?.output,
    equity_amount: $(equity_amount),
    dev_equity_pct_realized: sizing.equity_pct_realized,
    dev_dscr_binds: sizing.dscr_binds,
    loan_balance_at_stab: $(leaseup.final_principal),
    total_predev_cost: predev.total_predev_cost,
    construction_equity: predev.construction_equity,
    permitting_months,
    const_months,
    leaseup_months: leaseup.leaseup_months,
    sales_months: leaseup.sales_months,
    total_carry_months: leaseup.total_carry_months,
    total_months,
    project_years,
    pri: $(pri),
    pgi: $(pgi),
    residential_egi: $(residential_egi),
    retail_pgi: $(retail_pgi),
    retail_egi: $(retail_egi),
    egi: $(egi),
    gross_sales,
    afd_sales: 0,
    mkt_sales: 0,
    residential_opex: $(residential_opex),
    retail_opex: $(retail_opex),
    operating_expenses: $(operating_expenses),
    property_tax: $(property_tax),
    noi: $(noi),
    cap_rate,
    gdv: $(gdv),
    rlv_selling_costs: rlv.selling_costs,
    rlv_grants_pv: rlv.grants_pv,
    rlv_land_carry: rlv.land_carry,
    rlv_profit: rlv.profit,
    rlv_project_cost: rlv.project_cost,
    rlv: rlv.rlv,
    rlv_sqft: rlv.rlv_sqft,
    dev_investment_spread: Math.round((roc - cap_rate) * 10000) / 10000,
    dev_target_roc: Math.round(target_roc * 10000) / 10000,
    dev_is_feasible: roc >= target_roc,
    ...dev,
  } as ParcelOutput;
}
