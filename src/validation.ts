// Input validation and JSON Schemas for the model's inputs.

// Each input is described once, in INPUT_FIELDS and PARCEL_FIELDS. Their types
// are tied to SliderInputs and Parcel, so adding, removing or retyping an input
// without updating its spec fails the typecheck. validateInputs and the JSON
// Schemas are both built from the specs, so they can't disagree, and every list
// of allowed values comes from the model's own tables.

import { UNIT_MIX } from "./calculations/shared/units";
import {
  BUSINESS_HOUSING_OPTIONS,
  ZONE_GROUPS,
} from "./calculations/shared/zoning";
import { INCOME_LIMITS } from "./calculations/shared/hhfdc-prices";
import {
  TOD_ELIGIBLE_DISTRICTS,
  TOD_PLAN_STANDARDS,
} from "./calculations/shared/tod";
import {
  FEE_BASES,
  GRANT_TYPES,
  GRANT_UNITS,
  OPEN_SPACE_BONUS_MODES,
  PARK_OPTIONS,
  PROGRAM_IDS,
  TOD_PRECINCTS,
  TOD_PERMITS,
  TOD_REGIMES,
  TOD_TIERS,
  type SliderInputs,
} from "./calculations/shared/types";
// types only: calcSingle and calcParcel import this module
import type { Parcel, TodEnvelopeOpts } from "./parcels";

// =========================================================================
// Allowed values
// =========================================================================

/** Every zoning district the model has rules for, as the Land Use Ordinance
 *  writes it. A district may still build nothing under a given pathway (an
 *  industrial lot under current zoning, for example). */
export const ZONE_CLASSES: readonly string[] = [
  ...new Set([
    ...ZONE_GROUPS.lowDensity,
    ...TOD_ELIGIBLE_DISTRICTS,
    ...ZONE_GROUPS.waikiki,
  ]),
];

/** The unit mixes `unit_type` takes (the keys of UNIT_MIX). */
export const UNIT_TYPES: readonly string[] = Object.keys(UNIT_MIX);

/** The AMI levels `affordable_ami` takes: "ami_10" to "ami_140", the
 *  brackets of the HHFDC income limits. */
export const AMI_LEVELS: readonly string[] = Object.keys(INCOME_LIMITS).map(
  (pct) => `ami_${pct}`,
);

/** The highest AMI `market_ami` takes, %. */
export const MAX_MARKET_AMI = 180;

/** The AMI levels `market_ami` takes: the HHFDC brackets, then steps of 10 to
 *  MAX_MARKET_AMI. Above 140%, rentByAmi scales the 50% row (exact, since
 *  HHFDC's table is linear in AMI). */
const TOP_HHFDC_AMI = Math.max(...Object.keys(INCOME_LIMITS).map(Number));
export const MARKET_AMI_LEVELS: readonly string[] = [
  ...AMI_LEVELS,
  ...Array.from(
    { length: Math.max(0, (MAX_MARKET_AMI - TOP_HHFDC_AMI) / 10) },
    (_, i) => `ami_${TOP_HHFDC_AMI + (i + 1) * 10}`,
  ),
];

/** The rail station areas `station_area` takes (the keys of TOD_PLAN_STANDARDS). */
export const STATION_AREAS: readonly string[] = Object.keys(TOD_PLAN_STANDARDS);

/** 201H's floor: 50% + 1 of units affordable (HHFDC). Any `affordability` at
 *  or above it meets the rule whatever the unit count. */
export const H201_MIN_AFFORDABILITY = 0.51;

// =========================================================================
// Field specs
// =========================================================================

interface FieldBase {
  description: string;
  deprecated?: true;
}
export interface NumberField extends FieldBase {
  type: "number";
  integer?: true;
  min?: number;
  /** the value must be above this, not equal to it */
  exclusiveMin?: number;
  max?: number;
}
export interface BooleanField extends FieldBase {
  type: "boolean";
}
export interface StringField extends FieldBase {
  type: "string";
  enum?: readonly string[];
}

type FieldFor<T> = [T] extends [number]
  ? NumberField
  : [T] extends [boolean]
    ? BooleanField
    : StringField;
