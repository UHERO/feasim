// The metadata the package publishes about its own inputs and results (field
// specs' pathways, roles, defaults and notes; OUTPUT_FIELDS; PATHWAYS; the
// verdict thresholds; envelope statuses), checked against the model itself,
// so none of it can drift from what the code does.

import { describe, expect, it } from "vitest";

import {
  AMI_LEVELS,
  DEFAULT_CAP_RATE,
  leverRange,
  statutoryGrant,
  BILL7_AFFORDABLE_SHARE,
  BILL7_ELIGIBLE_DISTRICTS,
  BILL7_MAX_HEIGHT,
  BILL7_TAX_EXEMPT_MAX_AMI,
  TAX_EXEMPTION_YEARS,
  calcFarPdt,
  calculatorInputs,
  EXAMPLE_LOTS,
  groundFloorRetailAllowed,
  IPDT_STATION_AREAS,
  legalParkingRatio,
  PATHWAY_POLICY,
  PDT_LADDER,
  PDT_STATION_AREAS,
  STATION_AREAS,
  TOD_ELIGIBLE_DISTRICTS,
  TOD_PLAN_STANDARDS,
  todHeightPdt,
  ZONE_CLASSES,
  calcParcel,
  calcSingle,
  ENVELOPE_STATUS_INFO,
  ENVELOPE_STATUSES,
  equityMultipleLevel,
  INPUT_FIELDS,
  INPUT_ROLES,
  INPUTS_SCHEMA,
  irrLevel,
  LEVELS,
  OUTPUT_FIELD_NAMES,
  OUTPUT_FIELDS,
  OVERALL_RULE,
  overallLevel,
  PARCEL_FIELDS,
  PARCEL_SCHEMA,
  parcelInputs,
  PATHWAY_DEFAULTS,
  pathwayEnvelope,
  PATHWAYS,
  PROGRAM_IDS,
  rlvLevel,
  rocLevel,
  TOD_OPTION_FIELDS,
  TOD_TIERS,
  validateInputs,
  validateParcelRun,
  VERDICT_THRESHOLDS,
  type Level,
  type Parcel,
  type ParcelOutput,
  type ProgramId,
  type SliderInputs,
  type TodEnvelopeOpts,
} from "../src";
import calculatorCases from "./data/calculator-defaults.json";
import gaugeParcels from "./data/gauge-parcels.json";

type Spec = {
  type: "number" | "boolean" | "string";
  enum?: readonly string[];
  min?: number;
  exclusiveMin?: number;
  max?: number;
  integer?: true;
  required?: true;
  default?: unknown;
  pathways: readonly ProgramId[];
};
const specs = (fields: object) => Object.entries(fields) as [string, Spec][];

const GAUGE_PARCELS = Object.entries(gaugeParcels)
  .filter(([k]) => !k.startsWith("_"))
  .flatMap(([, parcels]) => parcels as Parcel[]);

// =========================================================================
// Which pathways read each input
// =========================================================================

// values to try for a field: unset (when it may be), then a spread of its
// allowed values
const NUMBERS = [
  0, 0.05, 0.3, 0.5, 0.75, 0.9, 1, 1.2, 1.5, 3, 7, 12, 25, 40, 80, 150, 1000,
  50000,
];
function alternatives(spec: Spec): unknown[] {
  const unset = spec.required ? [] : [undefined];
  if (spec.type === "boolean") return [...unset, true, false];
  if (spec.type === "string") return [...unset, ...(spec.enum ?? ["a", "b"])];
  return [
    ...unset,
    ...NUMBERS.filter(
      (n) =>
        (spec.min == null || n >= spec.min) &&
        (spec.exclusiveMin == null || n > spec.exclusiveMin) &&
        (spec.max == null || n <= spec.max) &&
        (!spec.integer || Number.isInteger(n)),
    ),
  ];
}

/** what a run comes to, as a string: its result, or the error it throws */
function outcome(run: () => unknown): string {
  try {
    return JSON.stringify(run());
  } catch (e) {
    return `throws ${(e as Error).message}`;
  }
}

