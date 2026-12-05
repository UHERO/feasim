// Developer exit strategies (hold and dev flip) and the zero output.
// Part of the shared model (re-exported by ../calc-shared.ts).

import {
  exitCapRate,
  FINANCING,
  HOLD,
  holdEgi,
  sellingCosts,
} from "./constants";
import { calcPermanentLoan, equityFirstDraws, solveIRR } from "./pipeline";
import { type ParcelOutput } from "./types";

// ── Hold / flip exit strategies ─────────────────────────────────────────────
// Shared by every pathway without its own grant flows (bill6, standard,
// h201, tod — not bill7, which layers grant cash flows on top and isn't a
// clean enough fit to force into the same function).

// property tax for a year of the hold: year 1 is asked for standalone (to
// size the permanent loan) and again inside the annual loop below, so a rule
// must agree with itself both times — every rule here does, by construction
export type HoldTaxRule = (
  year: number,
  land_value: number,
  assessed_value: number,
  tax_rate: number,
) => number;

// full tax on land + improvements, every year: bill6, standard and h201's
// rule (h201 has no exemption, unlike Bill 7 or TOD)
export const fullHoldTax: HoldTaxRule = (
  _year,
  _land_value,
  assessed_value,
  tax_rate,
) => assessed_value * tax_rate;

// TOD and Bill 7 (at 80% AMI or below): improvements are exempt for the first
// HOLD.tax_exemption_years, so only the land is taxed
export const improvementExemptHoldTax: HoldTaxRule = (
  year,
  land_value,
  assessed_value,
  tax_rate,
) =>
  year <= HOLD.tax_exemption_years
    ? land_value * tax_rate
    : assessed_value * tax_rate;

// Bill 7's grants, for the strategies below: paid to the developer as cash
// (flows, by month), and counted as a capital subsidy that lowers the cost
// return on cost is measured on
export interface StrategyGrants {
  flows: number[];
  post_grant: number;
  pre_construction_subsidy: number;
}

/** total cost less grants, and the output fields that report them */
function subsidyFields(
  total_dev_cost: number,
  grants: StrategyGrants | undefined,
  round_totals: boolean,
) {
  if (!grants)
    return {
      capital_subsidy: 0,
      net_dev_cost: total_dev_cost,
      fields: {
        dev_post_grant: 0,
        dev_capital_subsidy: 0,
        dev_net_dev_cost: round_totals
          ? Math.round(total_dev_cost)
          : total_dev_cost,
      },
    };
  const capital_subsidy = grants.post_grant + grants.pre_construction_subsidy;
  const net_dev_cost = total_dev_cost - capital_subsidy;
  return {
    capital_subsidy,
    net_dev_cost,
    fields: {
      dev_post_grant: grants.post_grant,
      dev_capital_subsidy: Math.round(capital_subsidy),
      dev_net_dev_cost: Math.round(net_dev_cost),
    },
  };
}

const addFlows = (into: number[], flows: readonly number[] | undefined) =>
  flows?.forEach((g, m) => {
    into[m] += g;
  });

