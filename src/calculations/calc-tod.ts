// TOD (Transit-Oriented Development) calculator:
//
// Key TOD rules:
//   - FAR and height from the regime's tier (todEnvelope in parcels.ts); Base
//     uses the underlying zone
//   - the underlying zone's lot coverage
//   - no affordable units: Ch. 29 applies only to for-sale projects
//   - no car parking minimum near rail (§ 21-6.20(a)): stalls come from the
//     parking lever; loading and bicycle parking still apply
//   - soft costs add the TOD application fee and special district fee
//   - permit and plan-review fees on market units only by default
//   - 15-year improvement-tax exemption
//   - 18 months of permitting unless set

import {
  allocatePropertyTax,
  bicycleRequired,
  calcBicycleParkingCost,
  calcConstructionInterest,
  calcDevRLV,
  calcDscrMaxLoan,
  calcLeaseupCarry,
  calcParkArea,
  calcParkingIncome,
  calcPredevEquity,
  calcPropertyTax,
  calcSoftCosts,
  calcFarTod,
  DEFAULT_PROFIT_MARGIN,
  DEFAULT_TARGET_RETURN,
  DEFAULT_TARGET_SPREAD,
  EFFICIENCY,
  envelopeCoverage,
  excavationDepthByZone,
  FEES,
  FINANCING,
  floorPlates,
  frontStripSqft,
  HOLD,
  INCOME,
  LOADING,
  lotCoverage,
  type HoldTaxRule,
  mixFixtureUnits,
  mixRentByAmi,
  mixUnitSize,
  PARKING,
  PARKING_MINIMUM,
  podiumEnvelope,
  retailProgram,
  resolveCapRate,
  DEFAULT_CONST_MONTHS,
  DEFAULT_PERMITTING_MONTHS,
  RETAIL_CAP_SPREAD,
  RETAIL_PREMIUM,
  runDevFlipStrategy,
  runHoldStrategy,
  sizeConstructionLoan,
  stepBackOf,
  todHeightLimit,
  todUseZone,
  specialDistrictTotal,
  VACANCY,
  zeroOutput,
  zoneStepBack,
  type ParcelOutput,
  type SliderInputs,
  openSpaceRatio,
} from "./calc-shared";
import { TOD_DEFAULTS } from "../defaults";

// =========================================================
// DEFAULTS
// =========================================================
export const TOD_DEFAULT_HEIGHT_LIMIT = 60;
export const TOD_DEFAULT_FLOOR_HEIGHT = TOD_DEFAULTS.floor_height;
export const TOD_DEFAULT_ZONE_CLASS = "AMX-1";
export const TOD_DEFAULT_EQUITY = TOD_DEFAULTS.equity;
export const TOD_DEFAULT_LAND_COST = TOD_DEFAULTS.land_cost;
export const TOD_DEFAULT_PERMANENT_RATE = TOD_DEFAULTS.permanent_rate;
// every pathway but Bill 7 holds 8 years (DEFAULT_INPUTS)
export const TOD_DEFAULT_HOLD_YEARS = TOD_DEFAULTS.hold_years;
export const TOD_DEFAULT_RETAIL_RENT = TOD_DEFAULTS.retail_rent;
export const TOD_DEFAULT_AFFORDABLE_AMI = TOD_DEFAULTS.affordable_ami;
export const TOD_DEFAULT_MARKET_AMI = TOD_DEFAULTS.market_ami;

// 15-year improvement-tax exemption, same hold/flip engine as calc-bill6.ts/
// calc-standard.ts/calc-h201.ts (see runHoldStrategy's `taxRule` option)
const TOD_HOLD_TAX_RULE: HoldTaxRule = (year, land_value, assessed_value, tax_rate) =>
  year <= HOLD.tax_exemption_years ? land_value * tax_rate : assessed_value * tax_rate;