/** the pathways for which some value the spec allows changes the outcome in
 *  some context, in PROGRAM_IDS order */
function pathwaysReading<C>(
  spec: Spec,
  contexts: (program: ProgramId) => C[],
  run: (program: ProgramId, context: C, value: unknown) => unknown,
): ProgramId[] {
  return PROGRAM_IDS.filter((program) =>
    contexts(program).some(
      (context) =>
        new Set(
          alternatives(spec).map((v) =>
            outcome(() => run(program, context, v)),
          ),
        ).size > 1,
    ),
  );
}

// lots that between them reach every rule an input can switch on: a tall
// mixed-use lot with retail, the open-space bonus, a step-back, a unit cap,
// the Article 6 parking minimum and Bill 7's pre-construction subsidy; the
// same with the bonus off, and with a FAR too high to bind; and a B-2 lot for
// § 21-5.50-1(c)
const INPUT_CONTEXTS = (program: ProgramId): SliderInputs[] => {
  const tall: SliderInputs = {
    ...PATHWAY_DEFAULTS[program],
    lot_sqft: 40000,
    zone_class: "BMX-3",
    height_limit: 150,
    max_far: 4,
    include_retail: true,
    open_space_bonus: 1,
    stepback_trigger_ft: 40,
    front_no_parking_ft: 40,
    max_units: 60,
    grant_type: "pre_construct",
    parking_ratio: undefined,
    affordability: 0.6,
  };
  return [
    tall,
    { ...tall, open_space_bonus_mode: "off" },
    // the envelope, not the FAR, stops the building: step-backs bind
    { ...tall, max_far: 20, max_units: undefined },
    {
      ...PATHWAY_DEFAULTS[program],
      lot_sqft: 40000,
      zone_class: "B-2",
      height_limit: 150,
      max_far: 3,
    },
  ];
};

// TOD-eligible lots under each regime, every tier, retail on (so the
// parking exemption has stalls to remove)
const PARCEL_BASES: Parcel[] = [
  {
    tmk: "a",
    lot_sqft: 30000,
    zone_class: "BMX-3",
    height: 60,
    tod_regime: "ipdt",
    slu_urban: true,
    station_area: "Ala Moana",
    tod_precinct: "core",
  },
  {
    tmk: "a",
    lot_sqft: 30000,
    zone_class: "BMX-3",
    height: 60,
    tod_regime: "pdt",
    slu_urban: true,
  },
];
const PARCEL_CONTEXTS = (program: ProgramId) =>
  PARCEL_BASES.flatMap((parcel) =>
    (program === "tod" ? TOD_TIERS : [undefined]).map((tier) => ({
      parcel,
      opts: tier ? { tier } : {},
    })),
  );
const RETAIL = { include_retail: true };

describe("each field spec names the pathways that read it", () => {
  it.each(specs(INPUT_FIELDS).filter(([f]) => f !== "program"))(
    "input %s",
    (field, spec) => {
      expect(
        pathwaysReading(spec, INPUT_CONTEXTS, (_p, inputs, value) =>
          calcSingle({ ...inputs, [field]: value }),
        ),
      ).toEqual(spec.pathways);
    },
  );

  it.each(specs(PARCEL_FIELDS))("parcel field %s", (field, spec) => {
    expect(
      pathwaysReading(spec, PARCEL_CONTEXTS, (program, c, value) =>
        calcParcel(program, { ...c.parcel, [field]: value }, RETAIL, c.opts),
      ),
    ).toEqual(spec.pathways);
  });

  it.each(specs(TOD_OPTION_FIELDS))("TOD option %s", (field, spec) => {
    expect(
      pathwaysReading(spec, PARCEL_CONTEXTS, (program, c, value) =>
        calcParcel(program, c.parcel, RETAIL, { ...c.opts, [field]: value }),
      ),
    ).toEqual(spec.pathways);
  });

  it("program is read by every pathway", () => {
    expect(INPUT_FIELDS.program.pathways).toEqual(PROGRAM_IDS);
  });

  it("lists pathways in PROGRAM_IDS order, once each", () => {
    for (const [field, spec] of [
      ...specs(INPUT_FIELDS),
      ...specs(PARCEL_FIELDS),
      ...specs(TOD_OPTION_FIELDS),
    ])
      expect(spec.pathways, field).toEqual(
        PROGRAM_IDS.filter((p) => spec.pathways.includes(p)),
      );
  });
});

