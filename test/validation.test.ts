// Input validation and JSON Schemas (src/validation.ts): every input the
// package itself produces passes, the mistakes the model would silently absorb
// are caught, and the JSON Schemas agree with the validator.

import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";

import {
  AMI_LEVELS,
  calcFAR,
  calcParcel,
  calcSingle,
  InvalidInputError,
  validateParcelRun,
  calcFarBill6,
  calcFarTod,
  EXAMPLE_LOTS,
  FALLBACK_LOTS,
  INPUTS_SCHEMA,
  LEVERS_SCHEMA,
  PARCEL_SCHEMA,
  parcelInputs,
  PATHWAY_DEFAULTS,
  PROGRAM_IDS,
  TOD_TIERS,
  UNIT_TYPES,
  validateInputs,
  validateLevers,
  validateParcel,
  MARKET_AMI_LEVELS,
  MAX_MARKET_AMI,
  ZONE_CLASSES,
  type FieldSpecs,
  type Parcel,
  type ProgramId,
} from "../src";
import { COST_PER_ZONE } from "../src/calculations/shared/constants";
import { INCOME_LIMITS } from "../src/calculations/shared/hhfdc-prices";
import { rentByAmi, UNIT_MIX } from "../src/calculations/shared/units";
import {
  INDUSTRIAL_ZONES,
  LOT_COVERAGE,
  ZONE_GROUPS,
} from "../src/calculations/shared/zoning";
import calculatorInputs from "./data/calculator-defaults.json";
import gaugeParcels from "./data/gauge-parcels.json";

const ajv = new Ajv2020({ allErrors: true });
const schemaAccepts = {
  inputs: ajv.compile(INPUTS_SCHEMA),
  levers: ajv.compile(LEVERS_SCHEMA),
  parcel: ajv.compile(PARCEL_SCHEMA),
};

const fields = (r: ReturnType<typeof validateInputs>) =>
  r.errors.map((e) => e.field);

// every input the package builds: the pathway defaults on both lots, the
// dashboard's own inputs, and each sample parcel under its pathway (every tier
// under TOD)
const PACKAGE_INPUTS: [string, unknown][] = [
  ...PROGRAM_IDS.flatMap((p): [string, unknown][] => [
    [
      `${p} defaults, example lot`,
      { ...PATHWAY_DEFAULTS[p], ...EXAMPLE_LOTS[p] },
    ],
    [
      `${p} defaults, fallback lot`,
      { ...PATHWAY_DEFAULTS[p], ...FALLBACK_LOTS[p] },
    ],
  ]),
  ...Object.entries(calculatorInputs)
    .filter(([k]) => !k.startsWith("_"))
    .map(([k, v]): [string, unknown] => [`calculator fixture: ${k}`, v]),
  ...Object.entries(gaugeParcels)
    .filter(([k]) => !k.startsWith("_"))
    .flatMap(([program, parcels]) =>
      (parcels as Parcel[]).flatMap((parcel) =>
        (program === "tod" ? TOD_TIERS : [undefined]).map(
          (tier): [string, unknown] => [
            `${program} ${parcel.tmk} ${tier ?? ""}`,
            parcelInputs(
              program as ProgramId,
              parcel,
              {},
              tier ? { tier } : {},
            ),
          ],
        ),
      ),
    ),
];
const PACKAGE_PARCELS = Object.entries(gaugeParcels)
  .filter(([k]) => !k.startsWith("_"))
  .flatMap(([, parcels]) => parcels as Parcel[]);

describe("validation accepts every input the package builds", () => {
  it("validateInputs and the inputs schema", () => {
    expect(PACKAGE_INPUTS.length).toBeGreaterThan(700);
    for (const [label, inputs] of PACKAGE_INPUTS) {
      expect(validateInputs(inputs).errors, label).toEqual([]);
      expect(
        schemaAccepts.inputs(inputs),
        `${label}: ${ajv.errorsText(schemaAccepts.inputs.errors)}`,
      ).toBe(true);
    }
  });

  it("validateParcel and the parcel schema", () => {
    for (const parcel of PACKAGE_PARCELS) {
      expect(validateParcel(parcel).errors, parcel.tmk).toEqual([]);
      expect(schemaAccepts.parcel(parcel), parcel.tmk).toBe(true);
    }
  });

  it("levers: any subset, without a program", () => {
    expect(validateLevers({}).ok).toBe(true);
    expect(validateLevers({ land_cost: 250, include_retail: true }).ok).toBe(
      true,
    );
    expect(schemaAccepts.levers({ land_cost: 250 })).toBe(true);
    // undefined is unset, as in the model
    expect(validateLevers({ land_cost: undefined }).ok).toBe(true);
  });
});