export function runDevFlipStrategy(args: {
  equity_amount: number;
  loan_balance: number;
  gdv: number;
  noi: number;
  dev_cost: number;
  total_financing_cost: number;
  total_months: number;
  permitting_months: number;
  monthly_predev_spend: number;
  land_cost_sqft: number;
  lot_sqft: number;
  // h201 and tod round the total-cost figures below; bill6 and standard
  // don't. A pre-existing inconsistency between the pathways, preserved
  // here (not "fixed") so each pathway's output is unchanged by this merge.
  round_totals?: boolean;
  grants?: StrategyGrants;
}): Partial<ParcelOutput> {
  const {
    equity_amount,
    loan_balance,
    gdv,
    noi,
    dev_cost,
    total_financing_cost,
    total_months,
    permitting_months,
    monthly_predev_spend,
    land_cost_sqft,
    lot_sqft,
    round_totals = false,
    grants,
  } = args;

  // disposition cost and conveyance tax at sale only
  const selling_costs = sellingCosts(gdv);
  const equity_out = gdv - selling_costs - loan_balance;

  // monthly cashflow: predev spread across permitting, construction equity at close, exit at end
  const land_cost = land_cost_sqft * lot_sqft;
  // the deal loan's base includes land, so equity_amount already carries
  // the developer's share of the land purchase
  const total_equity_invested = equity_amount;

  const cashflows = new Array<number>(total_months + 1).fill(0);
  // equity first: land, then predev, then the balance at loan closing
  equityFirstDraws(
    equity_amount,
    land_cost,
    monthly_predev_spend,
    permitting_months,
  ).forEach((d, m) => {
    cashflows[m] += d;
  });
  // grants arrive as paid; the sale at the end
  addFlows(cashflows, grants?.flows);
  cashflows[total_months] += equity_out;

  const total_dev_cost = dev_cost + land_cost + total_financing_cost;
  const subsidy = subsidyFields(total_dev_cost, grants, round_totals);
  // grants count as developer cash (each sum kept in the order Bill 7 had it,
  // so no result moves by a rounding bit)
  const cash_in = grants ? equity_out + subsidy.capital_subsidy : equity_out;
  const levered_irr = solveIRR(cashflows, true);
  const equity_multiple = cash_in / total_equity_invested;
  const roi = (cash_in - total_equity_invested) / total_equity_invested;
  const profit = grants
    ? gdv -
      selling_costs -
      total_dev_cost +
      grants.post_grant +
      grants.pre_construction_subsidy
    : gdv - selling_costs - total_dev_cost;
  // return on cost is measured on the capital the developer puts in
  const roc = noi / subsidy.net_dev_cost;

  return {
    dev_strategy: "dev_flip",
    dev_hold_years: 0,
    dev_land_cost: land_cost,
    dev_total_dev_cost: round_totals
      ? Math.round(total_dev_cost)
      : total_dev_cost,
    ...subsidy.fields,
    dev_levered_irr: Math.round(levered_irr * 10000) / 10000,
    dev_equity_multiple: Math.round(equity_multiple * 100) / 100,
    dev_profit: Math.round(profit),
    dev_roi: Math.round(roi * 10000) / 10000,
    dev_roc: Math.round(roc * 10000) / 10000,
    dev_gdv: round_totals ? Math.round(gdv) : gdv,
    dev_selling_costs: Math.round(selling_costs),
    dev_equity_out: Math.round(cash_in),
    dev_loan_payoff: Math.round(loan_balance),
    dev_perm_principal: null,
    dev_perm_rate: null,
    dev_annual_debt_svc: null,
    dev_dscr: null,
    dev_is_bankable: null,
    dev_cash_on_cash: null,
    dev_entry_cap: null,
    dev_exit_cap: null,
    dev_yr1_prop_tax: null,
    dev_equity_invested: total_equity_invested,
  };
}