// =========================================================================
// Input roles
// =========================================================================

describe("each input's role matches what calcParcel does with it", () => {
  const byRole = (role: string) =>
    Object.entries(INPUT_FIELDS)
      .filter(([, s]) => s.role === role)
      .map(([f]) => f);

  it("every role is one of INPUT_ROLES", () => {
    for (const [field, spec] of Object.entries(INPUT_FIELDS))
      expect(INPUT_ROLES, field).toContain(spec.role);
  });

  it("only program is the pathway", () => {
    expect(byRole("pathway")).toEqual(["program"]);
  });

  it("an input is unused exactly when no pathway reads it", () => {
    for (const [field, spec] of Object.entries(INPUT_FIELDS))
      expect(spec.role === "unused", field).toBe(spec.pathways.length === 0);
  });

  it("calcParcel takes a lot input from the parcel, whatever the lever says", () => {
    const parcel = GAUGE_PARCELS[0];
    for (const field of byRole("lot")) {
      const spec = INPUT_FIELDS[field as keyof SliderInputs] as Spec;
      for (const program of spec.pathways) {
        const own = parcelInputs(program, parcel)[field as keyof SliderInputs];
        for (const value of alternatives(spec).filter((v) => v !== undefined))
          expect(
            parcelInputs(program, parcel, { [field]: value })[
              field as keyof SliderInputs
            ],
            `${program} ${field}`,
          ).toEqual(own);
      }
    }
  });

  it("the derived inputs are those calcParcel sets from the envelope", () => {
    // what parcelInputs sets beyond the defaults, the lot and the levers
    const set = new Set<string>();
    for (const program of PROGRAM_IDS)
      for (const parcel of GAUGE_PARCELS)
        for (const tier of program === "tod" ? TOD_TIERS : [undefined]) {
          const inputs = parcelInputs(
            program,
            parcel,
            {},
            tier ? { tier } : {},
          );
          for (const [k, v] of Object.entries(inputs))
            if (
              v !== undefined &&
              !(k in PATHWAY_DEFAULTS[program]) &&
              !["lot", "lever", "pathway"].includes(
                INPUT_FIELDS[k as keyof SliderInputs].role,
              )
            )
              set.add(k);
        }
    expect([...set].sort()).toEqual(byRole("derived").sort());
  });
});

// =========================================================================
// Defaults and notes
// =========================================================================