type RequiredKeys<T> = {
  // the usual test for an optional key: only an optional key's Pick accepts {}
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  [K in keyof T]-?: {} extends Pick<T, K> ? never : K;
}[keyof T];

/** One spec per field of T, of the matching kind, marked required exactly
 *  where T requires it. */
export type FieldSpecs<T> = {
  [K in keyof T]-?: FieldFor<NonNullable<T[K]>> &
    (K extends RequiredKeys<T> ? { required: true } : { required?: never });
};

const FRACTION = { type: "number", min: 0, max: 1 } as const;
const NON_NEGATIVE = { type: "number", min: 0 } as const;
const POSITIVE = { type: "number", exclusiveMin: 0 } as const;

/** Every model input (SliderInputs): its kind, allowed values and meaning. */
export const INPUT_FIELDS: FieldSpecs<SliderInputs> = {
  program: {
    type: "string",
    enum: PROGRAM_IDS,
    required: true,
    description:
      "The pathway: bill6 (current zoning), standard (before Ord. 26-7), bill7, tod or h201.",
  },

  // ── the lot ──────────────────────────────────────────────────────────
  lot_sqft: { ...POSITIVE, description: "Lot area, sq ft." },
  zone_class: {
    type: "string",
    enum: ZONE_CLASSES,
    description:
      'Zoning district, uppercase as the Land Use Ordinance writes it ("A-2", "BMX-3").',
  },
  // 0 or below builds nothing; the Citywide View's levers can take a parcel there
  height_limit: {
    type: "number",
    description:
      "Height limit, ft. Overrides the pathway's envelope; 0 or below builds nothing.",
  },
  max_far: {
    type: "number",
    description:
      "Floor area ratio. Overrides the pathway's envelope; 0 or below builds nothing.",
  },
  floor_height: { ...POSITIVE, description: "Floor-to-floor height, ft." },
  setback: { ...NON_NEGATIVE, description: "Front, side and rear yards, ft." },
  coverage: {
    type: "number",
    exclusiveMin: 0,
    max: 1,
    description:
      "Lot coverage limit, as a share of the lot. Overrides the zone's.",
  },
  stepback_trigger_ft: {
    ...NON_NEGATIVE,
    description: "Building height that triggers the height step-back, ft.",
  },
  stepback_above_ft: {
    ...NON_NEGATIVE,
    description: "Height above which storeys step back, ft.",
  },
  stepback_ft_per_10ft: {
    ...NON_NEGATIVE,
    description:
      "Extra side and rear setback per 10 ft of height above it, ft.",
  },
  open_space_bonus: {
    ...NON_NEGATIVE,
    description: "Open-space FAR bonus taken (B-2, BMX-3, BMX-4).",
  },
  far_without_bonus: {
    ...NON_NEGATIVE,
    description:
      "FAR without the open-space bonus, where it isn't max_far less the bonus.",
  },
  open_space_bonus_mode: {
    type: "string",
    enum: OPEN_SPACE_BONUS_MODES,
    description:
      '"auto" takes the open-space bonus where it raises the residual land value; "on" always; "off" never.',
  },
  front_no_parking_ft: {
    ...NON_NEGATIVE,
    description:
      "TOD special districts: no ground-floor parking within this distance of the front lot line, ft.",
  },
  tod_permit: {
    type: "string",
    enum: TOD_PERMITS,
    description:
      'TOD: the permits the project needs, for their fees: "none", "sd_minor" or "sd_major" (special district permit), "pdt" (PD-T approval plus a major permit) or "ipdt" (IPD-T approval). Unset charges "pdt".',
  },
  max_units: {
    ...NON_NEGATIVE,
    integer: true,
    description: "A cap on the unit count.",
  },
  bmx3_uses: {
    type: "boolean",
    description:
      "An approved IPD-T project, which takes BMX-3 uses (§ 21-9.100-5(d)(1)).",
  },
  business_housing: {
    type: "string",
    enum: ["auto", ...BUSINESS_HOUSING_OPTIONS],
    description:
      'B-1 and B-2 (§ 21-5.50-1(c)): "above" puts all housing above a nonresidential use, "min_floor_area" builds the minimum nonresidential floor area; "auto" keeps the better.',
  },

  // ── program ──────────────────────────────────────────────────────────
  unit_type: {
    type: "string",
    enum: UNIT_TYPES,
    description:
      'Unit mix, such as "studio50_1br50" (half studios, half one-bedrooms).',
  },
  affordable_ami: {
    type: "string",
    enum: AMI_LEVELS,
    description: 'Rent level of affordable units, such as "ami_80".',
  },
  market_ami: {
    type: "string",
    enum: MARKET_AMI_LEVELS,
    description: 'Rent level standing in for market rent, such as "ami_120".',
  },
  affordability: {
    ...FRACTION,
    description: "201H: share of units affordable; 0.51 or more.",
  },
  rental_split: {
    ...FRACTION,
    description: "Share of units for rent. Every pathway is 100% rental.",
  },
  sale_split: {
    ...FRACTION,
    description: "Share of units for sale. Every pathway is 100% rental.",
  },
  market_price: {
    ...NON_NEGATIVE,
    description: "Market sale price per unit, $.",
  },
  building_area_per_unit: {
    ...POSITIVE,
    description: "Bill 7: one unit per this much permitted floor area, sq ft.",
  },

  // ── retail and parking ───────────────────────────────────────────────
  include_retail: {
    type: "boolean",
    description: "Build ground-floor retail where the zone permits it.",
  },
  retail_share: {
    ...FRACTION,
    description: "Ground-floor retail, as a share of the ground floor.",
  },
  retail_rent: {
    ...NON_NEGATIVE,
    description: "Retail rent, $ per sq ft per month.",
  },
  parking_ratio: {
    ...NON_NEGATIVE,
    description: "Stalls per unit. Unset: the Article 6 minimum.",
  },
  parking_exempt: {
    type: "boolean",
    description: "No off-street parking required (§ 21-6.20(a)).",
  },

  // ── costs and fees ───────────────────────────────────────────────────
  hard_cost_per_sqft: {
    ...NON_NEGATIVE,
    description: "Construction cost, $ per sq ft of building.",
  },
  land_cost: {
    ...NON_NEGATIVE,
    description: "Land price, $ per sq ft of lot.",
  },
  impact_fee: {
    ...NON_NEGATIVE,
    description: "School impact fee, $ per chargeable unit.",
  },
  waivable_fee_basis: {
    type: "string",
    enum: FEE_BASES,
    description:
      "Which units pay the waivable fees: all_units, market_units or none.",
  },
  park: {
    type: "string",
    enum: PARK_OPTIONS,
    description: "Park dedication: in_lieu (pay the fee) or exempt.",
  },
  grant_type: {
    type: "string",
    enum: GRANT_TYPES,
    description: "Bill 7 grant: post_construct, pre_construct or none.",
  },
  grant_amount: {
    ...NON_NEGATIVE,
    description:
      "Bill 7 grant per unit, $. Unset: the ordinance amount for the grant type.",
  },
  grant_units: {
    type: "string",
    enum: GRANT_UNITS,
    description: "Bill 7: the units the pre-construction subsidy pays on.",
  },
  prevailing_wage_premium: {
    ...NON_NEGATIVE,
    description:
      "Bill 7 pre-construction: extra cost of on-site labor at prevailing wages, as a share.",
  },
  onsite_labor_share: {
    ...FRACTION,
    description:
      "Bill 7 pre-construction: on-site labor as a share of hard cost.",
  },

  // ── timing ───────────────────────────────────────────────────────────
  permitting_months: {
    ...NON_NEGATIVE,
    description: "Permitting period, months.",
  },
  const_months: {
    ...NON_NEGATIVE,
    description: "Construction period, months. 0 or unset takes the default.",
  },
  leaseup_months: {
    ...NON_NEGATIVE,
    description: "Lease-up period, months. Unset: from the absorption rate.",
  },

  // ── operations and value ─────────────────────────────────────────────
  opex_ratio: {
    ...FRACTION,
    description:
      "Operating expenses as a share of effective gross income, excluding property tax.",
  },
  cap_rate: {
    ...POSITIVE,
    description: "Market cap rate (0.051 = 5.1%). Unset: the model's 5.1%.",
  },

  // ── financing ────────────────────────────────────────────────────────
  equity: {
    ...FRACTION,
    description: "Developer equity share of total cost (a floor).",
  },
  construction_rate: {
    ...NON_NEGATIVE,
    description: "Construction loan interest rate, annual.",
  },
  permanent_rate: {
    ...POSITIVE,
    description: "Permanent loan interest rate, annual. Above 0.",
  },
  amort_years: {
    ...POSITIVE,
    description: "Permanent loan amortization, years. Above 0.",
  },
  min_dscr: {
    ...POSITIVE,
    description: "Minimum debt service coverage ratio for the permanent loan.",
  },
  hold_years: {
    ...NON_NEGATIVE,
    description: "Hold period, years. 0 selects the dev flip strategy.",
  },
  mortgage: {
    type: "number",
    deprecated: true,
    description:
      "Not read by the model; the permanent loan rate is permanent_rate.",
  },

  // ── developer returns ────────────────────────────────────────────────
  target_return: {
    ...NON_NEGATIVE,
    description:
      "Annual return carrying the land in the residual land value (0.115 = 11.5%).",
  },
  profit_margin: {
    ...NON_NEGATIVE,
    description: "Developer profit as a share of project cost.",
  },
  target_spread: {
    type: "number",
    description:
      "Return-on-cost target over the cap rate (0.015 = 1.5 points).",
  },
};

