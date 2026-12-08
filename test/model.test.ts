// Tests for @uhero/feasim
//
// Snapshots pin every output of the model, so any change that moves a result
// fails here, on purpose. If the change is intended, run `npx vitest run -u`,
// review the snapshot diff in git, and commit it with the change.

import { describe, expect, it } from "vitest";

import {
  BILL7_FAR,
  conveyanceTax,
  sellingCosts,
  BILL7_MAX_HEIGHT,
  DEFAULT_INPUTS,
  DEFAULT_TARGET_RETURN,
  GRANT,
  baseFar,
  calcFAR,
  calcFarPdt,
  calcFarTod,
  IMX1_PDT_MAX_UNITS,
  lotAfterOpenSpace,
  article6Parking,
  BICYCLE_PARKING,
  bicycleRequired,
  bicycleSpaces,
  calcBicycleParkingCost,
  frontStripSqft,
  legalParkingRatio,
  LOADING,
  loadingSpaces,
  loadingSqft,
  PDT_FRONT_NO_PARKING_FT,
  roundHalfUp,
  openSpaceBonus,
  openSpaceBonusOver,
  todIneligibleReason,
  todNotApplicableReason,
  todOpenSpaceCostSqft,
  todPlanCeiling,
  todEligible,
  todHeightLimit,
  todHeightPdt,
  todUseZone,
  residentialUse,
  OPEN_SPACE_FAR_CEILING,
  TOD_ELIGIBLE_DISTRICTS,
  TOD_MAX_FAR,
  TOD_MAX_HEIGHT_FT,
  TOD_MIN_LOT_SQFT,
  TOD_PLAN_STANDARDS,
  calcWaterFees,
  fireMeterSize,
  FIRE_METER_CHARGE,
  livingStories,
  mixFixtureUnits,
  WSFC_PER_FU,
  WSFC_WAIVER_UNIT_CAP,
  wsfcCategory,
  calcFarBill6,
  calcParcel,
  commercialFracByZone,
  permitsGroundFloorRetail,
  calcSingle,
  overallLevel,
  parcelInputs,
  pathwayEnvelope,
  type Parcel,
  type ParcelOutput,
  type ProgramId,
  type SliderInputs,
  calcParkingIncome,
  floorPlates,
  PARKING,
  podiumEnvelope,
  stepBackOf,
  yardFootprint,
  zoneStepBack,
  openSpaceRatio,
  zoneHeightCap,
  MAX_GROUND_LOBBY_SQFT,
  minNonresidentialSqft,
  nonresidentialRequired,
  BILL6_DEFAULTS,
  BILL7_DEFAULTS,
  defaultsFor,
  EXAMPLE_LOTS,
  FEASIM_DEFAULTS,
  H201_DEFAULTS,
  PATHWAY_DEFAULTS,
  STANDARD_DEFAULTS,
  statutoryGrant,
  TOD_DEFAULTS,
} from "../src";
import * as feasim from "../src";
import {
  calcParkArea,
  mixPostGrant,
  postGrantPerUnit,
  PREVAILING_WAGE,
  exitCapRate,
  HOLD,
  holdEgi,
} from "../src/calculations/shared/constants";
import { UNIT_SIZE } from "../src/calculations/shared/units";
import { calcSoftCosts, solveIRR } from "../src/calculations/shared/pipeline";
import { setbackFootprint } from "../src/calculations/shared/zoning";
import { calcbill6Single } from "../src/calculations/calc-bill6";
import { calcH201Single } from "../src/calculations/calc-h201";
import { calcStandardSingle } from "../src/calculations/calc-standard";
import { calcTodSingle } from "../src/calculations/calc-tod";

const PROGRAMS: ProgramId[] = ["bill6", "bill7", "standard", "tod", "h201"];

// Sample of analytic's parcel data: every zone, with the smallest, median and largest lot and the tallest height in each
const PARCELS: Parcel[] = [
  { tmk: "91123111", zone_class: "A-1", lot_sqft: 535, height: 30 },
  { tmk: "94104102", zone_class: "A-1", lot_sqft: 5400, height: 30 },
  { tmk: "91015083", zone_class: "A-1", lot_sqft: 16418288, height: 60 },
  { tmk: "27021007", zone_class: "A-1", lot_sqft: 34433, height: 350 },
  { tmk: "27027049", zone_class: "A-2", lot_sqft: 505, height: 150 },
  { tmk: "23033011", zone_class: "A-2", lot_sqft: 6000, height: 150 },
  { tmk: "91016179", zone_class: "A-2", lot_sqft: 6838136, height: 65 },
  { tmk: "23032059", zone_class: "A-2", lot_sqft: 5323, height: 250 },
  { tmk: "27013048", zone_class: "A-3", lot_sqft: 1482, height: 350 },
  { tmk: "23018076", zone_class: "A-3", lot_sqft: 7765, height: 350 },
  { tmk: "27020001", zone_class: "A-3", lot_sqft: 979159, height: 350 },
  { tmk: "91016214", zone_class: "AMX-1", lot_sqft: 17685, height: 30 },
  { tmk: "91016195", zone_class: "AMX-1", lot_sqft: 47916, height: 30 },
  { tmk: "91016173", zone_class: "AMX-1", lot_sqft: 102758, height: 30 },
  { tmk: "91160062", zone_class: "AMX-2", lot_sqft: 776, height: 60 },
  { tmk: "28001023", zone_class: "AMX-2", lot_sqft: 6483, height: 150 },
  { tmk: "91017196", zone_class: "AMX-2", lot_sqft: 5300991, height: 65 },
  { tmk: "28001055", zone_class: "AMX-2", lot_sqft: 32054, height: 150 },
  { tmk: "23021019", zone_class: "AMX-3", lot_sqft: 13038, height: 250 },
  { tmk: "23017013", zone_class: "AMX-3", lot_sqft: 33644, height: 250 },
  { tmk: "97024035", zone_class: "AMX-3", lot_sqft: 214639, height: 150 },
  { tmk: "23036005", zone_class: "AMX-3", lot_sqft: 77098, height: 350 },
  { tmk: "26014063", zone_class: "Apart", lot_sqft: 500, height: 65 },
  { tmk: "26021084", zone_class: "Apart", lot_sqft: 5400, height: 280 },
  { tmk: "26011001", zone_class: "Apart", lot_sqft: 158521, height: 350 },
  { tmk: "26016068", zone_class: "ApartMix", lot_sqft: 500, height: 300 },
  { tmk: "26012024", zone_class: "ApartMix", lot_sqft: 7699, height: 350 },
  { tmk: "26013014", zone_class: "ApartMix", lot_sqft: 104710, height: 350 },
  { tmk: "91148031", zone_class: "BMX-3", lot_sqft: 515, height: 90 },
  { tmk: "12001067", zone_class: "BMX-3", lot_sqft: 9773, height: 200 },
  { tmk: "91016220", zone_class: "BMX-3", lot_sqft: 8388001, height: 90 },
  { tmk: "23035001", zone_class: "BMX-3", lot_sqft: 420540, height: 350 },
  { tmk: "21010013", zone_class: "BMX-4", lot_sqft: 596, height: 400 },
  { tmk: "17003028", zone_class: "BMX-4", lot_sqft: 6423, height: 40 },
  { tmk: "21018002", zone_class: "BMX-4", lot_sqft: 325049, height: 65 },
  { tmk: "21011001", zone_class: "BMX-4", lot_sqft: 127195, height: 450 },
];

// One change each from the model's defaults:
// ie. grant timing, the Bill 7 tax exemption (affordable rent above or below 80% AMI),
// park dedication, retail, impact-fee basis, financing and the building envelope
const SCENARIOS: Record<string, Partial<SliderInputs>> = {
  defaults: {},
  "no grant": { grant_type: "none" },
  "pre-construction grant": {
    grant_type: "pre_construct",
    grant_amount: 50000,
  },
  "affordable rent 100% AMI": { affordable_ami: "ami_100" },
  "park in-lieu fee": { park: "in_lieu" },
  "park exempt": { park: "exempt" },
  "ground floor retail": { include_retail: true },
  "impact fees on all units": { waivable_fee_basis: "all_units" },
  "25-year amortization": { amort_years: 25 },
  "5-year hold": { hold_years: 5 },
  "flip at completion (0-year hold)": { hold_years: 0 },
  "FAR 2, 60 ft, 20 ft setbacks": { max_far: 2, height_limit: 60, setback: 20 },
};

// height / FAR lever settings for real parcels: unlocked, and locked
const LEVERS: Record<string, Partial<SliderInputs>> = {
  unlocked: {},
  "height 30 ft": { height_limit: 30 },
  "height 75 ft": { height_limit: 75 },
  "FAR 2": { max_far: 2 },
  "cap rate 6%": { cap_rate: 0.06 },
};

// every model-input case for one pathway: the scenarios, then each parcel
function casesFor(
  program: ProgramId,
): { name: string; inputs: SliderInputs }[] {
  return [
    ...Object.entries(SCENARIOS).map(([name, change]) => ({
      name,
      inputs: { program, ...change },
    })),
    ...PARCELS.map((p) => ({
      name: `parcel ${p.tmk} (${p.zone_class}, ${p.lot_sqft} sqft, ${p.height} ft)`,
      inputs: {
        program,
        lot_sqft: p.lot_sqft,
        zone_class: p.zone_class,
        height_limit: p.height,
      },
    })),
  ];
}

// ── Pinned results ─────────────────────────────────────────────────────────
// node versions can differ in the last digit or two of floating-point math
// so round to 10 sig digits
const SIGNIFICANT_DIGITS = 10;

function rounded(value: unknown): unknown {
  if (typeof value === "number")
    return Number.isFinite(value)
      ? Number(value.toPrecision(SIGNIFICANT_DIGITS))
      : value;
  if (Array.isArray(value)) return value.map(rounded);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [key, rounded(v)]),
    );
  return value;
}

describe.each(PROGRAMS)("%s", (program) => {
  it("model results match the snapshot", () => {
    const results = casesFor(program).map(({ name, inputs }) => {
      const output = calcSingle(inputs);
      return { case: name, inputs, level: overallLevel(output), output };
    });
    expect(rounded(results)).toMatchSnapshot();
  });

  it("parcel results match the snapshot", () => {
    const results = Object.entries(LEVERS).flatMap(([setting, levers]) =>
      PARCELS.map((parcel) => {
        const output = calcParcel(program, parcel, levers);
        return { setting, parcel, level: overallLevel(output), output };
      }),
    );
    expect(rounded(results)).toMatchSnapshot();
  });
});

// ── Behaviour that must hold whatever the numbers ──────────────────────────

describe.each(PROGRAMS)("%s model", (program) => {
  const cases = casesFor(program);

  it("gives the same outputs for the same inputs", () => {
    for (const { inputs } of cases) {
      expect(calcSingle(inputs)).toEqual(calcSingle(inputs));
    }
  });

  it("does not modify its inputs", () => {
    for (const { inputs } of cases) {
      // frozen: any write throws, since the model runs in strict mode
      const frozen = Object.freeze({ ...inputs });
      expect(() => calcSingle(frozen)).not.toThrow();
      expect(frozen).toEqual(inputs);
    }
  });

  it("returns whole, consistent unit counts, the given envelope and a verdict", () => {
    for (const { name, inputs } of cases) {
      const r = calcSingle(inputs);
      expect(Number.isInteger(r.max_units), name).toBe(true);
      expect(r.max_units, name).toBeGreaterThanOrEqual(0);
      expect(r.affordable_units, name).toBeGreaterThanOrEqual(0);
      expect(r.affordable_units, name).toBeLessThanOrEqual(r.max_units);
      expect(["poor", "marginal", "strong"], name).toContain(overallLevel(r));
      if (inputs.lot_sqft !== undefined)
        expect(r.lot_sqft, name).toBe(inputs.lot_sqft);
      if (inputs.zone_class !== undefined)
        expect(r.zone_class, name).toBe(inputs.zone_class);
    }
  });
});

describe("DSCR-sized loans", () => {
  it("are bankable: a loan sized to the minimum DSCR meets it", () => {
    let sized = 0;
    for (const program of PROGRAMS) {
      for (const { name, inputs } of casesFor(program)) {
        const r = calcSingle(inputs);
        // the minimum DSCR the loan was sized to: Bill 7 defaults to 1.15, the
        // other pathways to 1.2
        const minDscr = inputs.min_dscr ?? (program === "bill7" ? 1.15 : 1.2);
        if (r.dev_dscr !== minDscr) continue;
        sized++;
        expect(r.dev_is_bankable, `${program}: ${name}`).toBe(true);
      }
    }
    expect(sized).toBeGreaterThan(0);
  });
});

describe("solveIRR", () => {
  it("solves the monthly rate that zeroes a one-shot cash flow, then annualizes it", () => {
    // $100 out at month 0, $110 back at month 12: the monthly rate compounds
    // to exactly 10% over the year
    const cashflows = new Array<number>(13).fill(0);
    cashflows[0] = -100;
    cashflows[12] = 110;
    expect(solveIRR(cashflows, true)).toBeCloseTo(0.1, 9);
  });

  it("returns the rate itself, unannualized, for a non-monthly cash flow", () => {
    expect(solveIRR([-100, 110], false)).toBeCloseTo(0.1, 9);
  });

  it("solves a negative rate when less comes back than went in", () => {
    expect(solveIRR([-100, 90], false)).toBeCloseTo(-0.1, 9);
  });

  it("can't solve a cash flow that never goes negative, or never goes positive", () => {
    expect(solveIRR([100, 50], true)).toBeNaN();
    expect(solveIRR([-100, -50], true)).toBeNaN();
    expect(solveIRR([0, 0], true)).toBeNaN();
  });

  it("can't solve a cash flow with no root in the solver's own rate bracket (-95% to 100%/mo)", () => {
    // mixed signs, but net present value stays negative at both ends of the
    // bracket, so there's no rate in range where it crosses zero
    expect(solveIRR([-1, 100, -1000], true)).toBeNaN();
  });
});

// ── Flip exit (hold_years: 0): sell the building at completion instead of
// holding it for rent ───────────────────────────────────────────────────────

describe("dev flip strategy", () => {
  const site: SliderInputs = {
    program: "bill6",
    lot_sqft: 20000,
    zone_class: "BMX-3",
    height_limit: 150,
  };
  const flip = (program: ProgramId, extra: Partial<SliderInputs> = {}) =>
    calcSingle({ ...site, ...extra, program, hold_years: 0 });

  it("builds the same thing as holding it, just exits differently", () => {
    for (const program of PROGRAMS) {
      const held = calcSingle({ ...site, program });
      const flipped = flip(program);
      expect(flipped.max_units, program).toBe(held.max_units);
      expect(flipped.hard_cost, program).toBe(held.hard_cost);
      expect(flipped.soft_cost, program).toBe(held.soft_cost);
    }
  });

  it.each(PROGRAMS)(
    "%s: labels itself and skips the permanent loan",
    (program) => {
      const r = flip(program);
      expect(r.dev_strategy).toBe("dev_flip");
      expect(r.dev_hold_years).toBe(0);
      // nothing takes the construction loan out at a DSCR, so it never binds
      expect(r.dev_dscr_binds).toBe(false);
      for (const field of [
        "dev_perm_principal",
        "dev_perm_rate",
        "dev_annual_debt_svc",
        "dev_dscr",
        "dev_is_bankable",
        "dev_cash_on_cash",
        "dev_entry_cap",
        "dev_exit_cap",
        "dev_yr1_prop_tax",
      ] as const) {
        expect(r[field], field).toBeNull();
      }
    },
  );

  it.each(PROGRAMS)(
    "%s: the sale pays selling costs and the loan, grants and the rest go to equity",
    (program) => {
      const r = flip(program);
      const grants =
        (r.pre_construction_subsidy ?? 0) + (r.dev_post_grant ?? 0);
      // disposition cost plus the conveyance tax
      expect(r.dev_selling_costs).toBeCloseTo(sellingCosts(r.dev_gdv), 0);
      // conservation of value: what the sale raises either pays off the
      // construction loan, covers selling costs, or (with any grant) comes
      // back to the developer as equity. Equity out, selling costs and the
      // loan payoff are each rounded to the dollar, so allow $1.50
      const unrounded = r.dev_gdv - r.dev_selling_costs - r.dev_loan_payoff;
      expect(
        Math.abs(r.dev_equity_out - grants - unrounded),
      ).toBeLessThanOrEqual(1.5);
    },
  );

  it.each(PROGRAMS)(
    "%s: the equity multiple is what came out over what went in",
    (program) => {
      const r = flip(program);
      expect(Number.isFinite(r.dev_levered_irr)).toBe(true);
      expect(Number.isFinite(r.dev_profit)).toBe(true);
      expect(r.dev_equity_multiple).toBeCloseTo(
        r.dev_equity_out / r.dev_equity_invested,
        2,
      );
    },
  );

  it("bill7's grant pays out on the flip the same as it would on a hold", () => {
    const flipped = flip("bill7");
    const held = calcSingle({ ...site, program: "bill7" });
    expect(flipped.dev_post_grant).toBeGreaterThan(0); // post_construct is bill7's default
    expect(flipped.dev_post_grant).toBe(held.dev_post_grant);
    expect(flipped.pre_construction_subsidy).toBe(0);
  });
});