describe("each spec's default is what the model takes when the field is unset", () => {
  it("every default is an allowed value", () => {
    for (const [field, spec] of [
      ...specs(INPUT_FIELDS),
      ...specs(PARCEL_FIELDS),
      ...specs(TOD_OPTION_FIELDS),
    ]) {
      if (spec.default === undefined) continue;
      expect(typeof spec.default, field).toBe(spec.type);
      if (spec.enum) expect(spec.enum, field).toContain(spec.default);
    }
  });

  it("inputs: unset runs as the default", () => {
    for (const [field, spec] of specs(INPUT_FIELDS)) {
      if (spec.default === undefined) continue;
      for (const program of spec.pathways)
        for (const inputs of INPUT_CONTEXTS(program))
          expect(
            calcSingle({ ...inputs, [field]: undefined }),
            `${program} ${field}`,
          ).toEqual(calcSingle({ ...inputs, [field]: spec.default }));
    }
  });

  it("parcel fields and TOD options: unset runs as the default", () => {
    const cases: [string, Spec, "parcel" | "opts"][] = [
      ...specs(PARCEL_FIELDS).map(([f, s]): [string, Spec, "parcel"] => [
        f,
        s,
        "parcel",
      ]),
      ...specs(TOD_OPTION_FIELDS).map(([f, s]): [string, Spec, "opts"] => [
        f,
        s,
        "opts",
      ]),
    ];
    for (const [field, spec, arg] of cases) {
      if (spec.default === undefined) continue;
      for (const program of spec.pathways)
        for (const parcel of GAUGE_PARCELS)
          for (const tier of program === "tod" ? TOD_TIERS : [undefined]) {
            const opts = (tier ? { tier } : {}) as TodEnvelopeOpts;
            const run = (value: unknown) =>
              arg === "parcel"
                ? pathwayEnvelope(program, { ...parcel, [field]: value }, opts)
                : pathwayEnvelope(program, parcel, { ...opts, [field]: value });
            expect(run(undefined), `${program} ${field} ${parcel.tmk}`).toEqual(
              run(spec.default),
            );
          }
    }
  });

  it("IPD-T runs minor_sd and major_sd as base, as the tier note says", () => {
    expect(TOD_OPTION_FIELDS.tier.note).toMatch(
      /IPD-T treats minor_sd and major_sd as base/,
    );
    for (const parcel of GAUGE_PARCELS.filter((p) => p.tod_regime === "ipdt"))
      for (const tier of ["minor_sd", "major_sd"] as const)
        expect(pathwayEnvelope("tod", parcel, { tier }), parcel.tmk).toEqual(
          pathwayEnvelope("tod", parcel, { tier: "base" }),
        );
  });

  it("the JSON Schemas carry each default and note", () => {
    const props = (INPUTS_SCHEMA as Record<string, unknown>)
      .properties as Record<string, Record<string, unknown>>;
    expect(props.tod_permit.default).toBe("pdt");
    expect(props.stepback_above_ft.$comment).toBe(
      INPUT_FIELDS.stepback_above_ft.note,
    );
    const parcelProps = PARCEL_SCHEMA.properties as Record<
      string,
      Record<string, unknown>
    >;
    expect(parcelProps.height.$comment).toBe(PARCEL_FIELDS.height.note);
  });
});

// =========================================================================
// Result fields
// =========================================================================

describe("OUTPUT_FIELDS describes every result field", () => {
  const { _source, ...calculator } = calculatorCases as unknown as Record<
    string,
    SliderInputs
  >;
  void _source;
  const results: [string, ParcelOutput][] = [
    ...Object.entries(calculator).map(
      ([name, inputs]): [string, ParcelOutput] => [name, calcSingle(inputs)],
    ),
    ...Object.entries(calculator).map(
      ([name, inputs]): [string, ParcelOutput] => [
        `${name}, flip`,
        calcSingle({ ...inputs, hold_years: 0 }),
      ],
    ),
    ...PROGRAM_IDS.flatMap((program) =>
      GAUGE_PARCELS.flatMap((parcel) =>
        (program === "tod" ? TOD_TIERS : [undefined]).map(
          (tier): [string, ParcelOutput] => [
            `${program} ${parcel.tmk} ${tier ?? ""}`,
            calcParcel(program, parcel, {}, tier ? { tier } : {}),
          ],
        ),
      ),
    ),
  ];

  it("lists every field a result carries, and no other", () => {
    const seen = new Set(results.flatMap(([, r]) => Object.keys(r)));
    expect([...seen].sort()).toEqual([...OUTPUT_FIELD_NAMES].sort());
  });

  it("each value is of the field's kind, and present unless optional", () => {
    // collected and checked once: an expect per value is slow
    const problems: string[] = [];
    for (const [name, r] of results)
      for (const [field, spec] of Object.entries(OUTPUT_FIELDS)) {
        const value = r[field as keyof ParcelOutput];
        const at = `${name}: ${field}`;
        if (value === undefined) {
          if (!spec.optional) problems.push(`${at} is missing`);
        } else if (value === null) {
          if (!spec.nullable) problems.push(`${at} is null`);
        } else if (typeof value !== spec.type)
          problems.push(`${at} is a ${typeof value}`);
        else if (spec.enum && !spec.enum.includes(value as string))
          problems.push(`${at} is ${JSON.stringify(value)}`);
      }
    expect(problems).toEqual([]);
  });

  it("every nullable field is null in some result", () => {
    for (const [field, spec] of Object.entries(OUTPUT_FIELDS))
      if (spec.nullable)
        expect(
          results.some(([, r]) => r[field as keyof ParcelOutput] === null),
          field,
        ).toBe(true);
  });
});