// mistakes the model absorbs without an error, and what validation says
const lot = { ...PATHWAY_DEFAULTS.bill6, ...EXAMPLE_LOTS.bill6 };
const INVALID: [string, Record<string, unknown>, string, RegExp][] = [
  [
    "unknown unit mix (the model builds all one-bedrooms)",
    { ...lot, unit_type: "bogus" },
    "unit_type",
    /not allowed/,
  ],
  [
    "lowercase zone (the model builds nothing)",
    { ...lot, zone_class: "a-2" },
    "zone_class",
    /did you mean "A-2"/,
  ],
  [
    "unknown zone",
    { ...lot, zone_class: "Z-9" },
    "zone_class",
    /^"Z-9" is not allowed; use one of/,
  ],
  [
    "unpublished AMI level (the model scales from 50%)",
    { ...lot, affordable_ami: "ami_85" },
    "affordable_ami",
    /^"ami_85" is not allowed; use one of/,
  ],
  [
    "zero permanent rate (the model returns NaN)",
    { ...lot, permanent_rate: 0 },
    "permanent_rate",
    /above 0/,
  ],
  [
    "zero amortization (the model returns NaN)",
    { ...lot, amort_years: 0 },
    "amort_years",
    /above 0/,
  ],
  ["NaN", { ...lot, land_cost: NaN }, "land_cost", /finite number/],
  [
    "a number as a string",
    { ...lot, land_cost: "130" },
    "land_cost",
    /finite number/,
  ],
  ["a share above 1", { ...lot, equity: 1.5 }, "equity", /at most 1/],
  [
    "a negative cost",
    { ...lot, hard_cost_per_sqft: -5 },
    "hard_cost_per_sqft",
    /at least 0/,
  ],
  [
    "a fractional unit cap",
    { ...lot, max_units: 1.5 },
    "max_units",
    /whole number/,
  ],
  [
    "a misspelled input (the model ignores it)",
    { ...lot, hold_year: 10 },
    "hold_year",
    /did you mean "hold_years"/,
  ],
  [
    "an unknown grant type (the model pays nothing)",
    { ...PATHWAY_DEFAULTS.bill7, grant_type: "pre" },
    "grant_type",
    /not allowed/,
  ],
  [
    "201H below 50% + 1 affordable (the model can throw)",
    { ...PATHWAY_DEFAULTS.h201, affordability: 0.4 },
    "affordability",
    /50% \+ 1/,
  ],
  [
    "an unknown program (the model runs bill6)",
    { ...lot, program: "bill8" },
    "program",
    /not allowed/,
  ],
  [
    "a built-in property name as a field",
    { ...lot, constructor: 5 },
    "constructor",
    /not a model input/,
  ],
  [
    "__proto__ as a field (as JSON.parse makes it)",
    JSON.parse('{"program":"bill6","__proto__":{"x":1}}') as Record<
      string,
      unknown
    >,
    "__proto__",
    /not a model input/,
  ],
];

describe("validation catches what the model would silently absorb", () => {
  it.each(INVALID)("%s", (_label, inputs, field, message) => {
    const r = validateInputs(inputs);
    expect(r.ok).toBe(false);
    const issue = r.errors.find((e) => e.field === field);
    expect(issue?.message).toMatch(message);
  });

  it("the inputs schema rejects each of them too", () => {
    for (const [label, inputs] of INVALID) {
      // JSON has no NaN; it arrives as null, which the schema also rejects
      const json: unknown = JSON.parse(JSON.stringify(inputs));
      expect(schemaAccepts.inputs(json), label).toBe(false);
    }
  });

  it("requires the program for a full set of inputs, not for levers", () => {
    expect(fields(validateInputs({ lot_sqft: 5000 }))).toEqual(["program"]);
    expect(validateLevers({ lot_sqft: 5000 }).ok).toBe(true);
  });

  it("applies the 201H rule to levers when given the program", () => {
    expect(validateLevers({ affordability: 0.4 }).ok).toBe(true);
    expect(fields(validateLevers({ affordability: 0.4 }, "h201"))).toEqual([
      "affordability",
    ]);
    expect(schemaAccepts.levers({ affordability: 0.4 })).toBe(true);
  });

  it("checks parcels: required fields, TOD values", () => {
    expect(
      fields(validateParcel({ lot_sqft: 5000, zone_class: "A-2" })),
    ).toEqual(["height"]);
    expect(
      fields(
        validateParcel({
          lot_sqft: 5000,
          zone_class: "A-2",
          height: 30,
          tod_regime: "PDT",
        }),
      ),
    ).toEqual(["tod_regime"]);
    expect(validateParcel(null).errors).toEqual([
      { field: "", message: "must be an object" },
    ]);
  });

  it("collects every problem, not just the first", () => {
    expect(
      fields(
        validateInputs({
          ...lot,
          unit_type: "bogus",
          permanent_rate: 0,
          hold_year: 1,
        }),
      ),
    ).toEqual(["unit_type", "permanent_rate", "hold_year"]);
  });
});