describe("policy behaviour", () => {
  const bill7: SliderInputs = {
    program: "bill7",
    lot_sqft: 20000,
    height_limit: 60,
  };

  it("Bill 7 waives park dedication unless the in-lieu fee is chosen", () => {
    const exempt = calcSingle({ ...bill7, park: "exempt" });
    const inLieu = calcSingle({ ...bill7, park: "in_lieu" });
    expect(calcSingle(bill7).soft_cost).toBe(exempt.soft_cost);
    expect(inLieu.soft_cost).toBeGreaterThan(exempt.soft_cost);
  });

  it("Bill 7's property tax exemption needs affordable rent at 80% AMI or less", () => {
    const at80 = calcSingle({ ...bill7, affordable_ami: "ami_80" });
    const at100 = calcSingle({ ...bill7, affordable_ami: "ami_100" });
    expect(at100.property_tax).toBeGreaterThan(at80.property_tax);
  });

  it("Bill 7's post-construction grant pays $40/sqft below 300 sqft and $12,000 at or above", () => {
    expect(postGrantPerUnit(250)).toBe(10000);
    expect(postGrantPerUnit(299)).toBe(11960);
    expect(postGrantPerUnit(300)).toBe(12000);
    expect(postGrantPerUnit(700)).toBe(12000);
    // the built-in studio is exactly 300 sqft, so every preset mix gets the flat amount
    expect(UNIT_SIZE.studio).toBe(300);
    expect(mixPostGrant("studio_100")).toBe(GRANT.post_construct);
    expect(mixPostGrant("third_each")).toBeCloseTo(GRANT.post_construct);
  });

  it("Bill 7 pays the post-construction grant when construction ends", () => {
    const post = calcSingle({ ...bill7, grant_type: "post_construct" });
    const none = calcSingle({ ...bill7, grant_type: "none" });
    const end = post.permitting_months + post.const_months;
    expect(post.rlv - none.rlv).toBeCloseTo(
      post.dev_post_grant / (1 + DEFAULT_TARGET_RETURN) ** (end / 12),
      -1,
    );
  });

  describe("Bill 7 pre-construction subsidy", () => {
    const pre: SliderInputs = { ...bill7, grant_type: "pre_construct" };
    const noPremium = calcSingle({ ...pre, prevailing_wage_premium: 0 });

    it("charges the prevailing wage premium on labor, and only for pre-construction", () => {
      const r = calcSingle(pre);
      const labor = PREVAILING_WAGE.onsite_labor_share * noPremium.hard_cost;
      expect(r.pw_premium_cost).toBeCloseTo(
        labor * PREVAILING_WAGE.labor_premium,
      );
      expect(r.subsidy_labor_cap).toBeCloseTo(
        labor * (1 + PREVAILING_WAGE.labor_premium),
      );
      expect(r.hard_cost).toBeCloseTo(
        noPremium.hard_cost + (r.pw_premium_cost ?? 0),
      );
      expect(r.soft_cost).toBeGreaterThan(noPremium.soft_cost);
      expect(noPremium.hard_cost).toBeCloseTo(calcSingle(bill7).hard_cost);
      expect(
        calcSingle({ ...bill7, prevailing_wage_premium: 0.2 }).pw_premium_cost,
      ).toBe(0);
    });

    it("pays on every unit unless told to pay on affordable units", () => {
      const r = calcSingle(pre);
      expect(r.pre_construction_subsidy).toBe(
        r.max_units * GRANT.pre_construct,
      );
      expect(
        calcSingle({ ...pre, grant_units: "affordable" })
          .pre_construction_subsidy,
      ).toBe(r.affordable_units * GRANT.pre_construct);
    });

    it("never pays more than on-site prevailing wages", () => {
      const capped = calcSingle({
        ...pre,
        onsite_labor_share: 0.02,
        prevailing_wage_premium: 0.01,
      });
      expect(capped.subsidy_cap_binds).toBe(true);
      expect(capped.pre_construction_subsidy).toBeCloseTo(
        capped.subsidy_labor_cap ?? 0,
      );
      expect(calcSingle(pre).subsidy_cap_binds).toBe(false);
    });

    it("pays the subsidy over the construction months, not at closing", () => {
      const at = (months: Partial<SliderInputs>) => {
        const inputs = { ...pre, prevailing_wage_premium: 0, ...months };
        const withGrant = calcSingle(inputs);
        const noGrant = calcSingle({ ...inputs, grant_amount: 0 });
        // subsidy doesn't replace equity
        expect(withGrant.equity_amount).toBeCloseTo(noGrant.equity_amount);
        const { permitting_months: p, const_months: c } = withGrant;
        let pv = 0;
        for (let m = p + 1; m <= p + c; m++)
          pv +=
            withGrant.pre_construction_subsidy /
            c /
            (1 + DEFAULT_TARGET_RETURN) ** (m / 12);
        expect(withGrant.rlv - noGrant.rlv).toBeCloseTo(pv, -1);
      };
      at({});
      // payouts follow the construction months
      at({ permitting_months: 10, const_months: 24 });
    });

    it("leaves the property tax on the building, not the wages", () => {
      const at100 = { ...pre, affordable_ami: "ami_100" };
      expect(calcSingle(at100).property_tax).toBeCloseTo(
        calcSingle({ ...at100, prevailing_wage_premium: 0 }).property_tax,
      );
    });
  });

  it("a longer amortization supports a larger, DSCR-sized permanent loan", () => {
    const yrs25 = calcSingle({ ...bill7, amort_years: 25 });
    const yrs30 = calcSingle({ ...bill7, amort_years: 30 });
    expect(yrs30.dev_perm_principal ?? 0).toBeGreaterThan(
      yrs25.dev_perm_principal ?? 0,
    );
  });

  it("charging impact fees on more units raises soft cost", () => {
    const soft = (basis: SliderInputs["waivable_fee_basis"]) =>
      calcSingle({ ...bill7, waivable_fee_basis: basis }).soft_cost;
    expect(soft("market_units")).toBeGreaterThan(soft("none"));
    expect(soft("all_units")).toBeGreaterThan(soft("market_units"));
  });

  it("a higher FAR never builds less", () => {
    for (const program of PROGRAMS) {
      const at = (max_far: number) =>
        calcSingle({ program, lot_sqft: 20000, height_limit: 450, max_far })
          .buildable_sqft;
      expect(at(4), program).toBeGreaterThanOrEqual(at(2));
      expect(at(2), program).toBeGreaterThanOrEqual(at(1));
    }
  });
});

// ── Real parcels: the pathway rules ────────────────────────────────────────

const tall: Parcel = {
  tmk: "11061028",
  lot_sqft: 20000,
  zone_class: "BMX-3",
  height: 150,
};
const low: Parcel = { lot_sqft: 20000, zone_class: "A-2", height: 40 };
const unknownHeight: Parcel = { lot_sqft: 9000, zone_class: "A-2", height: 0 };

describe("pathwayEnvelope", () => {
  it("uses each pathway's FAR rule", () => {
    expect(pathwayEnvelope("bill6", low).max_far).toBe(calcFarBill6("A-2"));
    expect(pathwayEnvelope("bill7", low).max_far).toBe(BILL7_FAR);
    expect(pathwayEnvelope("standard", low).max_far).toBe(
      calcFAR("A-2", 20000),
    );
    expect(pathwayEnvelope("h201", low).max_far).toBe(calcFarBill6("A-2"));
    // no TOD regime on this parcel, so it keeps its base FAR (see "TOD pathway")
    expect(pathwayEnvelope("tod", low).max_far).toBe(baseFar("A-2", 20000));
  });

  it("keeps the zoned height, except Bill 7 caps it at 60 ft", () => {
    for (const program of PROGRAMS) {
      const expected = program === "bill7" ? BILL7_MAX_HEIGHT : 150;
      expect(pathwayEnvelope(program, tall).height_limit, program).toBe(
        expected,
      );
      expect(pathwayEnvelope(program, low).height_limit, program).toBe(40);
    }
  });

  it("falls back to the pathway's default height when none is recorded", () => {
    const defaults = { bill6: 30, bill7: 30, standard: 30, h201: 30 };
    for (const program of ["bill6", "bill7", "standard", "h201"] as const) {
      expect(
        pathwayEnvelope(program, unknownHeight).height_limit,
        program,
      ).toBe(defaults[program]);
    }
  });

  it("reports TOD parcels with no recorded height as not modeled", () => {
    const envelope = pathwayEnvelope("tod", {
      ...unknownHeight,
      tod_regime: "ipdt",
    });
    expect(envelope.status).toBe("not_modeled");
    expect(envelope.height_limit).toBe(0);
  });
});

describe("default assumptions (src/defaults.ts)", () => {
  it("are the pathway defaults the parcel functions use", () => {
    expect(DEFAULT_INPUTS).toBe(PATHWAY_DEFAULTS);
    for (const program of PROGRAMS) {
      expect(defaultsFor(program).program).toBe(program);
      expect(EXAMPLE_LOTS[program].lot_sqft).toBeGreaterThan(0);
    }
    expect(defaultsFor("nonsense")).toBe(BILL6_DEFAULTS);
  });

  it("start from FEASIM_DEFAULTS, which every pathway shares", () => {
    for (const program of PROGRAMS)
      for (const key of Object.keys(
        FEASIM_DEFAULTS,
      ) as (keyof typeof FEASIM_DEFAULTS)[])
        expect(key in PATHWAY_DEFAULTS[program], `${program} ${key}`).toBe(
          true,
        );
    // a pathway's own values
    expect(BILL7_DEFAULTS.market_ami).toBe("ami_100");
    expect(H201_DEFAULTS.affordability).toBe(0.51);
    expect(TOD_DEFAULTS.parking_ratio).toBe(0.9);
    expect(STANDARD_DEFAULTS.parking_ratio).toBe(FEASIM_DEFAULTS.parking_ratio);
  });

  it("list every input an app sets, derived ones as undefined", () => {
    for (const program of PROGRAMS) {
      expect(
        "open_space_bonus_mode" in PATHWAY_DEFAULTS[program],
        program,
      ).toBe(true);
      expect("business_housing" in PATHWAY_DEFAULTS[program], program).toBe(
        true,
      );
      expect("cap_rate" in PATHWAY_DEFAULTS[program], program).toBe(true);
    }
    expect("grant_amount" in BILL7_DEFAULTS).toBe(true);
    expect(BILL7_DEFAULTS.grant_amount).toBeUndefined();
    expect(statutoryGrant("post_construct")).toBe(GRANT.post_construct);
    expect(statutoryGrant("pre_construct")).toBe(GRANT.pre_construct);
    // an unset grant amount still follows the grant type
    const lot = { ...BILL7_DEFAULTS, ...EXAMPLE_LOTS.bill7 };
    expect(calcSingle({ ...lot, grant_type: "pre_construct" })).toEqual(
      calcSingle({
        ...lot,
        grant_type: "pre_construct",
        grant_amount: GRANT.pre_construct,
      }),
    );
  });

  it("are the fallbacks each pathway's calculator uses", () => {
    // a caller who sets only the lot gets the same result as one who passes
    // every default: the calculators read the same values. Two inputs are
    // derived when unset, by design: parking (the Article 6 minimum) and
    // lease-up (from the absorption rate)
    for (const program of PROGRAMS)
      for (const include_retail of [false, true]) {
        const d = PATHWAY_DEFAULTS[program];
        const lot = { ...EXAMPLE_LOTS[program], include_retail };
        const derived = {
          parking_ratio: d.parking_ratio,
          leaseup_months: d.leaseup_months,
        };
        expect(calcSingle({ program, ...lot, ...derived }), program).toEqual(
          calcSingle({ ...d, ...lot }),
        );
      }
  });
});

describe("parcelInputs", () => {
  it("is the pathway defaults plus the parcel's envelope", () => {
    for (const program of PROGRAMS) {
      const { height_limit, max_far, open_space_bonus } = pathwayEnvelope(
        program,
        low,
      );
      expect(parcelInputs(program, low)).toEqual({
        ...DEFAULT_INPUTS[program],
        program,
        lot_sqft: 20000,
        zone_class: "A-2",
        height_limit,
        max_far,
        // the open-space bonus rides along wherever the pathway has one (none
        // in A-2); TOD always passes it, and its permits (none outside TOD)
        ...(program === "tod"
          ? { open_space_bonus: 0, tod_permit: "none" }
          : open_space_bonus !== undefined
            ? { open_space_bonus }
            : {}),
      });
    }
  });

  it("lets levers override defaults and the envelope", () => {
    const inputs = parcelInputs("standard", low, {
      land_cost: 300,
      height_limit: 90,
      max_far: 2.5,
    });
    expect(inputs.land_cost).toBe(300);
    expect(inputs.height_limit).toBe(90);
    expect(inputs.max_far).toBe(2.5);
  });

  it("holds Bill 7 to 60 ft unless a lever asks for more", () => {
    expect(parcelInputs("bill7", tall).height_limit).toBe(60);
    expect(parcelInputs("bill7", tall, { height_limit: 30 }).height_limit).toBe(
      30,
    );
    expect(parcelInputs("bill7", tall, { height_limit: 75 }).height_limit).toBe(
      75,
    );
    expect(parcelInputs("bill7", low, { height_limit: 75 }).height_limit).toBe(
      75,
    );
  });

  it("treats levers set to undefined as not set", () => {
    for (const program of PROGRAMS) {
      expect(
        parcelInputs(program, tall, {
          height_limit: undefined,
          max_far: undefined,
          setback: undefined,
        }),
      ).toEqual(parcelInputs(program, tall));
    }
  });

  it("leaves the cap rate to the parcel's zone unless one is given", () => {
    expect(parcelInputs("standard", low).cap_rate).toBeUndefined();
    expect(parcelInputs("standard", low, { cap_rate: 0.06 }).cap_rate).toBe(
      0.06,
    );
  });

  it("does not modify the parcel, the levers or the defaults", () => {
    const before = JSON.stringify(DEFAULT_INPUTS);
    expect(() =>
      parcelInputs(
        "bill7",
        Object.freeze({ ...tall }),
        Object.freeze({ height_limit: 75 }),
      ),
    ).not.toThrow();
    expect(JSON.stringify(DEFAULT_INPUTS)).toBe(before);
  });
});

describe("calcParcel", () => {
  it("is calcSingle on parcelInputs, with the parcel's TMK", () => {
    for (const program of PROGRAMS) {
      expect(calcParcel(program, tall, { max_far: 3 })).toEqual({
        ...calcSingle(parcelInputs(program, tall, { max_far: 3 })),
        tmk: "11061028",
      });
    }
  });

  it("keeps the model's own id when the parcel has no TMK", () => {
    expect(calcParcel("bill6", low).tmk).toBe(
      calcSingle(parcelInputs("bill6", low)).tmk,
    );
  });

  it("gives each Bill 7 grant type its own default amount", () => {
    // pre pays on every unit, post on affordable units
    const pre = calcParcel("bill7", tall, { grant_type: "pre_construct" });
    const post = calcParcel("bill7", tall, { grant_type: "post_construct" });
    expect(pre.pre_construction_subsidy / pre.max_units).toBe(
      GRANT.pre_construct,
    );
    expect(post.dev_post_grant / post.affordable_units).toBe(
      GRANT.post_construct,
    );
    expect(
      calcParcel("bill7", tall, {
        grant_type: "pre_construct",
        grant_amount: 60000,
      }).pre_construction_subsidy,
    ).toBe(pre.max_units * 60000);
  });

  it("builds only the floor area Bill 7's unit cap needs", () => {
    const site = { lot_sqft: 5000, zone_class: "A-1", max_far: 4, setback: 10 };
    const r = calcSingle({
      ...DEFAULT_INPUTS.bill7,
      ...site,
      height_limit: 140,
    });
    expect(r.max_units).toBe(25); // 5,000 x 4.0 / 800
    expect(r.buildable_sqft).toBeCloseTo(12500, 3); // 25 x 400 / 0.8
    expect(r.built_floors).toBe(8); // ground, 1 podium, 6 of housing
    // a taller limit adds nothing once the cap is met
    expect({
      ...calcSingle({ ...DEFAULT_INPUTS.bill7, ...site, height_limit: 450 }),
      height_limit: 80,
    }).toEqual(
      calcSingle({ ...DEFAULT_INPUTS.bill7, ...site, height_limit: 80 }),
    );
  });

  it("builds to the Bill 7 cap unless a lever asks for more", () => {
    expect(calcParcel("bill7", tall).height_limit).toBe(60);
    expect(calcParcel("bill7", tall, { height_limit: 75 }).height_limit).toBe(
      75,
    );
    expect(calcParcel("bill7", tall, { height_limit: 30 }).height_limit).toBe(
      30,
    );
  });
});