// =========================================================================
// The verdict
// =========================================================================

describe("the verdict follows VERDICT_THRESHOLDS and OVERALL_RULE", () => {
  // a result whose four metrics take the given levels
  const TARGET = 0.065;
  const VALUES = {
    roc: { poor: 0.04, marginal: 0.06, strong: 0.07 },
    rlv_sqft: { poor: 50, marginal: 100, strong: 200 },
    em: { poor: 1, marginal: 2.2, strong: 3 },
    irr: { poor: 0.05, marginal: 0.1, strong: 0.2 },
  };
  const result = (
    roc: Level,
    rlv: Level,
    em: Level,
    irr: Level,
  ): ParcelOutput =>
    ({
      lot_sqft: 1000,
      // $100 per sq ft of lot
      dev_land_cost: 100000,
      dev_target_roc: TARGET,
      dev_roc: VALUES.roc[roc],
      rlv_sqft: VALUES.rlv_sqft[rlv],
      dev_equity_multiple: VALUES.em[em],
      dev_levered_irr: VALUES.irr[irr],
    }) as ParcelOutput;

  it("each metric changes level at its cut-offs", () => {
    const base = result("strong", "strong", "strong", "strong");
    const at = (r: Partial<ParcelOutput>) => ({ ...base, ...r });
    const { roc, rlv, equity_multiple, irr } = VERDICT_THRESHOLDS;
    expect(rocLevel(at({ dev_roc: TARGET + roc.strong }))).toBe("strong");
    expect(rocLevel(at({ dev_roc: TARGET + roc.marginal }))).toBe("marginal");
    expect(rocLevel(at({ dev_roc: TARGET + roc.marginal - 1e-9 }))).toBe(
      "poor",
    );
    expect(rlvLevel(at({ rlv_sqft: 100 * rlv.strong }))).toBe("strong");
    expect(rlvLevel(at({ rlv_sqft: 100 * rlv.marginal }))).toBe("marginal");
    expect(rlvLevel(at({ rlv_sqft: 100 * rlv.marginal - 1e-9 }))).toBe("poor");
    expect(
      equityMultipleLevel(at({ dev_equity_multiple: equity_multiple.strong })),
    ).toBe("strong");
    expect(
      equityMultipleLevel(
        at({ dev_equity_multiple: equity_multiple.marginal }),
      ),
    ).toBe("marginal");
    expect(irrLevel(at({ dev_levered_irr: irr.strong }))).toBe("strong");
    expect(irrLevel(at({ dev_levered_irr: irr.marginal }))).toBe("marginal");
    expect(irrLevel(at({ dev_levered_irr: irr.marginal - 1e-9 }))).toBe("poor");
  });

  it("the cut-offs are the documented ones", () => {
    expect(VERDICT_THRESHOLDS).toMatchObject({
      roc: { marginal: -0.01, strong: 0 },
      rlv: { marginal: 0.9, strong: 1.1 },
      equity_multiple: { marginal: 2, strong: 2.5 },
      irr: { marginal: 0.08, strong: 0.12 },
    });
    expect(OVERALL_RULE).toEqual({
      poor_share: 0.5,
      strong_share: 0.75,
      no_metrics: "poor",
    });
  });

  it("combines the four levels as OVERALL_RULE says, for every combination", () => {
    for (const roc of LEVELS)
      for (const rlv of LEVELS)
        for (const em of LEVELS)
          for (const irr of LEVELS) {
            const levels = [roc, rlv, em, irr];
            const poor = levels.filter((l) => l === "poor").length;
            const strong = levels.filter((l) => l === "strong").length;
            const expected =
              poor >= Math.ceil(4 * OVERALL_RULE.poor_share)
                ? "poor"
                : poor === 0 &&
                    strong >= Math.ceil(4 * OVERALL_RULE.strong_share)
                  ? "strong"
                  : "marginal";
            expect(overallLevel(result(roc, rlv, em, irr)), levels.join()).toBe(
              expected,
            );
          }
  });

  it("with no metric scored, the verdict is no_metrics", () => {
    const r = {
      ...result("strong", "strong", "strong", "strong"),
      dev_roc: NaN,
      dev_land_cost: 0,
      dev_equity_multiple: Infinity,
      dev_levered_irr: NaN,
    };
    expect(overallLevel(r)).toBe(OVERALL_RULE.no_metrics);
  });
});