/** Every parcel field `calcParcel` reads (Parcel). */
export const PARCEL_FIELDS: FieldSpecs<Parcel> = {
  tmk: {
    type: "string",
    description: "An ID such as the tax map key, copied onto the result.",
  },
  lot_sqft: { ...POSITIVE, required: true, description: "Lot area, sq ft." },
  zone_class: {
    type: "string",
    enum: ZONE_CLASSES,
    required: true,
    description:
      'Zoning district, uppercase as the Land Use Ordinance writes it ("A-2", "BMX-3").',
  },
  height: {
    ...NON_NEGATIVE,
    required: true,
    description:
      "Height limit, ft. 0 if unknown: the pathway's default is used.",
  },
  tod_regime: {
    type: "string",
    enum: TOD_REGIMES,
    description:
      "pdt (in an adopted TOD special district) or ipdt (elsewhere). Leave out if the lot can't get a TOD permit.",
  },
  slu_urban: {
    type: "boolean",
    description: "Entirely in the State Land Use urban district.",
  },
  tod_map_bonus_height: {
    ...NON_NEGATIVE,
    description:
      "PD-T: the bonus height in parentheses on the TOD zoning map, ft.",
  },
  station_area: {
    type: "string",
    enum: STATION_AREAS,
    description: "The rail station area.",
  },
  tod_precinct: {
    type: "string",
    enum: TOD_PRECINCTS,
    description:
      '"core" (within 1/4 mile of the station) or "tiz" (1/4 to 1/2 mile).',
  },
  parking_exempt: {
    type: "boolean",
    description: "No off-street parking required (§ 21-6.20(a)).",
  },
};