// ── Open-space bonus (§ 21-3.120-2(c)) ─────────────────────────────────────

describe("open-space bonus", () => {
  const bmx4: Parcel = { lot_sqft: 20000, zone_class: "BMX-4", height: 200 };

  it("tops business FAR up to the district ceiling, never below zero", () => {
    expect(OPEN_SPACE_FAR_CEILING).toEqual({
      "B-2": 3.5,
      "BMX-3": 3.5,
      "BMX-4": 7.5,
    });
    expect(openSpaceBonusOver("BMX-4", 4.0)).toBe(3.5);
    expect(openSpaceBonusOver("B-2", 2.5)).toBe(1.0);
    expect(openSpaceBonusOver("B-2", 5.0)).toBe(0);
    expect(openSpaceBonusOver("A-2", 3.0)).toBe(0);
    // one sqft of plaza for every five of bonus floor area
    expect(lotAfterOpenSpace(20000, 3.5)).toBe(6000);
    expect(lotAfterOpenSpace(20000)).toBe(20000);
  });

  it("applies in Standard, Before Ord. 26-7 and 201H, not Bill 7", () => {
    for (const program of ["bill6", "standard", "h201"] as const) {
      const envelope = pathwayEnvelope(program, bmx4);
      expect(envelope, program).toMatchObject({
        max_far: 7.5,
        open_space_bonus: 3.5,
      });
      expect(parcelInputs(program, bmx4).open_space_bonus, program).toBe(3.5);
      // the plaza stays set aside when the FAR lever is overridden
      expect(
        parcelInputs(program, bmx4, { max_far: 5 }).open_space_bonus,
        program,
      ).toBe(3.5);
    }
    expect(pathwayEnvelope("bill7", bmx4).open_space_bonus).toBeUndefined();
  });

  it("never applies under PD-T", () => {
    for (const tier of TIERS) {
      expect(
        pathwayEnvelope(
          "tod",
          { ...bmx4, zone_class: "BMX-3", tod_regime: "pdt", slu_urban: true },
          { tier },
        ).open_space_bonus ?? 0,
      ).toBe(0);
    }
  });
});

// ── TOD pathway (§ 21-9.100-5) ─────────────────────────────────────────────

// Real TOD parcels from analytics' gauge data, one per case, plus synthetic
// ones for the gates no real parcel hits.
const TOD = {
  ipdtCore: {
    tmk: "15005040",
    zone_class: "BMX-3",
    lot_sqft: 20071,
    height: 200,
    tod_regime: "ipdt",
    slu_urban: true,
    station_area: "Downtown",
    tod_precinct: "core",
  },
  ipdtTiz: {
    tmk: "12001092",
    zone_class: "BMX-3",
    lot_sqft: 20898,
    height: 200,
    tod_regime: "ipdt",
    slu_urban: true,
    station_area: "Kalihi",
    tod_precinct: "tiz",
  },
  ipdtNoPlanFar: {
    tmk: "11010009",
    zone_class: "B-2",
    lot_sqft: 123676,
    height: 60,
    tod_regime: "ipdt",
    slu_urban: true,
    station_area: "Airport",
    tod_precinct: "core",
  },
  pdtMapBonus: {
    tmk: "94010101",
    zone_class: "BMX-3",
    lot_sqft: 32588,
    height: 60,
    tod_regime: "pdt",
    slu_urban: true,
    tod_map_bonus_height: 60,
    station_area: "Waipahu",
    tod_precinct: "tiz",
  },
  smallLot: {
    tmk: "12001009",
    zone_class: "BMX-3",
    lot_sqft: 9557,
    height: 200,
    tod_regime: "ipdt",
    slu_urban: true,
    station_area: "Kalihi",
    tod_precinct: "tiz",
  },
  notUrban: {
    tmk: "91016183",
    zone_class: "BMX-3",
    lot_sqft: 68825,
    height: 90,
    tod_regime: "ipdt",
    slu_urban: false,
    tod_map_bonus_height: 120,
    station_area: "East Kapolei",
    tod_precinct: "tiz",
  },
  // synthetic
  pdtNoMapBonus: {
    lot_sqft: 30000,
    zone_class: "BMX-3",
    height: 60,
    tod_regime: "pdt",
    slu_urban: true,
  },
  ineligibleZone: {
    lot_sqft: 30000,
    zone_class: "R-5",
    height: 30,
    tod_regime: "ipdt",
    slu_urban: true,
  },
  pdtIndustrial: {
    lot_sqft: 30000,
    zone_class: "I-2",
    height: 60,
    tod_regime: "pdt",
    slu_urban: true,
  },
  pdtImx1: {
    lot_sqft: 30000,
    zone_class: "IMX-1",
    height: 60,
    tod_regime: "pdt",
    slu_urban: true,
    tod_map_bonus_height: 90,
  },
  ipdtIndustrial: {
    lot_sqft: 30000,
    zone_class: "I-2",
    height: 60,
    tod_regime: "ipdt",
    slu_urban: true,
    station_area: "Airport",
    tod_precinct: "tiz",
  },
  outside: { lot_sqft: 30000, zone_class: "BMX-3", height: 60 },
} satisfies Record<string, Parcel>;

const TIERS = ["base", "minor_sd", "major_sd", "with_benefits"] as const;

describe("TOD pathway", () => {
  it("applies every eligibility gate, with a reason", () => {
    expect(todIneligibleReason(TOD.ipdtCore)).toBeNull();
    expect(todIneligibleReason(TOD.pdtMapBonus)).toBeNull();
    expect(todIneligibleReason(TOD.outside)).toMatch(
      /outside every TOD special district/,
    );
    expect(todIneligibleReason(TOD.ineligibleZone)).toMatch(
      /not an eligible district/,
    );
    expect(todIneligibleReason(TOD.smallLot)).toMatch(/20,000 sqft minimum/);
    expect(todIneligibleReason(TOD.notUrban)).toMatch(/urban district/);
    // industrial zones are eligible districts; whether housing is allowed is
    // a separate question (not applicable, below)
    expect(todIneligibleReason(TOD.pdtIndustrial)).toBeNull();
  });

  it("marks housing not applicable where the zone does not allow it at the tier", () => {
    // I-1/I-2/I-3 under PD-T: never
    for (const tier of TIERS) {
      expect(todNotApplicableReason(TOD.pdtIndustrial, tier)).toMatch(
        /not permitted .* under PD-T/,
      );
      expect(pathwayEnvelope("tod", TOD.pdtIndustrial, { tier })).toMatchObject(
        { status: "not_applicable", max_units: 0 },
      );
    }
    // IMX-1 under PD-T: from a minor permit up
    expect(todNotApplicableReason(TOD.pdtImx1, "base")).toMatch(
      /minor special district permit/,
    );
    for (const tier of ["minor_sd", "major_sd", "with_benefits"] as const) {
      expect(todNotApplicableReason(TOD.pdtImx1, tier)).toBeNull();
    }
    // industrial under IPD-T: approval only (BMX-3 uses); permits count as base
    for (const tier of ["base", "minor_sd", "major_sd"] as const) {
      expect(todNotApplicableReason(TOD.ipdtIndustrial, tier)).toMatch(
        /needs IPD-T approval/,
      );
    }
    expect(
      todNotApplicableReason(TOD.ipdtIndustrial, "with_benefits"),
    ).toBeNull();
    // and a lot that can't be approved has no housing at any tier
    for (const zone_class of ["I-1", "I-2", "I-3", "IMX-1"]) {
      const small = { ...TOD.ipdtIndustrial, zone_class, lot_sqft: 10000 };
      const notUrban = { ...TOD.ipdtIndustrial, zone_class, slu_urban: false };
      expect(
        todNotApplicableReason(small, "with_benefits"),
        zone_class,
      ).toMatch(/needs IPD-T approval: .*20,000 sqft minimum/);
      expect(
        todNotApplicableReason(notUrban, "with_benefits"),
        zone_class,
      ).toMatch(/needs IPD-T approval: .*urban district/);
      for (const tier of TIERS)
        for (const lot of [small, notUrban]) {
          expect(
            pathwayEnvelope("tod", lot, { tier }),
            `${zone_class} ${tier}`,
          ).toMatchObject({ status: "not_applicable", max_units: 0 });
          expect(
            calcParcel("tod", lot, {}, { tier }).max_units,
            `${zone_class} ${tier}`,
          ).toBe(0);
        }
      // at exactly the minimum, approval is possible
      expect(
        todNotApplicableReason({ ...small, lot_sqft: 20000 }, "with_benefits"),
        zone_class,
      ).toBeNull();
    }
    // a small lot in a zone that allows housing keeps its zoning instead
    expect(
      pathwayEnvelope("tod", TOD.smallLot, { tier: "with_benefits" }).status,
    ).toBe("ineligible");
    // other zones: always applicable
    for (const tier of TIERS)
      expect(todNotApplicableReason(TOD.ipdtCore, tier)).toBeNull();
  });

  it("has no housing on industrial lots outside every TOD district", () => {
    for (const zone_class of ["I-1", "I-2", "I-3", "IMX-1"]) {
      const lot: Parcel = { ...TOD.outside, zone_class };
      for (const tier of TIERS) {
        expect(
          todNotApplicableReason(lot, tier),
          `${zone_class} ${tier}`,
        ).toMatch(/not permitted in .* \(Table 21-5\.1\)/);
        expect(
          pathwayEnvelope("tod", lot, { tier }),
          `${zone_class} ${tier}`,
        ).toMatchObject({ status: "not_applicable", max_units: 0 });
        expect(
          calcParcel("tod", lot, {}, { tier }).max_units,
          `${zone_class} ${tier}`,
        ).toBe(0);
        // levers can't bring it back
        expect(
          calcParcel("tod", lot, { max_far: 9, height_limit: 300 }, { tier })
            .max_units,
          `${zone_class} ${tier}`,
        ).toBe(0);
      }
      // no recorded height still comes first
      expect(
        pathwayEnvelope("tod", { ...lot, height: 0 }).status,
        zone_class,
      ).toBe("not_modeled");
    }
    // other zones outside the districts keep their base zoning
    for (const tier of TIERS) {
      expect(todNotApplicableReason(TOD.outside, tier), tier).toBeNull();
      expect(pathwayEnvelope("tod", TOD.outside, { tier }).status, tier).toBe(
        "ineligible",
      );
      expect(
        calcParcel("tod", TOD.outside, {}, { tier }).max_units,
        tier,
      ).toBeGreaterThan(0);
    }
  });

  it("needs the state urban district for PD-T and IPD-T approval, not for special district permits", () => {
    // § 21-9.100-5(b)(4) is IPD-T's; DPP's instructions add it for PD-T
    // approval; § 21-9.100-8 and Table 21-9.8 have none
    const urban: Parcel = {
      ...TOD.pdtMapBonus,
      zone_class: "BMX-3",
      lot_sqft: 30000,
    };
    const notUrban: Parcel = { ...urban, slu_urban: false };
    for (const tier of ["minor_sd", "major_sd"] as const) {
      const env = pathwayEnvelope("tod", notUrban, { tier });
      expect(env, tier).toEqual(pathwayEnvelope("tod", urban, { tier }));
      expect(env.status, tier).toBe("eligible");
    }
    // PD-T approval can't be had, so the lot falls back to a major permit
    expect(
      pathwayEnvelope("tod", notUrban, { tier: "with_benefits" }),
    ).toMatchObject({
      ...pathwayEnvelope("tod", notUrban, { tier: "major_sd" }),
      status: "eligible",
      tod_permit: "sd_major",
    });
    // IPD-T has no special district permits, so the urban rule still applies
    expect(
      pathwayEnvelope("tod", TOD.notUrban, { tier: "with_benefits" }).status,
    ).toBe("ineligible");
  });

  it("caps IMX-1 under PD-T at 10 units on lots that can't get the permit", () => {
    // a small lot, and a lot outside the urban district, fall back to a major
    // permit at PD-T Approval, still at most 10 units
    const small = { ...TOD.pdtImx1, lot_sqft: 10000 };
    const notUrban = { ...TOD.pdtImx1, lot_sqft: 95000, slu_urban: false };
    for (const lot of [small, notUrban]) {
      const env = pathwayEnvelope("tod", lot, { tier: "with_benefits" });
      expect(env).toMatchObject({
        status: "eligible",
        tod_permit: "sd_major",
        max_units: IMX1_PDT_MAX_UNITS,
      });
      // minor and major permits have no lot minimum or urban rule
      for (const tier of ["minor_sd", "major_sd"] as const)
        expect(pathwayEnvelope("tod", lot, { tier }), tier).toMatchObject({
          status: "eligible",
          max_units: IMX1_PDT_MAX_UNITS,
        });
      for (const tier of ["minor_sd", "major_sd", "with_benefits"] as const) {
        const units = calcParcel("tod", lot, {}, { tier }).max_units;
        expect(units, tier).toBeGreaterThan(0);
        expect(units, tier).toBeLessThanOrEqual(IMX1_PDT_MAX_UNITS);
      }
    }
    // base still has no housing
    for (const lot of [small, notUrban])
      expect(pathwayEnvelope("tod", lot, { tier: "base" })).toMatchObject({
        status: "not_applicable",
        max_units: 0,
      });
    // the cap is IMX-1's only: a small PD-T lot in another zone has none
    expect(
      pathwayEnvelope(
        "tod",
        { ...small, zone_class: "BMX-3" },
        { tier: "with_benefits" },
      ).max_units,
    ).toBeUndefined();
  });

  it("caps IMX-1 under PD-T at 10 units", () => {
    expect(IMX1_PDT_MAX_UNITS).toBe(10);
    for (const tier of ["minor_sd", "major_sd", "with_benefits"] as const) {
      expect(pathwayEnvelope("tod", TOD.pdtImx1, { tier }).max_units).toBe(10);
      expect(
        calcParcel("tod", TOD.pdtImx1, {}, { tier }).max_units,
      ).toBeLessThanOrEqual(10);
    }
    // IPD-T has no unit cap
    expect(
      pathwayEnvelope(
        "tod",
        { ...TOD.pdtImx1, tod_regime: "ipdt" },
        { tier: "with_benefits" },
      ).max_units,
    ).toBeUndefined();
  });

  it("keeps an ineligible parcel at its base FAR and zoned height", () => {
    for (const parcel of [
      TOD.outside,
      TOD.smallLot,
      TOD.notUrban,
      TOD.ineligibleZone,
    ]) {
      const envelope = pathwayEnvelope("tod", parcel);
      expect(envelope.status).toBe("ineligible");
      expect(envelope.max_far).toBe(
        baseFar(parcel.zone_class, parcel.lot_sqft),
      );
      expect(envelope.height_limit).toBe(parcel.height);
    }
  });

  it("builds PD-T to underlying zoning at base, then the permit ladder", () => {
    const p = TOD.pdtNoMapBonus;
    const env = (tier: (typeof TIERS)[number], generous_height?: boolean) =>
      pathwayEnvelope("tod", p, { tier, generous_height });
    // base: underlying zoning, no open-space bonus in a special district
    expect(env("base")).toMatchObject({
      status: "eligible",
      far_source: "base",
      height_source: "base",
      height_limit: 60,
    });
    expect(env("base").max_far).toBe(baseFar(p.zone_class, p.lot_sqft));
    // minor and major permits share the minor FAR; heights +60 / +120
    expect(env("minor_sd")).toMatchObject({
      far_source: "pdt_ladder",
      height_source: "pdt_minor_sd",
      height_limit: 120,
    });
    expect(env("major_sd")).toMatchObject({
      height_source: "pdt_major_sd",
      height_limit: 180,
    });
    expect(env("minor_sd").max_far).toBe(
      calcFarPdt(p.zone_class, p.lot_sqft, "minor_sd"),
    );
    expect(env("major_sd").max_far).toBe(env("minor_sd").max_far);
    // approval: the PD-T FAR; with no parenthetical, the zoned height
    // (strict, § 21-9.100-10(c)(2)) unless the generous reading is asked for
    expect(env("with_benefits").max_far).toBe(
      calcFarPdt(p.zone_class, p.lot_sqft, "pdt"),
    );
    expect(env("with_benefits")).toMatchObject({
      height_limit: 60,
      height_source: "base",
    });
    expect(env("with_benefits", true)).toMatchObject({
      height_limit: 180,
      height_source: "pdt_major_sd",
    });
    // a parenthetical caps the permits and is the approval height
    const m = TOD.pdtMapBonus; // zoned 60, parenthetical 60
    for (const tier of TIERS)
      expect(pathwayEnvelope("tod", m, { tier }).height_limit).toBe(60);
    expect(
      pathwayEnvelope("tod", m, { tier: "with_benefits" }).height_source,
    ).toBe("pdt_map_bonus");
    // minor and major permits need no 20,000 sqft lot; approval does, so a
    // small lot at PD-T Approval gets the major permit instead
    const small = { ...p, lot_sqft: 9000 };
    expect(pathwayEnvelope("tod", small, { tier: "minor_sd" }).status).toBe(
      "eligible",
    );
    expect(
      pathwayEnvelope("tod", small, { tier: "with_benefits" }),
    ).toMatchObject({
      status: "eligible",
      tod_permit: "sd_major",
      max_far: pathwayEnvelope("tod", small, { tier: "major_sd" }).max_far,
      height_limit: pathwayEnvelope("tod", small, { tier: "major_sd" })
        .height_limit,
    });
  });

  it("builds IPD-T to zoning plus the open-space bonus at base, and the formula or plan on approval", () => {
    const p = TOD.ipdtCore;
    const plan = todPlanCeiling(p.station_area, p.tod_precinct);
    const base = pathwayEnvelope("tod", p, { tier: "base" });
    const full = pathwayEnvelope("tod", p, { tier: "with_benefits" });
    expect(base).toMatchObject({
      far_source: "base",
      height_source: "base",
      height_limit: p.height,
    });
    expect(base.max_far).toBe(
      baseFar(p.zone_class, p.lot_sqft) + openSpaceBonus(p.zone_class),
    );
    expect(base.open_space_bonus).toBe(openSpaceBonus(p.zone_class));
    // minor and major permits don't exist outside a special district
    for (const tier of ["minor_sd", "major_sd"] as const) {
      expect(pathwayEnvelope("tod", p, { tier })).toEqual(base);
    }
    expect(plan.far).not.toBeNull();
    expect(full.far_source).toBe("plan_ceiling");
    expect(full.max_far).toBe(plan.far);
    // the plan's FAR replaces the formula, so no plaza is set aside
    expect(full.open_space_bonus).toBe(0);
    // where the plan sets no FAR, the formula applies, with its bonus
    const noPlan = pathwayEnvelope("tod", TOD.ipdtNoPlanFar, {
      tier: "with_benefits",
    });
    expect(noPlan.far_source).toBe("ipdt_formula");
    expect(noPlan.max_far).toBe(
      calcFarTod("B-2", TOD.ipdtNoPlanFar.lot_sqft, openSpaceBonus("B-2")),
    );
    expect(noPlan).toMatchObject({
      height_source: "ipdt_doubling",
      height_limit: 120,
    });
  });

  it("never lets a plan's height cap fall below the zoned height", () => {
    for (const parcel of [TOD.ipdtCore, TOD.ipdtTiz, TOD.ipdtNoPlanFar]) {
      for (const tier of ["base", "with_benefits"] as const) {
        expect(
          pathwayEnvelope("tod", parcel, { tier }).height_limit,
        ).toBeGreaterThanOrEqual(parcel.height);
      }
    }
  });

  it("passes the open-space bonus for IPD-T only, and counts the ground it uses", () => {
    const ipdt = TOD.ipdtTiz;
    expect(parcelInputs("tod", ipdt).open_space_bonus).toBe(
      openSpaceBonus(ipdt.zone_class),
    );
    expect(
      parcelInputs("tod", ipdt, {}, { density_bonus: 1.5 }).open_space_bonus,
    ).toBe(1.5);
    expect(parcelInputs("tod", TOD.pdtMapBonus).open_space_bonus).toBe(0);
    expect(todOpenSpaceCostSqft(ipdt, 1.5)).toBe((1.5 * ipdt.lot_sqft) / 5);
    expect(todOpenSpaceCostSqft(TOD.pdtMapBonus, 1.5)).toBe(0);
  });

  it("results for every TOD case match the snapshot", () => {
    const results = Object.entries(TOD).flatMap(([name, parcel]) =>
      TIERS.map((tier) => {
        const output = calcParcel("tod", parcel, {}, { tier });
        return {
          case: name,
          tier,
          envelope: pathwayEnvelope("tod", parcel, { tier }),
          level: overallLevel(output),
          output,
        };
      }),
    );
    expect(rounded(results)).toMatchSnapshot();
  });
});