// =========================================================================
// Pathways and envelope statuses
// =========================================================================

describe("PATHWAYS and ENVELOPE_STATUSES", () => {
  it("PATHWAYS lists every pathway, in PROGRAM_IDS order", () => {
    expect(PATHWAYS.map((p) => p.id)).toEqual(PROGRAM_IDS);
    for (const p of PATHWAYS) {
      expect(p.name, p.id).not.toBe("");
      expect(p.summary, p.id).toMatch(/\.$/);
      expect(p.doc, p.id).toBe(`docs/pathways/${p.id}.md`);
    }
  });

  it("every status an envelope takes is listed, and every listed one occurs", () => {
    const seen = new Set<string>();
    for (const parcel of [
      ...GAUGE_PARCELS,
      // no height in the parcel data
      { ...GAUGE_PARCELS[0], height: 0, tod_regime: "ipdt" as const },
    ])
      for (const tier of TOD_TIERS) {
        const status = pathwayEnvelope("tod", parcel, { tier }).status;
        if (status) seen.add(status);
      }
    expect([...seen].sort()).toEqual([...ENVELOPE_STATUSES].sort());
    expect(Object.keys(ENVELOPE_STATUS_INFO)).toEqual([...ENVELOPE_STATUSES]);
  });

  it("not_modeled and not_applicable build nothing; the others are counted", () => {
    for (const parcel of GAUGE_PARCELS)
      for (const tier of TOD_TIERS) {
        const status = pathwayEnvelope("tod", parcel, { tier }).status!;
        if (ENVELOPE_STATUS_INFO[status].counted) continue;
        expect(
          calcParcel("tod", parcel, {}, { tier }).max_units,
          `${parcel.tmk} ${tier}`,
        ).toBe(0);
      }
  });
});

// =========================================================================
// The specs still validate what the package builds
// =========================================================================

describe("the extended specs validate as before", () => {
  it("pathway defaults pass", () => {
    for (const program of PROGRAM_IDS)
      expect(validateInputs(PATHWAY_DEFAULTS[program]).ok, program).toBe(true);
    expect(
      validateParcelRun("tod", GAUGE_PARCELS[0], {}, { tier: "base" }).ok,
    ).toBe(true);
  });
});

// =========================================================================
// The pathways' rules the app shows: each matches what the model does
// =========================================================================