export function runHoldStrategy(args: {
  equity_amount: number;
  loan_balance: number;
  gdv: number;
  noi: number;
  egi: number;
  operating_expenses: number;
  dev_cost: number;
  total_financing_cost: number;
  hard_cost: number;
  total_months: number;
  permitting_months: number;
  monthly_predev_spend: number;
  land_cost_sqft: number;
  lot_sqft: number;
  permanent_rate: number;
  hold_years: number;
  amort_years: number;
  min_dscr: number;
  cap_rate: number;
  gross_sales: number;
  // affordable rent income, which grows with ami in a hold (holdEgi)
  affordable_egi: number;
  // see runDevFlipStrategy
  round_totals?: boolean;
  // defaults to full tax every year (bill6, standard, h201); tod and bill7
  // pass improvementExemptHoldTax
  taxRule?: HoldTaxRule;
  grants?: StrategyGrants;
  // bill7 reports the permanent loan's figures even when there is no loan to
  // take out; the other pathways report them as null. Preserved, like
  // round_totals, so no pathway's output changes
  report_unlevered_perm?: boolean;
}): Partial<ParcelOutput> {
  const {
    equity_amount,
    loan_balance,
    gdv,
    noi,
    egi,
    operating_expenses,
    dev_cost,
    total_financing_cost,
    hard_cost,
    total_months,
    permitting_months,
    monthly_predev_spend,
    land_cost_sqft,
    lot_sqft,
    permanent_rate,
    hold_years,
    amort_years,
    min_dscr,
    cap_rate,
    gross_sales,
    affordable_egi,
    round_totals = false,
    taxRule = fullHoldTax,
    grants,
    report_unlevered_perm = false,
  } = args;

  const land_cost = land_cost_sqft * lot_sqft;
  const land_value = land_cost;
  const improvement_value = hard_cost;
  const tax_rate = FINANCING.rpt_residential;
  // the deal loan's base includes land, so equity_amount already carries
  // the developer's share of the land purchase
  const total_equity_invested = equity_amount;

  // Sale units sold at stabilization, pay down construction loan first
  // sale units are off (gross_sales is 0); if they return, charge each
  // unit's price
  const sale_selling_costs = sellingCosts(gross_sales);
  const net_sale_proceeds = gross_sales - sale_selling_costs;
  const perm_loan_balance = Math.max(0, loan_balance - net_sale_proceeds);
  const excess_sale_cash = Math.max(0, net_sale_proceeds - loan_balance);

  // Calculate before perm loan sizing
  const yr1_prop_tax = taxRule(
    1,
    land_value,
    land_value + improvement_value,
    tax_rate,
  );
  const yr1_noi_after_tax = egi - operating_expenses - yr1_prop_tax;

  // Permanent loan sized only on remaining rental balance
  const perm = calcPermanentLoan(
    perm_loan_balance,
    yr1_noi_after_tax,
    permanent_rate,
    hold_years,
    amort_years,
    min_dscr,
  );

  const no_perm = perm_loan_balance === 0 && !report_unlevered_perm;

  const entry_cap = cap_rate;
  const exit_cap = exitCapRate(entry_cap, hold_years);

  const hold_months = hold_years * 12;
  const total_with_hold = total_months + hold_months;
  const cf = new Array<number>(total_with_hold + 1).fill(0);

  // equity drawn as in the flip: land, predev, rest at closing
  equityFirstDraws(
    equity_amount,
    land_cost,
    monthly_predev_spend,
    permitting_months,
  ).forEach((d, m) => {
    cf[m] += d;
  });
  addFlows(cf, grants?.flows);
  // sale unit proceeds arrive at stabilization
  cf[total_months] += excess_sale_cash;

  let current_egi = egi,
    current_opex = operating_expenses;
  // assessed value is reassessed annually, not frozen at cost
  let assessed_value = land_value + improvement_value;
  let stored_selling_costs = 0;

  for (let yr = 1; yr <= hold_years; yr++) {
    if (yr > 1) {
      current_egi = holdEgi(egi, affordable_egi, yr - 1);
      // expenses run on their own inflation series, not as a fixed share of EGI
      current_opex *= 1 + HOLD.annual_opex_growth;
      assessed_value *= 1 + HOLD.annual_assessment_growth;
    }
    const prop_tax = taxRule(yr, land_value, assessed_value, tax_rate);
    const current_noi = current_egi - current_opex - prop_tax;
    const levered_cf = current_noi - perm.annual_debt_svc;

    const monthly_cf = levered_cf / 12;
    for (let mo = 1; mo <= 12; mo++) {
      cf[total_months + (yr - 1) * 12 + mo] = monthly_cf;
    }

    if (yr === hold_years) {
      // next year's noi, at next year's egi growth
      const forward_noi =
        current_noi *
        (holdEgi(egi, affordable_egi, yr) /
          holdEgi(egi, affordable_egi, yr - 1));
      const gross_sale = forward_noi / exit_cap;
      stored_selling_costs = sellingCosts(gross_sale);
      const net_reversion =
        gross_sale - stored_selling_costs - perm.remaining_bal;
      cf[total_with_hold] += net_reversion;
    }
  }

  const annual_irr = solveIRR(cf, true);
  const total_cash_in = cf.reduce((s, v) => s + Math.max(0, v), 0);
  const equity_multiple = total_cash_in / total_equity_invested;
  const roi = (total_cash_in - total_equity_invested) / total_equity_invested;
  const profit = total_cash_in - total_equity_invested;
  const yr1_levered_cf = yr1_noi_after_tax - perm.annual_debt_svc;
  const cash_on_cash = yr1_levered_cf / total_equity_invested;
  const total_dev_cost = dev_cost + land_cost + total_financing_cost;
  const subsidy = subsidyFields(total_dev_cost, grants, round_totals);
  const roc = noi / subsidy.net_dev_cost;

  return {
    dev_strategy: "hold",
    dev_hold_years: hold_years,
    dev_land_cost: land_cost,
    dev_total_dev_cost: round_totals
      ? Math.round(total_dev_cost)
      : total_dev_cost,
    ...subsidy.fields,
    dev_levered_irr: Math.round(annual_irr * 10000) / 10000,
    dev_equity_multiple: Math.round(equity_multiple * 100) / 100,
    dev_profit: Math.round(profit),
    dev_roi: Math.round(roi * 10000) / 10000,
    dev_roc: Math.round(roc * 10000) / 10000,
    dev_gdv: round_totals ? Math.round(gdv) : gdv,
    dev_selling_costs: Math.round(stored_selling_costs),
    dev_equity_out: Math.round(total_cash_in),
    dev_loan_payoff: perm.remaining_bal,
    dev_dscr: no_perm ? null : perm.dscr,
    dev_is_bankable: no_perm ? null : perm.is_bankable,
    dev_annual_debt_svc: no_perm ? null : perm.annual_debt_svc,
    dev_perm_principal: no_perm ? null : perm.perm_principal,
    dev_cash_on_cash: Math.round(cash_on_cash * 10000) / 10000,
    dev_entry_cap: Math.round(entry_cap * 10000) / 10000,
    dev_exit_cap: Math.round(exit_cap * 10000) / 10000,
    dev_yr1_prop_tax: Math.round(yr1_prop_tax),
    dev_perm_rate: no_perm ? null : permanent_rate,
    dev_equity_invested: total_equity_invested,
  };
}