// ── TOD rules and the TOD pro forma, tested directly ───────────────────────

describe("TOD rules", () => {
  it("gates the IPD-T bonuses on district and the 20,000 sqft minimum", () => {
    expect(TOD_MIN_LOT_SQFT).toBe(20000);
    expect(todEligible("BMX-3", 20000)).toBe(true);
    expect(todEligible("BMX-3", 19999)).toBe(false);
    expect(todEligible("R-5", 50000)).toBe(false);
    for (const zone of TOD_ELIGIBLE_DISTRICTS)
      expect(todEligible(zone, 20000)).toBe(true);
  });

  it("imports BMX-3 uses into every district but BMX-4", () => {
    expect(todUseZone("BMX-4")).toBe("BMX-4");
    for (const zone of ["A-2", "B-2", "BMX-3", "I-2", "IMX-1", "Resort"])
      expect(todUseZone(zone)).toBe("BMX-3");
  });

  it("permits housing everywhere except industrial districts under PD-T", () => {
    expect(residentialUse("A-2", "pdt")).toBe("permitted");
    expect(residentialUse("BMX-3", "ipdt")).toBe("permitted");
    expect(residentialUse("I-2", "ipdt")).toBe("permitted");
    expect(residentialUse("IMX-1", "pdt")).toBe("discretionary");
    for (const zone of ["I-1", "I-2", "I-3"])
      expect(residentialUse(zone, "pdt")).toBe("not_permitted");
  });

  it("sizes the open-space bonus up to the district's FAR ceiling", () => {
    for (const [zone, ceiling] of Object.entries(OPEN_SPACE_FAR_CEILING)) {
      expect(openSpaceBonus(zone)).toBe(Math.max(0, ceiling - baseFar(zone)));
      expect(baseFar(zone) + openSpaceBonus(zone)).toBeGreaterThanOrEqual(
        ceiling,
      );
    }
    // districts without a ceiling get no bonus
    for (const zone of ["A-2", "AMX-3", "I-2", "Resort"])
      expect(openSpaceBonus(zone)).toBe(0);
  });

  it("uses the apartment table for A/AMX districts and calcFAR for the rest", () => {
    for (const zone of ["A-1", "A-2", "A-3", "AMX-1", "AMX-2", "AMX-3"]) {
      expect(baseFar(zone, 30000)).toBe(calcFarBill6(zone));
    }
    for (const zone of ["B-2", "BMX-3", "I-2"])
      expect(baseFar(zone, 30000)).toBe(calcFAR(zone, 30000));
  });

  it("doubles FAR after the bonus in business districts and before it elsewhere, capped at 7.5", () => {
    const lot = 30000;
    // too small: no TOD bonus at all
    expect(calcFarTod("BMX-3", 10000)).toBe(baseFar("BMX-3", 10000));
    // B/BMX/IMX: 2 x (base + bonus)
    expect(calcFarTod("B-2", lot, 1)).toBe(
      Math.min(2 * (baseFar("B-2", lot) + 1), TOD_MAX_FAR),
    );
    // apartment districts: 2 x base + bonus
    expect(calcFarTod("A-2", lot, 1)).toBe(
      Math.min(2 * baseFar("A-2", lot) + 1, TOD_MAX_FAR),
    );
    // the default bonus is the district's open-space bonus
    expect(calcFarTod("BMX-3", lot)).toBe(
      calcFarTod("BMX-3", lot, openSpaceBonus("BMX-3")),
    );
    // nothing exceeds the cap without a plan
    for (const zone of TOD_ELIGIBLE_DISTRICTS) {
      expect(calcFarTod(zone, lot)).toBeLessThanOrEqual(TOD_MAX_FAR);
      expect(calcFarTod(zone, lot, 5)).toBeLessThanOrEqual(TOD_MAX_FAR);
    }
  });

  it("lets a station-area plan raise FAR above the cap but never lower it", () => {
    const capped = calcFarTod("BMX-4", 30000);
    expect(calcFarTod("BMX-4", 30000, undefined, 10)).toBe(10);
    expect(calcFarTod("BMX-4", 30000, undefined, 1)).toBe(capped);
    // and a plan does nothing for an ineligible lot
    expect(calcFarTod("BMX-4", 10000, undefined, 10)).toBe(
      baseFar("BMX-4", 10000),
    );
  });

  it("follows the PD-T FAR ladder for each district family", () => {
    const lot = 30000;
    for (const zone of ["B-2", "BMX-3"]) {
      expect(calcFarPdt(zone, lot, "minor_sd")).toBe(3.5);
      expect(calcFarPdt(zone, lot, "major_sd")).toBe(3.5);
      expect(calcFarPdt(zone, lot, "pdt")).toBe(7.0);
    }
    for (const zone of ["A-2", "AMX-3", "I-2", "IMX-1"]) {
      expect(calcFarPdt(zone, lot, "minor_sd")).toBeCloseTo(
        1.2 * baseFar(zone, lot),
        12,
      );
      expect(calcFarPdt(zone, lot, "pdt")).toBe(2 * baseFar(zone, lot));
    }
    // not on the ladder: base FAR on every route
    for (const route of ["base", "minor_sd", "major_sd", "pdt"] as const) {
      expect(calcFarPdt("Resort", lot, route)).toBe(baseFar("Resort", lot));
    }
    expect(calcFarPdt("BMX-3", lot)).toBe(7.0); // defaults to the PD-T route
  });

  it("follows the PD-T height ladder", () => {
    expect(todHeightPdt(60, "base")).toBe(60);
    // +60 ft or double, whichever is lower
    expect(todHeightPdt(40, "minor_sd")).toBe(80);
    expect(todHeightPdt(200, "minor_sd")).toBe(260);
    // +120 ft or triple, whichever is lower
    expect(todHeightPdt(40, "major_sd")).toBe(120);
    expect(todHeightPdt(200, "major_sd")).toBe(320);
    // the parenthetical caps the permits, but never below the zoned height
    expect(todHeightPdt(40, "major_sd", 90)).toBe(90);
    expect(todHeightPdt(60, "minor_sd", 45)).toBe(60);
    // PD-T approval: the map's bonus height, else the major permit height
    // (the envelope applies the strict reading, the zoned height, by default)
    expect(todHeightPdt(60, "pdt", 150)).toBe(150);
    expect(todHeightPdt(60, "pdt")).toBe(180);
    expect(todHeightPdt(60)).toBe(180);
  });

  it("doubles height to at most 450 ft without a plan, and keeps a higher zoned height under one", () => {
    expect(TOD_MAX_HEIGHT_FT).toBe(450);
    expect(todHeightLimit("BMX-3", 30000, 60)).toBe(120);
    expect(todHeightLimit("BMX-3", 30000, 300)).toBe(450);
    expect(todHeightLimit("BMX-3", 30000, 60, 250)).toBe(250);
    expect(todHeightLimit("BMX-3", 30000, 300, 250)).toBe(300);
    // ineligible: the zoned height, plan or not
    expect(todHeightLimit("BMX-3", 10000, 60, 250)).toBe(60);
    expect(todHeightLimit("R-5", 30000, 30)).toBe(30);
  });

  it("reads plan ceilings by station area and precinct", () => {
    expect(todPlanCeiling(null, "core")).toEqual({
      far: null,
      height: null,
      approximate: false,
    });
    expect(todPlanCeiling("Nowhere", "tiz")).toEqual({
      far: null,
      height: null,
      approximate: false,
    });
    const ala = TOD_PLAN_STANDARDS["Ala Moana"];
    expect(todPlanCeiling("Ala Moana", "core")).toEqual({
      far: ala.core_max_far,
      height: ala.core_max_height,
      approximate: true,
    });
    expect(todPlanCeiling("Ala Moana", "tiz")).toEqual({
      far: ala.tiz_max_far,
      height: ala.tiz_max_height,
      approximate: true,
    });
  });

  it("has plan standards that make sense", () => {
    for (const [area, std] of Object.entries(TOD_PLAN_STANDARDS)) {
      expect(std.source, area).toBeTruthy();
      for (const value of [
        std.core_max_far,
        std.tiz_max_far,
        std.core_max_height,
        std.tiz_max_height,
      ]) {
        if (value != null) expect(value, area).toBeGreaterThan(0);
      }
      // the core precinct, nearer the station, is never held lower than the TIZ
      if (std.core_max_far != null && std.tiz_max_far != null)
        expect(std.core_max_far, area).toBeGreaterThanOrEqual(std.tiz_max_far);
      if (std.core_max_height != null && std.tiz_max_height != null)
        expect(std.core_max_height, area).toBeGreaterThanOrEqual(
          std.tiz_max_height,
        );
    }
  });
});

describe("TOD model", () => {
  const site: SliderInputs = {
    program: "tod",
    zone_class: "BMX-3",
    lot_sqft: 30000,
    height_limit: 200,
  };

  it("assumes 18 months of permitting unless told otherwise", () => {
    const output = calcSingle(site);
    expect(output.permitting_months).toBe(18);
    expect(output).toEqual(calcSingle({ ...site, permitting_months: 18 }));
    expect(
      calcSingle({ ...site, permitting_months: 12 }).permitting_months,
    ).toBe(12);
  });

  it("has no affordable-unit requirement", () => {
    for (const extra of [{}, { zone_class: "A-2" }, { include_retail: true }]) {
      const output = calcSingle({ ...site, ...extra });
      expect(output.max_units).toBeGreaterThan(0);
      expect(output.affordable_units).toBe(0);
      expect(output.afd_rent_units).toBe(0);
      expect(output.afd_sale_units).toBe(0);
    }
  });

  it("takes its FAR from the TOD formula unless max_far is given", () => {
    expect(calcSingle(site).buildable_sqft).toBeLessThanOrEqual(
      calcFarTod("BMX-3", 30000) * 30000,
    );
    expect(
      calcSingle({ ...site, max_far: 1 }).buildable_sqft,
    ).toBeLessThanOrEqual(30000);
  });

  it("builds less when the open-space bonus uses ground and coverage binds", () => {
    // low height so lot coverage, not FAR, sets the building
    // the TOD calculator itself, which takes the bonus as given (calcSingle
    // would choose; see "open-space bonus")
    const tight: SliderInputs = { ...site, height_limit: 30, max_far: 7 };
    const without = calcTodSingle({ ...tight, open_space_bonus: 0 });
    const withBonus = calcTodSingle({ ...tight, open_space_bonus: 1.5 });
    expect(withBonus.buildable_sqft).toBeLessThan(without.buildable_sqft);
    // no bonus is the same as leaving it out
    expect(calcTodSingle(tight)).toEqual(without);
    // the bonus can't take more than the whole lot
    expect(
      calcTodSingle({ ...tight, open_space_bonus: 100 }).buildable_sqft,
    ).toBe(0);
    // calcSingle keeps the bigger building here
    expect(
      calcSingle({ ...tight, open_space_bonus: 1.5 }).open_space_bonus,
    ).toBe(0);
  });

  it("puts retail in industrial districts through the imported BMX-3 uses", () => {
    const industrial = calcSingle({
      ...site,
      zone_class: "I-2",
      include_retail: true,
    });
    expect(industrial.net_commercial_sqft).toBeGreaterThan(0);
    // retail is a share of the ground floor: doubling the share doubles it
    const doubled = calcSingle({
      ...site,
      zone_class: "I-2",
      include_retail: true,
      retail_share: 0.2,
    });
    expect(doubled.net_commercial_sqft).toBeCloseTo(
      2 * industrial.net_commercial_sqft,
      6,
    );
    expect(calcSingle({ ...site, zone_class: "I-2" }).net_commercial_sqft).toBe(
      0,
    );
  });
});

// ── BWS water charges: WSFC and new meter cost ────────────────────────────