/** Every TOD option `calcParcel` takes (TodEnvelopeOpts). */
export const TOD_OPTION_FIELDS: FieldSpecs<TodEnvelopeOpts> = {
  tier: {
    type: "string",
    enum: TOD_TIERS,
    description: "The TOD permit tier to run.",
  },
  density_bonus: {
    ...NON_NEGATIVE,
    description: "IPD-T: § 21-3.120-2(b) bonus, in FAR.",
  },
  map_bonus_height: {
    ...NON_NEGATIVE,
    description: "PD-T: the TOD zoning map's parenthetical height, ft.",
  },
  generous_height: {
    type: "boolean",
    description:
      "PD-T approval without a parenthetical: the major permit height.",
  },
};

// =========================================================================
// Validation
// =========================================================================

export interface ValidationIssue {
  /** the field at fault, or "" for the value as a whole */
  field: string;
  message: string;
}
export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
}

type AnySpecs = Record<
  string,
  (NumberField | BooleanField | StringField) & { required?: true }
>;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** edits (insert, delete, substitute) between two strings */
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    prev = row;
  }
  return prev[b.length];
}

/** the allowed value a mistyped one probably meant: the same but for case,
 *  "-" or "_", or, with `typos`, the nearest within two edits. Values get no
 *  typo matching: "ami_85" is not a typo for "ami_80" */
