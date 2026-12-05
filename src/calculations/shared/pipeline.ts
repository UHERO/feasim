// The shared pro forma pipeline: income, IRR, soft costs, construction and permanent loans.
// Part of the shared model (re-exported by ../calc-shared.ts).

import {
  BICYCLE_PARKING,
  CONSTRUCTION_MGMT_RATE,
  DEFAULT_PROFIT_MARGIN,
  DEFAULT_TARGET_RETURN,
  FEES,
  FINANCING,
  PARKING,
  sellingCosts,
  TIMING,
} from "./constants";
import { type SoftCostBreakdown, type SoftCostInputs } from "./types";
import { calcWaterFees, WSFC_WAIVER_UNIT_CAP } from "./water-charges";
import {
  buildingPermitFee,
  gradingPermit,
  grubbingPermit,
  planReviewFee,
  stockpilingPermit,
  wastewaterFee,
} from "./zoning";

// parking: calculate annual parking income
export function calcParkingIncome(stalls: number): number {
  return stalls * PARKING.monthly_rent_per_stall * 12;
}

// bicycle parking: racks and lockers (their floor area is in the envelope)
export function calcBicycleParkingCost(
  short_term: number,
  long_term: number,
): number {
  return (
    short_term * BICYCLE_PARKING.short_term.cost_per_space +
    long_term * BICYCLE_PARKING.long_term.cost_per_space
  );
}