describe("BWS water charges", () => {
  const fees = (
    max_units: number,
    water_chargeable_units: number,
    living_stories: number,
    fu_per_unit: number,
  ) =>
    calcWaterFees({
      max_units,
      water_chargeable_units,
      living_stories,
      fu_per_unit,
    });

  it("prices WSFC at the low-rise rate up to 3 stories and the high-rise rate above", () => {
    expect(wsfcCategory(1)).toBe("multi_low_rise");
    expect(wsfcCategory(3)).toBe("multi_low_rise");
    expect(wsfcCategory(4)).toBe("multi_high_rise");
    expect(WSFC_PER_FU.multi_low_rise).toBe(271.27);
    expect(WSFC_PER_FU.multi_high_rise).toBe(204.12);
  });

  it("matches the spec's charge per dwelling unit", () => {
    const perUnit = (fu: number, stories: number) =>
      Math.round((fees(100, 100, stories, fu).wsfc / 100) * 100) / 100;
    expect(perUnit(7.5, 3)).toBe(2034.53);
    expect(perUnit(7.5, 4)).toBe(1530.9);
    expect(perUnit(9.8, 3)).toBe(2658.45);
    expect(perUnit(9.8, 4)).toBe(2000.38);
    expect(perUnit(11.4, 3)).toBe(3092.48);
    expect(perUnit(11.4, 4)).toBe(2326.97);
  });

  it("reproduces BWS's worked examples, with no common-area fixtures", () => {
    expect(fees(10, 10, 3, 13.8).total_fu).toBeCloseTo(138, 9);
    expect(fees(30, 30, 3, 13.8).total_fu).toBeCloseTo(414, 9);
    expect(fees(40, 40, 8, 12.9).total_fu).toBeCloseTo(516, 9);
    expect(fees(100, 100, 8, 12.9).total_fu).toBeCloseTo(1290, 9);
  });

  it("charges at least 20 fixture units", () => {
    expect(fees(2, 2, 2, 7.5).wsfc).toBeCloseTo(20 * 271.27, 9);
  });

  it("assigns fixture units by baths per unit type, blended over the mix", () => {
    expect(mixFixtureUnits("studio_100")).toBe(7.5);
    expect(mixFixtureUnits("one_bb_100")).toBe(7.5);
    expect(mixFixtureUnits("two_bb_100")).toBe(9.8);
    expect(mixFixtureUnits("one_br50_2br50")).toBeCloseTo((7.5 + 9.8) / 2, 12);
  });

  it("sizes the fire meter by residential stories", () => {
    expect([1, 3, 4, 6, 7, 30].map(fireMeterSize)).toEqual([
      "4",
      "4",
      "6",
      "6",
      "8",
      "8",
    ]);
    expect(fees(10, 10, 3, 7.5).water_meter).toBe(FIRE_METER_CHARGE["4"]);
    expect(fees(10, 10, 5, 7.5).water_meter).toBe(FIRE_METER_CHARGE["6"]);
    expect(fees(10, 10, 12, 7.5).water_meter).toBe(FIRE_METER_CHARGE["8"]);
  });

  it("waives WSFC on the waived units' fixture units and the meter by their share of units", () => {
    const some = fees(100, 40, 8, 7.5);
    expect(some.wsfc).toBeCloseTo(40 * 7.5 * 204.12, 6);
    expect(some.water_meter).toBeCloseTo(FIRE_METER_CHARGE["8"] * 0.4, 9);
    // a fully waived project pays nothing, not even the 20 FU minimum
    expect(fees(50, 0, 3, 9.8)).toMatchObject({ wsfc: 0, water_meter: 0 });
    expect(fees(0, 0, 0, 7.5)).toEqual({
      wsfc: 0,
      water_meter: 0,
      total_fu: 0,
    });
  });

  it("counts the stories built, not the stories the height allows", () => {
    // 15 floors allowed, but the floor area fills 3.5 plates
    expect(livingStories(35000, 10000 * 15, 12000 * 15, 15)).toBe(4);
    expect(livingStories(30000, 30000, 40000, 3)).toBe(3);
    expect(livingStories(0, 30000, 40000, 3)).toBe(0);
  });

  it("follows the Impact Fees toggle", () => {
    const site: SliderInputs = {
      program: "h201",
      zone_class: "A-2",
      lot_sqft: 40000,
      height_limit: 60,
    };
    const exempt = calcSingle({ ...site, waivable_fee_basis: "none" });
    const market = calcSingle({ ...site, waivable_fee_basis: "market_units" });
    const all = calcSingle({ ...site, waivable_fee_basis: "all_units" });
    expect(exempt.affordable_units).toBeGreaterThan(0);
    expect(market.soft_cost).toBeGreaterThan(exempt.soft_cost);
    expect(all.soft_cost).toBeGreaterThan(market.soft_cost);
    // the envelope never moves with the toggle
    expect(all.max_units).toBe(exempt.max_units);
  });

  it("charges Bill 7 only when the toggle is set to all units", () => {
    const site: SliderInputs = {
      program: "bill7",
      zone_class: "A-2",
      lot_sqft: 10000,
      height_limit: 40,
    };
    const byDefault = calcSingle(site);
    expect(calcSingle({ ...site, waivable_fee_basis: "none" })).toEqual(
      byDefault,
    );
    expect(
      calcSingle({ ...site, waivable_fee_basis: "all_units" }).soft_cost,
    ).toBeGreaterThan(byDefault.soft_cost);
  });

  it("caps the affordable waiver at 500 units per project", () => {
    expect(WSFC_WAIVER_UNIT_CAP).toBe(500);
    // 800 units, 600 affordable, waived on Market Units Only: 500 are waived, 300 pay
    const soft = (affordable_units: number) =>
      calcSoftCosts({
        hard_cost: 1e8,
        lot_sqft: 40000,
        max_units: 800,
        affordable_units,
        excavation_depth: 5,
        park: "none",
        park_area: 0,
        land_cost_per_sqft: 0,
        waivable_fee_basis: "market_units",
        impact_fee_per_unit: 0,
        living_stories: 20,
        fu_per_unit: 7.5,
      });
    expect(soft(600).wsfc).toBeCloseTo(300 * 7.5 * 204.12, 6);
    expect(soft(600).water_meter).toBeCloseTo(
      (FIRE_METER_CHARGE["8"] * 300) / 800,
      9,
    );
    // under the cap, every affordable unit is waived
    expect(soft(400).wsfc).toBeCloseTo(400 * 7.5 * 204.12, 6);
  });
});

// ── Parking (surface lot, ground floor, podium) and height step-backs ───────

describe("parking", () => {
  const flat = (floors: number, plate: number) =>
    new Array<number>(floors).fill(plate);
  const env = (plates: number[], parking_ratio: number, far_cap = 1e9) =>
    podiumEnvelope({
      plates,
      far_cap,
      retail_cap: 0,
      retail_share: 0.1,
      unit_size: 500,
      parking_ratio,
    });

  it("uses the documented costs and stall sizes", () => {
    expect(PARKING.stall_sqft).toBe(330);
    expect(PARKING.cost_per_sqft).toBe(190);
    expect(PARKING.surface_stall_sqft).toBe(360);
    expect(PARKING.surface_cost_per_sqft).toBe(30);
    expect(calcParkingIncome(10)).toBe(10 * 100 * 12);
  });

  it("defaults to a flat ratio by pathway", () => {
    expect(DEFAULT_INPUTS.bill6.parking_ratio).toBe(0.95);
    expect(DEFAULT_INPUTS.standard.parking_ratio).toBe(0.95);
    expect(DEFAULT_INPUTS.h201.parking_ratio).toBe(0.9);
    expect(DEFAULT_INPUTS.bill7.parking_ratio).toBe(0.35);
    expect(DEFAULT_INPUTS.tod.parking_ratio).toBe(0.9);
  });

  it("defaults every pathway to half studio, half one-bedroom", () => {
    for (const program of PROGRAMS)
      expect(DEFAULT_INPUTS[program].unit_type, program).toBe("studio50_1br50");
  });

  it("falls back to the same unit mix, and Bill 7 and TOD to the same ratio, when calcSingle gets neither", () => {
    const site = {
      lot_sqft: 20000,
      zone_class: "BMX-3",
      height_limit: 60,
      max_far: 3,
    };
    for (const program of PROGRAMS) {
      const inputs = { ...DEFAULT_INPUTS[program], ...site };
      const withParking = program === "bill7" || program === "tod";
      const { unit_type, ...noMix } = inputs;
      expect(calcSingle(noMix).max_units, program).toBe(
        calcSingle(inputs).max_units,
      );
      if (withParking) {
        const { parking_ratio, ...noRatio } = inputs;
        expect(calcSingle(noRatio).parking_stalls, program).toBe(
          calcSingle(inputs).parking_stalls,
        );
      }
    }
  });

  it("builds a surface lot when the stalls fit beside a slimmer building", () => {
    // 6,000 sf over 3 floors needs a 2,000 sf footprint, leaving 3,000 sf open
    const e = env(flat(3, 5000), 0.5, 6000);
    expect(e).toMatchObject({
      units: 9,
      stalls: 5,
      podium_levels: 0,
      lobby_sqft: 0,
    });
    expect(e.parking_sqft).toBe(5 * 360);
    expect(e.parking_cost).toBe(5 * 360 * 30);
  });

  it("puts stalls on the ground floor and housing on the rest of it", () => {
    const e = env(flat(3, 6000), 0.05, 20000);
    // 0.05 x 28 = 1.4 stalls, rounded to 1 (§ 21-6.20(b)(1))
    expect(e).toMatchObject({
      units: 28,
      stalls: 1,
      podium_levels: 0,
      lobby_sqft: 0,
    });
    // two upper floors plus what the stall leaves on the ground floor
    expect(e.residential_sqft).toBe(12000 + 6000 - 330);
    expect(e.parking_cost).toBe(330 * 190);
  });

  it("caps units by stalls rather than adding an empty podium", () => {
    // the ground floor holds 18 stalls; 19 units would need 19
    const e = env(flat(3, 6000), 1, 20000);
    expect(e).toMatchObject({ units: 18, stalls: 18, podium_levels: 0 });
    expect(env(flat(3, 6000), 1.5, 20000)).toMatchObject({
      units: 12,
      stalls: 18,
      podium_levels: 0,
    });
  });

  it("charges podium floors whole and makes a too-small ground remainder a lobby", () => {
    const e = env(flat(10, 10000), 0.25);
    expect(e).toMatchObject({ units: 128, stalls: 32, podium_levels: 1 });
    // 30 ground stalls leave 100 sf, too small for a 625 sf unit
    expect(e.lobby_sqft).toBe(100);
    expect(e.parking_sqft).toBe(30 * 330 + 10000);
    expect(e.parking_cost).toBe((30 * 330 + 10000) * 190);
  });

  it("never gives more units for more parking, never exceeds the height limit, and parks every unit", () => {
    for (const floors of [1, 3, 6, 15])
      for (const plate of [2000, 6000, 20000])
        for (const far of [0.5, 2, 100]) {
          let prev = Infinity;
          for (const ratio of [0, 0.05, 0.25, 0.5, 1, 1.5]) {
            const e = env(flat(floors, plate), ratio, plate * far);
            expect(e.units).toBeLessThanOrEqual(prev);
            expect(e.stalls).toBe(roundHalfUp(ratio * e.units));
            const structured =
              ratio > 0 &&
              !(e.podium_levels === 0 && e.parking_sqft === e.stalls * 360);
            const groundHomes =
              structured && e.podium_levels === 0 && e.lobby_sqft === 0;
            const storeys =
              (structured && !groundHomes ? 1 + e.podium_levels : 0) +
              e.living_stories;
            if (e.units > 0) expect(storeys).toBeLessThanOrEqual(floors);
            prev = e.units;
          }
        }
  });

  it("builds no stalls with no parking, keeping only loading and bicycle area", () => {
    const base: SliderInputs = {
      program: "bill6",
      zone_class: "A-2",
      lot_sqft: 12000,
      height_limit: 60,
    };
    const none = calcSingle({ ...base, parking_ratio: 0 });
    expect(none).toMatchObject({ parking_stalls: 0, podium_levels: 0 });
    expect(none.parking_sqft).toBeCloseTo(
      loadingSqft(none.loading_spaces ?? 0) +
        (none.bicycle_spaces ?? 0) * BICYCLE_PARKING.sqft_per_space,
      9,
    );
    expect(
      calcSingle({ ...base, parking_ratio: 1 }).max_units,
    ).toBeLessThanOrEqual(none.max_units);
  });
});

// ── Article 6 parking, loading and bicycle parking (ROH Ch. 21) ────────────

describe("Article 6 parking minimums", () => {
  it("sets the legal minimum at 1 stall per 1,000 sqft of dwelling area", () => {
    expect(legalParkingRatio("one_bb_100")).toBe(0.5);
    expect(legalParkingRatio("studio50_1br50")).toBe(0.4);
    expect(legalParkingRatio("two_bb_100")).toBe(0.7);
    expect(roundHalfUp(12.5)).toBe(13);
    expect(roundHalfUp(12.49)).toBe(12);
  });

  it("adds 1 stall per 500 sqft of retail, at 90% when housing and retail share", () => {
    const flat = (floors: number, plate: number) =>
      new Array<number>(floors).fill(plate);
    const base = {
      plates: flat(10, 10000),
      far_cap: 1e9,
      retail_cap: 10000,
      retail_share: 0.2,
      unit_size: 500,
      ...article6Parking(5000),
    };
    const housing = podiumEnvelope({
      ...base,
      retail_cap: 0,
      parking_ratio: 0.5,
    });
    expect(housing.stalls).toBe(roundHalfUp(0.5 * housing.units));
    const mixed = podiumEnvelope({
      ...base,
      parking_ratio: 0.5,
      legal_ratio: true,
    });
    expect(mixed.stalls).toBe(
      roundHalfUp(0.9 * (0.5 * mixed.units + mixed.retail_sqft / 500)),
    );
    // a ratio the user sets isn't a required one: only the retail's stalls are reduced
    const set = podiumEnvelope({ ...base, parking_ratio: 0.5 });
    expect(set.stalls).toBe(
      roundHalfUp(0.5 * set.units + (0.9 * set.retail_sqft) / 500),
    );
    // retail stalls are required even when the housing ratio is 0
    expect(podiumEnvelope({ ...base, parking_ratio: 0 }).stalls).toBe(
      roundHalfUp(2000 / 500),
    );
  });

  it("builds a set ratio as given, so the exemption never adds stalls per unit", () => {
    for (const program of ["bill6", "standard", "h201"] as const)
      for (const zone_class of ["B-1", "B-2", "BMX-3", "AMX-2"])
        for (const include_retail of [false, true]) {
          const lot: Parcel = { lot_sqft: 25000, zone_class, height: 60 };
          const run = (parking_exempt: boolean) =>
            calcParcel(
              program,
              { ...lot, parking_exempt },
              { include_retail, business_housing: "above" },
            );
          const ratio = DEFAULT_INPUTS[program].parking_ratio!;
          const exempt = run(true);
          const not = run(false);
          const name = `${program} ${zone_class} ${include_retail}`;
          expect(exempt.parking_stalls, name).toBe(
            roundHalfUp(ratio * exempt.max_units),
          );
          expect(not.parking_stalls, name).toBe(
            roundHalfUp(
              ratio * not.max_units +
                (0.9 * not.net_commercial_sqft) / 0.8 / 500,
            ),
          );
          expect(
            exempt.parking_stalls / exempt.max_units,
            name,
          ).toBeLessThanOrEqual(not.parking_stalls / not.max_units + 0.01);
        }
  });

  it("requires no stalls on a parcel exempt under § 21-6.20(a)", () => {
    const parcel: Parcel = {
      lot_sqft: 20000,
      zone_class: "BMX-3",
      height: 150,
    };
    for (const program of ["bill6", "standard", "h201"] as const) {
      const levers = { include_retail: true, parking_ratio: 0 };
      const exempt = calcParcel(
        program,
        { ...parcel, parking_exempt: true },
        levers,
      );
      expect(exempt.parking_stalls, program).toBe(0);
      expect(exempt.loading_spaces, program).toBeGreaterThan(0); // loading is not exempted
      expect(
        calcParcel(program, parcel, levers).parking_stalls,
        program,
      ).toBeGreaterThan(0);
    }
  });

  it("sizes loading spaces by Table 21-6.5", () => {
    expect(
      [19, 20, 150, 151, 300, 399, 400].map((u) => loadingSpaces(u, 0)),
    ).toEqual([0, 1, 1, 2, 2, 2, 3]);
    expect(
      [1999, 2000, 10001, 20001, 40001].map((r) => loadingSpaces(0, r)),
    ).toEqual([0, 1, 2, 3, 4]);
    expect(loadingSpaces(40, 2000, 0.9)).toBe(2);
    expect(loadingSqft(1)).toBe(161.5);
    expect(loadingSqft(3)).toBe(420 + 2 * 161.5);
    expect(LOADING.min_lot_sqft).toBe(7500);
  });
});