function closeMatch(
  value: string,
  allowed: readonly string[],
  { typos = false } = {},
): string | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[-_\s]/g, "");
  const same = allowed.find((a) => norm(a) === norm(value));
  if (same || !typos) return same;
  let best: string | undefined;
  let bestDistance = 3;
  for (const a of allowed) {
    const d = editDistance(norm(a), norm(value));
    if (d < bestDistance) [best, bestDistance] = [a, d];
  }
  return best;
}

function checkField(spec: AnySpecs[string], value: unknown): string | null {
  if (spec.type === "boolean")
    return typeof value === "boolean" ? null : "must be true or false";
  if (spec.type === "string") {
    if (typeof value !== "string") return "must be a string";
    if (spec.enum && !spec.enum.includes(value)) {
      const hint = closeMatch(value, spec.enum);
      return hint
        ? `"${value}" is not allowed; did you mean "${hint}"?`
        : `"${value}" is not allowed; use one of ${spec.enum.map((v) => `"${v}"`).join(", ")}`;
    }
    return null;
  }
  if (typeof value !== "number" || !Number.isFinite(value))
    return "must be a finite number";
  if (spec.integer && !Number.isInteger(value)) return "must be a whole number";
  if (spec.min != null && value < spec.min)
    return `must be at least ${spec.min}`;
  if (spec.exclusiveMin != null && value <= spec.exclusiveMin)
    return `must be above ${spec.exclusiveMin}`;
  if (spec.max != null && value > spec.max)
    return `must be at most ${spec.max}`;
  return null;
}

function validateAgainst(
  specs: AnySpecs,
  value: unknown,
  { partial = false } = {},
): ValidationIssue[] {
  if (!isPlainObject(value))
    return [{ field: "", message: "must be an object" }];
  const errors: ValidationIssue[] = [];
  for (const [field, v] of Object.entries(value)) {
    // own fields only: "constructor" or "__proto__" is not an input
    const spec = Object.hasOwn(specs, field) ? specs[field] : undefined;
    if (!spec) {
      const hint = closeMatch(field, Object.keys(specs), { typos: true });
      errors.push({
        field,
        message: hint
          ? `is not a model input; did you mean "${hint}"?`
          : "is not a model input",
      });
      continue;
    }
    // undefined means unset, as in the model
    if (v === undefined) continue;
    const message = checkField(spec, v);
    if (message) errors.push({ field, message });
  }
  if (!partial)
    for (const [field, spec] of Object.entries(specs))
      if (spec.required && value[field] === undefined)
        errors.push({ field, message: "is required" });
  return errors;
}

/** rules across fields, for a known program */
function crossFieldErrors(
  program: unknown,
  inputs: Record<string, unknown>,
): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const affordability = inputs.affordability;
  if (
    program === "h201" &&
    typeof affordability === "number" &&
    affordability < H201_MIN_AFFORDABILITY
  )
    errors.push({
      field: "affordability",
      message: `201H needs at least ${H201_MIN_AFFORDABILITY} (50% + 1 of units affordable)`,
    });
  return errors;
}

const result = (errors: ValidationIssue[]): ValidationResult => ({
  ok: errors.length === 0,
  errors,
});

/** Check a full set of model inputs, as `calcSingle` takes them. */
export function validateInputs(inputs: unknown): ValidationResult {
  const errors = validateAgainst(INPUT_FIELDS, inputs);
  if (isPlainObject(inputs))
    errors.push(...crossFieldErrors(inputs.program, inputs));
  return result(errors);
}

/** Check the levers passed to `calcParcel` or `parcelInputs`: any subset of the
 *  inputs. Pass the program to check the rules that depend on it. */
export function validateLevers(
  levers: unknown,
  program?: string,
): ValidationResult {
  const errors = validateAgainst(INPUT_FIELDS, levers, {
    partial: true,
  });
  if (isPlainObject(levers))
    errors.push(...crossFieldErrors(program ?? levers.program, levers));
  return result(errors);
}

/** Check a parcel, as `calcParcel` takes it. */
export function validateParcel(parcel: unknown): ValidationResult {
  return result(validateAgainst(PARCEL_FIELDS, parcel));
}