// =========================================================
// MAIN ENTRY: calcTodSingle
// =========================================================
export function calcTodSingle(sliders: SliderInputs): ParcelOutput {
  const lot_sqft = sliders.lot_sqft ?? 5000;
  const height_limit = sliders.height_limit ?? TOD_DEFAULT_HEIGHT_LIMIT;
  const floor_height = sliders.floor_height ?? TOD_DEFAULTS.floor_height;
  const zone_class = sliders.zone_class ?? TOD_DEFAULT_ZONE_CLASS;
  const unit_type = sliders.unit_type ?? TOD_DEFAULTS.unit_type;
  const rental_split = 1;
  const sale_split = 0;
  const leaseup_override = sliders.leaseup_months;
  const equity = sliders.equity ?? TOD_DEFAULTS.equity;
  const land_cost = sliders.land_cost ?? TOD_DEFAULTS.land_cost;
  const permanent_rate = sliders.permanent_rate ?? TOD_DEFAULTS.permanent_rate;
  const hold_years = sliders.hold_years ?? TOD_DEFAULTS.hold_years;
  const amort_years = sliders.amort_years ?? TOD_DEFAULTS.amort_years;
  const min_dscr = sliders.min_dscr ?? TOD_DEFAULTS.min_dscr;
  const retail_rent = sliders.retail_rent ?? TOD_DEFAULTS.retail_rent;
  const affordable_ami = sliders.affordable_ami ?? TOD_DEFAULTS.affordable_ami;
  const market_ami = sliders.market_ami ?? TOD_DEFAULTS.market_ami;
  const construction_rate =
    sliders.construction_rate ?? TOD_DEFAULTS.construction_rate;
  const permitting_months =
    sliders.permitting_months ?? TOD_DEFAULTS.permitting_months;
  const impact_fee_per_unit = sliders.impact_fee ?? TOD_DEFAULTS.impact_fee;
  const waivable_fee_basis = sliders.waivable_fee_basis ?? TOD_DEFAULTS.waivable_fee_basis;
  // park dedication is only waived under Bill 7 (ROH 43-10.8); every other
  // pathway pays the in-lieu fee unless the caller says otherwise
  const park = sliders.park ?? TOD_DEFAULTS.park;
  const const_months = sliders.const_months || TOD_DEFAULTS.const_months;
  // market projects, property tax included (DEFAULT_INPUTS)
  const opex_ratio = sliders.opex_ratio ?? TOD_DEFAULTS.opex_ratio;
  const hard_cost_per_sqft = sliders.hard_cost_per_sqft ?? TOD_DEFAULTS.hard_cost_per_sqft;
  const parking_ratio = sliders.parking_ratio ?? TOD_DEFAULTS.parking_ratio;
  const setback = sliders.setback ?? TOD_DEFAULTS.setback;

  // 2. BUILDABLE ENVELOPE (tod_hard)
  const floors = Math.floor(height_limit / floor_height);

  const far = sliders.max_far ?? calcFarTod(zone_class, lot_sqft);
  // waikiki precincts must keep 35–50% of the lot open; that and the coverage
  // cap are both measured on the zoning lot, so the stricter one governs
  const far_cap = far * lot_sqft;
  // the bonus is earned at the district's open-space ratio (5:1, 10:1 in
  // BMX-4), so it consumes ground
  const open_space_sqft = Math.min(
    lot_sqft,
    ((sliders.open_space_bonus ?? 0) * lot_sqft) / openSpaceRatio(zone_class)
  );
  const net_lot_sqft = lot_sqft - open_space_sqft;
  // per-storey floor plates
  const plates = floorPlates({
    floors,
    floor_height,
    height_limit,
    lot_sqft,
    coverage_plate:
      envelopeCoverage(zone_class, far, lotCoverage(zone_class)) * net_lot_sqft,
    setback,
    stepback: stepBackOf(sliders, zoneStepBack(zone_class)),
  });

  // commercial use checker, returns 0 if the selected zone isn't compatible.
  // IPD-T imports BMX-3 uses into every district but BMX-4 (§ 21-9.100-5(d)(1)),
  // so ground-floor commercial follows the use district, not the base district.
  const retail = retailProgram({
    ...sliders,
    zone_class,
    lot_sqft,
    use_zone: todUseZone(zone_class),
  });
  const unit_size = mixUnitSize(unit_type);
  const env = podiumEnvelope({
    plates,
    far_cap,
    retail_cap: retail.retail_cap,
    retail_share: retail.retail_share,
    retail_min: retail.retail_min,
    housing_above: retail.housing_above,
    unit_size,
    parking_ratio,
    // no parking minimum near rail (§ 21-6.20(a)); loading still applies
    joint_use: PARKING_MINIMUM.joint_use,
    loading: lot_sqft > LOADING.min_lot_sqft,
    // § 21-6.40(a): not required in the industrial districts
    bicycle: bicycleRequired(zone_class),
    front_strip_sqft: frontStripSqft(
      lot_sqft,
      setback,
      sliders.front_no_parking_ft ?? 0
    ),
    unit_cap: sliders.max_units,
  });
  const gross_residential_sqft = env.residential_sqft;
  const gross_commercial_sqft = env.retail_sqft;
  // floor area counted toward FAR; parking is excluded
  const buildable_sqft = gross_residential_sqft + gross_commercial_sqft;
  const net_residential_sqft = gross_residential_sqft * EFFICIENCY;
  const net_commercial_sqft = gross_commercial_sqft * EFFICIENCY;

  const residential_rate = hard_cost_per_sqft ?? 450;
  const retail_rate = residential_rate + RETAIL_PREMIUM;
  const building_cost =
    (gross_residential_sqft + env.lobby_sqft) * residential_rate +
    gross_commercial_sqft * retail_rate;

  // 3. UNITS + AFFORDABILITY VALIDATION
  const max_units = env.units;

  if (max_units <= 0)
    return zeroOutput("hypothetical", zone_class, lot_sqft, height_limit);

  const afd_rent_units = 0;
  const afd_sale_units = 0;
  const mkt_rent_units = Math.max(0, max_units - afd_rent_units);
  const mkt_sale_units = 0;
  const affordable_units = afd_rent_units;
  const rental_units = max_units;
  const sale_units = 0;

  // 4. PARKING, CONTRACTOR
  const parking_cost =
    env.parking_cost +
    calcBicycleParkingCost(env.bicycle_short_term, env.bicycle_long_term);
  // Park land charged on non-exempt units, 22-7.3(j)(2), PDT/IPDT affordable
  const chargeable_units = max_units - affordable_units;
  const park_area = calcParkArea(chargeable_units, buildable_sqft);
  const hard_cost_base = building_cost + parking_cost;
  // construction cost inflation: costs are spent throughout the build, so the average dollar lands at permitting + const/2
  const cost_inflation_multiplier =
    FINANCING.cost_inflation ** ((permitting_months + const_months / 2) / 12);
  const hard_cost = hard_cost_base * cost_inflation_multiplier;

  // STEP 5. SOFT COSTS
  const living_stories = env.living_stories;
  const soft = calcSoftCosts({
    hard_cost,
    lot_sqft,
    max_units,
    affordable_units,
    excavation_depth: excavationDepthByZone(zone_class),
    park,
    park_area,
    land_cost_per_sqft: land_cost,
    waivable_fee_basis,
    impact_fee_per_unit,
    zoning_application_fee: FEES.zoning.tod_application,
    special_district_fee: specialDistrictTotal(lot_sqft),
    living_stories,
    fu_per_unit: mixFixtureUnits(unit_type),
  });
  const soft_cost = soft.total;

  // 6. FINANCE
  const construct_cost = hard_cost + soft_cost;
  const hard_with_contingency = hard_cost * FINANCING.contingency;
  const dev_cost = hard_with_contingency + soft_cost;
  // financing runs in two passes for RLV vs ROC & etc
  // RLV doesn't include land, the rest do
  const financeAt = (land_in_base: number, loan_principal: number) => {
    const base = dev_cost + land_in_base;
    const loan_fee = loan_principal * FINANCING.loan_fee;
    // the loan fee is due at closing and paid in equity
    const equity_amount = Math.max(0, base + loan_fee - loan_principal);

    // predev is drawn from the equity left after the land purchase
    const predev = calcPredevEquity(
      construct_cost,
      permitting_months,
      equity_amount - land_in_base
    );

    const constInt = calcConstructionInterest(
      loan_principal,
      const_months,
      construction_rate
    );
    const leaseup = calcLeaseupCarry(
      constInt.final_principal,
      rental_units,
      sale_units,
      construction_rate,
      leaseup_override
    );

    const total_financing_cost =
      loan_fee + constInt.total_interest + leaseup.carry_interest;
    return {
      loan_principal,
      equity_amount,
      loan_fee,
      predev,
      constInt,
      leaseup,
      total_financing_cost,
    };
  };
  const land_cost_total = land_cost * lot_sqft;
  const ltc_pass = financeAt(0, dev_cost * (1 - equity));
  const total_carry_months = ltc_pass.leaseup.total_carry_months;
  const total_months = permitting_months + const_months + total_carry_months;
  const project_years = total_months / 12;

  // 7. REVENUE
  // affordable rent caps reset with each year's hud limits (roh 32-1.1 uses
  // the current ami), so they escalate over permitting like market rents
  const afd_rent_multiplier =
    FINANCING.ami_escalation **
    ((permitting_months + const_months + total_carry_months) / 12);
  const mkt_rent_multiplier =
    FINANCING.ami_escalation **
    ((permitting_months + const_months + total_carry_months) / 12);

  const affordable_rent =
    mixRentByAmi(affordable_ami, unit_type) * afd_rent_multiplier;
  const market_rent = mixRentByAmi(market_ami, unit_type) * mkt_rent_multiplier;
  const pri =
    affordable_rent * afd_rent_units * 12 + market_rent * mkt_rent_units * 12;

  // car parking income from the lever's stalls
  const parking_income = calcParkingIncome(env.stalls);
  const admin_income =
    max_units * 0.3 * INCOME.application_fee +
    max_units * 0.7 * INCOME.lease_renewal;
  const pgi = pri + admin_income + parking_income;
  const vacancy_loss = pgi * VACANCY.rental;

  const retail_pgi = retail.has_retail
    ? net_commercial_sqft * retail_rent * 12 * mkt_rent_multiplier
    : 0;
  const retail_vacancy_loss = retail_pgi * VACANCY.default;

  const residential_egi = pgi - vacancy_loss;
  const retail_egi = retail_pgi - retail_vacancy_loss;
  const egi = residential_egi + retail_egi;
  // affordable rent income, which grows with ami in a hold
  const affordable_egi =
    pgi > 0 ? residential_egi * ((affordable_rent * afd_rent_units * 12) / pgi) : 0;

  const afd_sales = 0;
  const mkt_sales = 0;
  const gross_sales = 0;

  // 8. OPEX + NOI + GDV
  const residential_opex = residential_egi * opex_ratio;
  const retail_opex = retail_egi * opex_ratio;
  const operating_expenses = residential_opex + retail_opex;

  // NOI is after property tax (TOD: improvements exempt, land-only tax)
  const property_tax = calcPropertyTax(land_cost * lot_sqft, hard_cost, true);
  const tax = allocatePropertyTax(property_tax, residential_egi, retail_egi);
  const residential_noi =
    residential_egi - residential_opex - tax.residential_tax;
  const retail_noi = retail_egi - retail_opex - tax.retail_tax;
  const noi = residential_noi + retail_noi;

  // GDV is gross; the conveyance tax is applied at point of sale only
  const cap_rate = resolveCapRate(sliders.cap_rate);
  const rental_gdv = residential_noi / cap_rate;
  let retail_gdv_val = 0;
  if (retail_egi > 0) {
    const retail_cap_rate = cap_rate + RETAIL_CAP_SPREAD;
    retail_gdv_val = retail_noi / retail_cap_rate;
  }
  const gdv = rental_gdv + retail_gdv_val + gross_sales;

  // 8b. LOAN SIZING
  // size the construction loan to the DSCR take-out
  // the hold period takes in DSCR while flip period ignores it
  const take_out =
    hold_years > 0
      ? calcDscrMaxLoan(noi, permanent_rate, amort_years, min_dscr)
      : null;
  // two loans, one for each framework the card reports
  // loan A (RLV basis): sized on construction cost only
  // loan B (deal basis): sized on construction cost plus land
  // where the DSCR binds the two coincide; they differ only when LTC is binding
  const rlv_sizing = sizeConstructionLoan(
    dev_cost,
    equity,
    ltc_pass.leaseup.final_principal,
    take_out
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
    take_out
  );
  const {
    equity_amount,
    loan_principal,
    loan_fee,
    predev,
    constInt,
    leaseup,
    total_financing_cost,
  } = sizing.dscr_binds
    ? financeAt(land_cost_total, sizing.loan_principal)
    : deal_ltc;

  // 9. DEVELOPER RLV
  const rlv = calcDevRLV(
    gdv,
    dev_cost,
    rlv_financing_cost,
    [],
    lot_sqft,
    total_months,
    sliders.target_return ?? TOD_DEFAULTS.target_return,
    sliders.profit_margin ?? TOD_DEFAULTS.profit_margin
  );

  // =========================================================
  // Step 11: Developer Feasibility (shared with calc-bill6.ts/
  // calc-standard.ts/calc-h201.ts; TOD rounds the same extra fields they do,
  // plus its own 15-year improvement-tax exemption — see TOD_HOLD_TAX_RULE)
  // =========================================================
  const dev: Partial<ParcelOutput> =
    hold_years === 0
      ? runDevFlipStrategy({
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
          round_totals: true,
        })
      : runHoldStrategy({
          equity_amount,
          loan_balance: leaseup.final_principal,
          gdv,
          noi,
          egi,
          operating_expenses,
          dev_cost,
          total_financing_cost,
          hard_cost,
          total_months,
          permitting_months,
          monthly_predev_spend: predev.monthly_predev_spend,
          land_cost_sqft: land_cost,
          lot_sqft,
          permanent_rate,
          hold_years,
          amort_years,
          min_dscr,
          cap_rate,
          gross_sales,
          affordable_egi,
          round_totals: true,
          taxRule: TOD_HOLD_TAX_RULE,
        });

  // calculate ROC and target spread with user inputs
  const _roc = dev.dev_roc ?? 0;
  const _entry_cap = cap_rate;
  const _target_spread = sliders.target_spread ?? TOD_DEFAULTS.target_spread;
  const _investment_spread = _roc - _entry_cap;
  const _target_roc = _entry_cap + _target_spread;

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
    loading_spaces: env.loading_spaces,
    bicycle_spaces: env.bicycle_short_term + env.bicycle_long_term,
    bicycle_short_term: env.bicycle_short_term,
    bicycle_long_term: env.bicycle_long_term,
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
    hard_cost: Math.round(hard_cost),
    soft_cost: Math.round(soft_cost),
    soft_cost_breakdown: soft,
    dev_cost: Math.round(dev_cost),
    total_financing_cost: Math.round(total_financing_cost),
    rlv_financing_cost: Math.round(rlv_financing_cost),
    pre_construction_subsidy: 0,
    equity_amount: Math.round(equity_amount),
    dev_equity_pct_realized: sizing.equity_pct_realized,
    dev_dscr_binds: sizing.dscr_binds,
    loan_balance_at_stab: Math.round(leaseup.final_principal),
    total_predev_cost: predev.total_predev_cost,
    construction_equity: predev.construction_equity,
    permitting_months,
    const_months,
    leaseup_months: leaseup.leaseup_months,
    sales_months: leaseup.sales_months,
    total_carry_months: leaseup.total_carry_months,
    total_months,
    project_years,
    pri: Math.round(pri),
    pgi: Math.round(pgi),
    residential_egi: Math.round(residential_egi),
    retail_pgi: Math.round(retail_pgi),
    retail_egi: Math.round(retail_egi),
    egi: Math.round(egi),
    gross_sales: Math.round(gross_sales),
    afd_sales: Math.round(afd_sales),
    mkt_sales: Math.round(mkt_sales),
    residential_opex: Math.round(residential_opex),
    retail_opex: Math.round(retail_opex),
    operating_expenses: Math.round(operating_expenses),
    property_tax: Math.round(property_tax),
    noi: Math.round(noi),
    cap_rate,
    gdv: Math.round(gdv),
    rlv_selling_costs: rlv.selling_costs,
    rlv_grants_pv: rlv.grants_pv,
    rlv_land_carry: rlv.land_carry,
    rlv_profit: rlv.profit,
    rlv_project_cost: rlv.project_cost,
    rlv: rlv.rlv,
    rlv_sqft: rlv.rlv_sqft,
    dev_investment_spread: Math.round(_investment_spread * 10000) / 10000,
    dev_target_roc: Math.round(_target_roc * 10000) / 10000,
    dev_is_feasible: _roc >= _target_roc,
    ...(dev as Partial<ParcelOutput>),
  } as ParcelOutput;
}