describe("bicycle parking", () => {
  it("follows Table 21-6.3 for housing and retail", () => {
    expect(bicycleSpaces(40, 0, 0)).toEqual({ short_term: 4, long_term: 20 });
    expect(bicycleSpaces(40, 2000, 4)).toEqual({
      short_term: 5,
      long_term: 21,
    });
    expect(bicycleSpaces(0, 25000, 50)).toEqual({
      short_term: 13,
      long_term: 2,
    });
    expect(bicycleSpaces(5, 0, 0)).toEqual({ short_term: 1, long_term: 3 });
    expect(BICYCLE_PARKING.sqft_per_space).toBe(22);
    expect(calcBicycleParkingCost(5, 21)).toBe(5 * 225 + 21 * 1250);
  });

  it("applies outside Bill 7 and the industrial districts", () => {
    expect(bicycleRequired("BMX-3")).toBe(true);
    for (const zone of ["I-1", "I-2", "I-3", "IMX-1"])
      expect(bicycleRequired(zone)).toBe(false);
    const inputs: Omit<SliderInputs, "program"> = {
      zone_class: "BMX-3",
      lot_sqft: 20000,
      height_limit: 60,
    };
    for (const program of ["bill6", "standard", "h201", "tod"] as const)
      expect(
        calcSingle({ ...inputs, program }).bicycle_spaces,
        program,
      ).toBeGreaterThan(0);
    expect(
      calcSingle({ ...inputs, program: "bill7" }).bicycle_spaces ?? 0,
    ).toBe(0);
  });
});

describe("TOD special district front strip", () => {
  it("keeps parking out of the front 40 ft on PD-T parcels only", () => {
    expect(PDT_FRONT_NO_PARKING_FT).toBe(40);
    expect(frontStripSqft(20000, 10, 40)).toBeCloseTo(2400, 6);
    const pdt: Parcel = {
      lot_sqft: 30000,
      zone_class: "BMX-3",
      height: 60,
      tod_regime: "pdt",
      slu_urban: true,
    };
    for (const tier of TIERS)
      expect(pathwayEnvelope("tod", pdt, { tier }).front_no_parking_ft).toBe(
        40,
      );
    expect(
      pathwayEnvelope("tod", { ...pdt, tod_regime: "ipdt" })
        .front_no_parking_ft,
    ).toBeUndefined();
    expect(parcelInputs("tod", pdt).front_no_parking_ft).toBe(40);
  });

  it("never adds units", () => {
    for (const lot_sqft of [10000, 30000, 100000, 250000])
      for (const ratio of [0.5, 1]) {
        const inputs: SliderInputs = {
          program: "tod",
          zone_class: "A-2",
          lot_sqft,
          height_limit: 40,
          max_far: 3,
          parking_ratio: ratio,
        };
        expect(
          calcSingle({ ...inputs, front_no_parking_ft: 40 }).max_units,
        ).toBeLessThanOrEqual(calcSingle(inputs).max_units);
      }
  });
});

describe("height step-backs", () => {
  it("applies the LUO rules by zone", () => {
    for (const zone of [
      "A-2",
      "A-3",
      "AMX-2",
      "AMX-3",
      "B-2",
      "BMX-3",
      "IMX-1",
    ])
      expect(zoneStepBack(zone)).toEqual({
        trigger_ft: 40,
        above_ft: 40,
        ft_per_10ft: 1,
      });
    // BMX-4's rule is a 65° street plane (§ 21-3.120-2(c)(5)), not a step-back
    expect(zoneStepBack("BMX-4")).toBeUndefined();
    expect(zoneStepBack("Resort")).toEqual({
      trigger_ft: 30,
      above_ft: 30,
      ft_per_10ft: 1,
    });
    expect(zoneStepBack("Apart")).toEqual({
      trigger_ft: 40,
      above_ft: 40,
      ft_per_10ft: 1,
      front: true,
    });
    for (const zone of ["A-1", "AMX-1", "R-5"])
      expect(zoneStepBack(zone)).toBeUndefined();
  });

  it("widens the side and rear yards 1 ft per 10 ft above 40 ft", () => {
    const plates = floorPlates({
      floors: 15,
      floor_height: 10,
      height_limit: 150,
      lot_sqft: 20000,
      coverage_plate: 1e9,
      setback: 10,
      stepback: zoneStepBack("A-3"),
    });
    const width = Math.sqrt(10000),
      depth = 2 * width;
    plates.forEach((p, k) => {
      const top = (k + 1) * 10;
      const extra = top > 40 ? Math.ceil((top - 40) / 10) : 0;
      expect(p).toBeCloseTo(
        (width - 2 * (10 + extra)) * (depth - 10 - (10 + extra)),
        9,
      );
    });
  });

  it("steps the front back too in the Waikiki Apartment Precinct", () => {
    const [, , , , fifth] = floorPlates({
      floors: 5,
      floor_height: 10,
      height_limit: 50,
      lot_sqft: 20000,
      coverage_plate: 1e9,
      setback: 10,
      stepback: zoneStepBack("Apart"),
    });
    expect(fifth).toBeCloseTo(yardFootprint(20000, 11, 11, 11), 9);
  });

  it("leaves equal yards as before and short buildings untouched", () => {
    expect(yardFootprint(10000, 10, 10, 10)).toBe(setbackFootprint(10000, 10));
    const low = floorPlates({
      floors: 3,
      floor_height: 10,
      height_limit: 30,
      lot_sqft: 20000,
      coverage_plate: 1e9,
      setback: 10,
      stepback: zoneStepBack("A-2"),
    });
    expect(new Set(low).size).toBe(1);
  });

  it("costs units on a tall height-limited lot, and none in Bill 7", () => {
    const site: SliderInputs = {
      program: "standard",
      zone_class: "BMX-3",
      lot_sqft: 10000,
      height_limit: 150,
      max_far: 12,
      parking_ratio: 0,
    };
    const stepped = calcSingle(site).max_units;
    // no step-back: a trigger at the height limit, which the building never
    // exceeds (validation rejects Infinity, which JSON can't carry)
    const flatOut = calcSingle({
      ...site,
      stepback_trigger_ft: site.height_limit,
    }).max_units;
    expect(stepped).toBeLessThan(flatOut);
    // the sliders' own step-back overrides the zone's
    expect(
      stepBackOf({ ...site, stepback_trigger_ft: 75 }, zoneStepBack("BMX-3"))
        ?.trigger_ft,
    ).toBe(75);
    expect(stepBackOf(site, undefined)).toBeUndefined();
  });
});

describe("open-space bonus", () => {
  // each pathway's own calculator, which takes the bonus as given
  const RUN = {
    bill6: calcbill6Single,
    standard: calcStandardSingle,
    h201: calcH201Single,
    tod: calcTodSingle,
  } as const;
  const site = (zone_class: string, height: number): Parcel => ({
    lot_sqft: 20000,
    zone_class,
    height,
    tod_regime: "ipdt",
    slu_urban: true,
    tod_precinct: "core",
  });
  const cases = (Object.keys(RUN) as (keyof typeof RUN)[]).flatMap((program) =>
    ["BMX-3", "BMX-4", "B-2"].flatMap((zone) =>
      [60, 350].map((height) => [program, zone, height] as const),
    ),
  );

  it.each(cases)(
    "%s %s at %i ft keeps the better of with and without the bonus",
    (program, zone, height) => {
      // one B-2 housing option (§ 21-5.50-1(c)), so only the bonus varies
      const inputs = parcelInputs(
        program,
        site(zone, height),
        { business_housing: "above" },
        { tier: "with_benefits" },
      );
      const bonus = inputs.open_space_bonus ?? 0;
      expect(bonus).toBeGreaterThan(0);
      const withBonus = RUN[program](inputs);
      const without = RUN[program]({
        ...inputs,
        open_space_bonus: 0,
        max_far: inputs.far_without_bonus ?? inputs.max_far! - bonus,
      });
      const r = calcSingle(inputs);
      // the higher residual land value where either pencils, else the bigger building
      const pencils = withBonus.rlv > 0 || without.rlv > 0;
      const keepWithout = pencils
        ? without.rlv > withBonus.rlv
        : without.buildable_sqft > withBonus.buildable_sqft ||
          (without.buildable_sqft === withBonus.buildable_sqft &&
            without.rlv > withBonus.rlv);
      expect(r.rlv).toBe((keepWithout ? without : withBonus).rlv);
      expect(r.open_space_bonus).toBe(keepWithout ? 0 : bonus);
    },
  );

  it("keeps the bigger building where neither version pencils", () => {
    // 10,000 sqft BMX-4 at 60 ft loses money either way at $475/sqft; at 10:1
    // (§ 21-3.120-2(c)(8)) the bonus gives up 35% of the lot
    const levers = {
      unit_type: "one_bb_100",
      parking_ratio: 0.5,
      hard_cost_per_sqft: 475,
    };
    const lot: Parcel = { lot_sqft: 10000, zone_class: "BMX-4", height: 60 };
    const inputs = parcelInputs("bill6", lot, levers);
    const bonus = inputs.open_space_bonus ?? 0;
    const withBonus = calcbill6Single(inputs);
    const without = calcbill6Single({
      ...inputs,
      open_space_bonus: 0,
      max_far: inputs.max_far! - bonus,
    });
    const r = calcParcel("bill6", lot, levers);
    expect(withBonus.rlv).toBeLessThan(0);
    expect(without.rlv).toBeLessThan(0);
    expect(r.buildable_sqft).toBe(
      Math.max(withBonus.buildable_sqft, without.buildable_sqft),
    );
  });

  it("skips the bonus a 60 ft BMX-4 building can't use", () => {
    const levers = { unit_type: "one_bb_100", parking_ratio: 0.5 };
    const bmx4 = calcParcel("bill6", site("BMX-4", 60), levers);
    expect(bmx4.open_space_bonus).toBe(0);
    expect(bmx4.max_units).toBeGreaterThanOrEqual(
      calcParcel("bill6", site("BMX-3", 60), levers).max_units,
    );
  });

  it("takes the bonus where the height can use the floor area", () => {
    expect(calcParcel("bill6", site("BMX-4", 350)).open_space_bonus).toBe(3.5);
  });

  it("uses the IPD-T formula's own FAR without the bonus", () => {
    const env = pathwayEnvelope("tod", site("BMX-4", 60), {
      tier: "with_benefits",
    });
    expect(env.far_without_bonus).toBe(calcFarTod("BMX-4", 20000, 0));
  });

  it("reports no bonus where none is offered", () => {
    expect(calcParcel("bill6", site("A-2", 60)).open_space_bonus).toBe(0);
    expect(calcParcel("bill7", site("BMX-4", 60)).open_space_bonus).toBe(0);
  });

  describe("open_space_bonus_mode", () => {
    // one B-2 housing option (§ 21-5.50-1(c)), so only the bonus varies
    const levers = {
      unit_type: "one_bb_100",
      parking_ratio: 0.5,
      business_housing: "above",
    } as const;

    it.each(cases)(
      "%s %s at %i ft: on takes it, off doesn't, auto picks",
      (program, zone, height) => {
        const inputs = parcelInputs(program, site(zone, height), levers, {
          tier: "with_benefits",
        });
        const bonus = inputs.open_space_bonus ?? 0;
        const withBonus = RUN[program](inputs);
        const without = RUN[program]({
          ...inputs,
          open_space_bonus: 0,
          max_far: inputs.far_without_bonus ?? inputs.max_far! - bonus,
        });
        const on = calcSingle({ ...inputs, open_space_bonus_mode: "on" });
        const off = calcSingle({ ...inputs, open_space_bonus_mode: "off" });
        expect(on.rlv).toBe(withBonus.rlv);
        expect(on.open_space_bonus).toBe(bonus);
        expect(off.rlv).toBe(without.rlv);
        expect(off.open_space_bonus).toBe(0);
        // "auto" is the default
        expect(
          calcSingle({ ...inputs, open_space_bonus_mode: "auto" }),
        ).toEqual(calcSingle(inputs));
      },
    );

    it("forces the bonus a 60 ft BMX-4 building would skip", () => {
      const p = site("BMX-4", 60);
      expect(calcParcel("bill6", p, levers).open_space_bonus).toBe(0);
      const on = calcParcel("bill6", p, {
        ...levers,
        open_space_bonus_mode: "on",
      });
      expect(on.open_space_bonus).toBe(3.5);
    });

    it("forgoes the bonus a 350 ft BMX-4 building would take", () => {
      const off = calcParcel("bill6", site("BMX-4", 350), {
        open_space_bonus_mode: "off",
      });
      expect(off.open_space_bonus).toBe(0);
      expect(off.buildable_sqft).toBeLessThanOrEqual(4.0 * 20000);
    });

    it("builds an overridden FAR as given when off", () => {
      // BMX-3 at a proposed 4.0 FAR: no plaza, the full 4.0, not 4.0 - 1.0
      const p: Parcel = { lot_sqft: 20000, zone_class: "BMX-3", height: 350 };
      for (const program of ["bill6", "standard", "h201"] as const) {
        const inputs = parcelInputs(program, p, {
          max_far: 4.0,
          open_space_bonus_mode: "off",
        });
        expect(inputs.open_space_bonus, program).toBe(0);
        expect(inputs.max_far, program).toBe(4.0);
        const r = calcSingle(inputs);
        expect(r.open_space_bonus, program).toBe(0);
        // 350 ft doesn't bind, so the building is the full 4.0 x 20,000 sqft
        expect(r.buildable_sqft, program).toBe(4.0 * 20000);
      }
      // auto keeps today's rule: the override counts the bonus in it
      expect(parcelInputs("bill6", p, { max_far: 4.0 }).open_space_bonus).toBe(
        1.0,
      );
    });

    it("is ignored where no bonus is offered", () => {
      for (const mode of ["on", "off"] as const) {
        expect(
          calcParcel("bill6", site("A-2", 60), { open_space_bonus_mode: mode }),
        ).toEqual(calcParcel("bill6", site("A-2", 60)));
        expect(
          calcParcel("bill7", site("BMX-4", 60), {
            open_space_bonus_mode: mode,
          }),
        ).toEqual(calcParcel("bill7", site("BMX-4", 60)));
      }
    });
  });
});

describe("conveyance tax", () => {
  it("taxes the whole price at its bracket's rate, not marginally", () => {
    expect(conveyanceTax(500_000)).toBeCloseTo(500);
    expect(conveyanceTax(600_000)).toBeCloseTo(1_200);
    expect(conveyanceTax(9_999_999)).toBeCloseTo(89_999.991);
    expect(conveyanceTax(10_000_000)).toBeCloseTo(100_000);
    expect(conveyanceTax(12_000_000)).toBeCloseTo(120_000);
  });

  it("uses the higher § 247-2(2) rates for condos and homes without a home exemption", () => {
    expect(conveyanceTax(500_000, "condo_sfr")).toBeCloseTo(750);
    expect(conveyanceTax(12_000_000, "condo_sfr")).toBeCloseTo(150_000);
  });

  it("charges nothing when nothing is sold", () => {
    expect(conveyanceTax(0)).toBe(0);
  });

  it("adds the 3.5% disposition cost on top of the tax", () => {
    expect(sellingCosts(12_000_000)).toBeCloseTo(420_000 + 120_000);
    expect(sellingCosts(0)).toBe(0);
  });

  it("charges both on the stabilized sale", () => {
    const r = calcParcel("bill6", {
      lot_sqft: 20000,
      zone_class: "BMX-3",
      height: 150,
    });
    expect(r.rlv_selling_costs).toBe(
      Math.round(0.035 * r.gdv + conveyanceTax(r.gdv)),
    );
  });
});