describe("pathway policy and rule constants", () => {
  it("article6_parking: unset stalls follow the Article 6 minimum, or the default", () => {
    for (const program of PROGRAM_IDS) {
      const base = calculatorInputs(program, EXAMPLE_LOTS[program]);
      const { parking_ratio: _unused, ...unset } = base;
      const ratio = PATHWAY_POLICY[program].article6_parking
        ? legalParkingRatio(base.unit_type!)
        : PATHWAY_DEFAULTS[program].parking_ratio;
      expect(calcSingle(unset).parking_stalls, program).toBe(
        calcSingle({ ...base, parking_ratio: ratio }).parking_stalls,
      );
    }
  });

  it("groundFloorRetailAllowed: retail is built exactly where it says", () => {
    for (const program of PROGRAM_IDS)
      for (const zone_class of program === "tod"
        ? TOD_ELIGIBLE_DISTRICTS
        : ZONE_CLASSES) {
        const lot = { lot_sqft: 30000, zone_class, height_limit: 90 };
        const r = calcSingle(
          calculatorInputs(
            program,
            lot,
            { include_retail: true },
            program === "tod" ? { tier: "with_benefits" } : undefined,
          ),
        );
        if (r.max_units <= 0) continue;
        expect(r.net_commercial_sqft > 0, `${program} ${zone_class}`).toBe(
          groundFloorRetailAllowed(program, zone_class),
        );
      }
  });

  it("Bill 7 rents BILL7_AFFORDABLE_SHARE of its units affordable", () => {
    const r = calcSingle(calculatorInputs("bill7", EXAMPLE_LOTS.bill7));
    expect(r.max_units).toBeGreaterThan(0);
    expect(r.affordable_units).toBe(
      Math.ceil(r.max_units * BILL7_AFFORDABLE_SHARE),
    );
  });

  it("every station area has a regime, and parcels sit under one of theirs", () => {
    expect(
      [...new Set([...PDT_STATION_AREAS, ...IPDT_STATION_AREAS])].sort(),
    ).toEqual([...STATION_AREAS].sort());
    for (const parcel of GAUGE_PARCELS)
      if (parcel.station_area && parcel.tod_regime)
        expect(
          TOD_PLAN_STANDARDS[parcel.station_area].regimes,
          parcel.tmk,
        ).toContain(parcel.tod_regime);
  });

  it("PDT_LADDER is the ladder calcFarPdt and todHeightPdt apply", () => {
    for (const zone of PDT_LADDER.fixed_far_zones) {
      expect(calcFarPdt(zone, 20000, "minor_sd")).toBe(
        PDT_LADDER.fixed_far.permit,
      );
      expect(calcFarPdt(zone, 20000, "pdt")).toBe(PDT_LADDER.fixed_far.pdt);
    }
    expect(todHeightPdt(60, "minor_sd")).toBe(
      60 + PDT_LADDER.height_add_ft.minor_sd,
    );
    expect(todHeightPdt(30, "major_sd")).toBe(
      30 * PDT_LADDER.height_multiple.major_sd,
    );
  });

  it("lot and AMI limits are within what the model takes", () => {
    const topAmi = Number(AMI_LEVELS[AMI_LEVELS.length - 1].slice(4));
    for (const program of PROGRAM_IDS) {
      const { affordable_ami_max, lot_sqft } = PATHWAY_POLICY[program];
      if (affordable_ami_max != null)
        expect(affordable_ami_max, program).toBeLessThanOrEqual(topAmi);
      for (const zone of Object.keys(lot_sqft?.min_by_zone ?? {}))
        expect(ZONE_CLASSES, program).toContain(zone);
    }
  });
});

// =========================================================================
// Bill 7's districts and its tax exemption
// =========================================================================

describe("Bill 7 districts and tax exemption", () => {
  const lot = (zone_class: string): Parcel => ({
    lot_sqft: 10000,
    zone_class,
    height: 30,
  });

  it("builds only in BILL7_ELIGIBLE_DISTRICTS; elsewhere not_applicable, nothing built", () => {
    for (const zone of ZONE_CLASSES) {
      const envelope = pathwayEnvelope("bill7", lot(zone));
      const r = calcParcel("bill7", lot(zone));
      if (BILL7_ELIGIBLE_DISTRICTS.includes(zone)) {
        expect(envelope.status, zone).toBeUndefined();
        expect(r.max_units, zone).toBeGreaterThan(0);
      } else {
        expect(envelope.status, zone).toBe("not_applicable");
        expect(ENVELOPE_STATUS_INFO.not_applicable.counted).toBe(false);
        expect(r.max_units, zone).toBe(0);
        // a Max FAR lever doesn't bring it back
        expect(calcParcel("bill7", lot(zone), { max_far: 4 }).max_units).toBe(
          0,
        );
      }
    }
  });

  it("every Bill 7 parcel in the gauge data is in an eligible district", () => {
    for (const parcel of gaugeParcels.bill7 as Parcel[])
      expect(BILL7_ELIGIBLE_DISTRICTS, parcel.tmk).toContain(parcel.zone_class);
  });

  it("improvements are tax exempt up to BILL7_TAX_EXEMPT_MAX_AMI, not above", () => {
    const tax = (ami: number) =>
      calcSingle(
        calculatorInputs("bill7", EXAMPLE_LOTS.bill7, {
          affordable_ami: `ami_${ami}`,
        }),
      ).property_tax;
    expect(tax(BILL7_TAX_EXEMPT_MAX_AMI + 10)).toBeGreaterThan(
      tax(BILL7_TAX_EXEMPT_MAX_AMI) * 2,
    );
    expect(tax(BILL7_TAX_EXEMPT_MAX_AMI - 10)).toBeCloseTo(
      tax(BILL7_TAX_EXEMPT_MAX_AMI),
      -2,
    );
  });

  it("the Bill 7 summary quotes the model's figures", () => {
    const { summary } = PATHWAYS.find((p) => p.id === "bill7")!;
    expect(summary).toContain(`${TAX_EXEMPTION_YEARS}-year`);
    expect(summary).toContain(`${BILL7_MAX_HEIGHT} ft`);
  });
});