describe("allowed values come from the model's own tables", () => {
  it("every district a rule table names is a known zone", () => {
    const named = [
      ...Object.keys(COST_PER_ZONE),
      ...Object.keys(LOT_COVERAGE),
      ...Object.values(ZONE_GROUPS).flat(),
      ...INDUSTRIAL_ZONES,
      ...PACKAGE_PARCELS.map((p) => p.zone_class),
    ];
    for (const zone of named) expect(ZONE_CLASSES, zone).toContain(zone);
  });

  it("every known zone builds under at least one pathway", () => {
    for (const zone of ZONE_CLASSES)
      expect(
        Math.max(
          calcFAR(zone, 20000),
          calcFarBill6(zone),
          calcFarTod(zone, 20000, 0),
        ),
        zone,
      ).toBeGreaterThan(0);
  });

  it("unit mixes and AMI levels", () => {
    expect(UNIT_TYPES).toEqual(Object.keys(UNIT_MIX));
    expect(AMI_LEVELS[0]).toBe("ami_10");
    expect(AMI_LEVELS.at(-1)).toBe("ami_140");
    expect(AMI_LEVELS).toHaveLength(14);
  });

  it("market AMI runs past the HHFDC brackets to MAX_MARKET_AMI", () => {
    expect(MARKET_AMI_LEVELS.slice(0, AMI_LEVELS.length)).toEqual(AMI_LEVELS);
    expect(MARKET_AMI_LEVELS.at(-1)).toBe(`ami_${MAX_MARKET_AMI}`);
    expect(MARKET_AMI_LEVELS).toHaveLength(18);
    for (const ami of MARKET_AMI_LEVELS)
      expect(validateLevers({ market_ami: ami }).ok, ami).toBe(true);
    expect(validateLevers({ market_ami: "ami_190" }).ok).toBe(false);
    // affordable rents stay on the published brackets
    expect(validateLevers({ affordable_ami: "ami_150" }).ok).toBe(false);
  });

  it("rents above 140% AMI scale the 50% row, which the table is linear in", () => {
    // every published bracket is the 50% row scaled, so the rows past the
    // table are too
    for (const [pct, row] of Object.entries(INCOME_LIMITS))
      row.forEach((v, i) =>
        expect(v, `${pct}% AMI, ${i + 1} people`).toBeCloseTo(
          (INCOME_LIMITS[50][i] * Number(pct)) / 50,
          -1,
        ),
      );
    for (const unit of ["studio", "one_bb", "two_bb", "three_bb"])
      expect(rentByAmi("ami_180", unit), unit).toBeCloseTo(
        rentByAmi("ami_90", unit) * 2,
        -1,
      );
  });

  it("the model runs at the top market AMI", () => {
    const r = calcSingle({ ...lot, market_ami: `ami_${MAX_MARKET_AMI}` });
    expect(Number.isFinite(r.rlv)).toBe(true);
    expect(r.max_units).toBeGreaterThan(0);
  });
});

describe("field specs are tied to the input types", () => {
  it("a spec missing a field, or of the wrong kind, fails the typecheck", () => {
    type T = { a: number; b?: string };
    // @ts-expect-error b is missing
    const missing: FieldSpecs<T> = {
      a: { type: "number", required: true, description: "" },
    };
    const wrongKind: FieldSpecs<T> = {
      // @ts-expect-error a is a number, not a string
      a: { type: "string", required: true, description: "" },
      b: { type: "string", description: "" },
    };
    const notRequired: FieldSpecs<T> = {
      // @ts-expect-error a is required in T
      a: { type: "number", description: "" },
      b: { type: "string", description: "" },
    };
    expect([missing, wrongKind, notRequired]).toHaveLength(3);
  });
});

describe("calcSingle and calcParcel validate their inputs", () => {
  const parcel: Parcel = { lot_sqft: 20000, zone_class: "BMX-3", height: 150 };

  it("calcSingle throws InvalidInputError listing every problem", () => {
    const run = () =>
      calcSingle({ ...lot, zone_class: "a-2", permanent_rate: 0 });
    expect(run).toThrow(InvalidInputError);
    try {
      run();
    } catch (e) {
      expect(
        (e as InvalidInputError).errors.map((x) => x.field).sort(),
      ).toEqual(["permanent_rate", "zone_class"]);
      expect((e as Error).message).toMatch(/^Invalid model inputs: /);
      expect((e as Error).message).toContain(
        'zone_class "a-2" is not allowed; did you mean "A-2"?',
      );
      expect((e as Error).message).toContain("permanent_rate must be above 0");
    }
  });

  it("calcParcel checks the program, parcel, levers and options, each field prefixed", () => {
    expect(
      validateParcelRun(
        "bill8",
        { ...parcel, zone_class: "bmx-3" },
        { land_cost: -1 },
        { tier: "top" },
      ).errors.map((e) => e.field),
    ).toEqual([
      "program",
      "parcel.zone_class",
      "levers.land_cost",
      "opts.tier",
    ]);
    expect(() => calcParcel("h201", parcel, { affordability: 0.4 })).toThrow(
      /levers\.affordability 201H needs at least 0\.51/,
    );
    expect(() => calcParcel("bill6", { ...parcel, height: -1 })).toThrow(
      /parcel\.height must be at least 0/,
    );
  });

  it("valid inputs run as before, including limits pushed to 0 or below", () => {
    expect(calcParcel("bill6", parcel).max_units).toBeGreaterThan(0);
    expect(calcParcel("bill6", parcel, { height_limit: -20 }).max_units).toBe(
      0,
    );
    expect(calcSingle({ ...lot, max_far: -1 }).max_units).toBe(0);
  });
});