describe("solveIRR", () => {
  // n periods of zeros between one outflow and one inflow
  const flows = (out: number, n: number, inflow: number) => {
    const cf = new Array<number>(n + 1).fill(0);
    cf[0] = -out;
    cf[n] = inflow;
    return cf;
  };
  const annual = (monthly: number) => Math.pow(1 + monthly, 12) - 1;

  it("solves simple annual flows", () => {
    expect(solveIRR([-100, 110], false)).toBeCloseTo(0.1, 9);
    expect(
      solveIRR([-1000, ...new Array<number>(9).fill(100), 1100], false),
    ).toBeCloseTo(0.1, 9);
    expect(solveIRR([-100, 50], false)).toBeCloseTo(-0.5, 9);
  });

  it("annualizes monthly flows", () => {
    expect(solveIRR(flows(1000, 12, 1000 * 1.01 ** 12), true)).toBeCloseTo(
      annual(0.01),
      9,
    );
  });

  it("solves a 30-year hold (about 400 months), where the old solver returned NaN", () => {
    const n = 39 + 30 * 12;
    expect(solveIRR(flows(1000, n, 1000 * 1.01 ** n), true)).toBeCloseTo(
      annual(0.01),
      9,
    );
    // a negative rate on a long schedule: the case that overflowed
    expect(solveIRR(flows(1000, n, 500), true)).toBeCloseTo(
      annual(0.5 ** (1 / n) - 1),
      9,
    );
  });

  it("handles very long schedules and very large flows", () => {
    // the 377-acre parcel's schedule: 3,110 months, flows near $5e14
    const n = 3109;
    expect(solveIRR(flows(5e14, n, 1e15), true)).toBeCloseTo(
      annual(2 ** (1 / n) - 1),
      9,
    );
    expect(solveIRR(flows(5e14, n, 2.5e14), true)).toBeCloseTo(
      annual(0.5 ** (1 / n) - 1),
      9,
    );
  });

  it("ignores leading and trailing zeros that do not move the flows", () => {
    expect(solveIRR([-100, 110, 0, 0], false)).toBeCloseTo(0.1, 9);
    expect(solveIRR([0, -100, 110], false)).toBeCloseTo(0.1, 9);
  });

  it("returns 0 when money comes back unchanged", () => {
    expect(solveIRR([-100, 100], false)).toBeCloseTo(0, 9);
    expect(solveIRR(flows(100, 400, 100), true)).toBeCloseTo(0, 9);
  });

  it("returns NaN without both an outflow and an inflow", () => {
    expect(solveIRR([], true)).toBeNaN();
    expect(solveIRR([0, 0, 0], true)).toBeNaN();
    expect(solveIRR([100, 50], false)).toBeNaN();
    expect(solveIRR([-100, -50], false)).toBeNaN();
  });

  it("returns NaN outside the search range (-95% to 100%/month, 1,000%/year)", () => {
    expect(solveIRR([-1, 1000], false)).toBeNaN();
    expect(solveIRR([-1, 0.01], false)).toBeNaN();
    expect(solveIRR([-1, 3], true)).toBeNaN();
  });

  it("returns a finite IRR for every pathway at every hold length", () => {
    const parcel = { lot_sqft: 20000, zone_class: "BMX-3", height: 150 };
    for (const program of [
      "bill6",
      "standard",
      "tod",
      "h201",
      "bill7",
    ] as const)
      for (let hold_years = 1; hold_years <= 30; hold_years++) {
        const irr = calcParcel(program, parcel, { hold_years }).dev_levered_irr;
        expect(Number.isFinite(irr), `${program} ${hold_years}y`).toBe(true);
      }
  });
});

describe("exit cap", () => {
  const parcel = { lot_sqft: 20000, zone_class: "BMX-3", height: 150 };

  it("widens 7.5 bps per year held, up to 75 bps", () => {
    expect(exitCapRate(0.051, 0)).toBeCloseTo(0.051, 12);
    expect(exitCapRate(0.051, 1)).toBeCloseTo(0.05175, 12);
    expect(exitCapRate(0.051, 5)).toBeCloseTo(0.05475, 12);
    expect(exitCapRate(0.051, 10)).toBeCloseTo(0.0585, 12);
    expect(exitCapRate(0.051, 30)).toBeCloseTo(0.0585, 12);
    expect(exitCapRate(0.051, -1)).toBeCloseTo(0.051, 12);
    expect(
      HOLD.exit_cap_spread_max / HOLD.exit_cap_spread_per_year,
    ).toBeCloseTo(10, 9);
  });

  it("reports the exit cap each hold uses", () => {
    for (const hold_years of [1, 5, 10, 20]) {
      const r = calcParcel("bill6", parcel, { hold_years });
      // reported to 4 decimals
      expect(r.dev_exit_cap, `${hold_years}y`).toBe(
        Math.round(exitCapRate(r.dev_entry_cap!, hold_years) * 10000) / 10000,
      );
    }
  });

  it("gives higher IRRs on shorter holds, from the flip down to 30 years", () => {
    for (const program of [
      "bill6",
      "standard",
      "tod",
      "h201",
      "bill7",
    ] as const) {
      let last = calcParcel(program, parcel, { hold_years: 0 }).dev_levered_irr;
      for (let hold_years = 1; hold_years <= 30; hold_years++) {
        const irr = calcParcel(program, parcel, { hold_years }).dev_levered_irr;
        // flat past the 10-year cap, within rounding
        expect(irr, `${program} ${hold_years}y`).toBeLessThanOrEqual(
          last + 0.0005,
        );
        last = irr;
      }
      const at = (hold_years: number) =>
        calcParcel(program, parcel, { hold_years }).dev_levered_irr;
      expect(at(1), program).toBeGreaterThan(at(10) + 0.03);
    }
  });
});

describe("aging drag", () => {
  const g = HOLD.annual_rent_growth;
  const d = HOLD.age_rent_drag;

  it("grows affordable rent with ami and the rest at rent growth less the drag", () => {
    expect(holdEgi(100, 0, 0)).toBeCloseTo(100, 9);
    expect(holdEgi(100, 0, 10)).toBeCloseTo(100 * (1 + g - d) ** 10, 9);
    expect(holdEgi(100, 100, 10)).toBeCloseTo(100 * (1 + g) ** 10, 9);
    expect(holdEgi(100, 60, 10)).toBeCloseTo(
      60 * (1 + g) ** 10 + 40 * (1 + g - d) ** 10,
      9,
    );
    // an affordable share outside 0 to egi is clamped
    expect(holdEgi(100, 150, 10)).toBeCloseTo(100 * (1 + g) ** 10, 9);
    expect(holdEgi(100, -5, 10)).toBeCloseTo(100 * (1 + g - d) ** 10, 9);
  });

  it("lowers long-hold IRRs, and lowers them least where most units are affordable", () => {
    const parcel = { lot_sqft: 20000, zone_class: "BMX-3", height: 60 };
    const cut = (program: ProgramId) => {
      const saved = HOLD.age_rent_drag;
      const irr = () =>
        calcParcel(program, parcel, { hold_years: 20 }).dev_levered_irr;
      const withDrag = irr();
      (HOLD as { age_rent_drag: number }).age_rent_drag = 0;
      const without = irr();
      (HOLD as { age_rent_drag: number }).age_rent_drag = saved;
      return without - withDrag;
    };
    const bill6 = cut("bill6");
    const bill7 = cut("bill7");
    expect(bill6).toBeGreaterThan(0.01);
    expect(bill7).toBeGreaterThan(0);
    expect(bill7).toBeLessThan(bill6);
  });

  it("leaves the flip alone", () => {
    const parcel = { lot_sqft: 20000, zone_class: "BMX-3", height: 150 };
    const flip = () => calcParcel("bill6", parcel, { hold_years: 0 });
    const saved = HOLD.age_rent_drag;
    const a = flip();
    (HOLD as { age_rent_drag: number }).age_rent_drag = 0;
    const b = flip();
    (HOLD as { age_rent_drag: number }).age_rent_drag = saved;
    expect(a.dev_levered_irr).toBe(b.dev_levered_irr);
    expect(a.rlv).toBe(b.rlv);
  });
});

describe("park dedication toggle", () => {
  const site = { lot_sqft: 20000, zone_class: "BMX-3", height: 60 };
  const fee = (r: ParcelOutput) => r.soft_cost_breakdown!.park_dedication;
  // $200 application fee plus the park land at the land cost ($130/sq ft by default)
  const inLieu = (r: ParcelOutput) =>
    200 +
    calcParkArea(r.max_units - r.affordable_units, r.buildable_sqft) * 130;

  it("charges nothing when exempt, Bill 7's default", () => {
    expect(fee(calcParcel("bill7", site))).toBe(0);
    for (const program of PROGRAMS)
      expect(fee(calcParcel(program, site, { park: "exempt" })), program).toBe(
        0,
      );
  });

  it("charges market units only in lieu, in every pathway", () => {
    for (const program of PROGRAMS) {
      const r = calcParcel(program, site, { park: "in_lieu" });
      expect(fee(r), program).toBeCloseTo(inLieu(r), 2);
    }
    // bill 7 has affordable units, so its fee is below the all-units figure
    const b7 = calcParcel("bill7", site, { park: "in_lieu" });
    expect(b7.affordable_units).toBeGreaterThan(0);
    expect(fee(b7)).toBeLessThan(
      200 + calcParkArea(b7.max_units, b7.buildable_sqft) * 130,
    );
  });
});

describe("ground-floor retail in business districts", () => {
  const lot = (zone_class: string): Parcel => ({
    lot_sqft: 20000,
    zone_class,
    height: 60,
  });
  const retail = { include_retail: true };

  it("is permitted in B-1 and B-2, as in BMX", () => {
    for (const zone of ["B-1", "B-2", "BMX-3", "BMX-4"]) {
      expect(permitsGroundFloorRetail(zone), zone).toBe(true);
      expect(commercialFracByZone(zone), zone).toBe(
        commercialFracByZone("BMX-3"),
      );
    }
    // apartment districts still allow none
    expect(permitsGroundFloorRetail("A-2")).toBe(false);
    expect(commercialFracByZone("A-2")).toBe(0);
  });

  it.each(["bill6", "standard", "h201"] as const)(
    "%s builds retail in B-1 and B-2 when it's on",
    (program) => {
      for (const zone of ["B-1", "B-2"]) {
        expect(
          calcParcel(program, lot(zone), retail).net_commercial_sqft,
          zone,
        ).toBeGreaterThan(0);
      }
      // B-1 and B-2 must build some whether it's on or not (§ 21-5.50-1(c))
      for (const zone of ["BMX-3", "BMX-4"])
        expect(calcParcel(program, lot(zone)).net_commercial_sqft, zone).toBe(
          0,
        );
      expect(calcParcel(program, lot("A-2"), retail).net_commercial_sqft).toBe(
        0,
      );
    },
  );
});

describe("B-1 and B-2 nonresidential space (§ 21-5.50-1(c))", () => {
  const ACRE = 43560;
  const FAR_PROGRAMS = ["bill6", "standard", "h201"] as const;
  const LOTS: Parcel[] = ["B-1", "B-2"].flatMap((zone_class) =>
    [5000, 20000, 2 * ACRE, 5 * ACRE, 10 * ACRE].map((lot_sqft) => ({
      zone_class,
      lot_sqft,
      height: zone_class === "B-1" ? 40 : 60,
    })),
  );
  const name = (p: Parcel) => `${p.zone_class} ${p.lot_sqft}`;
  const retail = (r: ParcelOutput) => r.net_commercial_sqft / 0.8;

  it("sets option (B)'s minimum by lot size", () => {
    expect(minNonresidentialSqft(10000)).toBe(2000);
    expect(minNonresidentialSqft(3 * ACRE)).toBeCloseTo(0.2 * 3 * ACRE, 6);
    // over 3 acres: 10,000 sqft or 0.05 FAR
    expect(minNonresidentialSqft(4 * ACRE)).toBe(10000);
    expect(minNonresidentialSqft(6 * ACRE)).toBeCloseTo(0.05 * 6 * ACRE, 6);
    // over 7 acres: 40,000 sqft or 0.05 FAR
    expect(minNonresidentialSqft(8 * ACRE)).toBe(40000);
    expect(minNonresidentialSqft(20 * ACRE)).toBeCloseTo(0.05 * 20 * ACRE, 6);
  });

  it("applies to B-1 and B-2 only, and not to an approved IPD-T project", () => {
    for (const zone of ["B-1", "B-2"]) {
      expect(nonresidentialRequired(zone), zone).toBe(true);
      expect(nonresidentialRequired(zone, true), zone).toBe(false);
    }
    for (const zone of ["A-2", "AMX-2", "BMX-3", "BMX-4", "IMX-1", "Resort"])
      expect(nonresidentialRequired(zone), zone).toBe(false);
  });

  it.each(FAR_PROGRAMS)(
    "%s: no building is all housing, whatever the levers",
    (program) => {
      for (const lot of LOTS)
        for (const levers of [
          {},
          { parking_ratio: 0 },
          { include_retail: true },
          { include_retail: true, retail_share: 0 },
          { open_space_bonus_mode: "off" },
        ] as Partial<SliderInputs>[]) {
          const r = calcParcel(program, lot, levers);
          expect(r.max_units, name(lot)).toBeGreaterThan(0);
          expect(retail(r), name(lot)).toBeGreaterThan(0);
          if (r.business_housing === "min_floor_area")
            expect(retail(r), name(lot)).toBeGreaterThanOrEqual(
              minNonresidentialSqft(lot.lot_sqft) - 1e-6,
            );
          else expect(r.business_housing, name(lot)).toBe("above");
          // the retail counts toward FAR, and the building stays in its height
          expect(r.buildable_sqft, name(lot)).toBeLessThanOrEqual(
            pathwayEnvelope(program, lot).max_far * lot.lot_sqft + 1,
          );
          expect(r.built_height, name(lot)).toBeLessThanOrEqual(r.height_limit);
        }
    },
  );

  it("takes the option with the higher residual land value, or more units where neither pencils", () => {
    for (const lot of LOTS) {
      // with no bonus in play, only the housing option varies
      const run = (business_housing?: "above" | "min_floor_area") =>
        calcParcel("bill6", lot, {
          business_housing,
          open_space_bonus_mode: "off",
        });
      const above = run("above");
      const by_area = run("min_floor_area");
      const r = run();
      expect(above.business_housing).toBe("above");
      expect(by_area.business_housing).toBe("min_floor_area");
      if (above.rlv > 0 || by_area.rlv > 0)
        expect(r.rlv, name(lot)).toBe(Math.max(above.rlv, by_area.rlv));
      else
        expect(r.max_units, name(lot)).toBe(
          Math.max(above.max_units, by_area.max_units),
        );
      expect(run("above")).toEqual(
        calcParcel("bill6", lot, {
          business_housing: "above",
          open_space_bonus_mode: "off",
        }),
      );
    }
  });

  it("(A) keeps housing off the ground floor, with a small shop and a lobby of at most 1,500 sqft", () => {
    for (const parking_ratio of [0, 0.5, 1.5]) {
      const plates = [8000, 8000, 8000, 8000];
      const base = {
        plates,
        far_cap: 1e9,
        unit_size: 400,
        parking_ratio,
        retail_cap: 1000,
        retail_share: 0.1,
      };
      const env = podiumEnvelope({ ...base, housing_above: true });
      expect(env.retail_sqft, `${parking_ratio}`).toBe(800);
      expect(env.lobby_sqft, `${parking_ratio}`).toBeLessThanOrEqual(
        MAX_GROUND_LOBBY_SQFT,
      );
      // three floors above the ground at most
      expect(env.residential_sqft, `${parking_ratio}`).toBeLessThanOrEqual(
        3 * 8000,
      );
      expect(env.built_floors, `${parking_ratio}`).toBeLessThanOrEqual(4);
    }
    // one storey can't put housing above anything
    expect(
      podiumEnvelope({
        plates: [8000],
        far_cap: 1e9,
        unit_size: 400,
        parking_ratio: 0,
        retail_cap: 1000,
        retail_share: 0.1,
        housing_above: true,
      }).units,
    ).toBe(0);
  });

  it("(A) sizes the shop at the default 10% of the ground floor; the retail lever overrides it", () => {
    const big: Parcel = { zone_class: "B-2", lot_sqft: 5 * ACRE, height: 60 };
    const small: Parcel = { zone_class: "B-2", lot_sqft: 5000, height: 60 };
    const above = (p: Parcel, levers: Partial<SliderInputs> = {}) =>
      retail(
        calcParcel("bill6", p, {
          business_housing: "above",
          open_space_bonus_mode: "off",
          ...levers,
        }),
      );
    for (const p of [big, small]) {
      const { height_limit } = pathwayEnvelope("bill6", p);
      const [ground] = floorPlates({
        floors: height_limit / 10,
        floor_height: 10,
        height_limit,
        lot_sqft: p.lot_sqft,
        coverage_plate: p.lot_sqft,
        setback: 10,
        stepback: zoneStepBack(p.zone_class),
      });
      expect(above(p), name(p)).toBeCloseTo(0.1 * ground, 6);
      // the toggle at its default 10% builds the same shop; the lever alone does nothing
      expect(above(p, { include_retail: true }), name(p)).toBeCloseTo(
        0.1 * ground,
        6,
      );
      expect(above(p, { retail_share: 0.3 }), name(p)).toBeCloseTo(
        0.1 * ground,
        6,
      );
      expect(
        above(p, { include_retail: true, retail_share: 0.2 }),
        name(p),
      ).toBeCloseTo(0.2 * ground, 6);
    }
    // the slider at 0% is the same as the toggle off
    for (const p of [big, small])
      expect(above(p, { include_retail: true, retail_share: 0 })).toBe(
        above(p),
      );
  });

  it("(B) builds no housing where its nonresidential space doesn't fit", () => {
    const r = podiumEnvelope({
      plates: [500, 500, 500],
      far_cap: 1e9,
      unit_size: 400,
      parking_ratio: 0,
      retail_cap: 0,
      retail_share: 0,
      retail_min: 1000,
    });
    expect(r.units).toBe(0);
  });

  it("required retail earns rent and, off exempt lots, needs stalls at the Table 21-6.2 rate, with the toggle off or on", () => {
    const lot: Parcel = { zone_class: "B-2", lot_sqft: 20000, height: 60 };
    for (const program of FAR_PROGRAMS) {
      const r = calcParcel(program, lot, {
        business_housing: "min_floor_area",
      });
      expect(r.retail_egi, program).toBeGreaterThan(0);
      const ratio = DEFAULT_INPUTS[program].parking_ratio!;
      expect(r.parking_stalls, program).toBe(
        roundHalfUp(ratio * r.max_units + (0.9 * retail(r)) / 500),
      );
      const on = calcParcel(program, lot, {
        business_housing: "min_floor_area",
        include_retail: true,
      });
      expect(on.parking_stalls, program).toBe(
        roundHalfUp(ratio * on.max_units + (0.9 * retail(on)) / 500),
      );
      // with the lever unset the housing's stalls are required too, so they take it
      const legal = calcSingle({
        ...parcelInputs(program, lot, { business_housing: "min_floor_area" }),
        parking_ratio: undefined,
      });
      expect(legal.parking_stalls, program).toBe(
        roundHalfUp(
          0.9 *
            (legalParkingRatio("studio50_1br50") * legal.max_units +
              retail(legal) / 500),
        ),
      );
      // an exempt lot's retail needs no stalls, so there is nothing to share
      const exempt = calcParcel(
        program,
        { ...lot, parking_exempt: true },
        { business_housing: "min_floor_area" },
      );
      expect(exempt.parking_stalls, program).toBe(
        roundHalfUp(ratio * exempt.max_units),
      );
      // (A)'s default shop is the toggle's default, so the two agree
      expect(
        calcParcel(program, lot, {
          business_housing: "above",
          include_retail: true,
        }),
        program,
      ).toEqual(calcParcel(program, lot, { business_housing: "above" }));
    }
  });

  it("TOD: only an approved IPD-T project is exempt", () => {
    const ipdt: Parcel = {
      zone_class: "B-2",
      lot_sqft: 30000,
      height: 60,
      tod_regime: "ipdt",
      slu_urban: true,
      station_area: "Kalihi",
    };
    const run = (p: Parcel, tier: (typeof TIERS)[number]) =>
      calcParcel("tod", p, {}, { tier });
    expect(
      pathwayEnvelope("tod", ipdt, { tier: "with_benefits" }).bmx3_uses,
    ).toBe(true);
    expect(run(ipdt, "with_benefits").net_commercial_sqft).toBe(0);
    expect(run(ipdt, "with_benefits").business_housing).toBeUndefined();
    expect(run(ipdt, "base").net_commercial_sqft).toBeGreaterThan(0);
    // can't be approved, so not exempt
    for (const p of [
      { ...ipdt, lot_sqft: 10000 },
      { ...ipdt, slu_urban: false },
    ])
      expect(run(p, "with_benefits").net_commercial_sqft).toBeGreaterThan(0);
    // PD-T keeps the regular use table at every tier (§ 21-9.100-7)
    for (const tier of TIERS)
      expect(
        run({ ...ipdt, tod_regime: "pdt" }, tier).net_commercial_sqft,
        tier,
      ).toBeGreaterThan(0);
    // not a B district: no flag, no shop
    expect(
      pathwayEnvelope(
        "tod",
        { ...ipdt, zone_class: "BMX-3" },
        { tier: "with_benefits" },
      ).bmx3_uses,
    ).toBeUndefined();
  });

  it("leaves Bill 7 and the other districts alone", () => {
    expect(
      calcParcel("bill7", { zone_class: "B-2", lot_sqft: 10000, height: 60 })
        .net_commercial_sqft,
    ).toBe(0);
    for (const zone_class of ["A-2", "BMX-3", "BMX-4"]) {
      const p: Parcel = { zone_class, lot_sqft: 20000, height: 60 };
      expect(
        calcParcel("bill6", p, { business_housing: "min_floor_area" }),
      ).toEqual(calcParcel("bill6", p));
      expect(calcParcel("bill6", p).business_housing).toBeUndefined();
    }
  });
});