// solve for IRR given a cash flow (monthly or annual)
export function solveIRR(cashflows: number[], isMonthly: boolean): number {
  const hasPositive = cashflows.some((cf) => cf > 0);
  const hasNegative = cashflows.some((cf) => cf < 0);
  if (!hasPositive || !hasNegative) return NaN;

  // only the sign of npv matters for bisection. below 0% the discount factor
  // exceeds 1 and npv overflows on long holds (20^279 at -95%/month), so take
  // the future value there instead: same sign, every factor under 1
  const n = cashflows.length;
  const f = (r: number) => {
    let acc = 0;
    if (r < 0) {
      for (let t = 0; t < n; t++) acc = acc * (1 + r) + cashflows[t];
    } else {
      const d = 1 / (1 + r);
      for (let t = n - 1; t >= 0; t--) acc = acc * d + cashflows[t];
    }
    return acc;
  };

  let lo = -0.95;
  let hi = isMonthly ? 1.0 : 10.0;
  let fLo = f(lo);
  const fHi = f(hi);

  if (!Number.isFinite(fLo) || !Number.isFinite(fHi)) return NaN;
  if (fLo === 0) return annualize(lo, isMonthly);
  if (fHi === 0) return annualize(hi, isMonthly);
  if (fLo * fHi > 0) return NaN;

  for (let i = 0; i < 200 && (hi - lo) / 2 >= 1e-12; i++) {
    const mid = (lo + hi) / 2;
    const fMid = f(mid);
    if (!Number.isFinite(fMid)) return NaN;
    if (fMid === 0) return annualize(mid, isMonthly);
    if (fLo * fMid < 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return annualize((lo + hi) / 2, isMonthly);
}

// a monthly rate as an annual one
function annualize(r: number, isMonthly: boolean): number {
  return isMonthly ? Math.pow(1 + r, 12) - 1 : r;
}

// =========================================================
// SHARED PIPELINE FUNCTIONS
// =========================================================

// construction soft costs
export function calcSoftCosts(i: SoftCostInputs): SoftCostBreakdown {
  const market_units = Math.max(0, i.max_units - i.affordable_units);

  // units charged for the three waivable city fees.
  const chargeable_units =
    i.waivable_fee_basis === "none"
      ? 0
      : i.waivable_fee_basis === "market_units"
        ? market_units
        : i.max_units;

  // the same toggle sets the BWS water charges, with the waiver capped per project
  const water_chargeable_units =
    i.waivable_fee_basis === "none"
      ? 0
      : i.waivable_fee_basis === "market_units"
        ? i.max_units - Math.min(i.affordable_units, WSFC_WAIVER_UNIT_CAP)
        : i.max_units;
  const water = calcWaterFees({
    max_units: i.max_units,
    water_chargeable_units,
    living_stories: i.living_stories,
    fu_per_unit: i.fu_per_unit,
  });

  // permit and plan review scale with construction value per unit.
  const per_unit_cost = i.hard_cost / Math.max(i.max_units, 1);
  const permit_fee = buildingPermitFee(per_unit_cost);
  const plan_fee = planReviewFee(permit_fee);

  const cubic_yards = (i.lot_sqft * i.excavation_depth) / 27;

  // exempt = application fee only; in_lieu = application fee + FMV of park land
  const park_dedication =
    i.park === "none"
      ? 0
      : i.park === "exempt"
        ? FEES.park_dedication.exempt
        : FEES.park_dedication.in_lieu + i.park_area * i.land_cost_per_sqft;

  const b = {
    environmental: FEES.environment.ea + FEES.environment.eis,
    building_permit: chargeable_units * permit_fee,
    plan_review: chargeable_units * plan_fee,
    wastewater: wastewaterFee(i.max_units, chargeable_units),
    wsfc: water.wsfc,
    water_meter: water.water_meter,
    temp_occupancy: FEES.administrative.temp_occupancy_cert,
    park_dedication,
    escp: FEES.civil.escp,
    utilities:
      (FEES.civil.installation_trench + FEES.civil.service_connection) *
      i.max_units,
    grubbing: grubbingPermit(i.lot_sqft),
    stockpiling: stockpilingPermit(cubic_yards),
    grading: gradingPermit(cubic_yards),
    impact: i.impact_fee_per_unit * i.max_units,
    construction_mgmt: i.hard_cost * CONSTRUCTION_MGMT_RATE,
    zoning_application: i.zoning_application_fee ?? 0,
    special_district: i.special_district_fee ?? 0,
  };

  return { ...b, total: Object.values(b).reduce((s, v) => s + v, 0) };
}

// pre-development equity, monthly equity outflows during permitting
export function calcPredevEquity(
  construct_cost: number,
  permitting_months: number,
  equity_amount: number,
): {
  monthly_predev_spend: number;
  total_predev_cost: number;
  construction_equity: number;
} {
  const monthly_predev_spend = (construct_cost * FINANCING.cost_carried) / 12;
  const total_predev_cost = monthly_predev_spend * permitting_months;
  // equity left for closing once predev is funded; never negative, the loan
  // funds anything past the developer's equity (see equityFirstDraws)
  const construction_equity = Math.max(0, equity_amount - total_predev_cost);

  return {
    monthly_predev_spend,
    total_predev_cost,
    construction_equity,
  };
}

// equity-first draw schedule for a dev flip
export function equityFirstDraws(
  equity_amount: number,
  land_cost: number,
  monthly_predev_spend: number,
  permitting_months: number,
): number[] {
  const draws: number[] = new Array<number>(permitting_months + 1).fill(0);
  let remaining = Math.max(0, equity_amount);
  const take = (amount: number) => {
    const d = Math.min(amount, remaining);
    remaining -= d;
    return d;
  };
  draws[0] -= take(land_cost);
  for (let m = 0; m < permitting_months; m++) {
    draws[m] -= take(monthly_predev_spend);
  }
  // whatever is left is the construction equity at close
  draws[permitting_months] -= remaining;
  return draws;
}

// cumulative share of the construction loan drawn by progress point x (0-1)
export function drawCurve(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return 3 * t * t - 2 * t * t * t;
}

// construction interest on an S-curve draw schedule to distribute the cashflow realistically
export function calcConstructionInterest(
  loan_principal: number,
  const_months: number,
  annual_rate: number,
): { total_interest: number; final_principal: number } {
  // no construction period: the loan is drawn with no time to accrue
  if (const_months <= 0)
    return { total_interest: 0, final_principal: loan_principal };

  const monthly_rate = (1 + annual_rate) ** (1 / 12) - 1;
  let running_principal = 0;
  let total_interest = 0;
  let drawn_share = 0;

  for (let month = 1; month <= const_months; month++) {
    // draws are non-negative at any term & sum to the loan principal
    const share = drawCurve(month / const_months);
    const draw_amount = (share - drawn_share) * loan_principal;
    drawn_share = share;

    const interest = monthly_rate * (draw_amount + running_principal);
    total_interest += interest;
    running_principal += draw_amount + interest;
  }

  return { total_interest, final_principal: running_principal };
}

// lease-up & sales carry
export function calcLeaseupCarry(
  principal: number,
  rental_units: number,
  sale_units: number,
  annual_rate: number,
  leaseup_override?: number,
): {
  leaseup_months: number;
  sales_months: number;
  total_carry_months: number;
  carry_interest: number;
  final_principal: number;
} {
  let leaseup_months = 0;
  if (leaseup_override != null && leaseup_override > 0) {
    leaseup_months = leaseup_override; // ← user slider wins
  } else if (rental_units > 0) {
    // note: "else if" now
    const target_units = Math.ceil(rental_units * TIMING.target_occupancy);
    leaseup_months =
      Math.ceil(target_units / TIMING.absorption_units_per_month) +
      TIMING.stabilization;
  }

  const sales_months =
    sale_units > 0 ? Math.ceil(sale_units / TIMING.monthly_sale_cap) : 0;

  let total_carry_months = Math.max(leaseup_months, sales_months);
  if (total_carry_months === 0) {
    total_carry_months = TIMING.stabilization;
  }

  const monthly_rate = (1 + annual_rate) ** (1 / 12) - 1;
  let running_principal = principal;
  let carry_interest = 0;

  for (let month = 1; month <= total_carry_months; month++) {
    const interest = monthly_rate * running_principal;
    carry_interest += interest;
    running_principal += interest;
  }

  return {
    leaseup_months,
    sales_months,
    total_carry_months,
    carry_interest,
    final_principal: running_principal,
  };
}

// developer RLV, maximum supportable land price (static residual)
export function calcDevRLV(
  gdv: number,
  dev_cost: number,
  total_financing_cost: number,
  // grant cash by month (bill 7); empty for none
  grant_flows: number[],
  lot_sqft: number,
  total_months: number,
  land_rate: number = DEFAULT_TARGET_RETURN,
  profit_margin: number = DEFAULT_PROFIT_MARGIN,
): {
  selling_costs: number;
  grants_pv: number;
  profit: number;
  project_cost: number;
  land_carry: number;
  rlv: number;
  rlv_sqft: number;
} {
  // disposition cost and conveyance tax on the stabilized sale
  const selling_costs = sellingCosts(gdv);

  const project_cost = dev_cost + total_financing_cost;
  const profit = project_cost * profit_margin;

  const residual = gdv - selling_costs - project_cost - profit;

  // land carry: only the land is paid at t=0
  const land_carry = (1 + land_rate) ** (total_months / 12);
  // grants discounted from the month each is paid
  const grants_pv = grant_flows.reduce(
    (sum, g, m) => sum + g / (1 + land_rate) ** (m / 12),
    0,
  );
  const rlv = residual / land_carry + grants_pv;
  const rlv_sqft = rlv / lot_sqft;

  return {
    selling_costs: Math.round(selling_costs),
    grants_pv: Math.round(grants_pv),
    profit: Math.round(profit),
    project_cost: Math.round(project_cost),
    land_carry,
    rlv: Math.round(rlv),
    rlv_sqft: Math.round(rlv_sqft * 100) / 100,
  };
}

// stabilized-year property tax (NOI is an after-tax figure)
// programs with exemptions (Bill 7, TOD) pay tax on land only while the exemption runs
export function calcPropertyTax(
  land_value: number,
  improvement_value: number,
  exempt_improvements: boolean = false,
): number {
  const assessed = exempt_improvements
    ? land_value
    : land_value + improvement_value;
  return assessed * FINANCING.rpt_residential;
}

// split a whole building tax bill across the residential and retail NOI lines
export function allocatePropertyTax(
  prop_tax: number,
  residential_egi: number,
  retail_egi: number,
): { residential_tax: number; retail_tax: number } {
  const total = residential_egi + retail_egi;
  if (total <= 0) return { residential_tax: prop_tax, retail_tax: 0 };
  const retail_tax = (prop_tax * retail_egi) / total;
  return { residential_tax: prop_tax - retail_tax, retail_tax };
}

// permanent loan
// annual debt service per $1 borrowed at the permanent rate and amortization
export function calcAnnualLoanConstant(
  permanent_rate: number,
  amort_years: number,
): number {
  const monthly_r = permanent_rate / 12;
  const n_pmts = amort_years * 12;
  if (n_pmts <= 0) return 0;
  if (monthly_r <= 0) return 1 / amort_years;
  return (
    (12 * (monthly_r * Math.pow(1 + monthly_r, n_pmts))) /
    (Math.pow(1 + monthly_r, n_pmts) - 1)
  );
}

// DSCR-implied take-out: the largest permanent loan whose annual debt service
// stabilized NOI covers at min_dscr
export function calcDscrMaxLoan(
  noi: number,
  permanent_rate: number,
  amort_years: number,
  min_dscr: number,
): number {
  const annual_constant = calcAnnualLoanConstant(permanent_rate, amort_years);
  return noi > 0 && annual_constant > 0
    ? noi / (min_dscr * annual_constant)
    : 0;
}

// Construction-loan sizing:
// two loans, one for each framework the card reports
// loan A (RLV basis): sized on construction cost only
// loan B (deal basis): sized on construction cost plus land
// where the DSCR binds the two coincide; they differ only when LTC is binding
export function sizeConstructionLoan(
  amount_to_finance: number,
  equity_floor: number,
  ltc_stabilized_balance: number,
  take_out: number | null,
): {
  loan_principal: number;
  equity_amount: number;
  equity_pct_realized: number;
  dscr_binds: boolean;
} {
  const ltc_principal = amount_to_finance * (1 - equity_floor);
  const balance_per_dollar =
    ltc_principal > 0 ? ltc_stabilized_balance / ltc_principal : 0;
  const take_out_principal =
    take_out == null || balance_per_dollar <= 0
      ? Infinity
      : take_out / balance_per_dollar;
  const dscr_binds = take_out_principal < ltc_principal;
  const loan_principal = Math.max(
    0,
    Math.min(ltc_principal, take_out_principal),
  );
  const equity_amount = Math.max(0, amount_to_finance - loan_principal);
  return {
    loan_principal,
    equity_amount,
    equity_pct_realized:
      amount_to_finance > 0 ? equity_amount / amount_to_finance : equity_floor,
    dscr_binds,
  };
}

export function calcPermanentLoan(
  loan_balance: number,
  noi: number,
  permanent_rate: number,
  hold_years: number,
  amort_years: number,
  min_dscr: number,
): {
  perm_principal: number;
  monthly_pmt: number;
  annual_debt_svc: number;
  dscr: number;
  is_bankable: boolean;
  remaining_bal: number;
  equity_gap: number;
} {
  const monthly_r = permanent_rate / 12;
  const n_pmts = amort_years * 12;

  // annual debt service per $1 of loan
  const annual_constant = calcAnnualLoanConstant(permanent_rate, amort_years);

  // DSCR constrained max loan
  const dscr_max_loan = calcDscrMaxLoan(
    noi,
    permanent_rate,
    amort_years,
    min_dscr,
  );

  // actual permanent loan is the smaller of remins vs dscr constrained max loan
  const sized_loan = Math.max(0, Math.min(loan_balance, dscr_max_loan));

  // developer must fund with additional equity at refinance if short of $$
  const equity_gap = Math.max(0, loan_balance - sized_loan);

  const monthly_pmt = sized_loan * (annual_constant / 12);
  const annual_debt_svc = sized_loan * annual_constant;
  const dscr = annual_debt_svc > 0 ? noi / annual_debt_svc : Infinity;

  const pmts_made = hold_years * 12;
  const remaining_bal =
    sized_loan *
    ((Math.pow(1 + monthly_r, n_pmts) - Math.pow(1 + monthly_r, pmts_made)) /
      (Math.pow(1 + monthly_r, n_pmts) - 1));

  return {
    perm_principal: Math.round(sized_loan),
    monthly_pmt: Math.round(monthly_pmt),
    annual_debt_svc: Math.round(annual_debt_svc),
    dscr: Math.round(dscr * 1000) / 1000,
    // a DSCR-sized loan is set to exactly min_dscr, so the recomputed DSCR
    // is different by the 8~9th decimal place, so use a small tolerance
    is_bankable: dscr >= min_dscr - 1e-9,
    remaining_bal: Math.round(remaining_bal),
    equity_gap: Math.round(equity_gap),
  };
}