/** Check everything `calcParcel` takes. Fields are prefixed with the argument
 *  they belong to: "parcel.zone_class", "levers.land_cost", "opts.tier". */
export function validateParcelRun(
  program: unknown,
  parcel: unknown,
  levers: unknown = {},
  opts: unknown = {},
): ValidationResult {
  const prefixed = (arg: string, issues: ValidationIssue[]) =>
    issues.map((e) => ({ ...e, field: e.field ? `${arg}.${e.field}` : arg }));
  const errors: ValidationIssue[] = [];
  const message = checkField(INPUT_FIELDS.program, program);
  if (message) errors.push({ field: "program", message });
  errors.push(...prefixed("parcel", validateParcel(parcel).errors));
  errors.push(
    ...prefixed(
      "levers",
      validateLevers(levers, message ? undefined : (program as string)).errors,
    ),
  );
  errors.push(
    ...prefixed(
      "opts",
      validateAgainst(TOD_OPTION_FIELDS, opts, { partial: true }),
    ),
  );
  return result(errors);
}

/** Thrown by calcSingle and calcParcel when their inputs fail validation;
 *  `errors` lists every problem. */
export class InvalidInputError extends Error {
  readonly errors: ValidationIssue[];
  constructor(errors: ValidationIssue[]) {
    super(
      "Invalid model inputs: " +
        errors
          .map((e) => (e.field ? `${e.field} ${e.message}` : e.message))
          .join("; "),
    );
    this.name = "InvalidInputError";
    this.errors = errors;
  }
}

/** throw InvalidInputError unless the result is ok */
export function assertValid(r: ValidationResult): void {
  if (!r.ok) throw new InvalidInputError(r.errors);
}

// =========================================================================
// JSON Schemas (draft 2020-12), for APIs, forms and other languages
// =========================================================================

function propertySchema(spec: AnySpecs[string]): Record<string, unknown> {
  const s: Record<string, unknown> = { description: spec.description };
  if (spec.type === "number") {
    s.type = spec.integer ? "integer" : "number";
    if (spec.min != null) s.minimum = spec.min;
    if (spec.exclusiveMin != null) s.exclusiveMinimum = spec.exclusiveMin;
    if (spec.max != null) s.maximum = spec.max;
  } else {
    s.type = spec.type;
    if (spec.type === "string" && spec.enum) s.enum = [...spec.enum];
  }
  if (spec.deprecated) s.deprecated = true;
  return s;
}

function objectSchema(
  title: string,
  description: string,
  specs: AnySpecs,
  { partial = false } = {},
): Record<string, unknown> {
  const required = partial
    ? []
    : Object.entries(specs)
        .filter(([, s]) => s.required)
        .map(([k]) => k);
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title,
    description,
    type: "object",
    properties: Object.fromEntries(
      Object.entries(specs).map(([k, s]) => [k, propertySchema(s)]),
    ),
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  };
}

// 201H's affordability floor, as a JSON Schema rule
const H201_RULE = {
  if: { properties: { program: { const: "h201" } }, required: ["program"] },
  // the type repeats the base schema's, which Ajv's strict mode wants
  // alongside a numeric keyword
  then: {
    properties: {
      affordability: { type: "number", minimum: H201_MIN_AFFORDABILITY },
    },
  },
};

/** JSON Schema for a full set of model inputs (`calcSingle`). */
export const INPUTS_SCHEMA = {
  ...objectSchema(
    "SliderInputs",
    "A full set of model inputs, as calcSingle takes them.",
    INPUT_FIELDS,
  ),
  allOf: [H201_RULE],
};

/** JSON Schema for the levers passed to `calcParcel` (any subset of the inputs). */
export const LEVERS_SCHEMA = objectSchema(
  "Levers",
  "Any subset of the model inputs, overriding a pathway's defaults in calcParcel.",
  INPUT_FIELDS,
  { partial: true },
);

/** JSON Schema for a parcel (`calcParcel`). */
export const PARCEL_SCHEMA = objectSchema(
  "Parcel",
  "A real parcel, as calcParcel takes it.",
  PARCEL_FIELDS,
);