describe("lever ranges", () => {
  // the fields whose spec sets a range
  const keys = (
    Object.keys(INPUT_FIELDS) as (keyof typeof INPUT_FIELDS)[]
  ).filter((k) => (INPUT_FIELDS[k] as { range?: unknown }).range);

  it("are set on the levers apps show as sliders", () => {
    expect(keys.length).toBeGreaterThan(20);
    // a lever, or the lot's area, which the calculator's lot is set by
    for (const key of keys)
      expect(["lever", "lot"], key).toContain(INPUT_FIELDS[key].role);
  });
  // a lever's value in its range's units: AMI keys as their percent
  const asRanged = (v: unknown) =>
    typeof v === "string" ? Number(v.replace("ami_", "")) : (v as number);

  it("are well formed and inside the bounds validation accepts", () => {
    for (const program of PROGRAM_IDS)
      for (const key of keys) {
        const r = leverRange(key, program)!;
        const where = `${program} ${key}`;
        expect(r.min, where).toBeLessThan(r.max);
        expect(r.step, where).toBeGreaterThan(0);
        const steps = (r.max - r.min) / r.step;
        expect(Math.abs(steps - Math.round(steps)), where).toBeLessThan(1e-9);
        const field = INPUT_FIELDS[key] as {
          min?: number;
          max?: number;
          exclusiveMin?: number;
          enum?: readonly string[];
        };
        if (field.min != null)
          expect(r.min, where).toBeGreaterThanOrEqual(field.min);
        if (field.exclusiveMin != null)
          expect(r.min, where).toBeGreaterThan(field.exclusiveMin);
        if (field.max != null)
          expect(r.max, where).toBeLessThanOrEqual(field.max);
        // an AMI lever's range lands only on levels the model prices
        if (field.enum)
          for (let v = r.min; v <= r.max + 1e-9; v += r.step)
            expect(field.enum, where).toContain(`ami_${Math.round(v)}`);
      }
  });

  it("contain every pathway's default", () => {
    for (const program of PROGRAM_IDS) {
      const inputs = {
        ...calculatorInputs(program, EXAMPLE_LOTS[program]),
      } as Record<string, unknown>;
      inputs.cap_rate ??= DEFAULT_CAP_RATE;
      if (program === "bill7")
        inputs.grant_amount ??= statutoryGrant(
          inputs.grant_type as never,
          inputs.unit_type as string,
        );
      for (const key of keys) {
        if (inputs[key] === undefined) continue;
        const r = leverRange(key, program)!;
        const v = asRanged(inputs[key]);
        expect(v, `${program} ${key}`).toBeGreaterThanOrEqual(r.min);
        expect(v, `${program} ${key}`).toBeLessThanOrEqual(r.max);
      }
    }
  });

  it("take the limits each pathway's law sets", () => {
    for (const program of PROGRAM_IDS)
      expect(leverRange("affordable_ami", program)!.max).toBe(
        PATHWAY_POLICY[program].affordable_ami_max ??
          Number(AMI_LEVELS[AMI_LEVELS.length - 1].replace("ami_", "")),
      );
    expect(leverRange("lot_sqft", "standard")!.min).toBe(
      Math.min(
        ...Object.values(PATHWAY_POLICY.standard.lot_sqft!.min_by_zone!),
      ),
    );
    expect(leverRange("zone_class", "bill6")).toBeUndefined();
  });
});