// zero output helper
export function zeroOutput(
  tmk: string,
  zone_class: string,
  lot_sqft: number,
  height_limit = 0,
): ParcelOutput {
  return {
    tmk,
    zone_class,
    lot_sqft,
    height_limit,
    buildable_sqft: 0,
    net_residential_sqft: 0,
    net_commercial_sqft: 0,
    max_units: 0,
    parking_stalls: 0,
    podium_levels: 0,
    built_floors: 0,
    built_height: 0,
    parking_sqft: 0,
    parking_share: 0,
    affordable_units: 0,
    afd_rent_units: 0,
    mkt_rent_units: 0,
    afd_sale_units: 0,
    mkt_sale_units: 0,
    hard_cost: 0,
    soft_cost: 0,
    dev_cost: 0,
    total_financing_cost: 0,
    rlv_financing_cost: 0,
    pre_construction_subsidy: 0,
    equity_amount: 0,
    loan_balance_at_stab: 0,
    permitting_months: 0,
    const_months: 0,
    leaseup_months: 0,
    sales_months: 0,
    total_carry_months: 0,
    total_months: 0,
    project_years: 0,
    pri: 0,
    pgi: 0,
    residential_egi: 0,
    retail_pgi: 0,
    retail_egi: 0,
    egi: 0,
    gross_sales: 0,
    afd_sales: 0,
    mkt_sales: 0,
    residential_opex: 0,
    retail_opex: 0,
    operating_expenses: 0,
    property_tax: 0,
    noi: 0,
    cap_rate: 0,
    gdv: 0,
    dev_strategy: "dev_flip",
    dev_hold_years: 0,
    dev_post_grant: 0,
    dev_land_cost: 0,
    dev_total_dev_cost: 0,
    dev_capital_subsidy: 0,
    dev_net_dev_cost: 0,
    dev_levered_irr: 0,
    dev_equity_multiple: 0,
    dev_profit: 0,
    dev_roc: 0,
    dev_equity_invested: 0,
    dev_equity_out: 0,
    dev_gdv: 0,
    dev_selling_costs: 0,
    dev_loan_payoff: 0,
    dev_perm_principal: null,
    dev_perm_rate: null,
    dev_annual_debt_svc: null,
    dev_dscr: null,
    dev_equity_pct_realized: 0,
    dev_dscr_binds: false,
    dev_is_bankable: null,
    dev_cash_on_cash: null,
    dev_entry_cap: null,
    dev_exit_cap: null,
    dev_yr1_prop_tax: null,
    dev_investment_spread: 0,
    dev_target_roc: 0,
    dev_is_feasible: false,
    total_predev_cost: 0,
    construction_equity: 0,
    rlv_selling_costs: 0,
    rlv_grants_pv: 0,
    rlv_land_carry: 1,
    rlv_profit: 0,
    rlv_project_cost: 0,
    rlv: 0,
    rlv_sqft: 0,
    dev_roi: 0,
  };
}