describe("pathway default constants", () => {
  // the exported per-pathway constants (which callers such as the calculator
  // use as fallbacks) must match DEFAULT_INPUTS, or two tools disagree
  // each pathway's constants by name (Bill 7's carry no prefix and no equity)
  const constants = (prefix: string, fields: string[]) =>
    Object.fromEntries(
      fields.map((f) => [
        f,
        (feasim as Record<string, unknown>)[
          `${prefix}DEFAULT_${f.toUpperCase()}`
        ],
      ]),
    );
  const FIELDS = ["hold_years", "equity", "land_cost", "permanent_rate"];
  it.each([
    ["bill6", "BILL6_", FIELDS],
    ["standard", "STD_", FIELDS],
    ["h201", "H201_", FIELDS],
    ["tod", "TOD_", FIELDS],
    ["bill7", "", ["hold_years", "land_cost", "permanent_rate"]],
  ] as const)("%s matches DEFAULT_INPUTS", (program, prefix, fields) => {
    const c = constants(prefix, [...fields]);
    for (const v of Object.values(c)) expect(v).toBeTypeOf("number");
    expect(DEFAULT_INPUTS[program]).toMatchObject(c);
  });

  it("holds 8 years everywhere but Bill 7, which holds 10", () => {
    for (const program of ["bill6", "standard", "h201", "tod"] as const)
      expect(DEFAULT_INPUTS[program].hold_years, program).toBe(8);
    expect(DEFAULT_INPUTS.bill7.hold_years).toBe(10);
  });
});

describe("loading and bicycle parking are sized for the units built", () => {
  // a height-limited B-2 lot: 60 ft can't hold FAR 4.0, so raising the FAR
  // limit further must not change the building
  const lot: Parcel = {
    lot_sqft: 45085,
    zone_class: "B-2",
    height: 60,
    parking_exempt: true,
  };
  const at = (max_far: number) =>
    calcbill6Single({
      ...parcelInputs("bill6", lot, { market_ami: "ami_120" }),
      open_space_bonus: 0,
      max_far,
    });

  it("a FAR limit that doesn't bind leaves the building unchanged", () => {
    const four = at(4),
      five = at(5),
      eight = at(8);
    for (const r of [five, eight]) {
      expect(r.max_units).toBe(four.max_units);
      expect(r.podium_levels).toBe(four.podium_levels);
      expect(r.loading_spaces).toBe(four.loading_spaces);
      expect(r.hard_cost).toBeCloseTo(four.hard_cost, 0);
      expect(r.rlv).toBeCloseTo(four.rlv, 0);
    }
  });

  it.each([
    { lot_sqft: 45085, zone_class: "B-2", height: 60 },
    { lot_sqft: 268678, zone_class: "BMX-3", height: 60 },
    { lot_sqft: 20000, zone_class: "A-2", height: 40 },
    { lot_sqft: 60000, zone_class: "BMX-4", height: 150 },
  ])(
    "still meets the code minimums for $zone_class, $lot_sqft sq ft, $height ft",
    (p) => {
      for (const program of ["bill6", "standard", "h201"] as const) {
        const r = calcParcel(program, p);
        expect(r.loading_spaces, program).toBeGreaterThanOrEqual(
          loadingSpaces(r.max_units, 0, 1),
        );
        const bike = bicycleSpaces(r.max_units, 0, 0);
        expect(r.bicycle_spaces, program).toBeGreaterThanOrEqual(
          bike.short_term + bike.long_term,
        );
      }
    },
  );
});

describe("business district rules (Table 21-3.4, § 21-3.110-1, § 21-3.120-1, § 21-3.120-2)", () => {
  it("earns open-space floor area at 5:1 in B-2 and BMX-3 and 10:1 in BMX-4", () => {
    expect(openSpaceRatio("B-2")).toBe(5);
    expect(openSpaceRatio("BMX-3")).toBe(5);
    expect(openSpaceRatio("BMX-4")).toBe(10);
    // BMX-4: 3.5 bonus FAR on 20,000 sq ft gives up 7,000 sq ft, not 14,000
    expect(lotAfterOpenSpace(20000, 3.5, "BMX-4")).toBe(13000);
    expect(lotAfterOpenSpace(20000, 1.0, "BMX-3")).toBe(16000);
  });

  it("leaves B-1's height to the parcel data (40 ft zoned), with no cap of its own", () => {
    expect(zoneHeightCap("B-1", 20000, 40)).toBe(40);
    expect(zoneHeightCap("B-1", 20000, 90)).toBe(90);
  });

  it("is a starting height: a lever can still go above it", () => {
    const lot: Parcel = { lot_sqft: 20000, zone_class: "BMX-4", height: 450 };
    expect(pathwayEnvelope("bill6", lot).height_limit).toBe(350);
    expect(parcelInputs("bill6", lot, { height_limit: 400 }).height_limit).toBe(
      400,
    );
  });

  it("starts TOD lots from the same BMX-4 height", () => {
    const lot: Parcel = {
      lot_sqft: 10000,
      zone_class: "BMX-4",
      height: 450,
      tod_regime: "ipdt",
      slu_urban: true,
      station_area: "Downtown",
      tod_precinct: "core",
    };
    const height = (p: Parcel, tier: (typeof TIERS)[number]) =>
      pathwayEnvelope("tod", p, { tier }).height_limit;
    // base, and approval a small lot can't get
    for (const tier of TIERS) expect(height(lot, tier), tier).toBe(350);
    // 35,000 sq ft or more keeps its zoned height, as do other zones
    for (const tier of TIERS) {
      expect(height({ ...lot, lot_sqft: 35000 }, tier), tier).toBe(450);
      expect(height({ ...lot, zone_class: "BMX-3" }, tier), tier).toBe(450);
    }
    // approval goes to the plan's height (§ 21-9.100-5(e)(2)(B)): 400 ft in
    // Downtown's core, 250 ft in its TIZ, where the existing 350 ft prevails
    const mid = { ...lot, lot_sqft: 25000 };
    expect(height(mid, "base")).toBe(350);
    expect(height(mid, "with_benefits")).toBe(400);
    expect(height({ ...mid, tod_precinct: "tiz" }, "with_benefits")).toBe(350);
    // a lower zoned height is untouched, and a lever can still go above the cap
    expect(height({ ...lot, height: 200 }, "base")).toBe(200);
    expect(parcelInputs("tod", lot, { height_limit: 400 }).height_limit).toBe(
      400,
    );
  });

  it("allows BMX-4 above 350 ft only on lots of 35,000 sq ft or more", () => {
    expect(zoneHeightCap("BMX-4", 20000, 450)).toBe(350);
    expect(zoneHeightCap("BMX-4", 40000, 450)).toBe(450);
    expect(zoneHeightCap("BMX-4", 20000, 200)).toBe(200);
    expect(zoneHeightCap("BMX-3", 20000, 450)).toBe(450);
  });

  it("steps back above 40 ft in B-2 and BMX-3, not in B-1 or BMX-4", () => {
    expect(zoneStepBack("B-2")).toBeDefined();
    expect(zoneStepBack("BMX-3")).toBeDefined();
    expect(zoneStepBack("B-1")).toBeUndefined();
    expect(zoneStepBack("BMX-4")).toBeUndefined();
  });
});

describe("TOD permit fees (Table 21-9.8; DPP instructions, Nov 2025)", () => {
  const acre = 43560;
  const pdt = (lot_sqft: number, zone_class = "BMX-3"): Parcel => ({
    lot_sqft,
    zone_class,
    height: 60,
    tod_regime: "pdt",
    slu_urban: true,
  });
  const ipdt: Parcel = {
    lot_sqft: 30000,
    zone_class: "BMX-3",
    height: 60,
    tod_regime: "ipdt",
    slu_urban: true,
  };
  const permit = (p: Parcel, tier: feasim.TodTier) =>
    feasim.pathwayEnvelope("tod", p, { tier }).tod_permit;

  it("charges each permit its own fee", () => {
    expect(feasim.todPermitFees("none", acre)).toEqual({
      zoning_application: 0,
      special_district: 0,
    });
    expect(feasim.todPermitFees("sd_minor", acre)).toEqual({
      zoning_application: 0,
      special_district: 600,
    });
    // major: $400 review + $800 + $300 per acre, acres rounding up at .45 (DPP's 0.44 and 4.46 examples)
    expect(feasim.todPermitFees("sd_major", 0.44 * acre).special_district).toBe(
      1200,
    );
    expect(feasim.todPermitFees("sd_major", 4.46 * acre).special_district).toBe(
      2700,
    );
    // processing capped at $15,000
    expect(feasim.todPermitFees("sd_major", 100 * acre).special_district).toBe(
      15400,
    );
    expect(feasim.todPermitFees("pdt", 0.44 * acre)).toEqual({
      zoning_application: 15000,
      special_district: 1200,
    });
    expect(feasim.todPermitFees("ipdt", acre)).toEqual({
      zoning_application: 15000,
      special_district: 0,
    });
  });

  it("gives PD-T parcels the permits their tier needs", () => {
    // new construction under 1 acre is exempt at base; 1 acre or more needs a minor permit
    expect(permit(pdt(30000), "base")).toBe("none");
    expect(permit(pdt(acre), "base")).toBe("sd_minor");
    expect(permit(pdt(30000), "minor_sd")).toBe("sd_minor");
    expect(permit(pdt(30000), "major_sd")).toBe("sd_major");
    expect(permit(pdt(30000), "with_benefits")).toBe("pdt");
    // a lot too small for PD-T approval seeks a major permit instead
    expect(permit(pdt(10000), "with_benefits")).toBe("sd_major");
    // an ineligible zone builds its zoning, exempt under 1 acre
    expect(permit(pdt(10000, "R-5"), "with_benefits")).toBe("none");
  });

  it("gives IPD-T parcels no special district permit", () => {
    expect(permit(ipdt, "base")).toBe("none");
    expect(permit(ipdt, "with_benefits")).toBe("ipdt");
  });

  it("puts the fees in the soft-cost breakdown", () => {
    // 30,000 sq ft = 0.69 acre, rounded up to 1: $400 + $800 + $300
    const major = feasim.calcParcel(
      "tod",
      pdt(30000),
      {},
      { tier: "major_sd" },
    ).soft_cost_breakdown;
    expect(major?.zoning_application).toBe(0);
    expect(major?.special_district).toBe(1500);
    const base = feasim.calcParcel(
      "tod",
      pdt(30000),
      {},
      { tier: "base" },
    ).soft_cost_breakdown;
    expect(base?.zoning_application).toBe(0);
    expect(base?.special_district).toBe(0);
  });

  it("charges the standalone calculator PD-T approval, as before", () => {
    const b = feasim.calcSingle({
      program: "tod",
      lot_sqft: 30000,
    }).soft_cost_breakdown;
    expect(b?.zoning_application).toBe(15000);
    expect(b?.special_district).toBe(1500);
  });
});

describe("PD-T Approval falls back to a major permit where approval can't be had", () => {
  const small: Parcel = {
    lot_sqft: 12000,
    zone_class: "BMX-3",
    height: 60,
    tod_regime: "pdt",
    slu_urban: true,
  };
  it("gives a lot under 20,000 sq ft the major permit envelope and fee", () => {
    const approval = feasim.pathwayEnvelope("tod", small, {
      tier: "with_benefits",
    });
    const major = feasim.pathwayEnvelope("tod", small, { tier: "major_sd" });
    expect(approval.status).toBe("eligible");
    expect(approval.tod_permit).toBe("sd_major");
    expect(approval.max_far).toBe(major.max_far);
    expect(approval.height_limit).toBe(major.height_limit);
    expect(
      feasim.calcParcel("tod", small, {}, { tier: "with_benefits" }).max_units,
    ).toBe(feasim.calcParcel("tod", small, {}, { tier: "major_sd" }).max_units);
  });
  it("does the same for a lot not entirely in the State urban district", () => {
    expect(
      feasim.pathwayEnvelope(
        "tod",
        { ...small, lot_sqft: 30000, slu_urban: false },
        { tier: "with_benefits" },
      ).tod_permit,
    ).toBe("sd_major");
  });
  it("leaves ineligible zones and IPD-T lots at base", () => {
    expect(
      feasim.pathwayEnvelope(
        "tod",
        { ...small, zone_class: "R-5" },
        { tier: "with_benefits" },
      ).status,
    ).not.toBe("eligible");
    const ipdt = feasim.pathwayEnvelope(
      "tod",
      { ...small, tod_regime: "ipdt" },
      { tier: "with_benefits" },
    );
    expect(ipdt.status).toBe("ineligible");
    expect(ipdt.tod_permit).toBe("none");
  });
});
