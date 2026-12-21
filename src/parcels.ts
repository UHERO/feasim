// Real parcels: each pathway's envelope rules (the Policy Gauge's) and default
// assumptions, turned into model inputs.

import {
  calcSingle,
  type ParcelOutput,
  type ProgramId,
  type SliderInputs,
} from "./calculations";
import {
  BILL7_ELIGIBLE_DISTRICTS,
  BILL7_FAR,
  BILL7_MAX_HEIGHT,
} from "./calculations/shared/constants";
import {
  NONRESIDENTIAL_REQUIRED_ZONES,
  INDUSTRIAL_ZONES,
} from "./calculations/shared/zoning";
import { calcFAR } from "./calculations/shared/zoning";
import {
  calcFarPdt,
  calcFarTod,
  IMX1_PDT_MAX_UNITS,
  residentialUse,
  todHeightLimit,
  todHeightPdt,
  todPlanCeiling,
  TOD_ELIGIBLE_DISTRICTS,
  TOD_MIN_LOT_SQFT,
} from "./calculations/shared/tod";
import {
  baseFar,
  calcFarBill6,
  openSpaceBonus,
  openSpaceBonusOver,
  openSpaceRatio,
  zoneHeightCap,
} from "./calculations/shared/zoning";
import {
  TOD_PRECINCTS,
  TOD_REGIMES,
  TOD_TIERS,
  type TodPermit,
} from "./calculations/shared/types";
import { PDT_FRONT_NO_PARKING_FT } from "./calculations/shared/zoning";
import { FALLBACK_LOTS, PATHWAY_DEFAULTS } from "./defaults";
import { assertValid, validateParcelRun } from "./validation";

// Bill 7's height cap and statutory FAR, defined in calculations/shared/constants.ts
export { BILL7_FAR, BILL7_MAX_HEIGHT };

// TOD lists, defined in calculations/shared/types.ts with the model's other choice lists
export { TOD_PRECINCTS, TOD_REGIMES, TOD_TIERS };

/** A real parcel's physical envelope. */
export interface Parcel {
  tmk?: string;
  lot_sqft: number;
  zone_class: string;
  /** ft; 0 = unknown (pathway default, or not modeled under TOD) */
  height: number;

  // TOD only
  /** PD-T in an adopted special district, IPD-T elsewhere; absent = no permit */
  tod_regime?: (typeof TOD_REGIMES)[number];
  /** entirely in the state land use urban district, § 21-9.100-5(b)(4) */
  slu_urban?: boolean;
  /** PD-T: parenthetical height on the TOD zoning map, ft */
  tod_map_bonus_height?: number;
  /** a key into TOD_PLAN_STANDARDS */
  station_area?: string;
  /** "core" <= 1/4 mi, "tiz" 1/4 to 1/2 mi */
  tod_precinct?: (typeof TOD_PRECINCTS)[number];

  // Standard, Bill 6 and 201H
  /** § 21-6.20(a): no off-street parking required */
  parking_exempt?: boolean;
}

/** The statuses an envelope takes (`Envelope.status`): TOD's, and Bill 7's
 *  "not_applicable" outside its districts. */
export const ENVELOPE_STATUSES = [
  "eligible",
  "ineligible",
  "not_modeled",
  "not_applicable",
] as const;
export type EnvelopeStatus = (typeof ENVELOPE_STATUSES)[number];

/** What each envelope status means, and whether a total over parcels counts
 *  the parcel. */
export const ENVELOPE_STATUS_INFO: Record<
  EnvelopeStatus,
  { description: string; counted: boolean }
> = {
  eligible: {
    description:
      "The lot can get the tier's permit; the envelope is the tier's.",
    counted: true,
  },
  ineligible: {
    description:
      "The lot fails a TOD gate (status_reason says which) and builds its underlying zoning.",
    counted: true,
  },
  not_modeled: {
    description: "The parcel data has no height limit, so nothing is built.",
    counted: false,
  },
  not_applicable: {
    description:
      "The pathway allows no housing on the lot: under TOD the zone at this tier (industrial districts), under Bill 7 a district outside Chapter 32. Nothing is built.",
    counted: false,
  },
};

/** A pathway's own height limit and FAR for a parcel. */
export interface Envelope {
  height_limit: number;
  max_far: number;
  /** TOD: where the FAR and height came from */
  far_source?: "base" | "ipdt_formula" | "plan_ceiling" | "pdt_ladder";
  height_source?:
    | "base"
    | "ipdt_doubling"
    | "plan_cap"
    | "pdt_minor_sd"
    | "pdt_major_sd"
    | "pdt_map_bonus";
  /** TOD, and Bill 7 outside its districts; leave "not_modeled" and
   *  "not_applicable" out of totals */
  status?: EnvelopeStatus;
  status_reason?: string;
  /** TOD: IMX-1 unit cap under PD-T */
  max_units?: number;
  /** TOD: the permits the project needs, for their fees (todPermit) */
  tod_permit?: TodPermit;
  /** FAR earned by public open space, its ground given up at 5:1 */
  open_space_bonus?: number;
  /** FAR without that bonus, where it isn't max_far - open_space_bonus */
  far_without_bonus?: number;
  /** B-1 and B-2 with IPD-T approval: BMX-3 uses, so § 21-5.50-1(c)'s
   *  nonresidential space isn't required (§ 21-9.100-5(d)(1)) */
  bmx3_uses?: boolean;
  /** PD-T: no ground-floor parking within this distance of the front, ft */
  front_no_parking_ft?: number;
}

/** Permit tiers, least to most. Minor and major permits are PD-T only (IPD-T
 *  treats them as base); "with_benefits" is PD-T or IPD-T approval. */
export type TodTier = (typeof TOD_TIERS)[number];

export interface TodEnvelopeOpts {
  tier?: TodTier;
  /** § 21-3.120-2(b) bonus, in FAR. IPD-T only. */
  density_bonus?: number;
  /** TOD zoning map parenthetical, PD-T only */
  map_bonus_height?: number;
  /** PD-T approval without a parenthetical: major permit height, not zoned */
  generous_height?: boolean;
}

/** null when the parcel clears every § 21-9.100-5(b) gate */
export function todIneligibleReason(parcel: Parcel): string | null {
  if (!parcel.tod_regime) return "outside every TOD special district boundary";
  if (!TOD_ELIGIBLE_DISTRICTS.includes(parcel.zone_class))
    return `zone ${parcel.zone_class} is not an eligible district`;
  if (parcel.lot_sqft < TOD_MIN_LOT_SQFT)
    return "below the 20,000 sqft minimum project size";
  if (parcel.slu_urban === false)
    return "not entirely within the state land use urban district";
  return null;
}

/** null unless housing is not permitted in the zone at this tier */
export function todNotApplicableReason(
  parcel: Parcel,
  tier: TodTier,
): string | null {
  if (!INDUSTRIAL_ZONES.includes(parcel.zone_class)) return null;
  // outside the TOD districts nothing lifts Table 21-5.1's bar on housing
  if (!parcel.tod_regime)
    return `multi-unit dwelling is not permitted in ${parcel.zone_class} (Table 21-5.1)`;
  if (residentialUse(parcel.zone_class, parcel.tod_regime) === "not_permitted")
    return `multi-unit dwelling is not permitted in ${parcel.zone_class} under PD-T`;
  // Table 21-9.8: housing in IMX-1 needs a minor special district permit
  if (parcel.tod_regime === "pdt")
    return tier !== "base"
      ? null
      : "IMX-1: housing needs a minor special district permit (Table 21-9.8)";
  // IPD-T has no special district permits: anything short of approval is base,
  // and base bars housing (Table 21-5.1). A lot that can't be approved (under
  // 20,000 sq ft, or not entirely urban) is base at every tier
  const needs = `housing in ${parcel.zone_class} needs IPD-T approval`;
  if (tier !== "with_benefits") return needs;
  const ineligible = todIneligibleReason(parcel);
  return ineligible ? `${needs}: ${ineligible}` : null;
}

/** sites this size or larger need a minor special district permit for new
 *  construction (Table 21-9.8) */
export const TOD_SD_MINOR_SITE_SQFT = 43560;

/**
 * the permits a TOD project needs at its tier, for their fees. Table 21-9.8:
 * new construction on a site of 1 acre or more needs a minor special district
 * permit, one under 1 acre is exempt, and a FAR or height bonus needs the
 * tier's permit, which covers the minor one. PD-T approval adds a major
 * special district permit (DPP's PD-T instructions). IPD-T lots are outside
 * the special districts: only IPD-T approval is a permit. A lot that can't
 * get the tier's bonus builds the underlying zoning, permitted as at Base.
 */
export function todPermit(
  parcel: Parcel,
  envelope: Envelope,
  tier: TodTier,
): TodPermit {
  if (envelope.status === "not_applicable" || envelope.status === "not_modeled")
    return "none";
  const bonus = envelope.status === "eligible";
  if (parcel.tod_regime !== "pdt")
    return bonus && tier === "with_benefits" ? "ipdt" : "none";
  if (bonus && tier === "with_benefits") return "pdt";
  if (bonus && tier === "major_sd") return "sd_major";
  if (bonus && tier === "minor_sd") return "sd_minor";
  // Base, or a bonus the lot can't get: residential units in IMX-1 need a
  // minor permit, as does new construction on a site of 1 acre or more
  return parcel.zone_class === "IMX-1" ||
    parcel.lot_sqft >= TOD_SD_MINOR_SITE_SQFT
    ? "sd_minor"
    : "none";
}

/**
 * PD-T approval needs a 20,000 sq ft site entirely in the State urban district
 * (§ 21-9.100-10(a)(1); DPP's PD-T instructions); a major special district
 * permit needs neither (Table 21-9.8). A PD-T lot that fails only those checks
 * would seek a major permit instead. Callers can tell from the envelope's
 * `tod_permit` ("sd_major" at the PD-T Approval tier).
 */
function pdtApprovalFallback(parcel: Parcel, tier: TodTier): boolean {
  if (parcel.tod_regime !== "pdt" || tier !== "with_benefits") return false;
  if (!todIneligibleReason(parcel)) return false;
  const relaxed = {
    ...parcel,
    lot_sqft: Math.max(parcel.lot_sqft, TOD_MIN_LOT_SQFT),
    slu_urban: true,
  };
  return todIneligibleReason(relaxed) === null;
}

function todEnvelope(parcel: Parcel, opts: TodEnvelopeOpts = {}): Envelope {
  const asked = opts.tier ?? "base";
  const tier: TodTier = pdtApprovalFallback(parcel, asked) ? "major_sd" : asked;
  const envelope = todTierEnvelope(parcel, { ...opts, tier });
  const tod_permit = todPermit(parcel, envelope, tier);
  // § 21-9.100-8(c): the special district's parking placement applies to
  // every lot in it, whatever the tier
  return parcel.tod_regime === "pdt"
    ? {
        ...envelope,
        tod_permit,
        front_no_parking_ft: PDT_FRONT_NO_PARKING_FT,
      }
    : { ...envelope, tod_permit };
}

function todTierEnvelope(parcel: Parcel, opts: TodEnvelopeOpts = {}): Envelope {
  const tier = opts.tier ?? "base";
  // the zoned height, less what the district's own rules don't allow on this
  // lot (BMX-4 above 350 ft), as in the other pathways. IPD-T approval sets its
  // own height from there (§ 21-9.100-5(e)(2))
  const base_height = zoneHeightCap(
    parcel.zone_class,
    parcel.lot_sqft,
    parcel.height,
  );

  if (!(base_height > 0)) {
    return {
      height_limit: 0,
      max_far: baseFar(parcel.zone_class, parcel.lot_sqft),
      far_source: "base",
      height_source: "base",
      status: "not_modeled",
      status_reason: "no height limit in the parcel data",
    };
  }

  const not_applicable = todNotApplicableReason(parcel, tier);
  if (not_applicable) {
    return {
      height_limit: base_height,
      max_far: baseFar(parcel.zone_class, parcel.lot_sqft),
      far_source: "base",
      height_source: "base",
      status: "not_applicable",
      status_reason: not_applicable,
      max_units: 0,
    };
  }

  // § 21-9.100-10(a)(1): the 20,000 sqft minimum is for PD-T approval, as is
  // the state urban district (DPP's PD-T instructions); minor and major special
  // district permits have neither (§ 21-9.100-8, Table 21-9.8)
  const sd_permit =
    parcel.tod_regime === "pdt" && (tier === "minor_sd" || tier === "major_sd");
  const reason = todIneligibleReason(
    sd_permit
      ? {
          ...parcel,
          lot_sqft: Math.max(parcel.lot_sqft, TOD_MIN_LOT_SQFT),
          slu_urban: true,
        }
      : parcel,
  );
  // § 21-9.100-7(c): IMX-1 housing under PD-T is limited to 10 units whether
  // or not the lot can get the tier's permit
  const pdt_imx1 = parcel.tod_regime === "pdt" && parcel.zone_class === "IMX-1";
  if (reason) {
    return {
      height_limit: base_height,
      max_far: baseFar(parcel.zone_class, parcel.lot_sqft),
      far_source: "base",
      height_source: "base",
      status: "ineligible",
      status_reason: pdt_imx1
        ? `${reason}; IMX-1 housing is limited to ${IMX1_PDT_MAX_UNITS} units`
        : reason,
      ...(pdt_imx1 && { max_units: IMX1_PDT_MAX_UNITS }),
    };
  }

  if (parcel.tod_regime === "pdt") {
    const map_bonus = opts.map_bonus_height ?? parcel.tod_map_bonus_height;
    // by right: the underlying zoning, with no open-space bonus inside a TOD
    // special district (§ 21-9.100-8(a)(1)(B))
    if (tier === "base") {
      return {
        height_limit: base_height,
        max_far: baseFar(parcel.zone_class, parcel.lot_sqft),
        far_source: "base",
        height_source: "base",
        status: "eligible",
      };
    }
    // minor or major special district permit, or PD-T approval
    // (§ 21-9.100-8(a)(1)(A), (D); § 21-9.100-10)
    const route = tier === "with_benefits" ? "pdt" : tier;
    const strict_no_bonus =
      route === "pdt" && map_bonus == null && !opts.generous_height;
    return {
      height_limit: strict_no_bonus
        ? base_height
        : todHeightPdt(base_height, route, map_bonus),
      max_far: calcFarPdt(parcel.zone_class, parcel.lot_sqft, route),
      far_source: "pdt_ladder",
      height_source: strict_no_bonus
        ? "base"
        : tier === "minor_sd"
          ? "pdt_minor_sd"
          : tier === "major_sd" || map_bonus == null
            ? "pdt_major_sd"
            : "pdt_map_bonus",
      status: "eligible",
      // § 21-9.100-7(c)
      ...(pdt_imx1 && {
        max_units: IMX1_PDT_MAX_UNITS,
        status_reason: `IMX-1 under PD-T: up to ${IMX1_PDT_MAX_UNITS} units above the ground floor, with a special district permit`,
      }),
    };
  }

  // IPD-T: every bonus needs community benefits (§ 21-9.100-5(g)(1)), so the
  // base tier is the underlying zoning, with the district's open-space bonus.
  // Special district permits don't exist outside the TOD special districts.
  if (tier !== "with_benefits") {
    const zoning_bonus =
      opts.density_bonus ?? openSpaceBonus(parcel.zone_class);
    return {
      height_limit: base_height,
      max_far: baseFar(parcel.zone_class, parcel.lot_sqft) + zoning_bonus,
      far_source: "base",
      height_source: "base",
      status: "eligible",
      open_space_bonus: zoning_bonus,
    };
  }

  const plan = todPlanCeiling(
    parcel.station_area ?? null,
    parcel.tod_precinct ?? "tiz",
  );
  const bonus = opts.density_bonus ?? openSpaceBonus(parcel.zone_class);
  const formula_far = calcFarTod(parcel.zone_class, parcel.lot_sqft, bonus);
  // a station-area plan's FAR replaces the formula where it is higher, and
  // then the open-space bonus (and its plaza) is not needed
  const plan_far = plan.far != null && plan.far > formula_far ? plan.far : null;

  // § 21-9.100-5(e)(2): a plan's height, or twice the zoned height up to
  // 450 ft where no plan height is known; a higher zoned height prevails
  const published = parcel.tod_map_bonus_height ?? plan.height;
  const height_limit = todHeightLimit(
    parcel.zone_class,
    parcel.lot_sqft,
    base_height,
    published ?? undefined,
  );

  return {
    height_limit,
    max_far: plan_far ?? formula_far,
    far_source: plan_far != null ? "plan_ceiling" : "ipdt_formula",
    height_source: published != null ? "plan_cap" : "ipdt_doubling",
    status: "eligible",
    open_space_bonus: plan_far != null ? 0 : bonus,
    // the IPD-T formula doubles the base before or after adding the bonus
    far_without_bonus:
      plan_far != null
        ? undefined
        : calcFarTod(parcel.zone_class, parcel.lot_sqft, 0),
    ...(NONRESIDENTIAL_REQUIRED_ZONES.includes(parcel.zone_class) && {
      bmx3_uses: true,
    }),
  };
}

// height used when a parcel has no recorded height (not TOD: see todEnvelope)
const DEFAULT_HEIGHT = (program: Exclude<ProgramId, "tod">): number =>
  FALLBACK_LOTS[program].height_limit;

/** A pathway's height limit and FAR for a parcel. `opts` is TOD only. */
export function pathwayEnvelope(
  program: ProgramId,
  parcel: Parcel,
  opts: TodEnvelopeOpts = {},
): Envelope {
  if (program === "tod") return todEnvelope(parcel, opts);
  // the district's own height rules over the map's (BMX-4 above 350 ft only
  // on 35,000 sq ft lots); a starting height, which height_limit can override
  const height = zoneHeightCap(
    parcel.zone_class,
    parcel.lot_sqft,
    parcel.height > 0 ? parcel.height : DEFAULT_HEIGHT(program),
  );
  switch (program) {
    // 201H builds on current zoning, so it takes the Ord. 26-7 FAR too
    case "bill6":
    case "h201":
      return withOpenSpaceBonus(
        parcel.zone_class,
        height,
        calcFarBill6(parcel.zone_class),
      );
    case "bill7":
      // Chapter 32 applies only in its districts; elsewhere nothing is built
      if (!BILL7_ELIGIBLE_DISTRICTS.includes(parcel.zone_class))
        return {
          height_limit: Math.min(height, BILL7_MAX_HEIGHT),
          max_far: 0,
          status: "not_applicable",
          status_reason: `Bill 7 does not apply in ${parcel.zone_class}`,
        };
      return {
        height_limit: Math.min(height, BILL7_MAX_HEIGHT),
        max_far: BILL7_FAR,
      };
    case "standard":
    default:
      return withOpenSpaceBonus(
        parcel.zone_class,
        height,
        calcFAR(parcel.zone_class, parcel.lot_sqft),
      );
  }
}

// § 21-3.120-2(c) open-space bonus on top of the pathway's FAR
function withOpenSpaceBonus(
  zone_class: string,
  height_limit: number,
  far: number,
): Envelope {
  const bonus = openSpaceBonusOver(zone_class, far);
  return { height_limit, max_far: far + bonus, open_space_bonus: bonus };
}

/** Ground the TOD open-space bonus uses, sqft. A number = IPD-T density bonus. */
export function todOpenSpaceCostSqft(
  parcel: Parcel,
  opts: TodEnvelopeOpts | number = {},
): number {
  const o = typeof opts === "number" ? { density_bonus: opts } : opts;
  return (
    ((todEnvelope(parcel, o).open_space_bonus ?? 0) * parcel.lot_sqft) /
    openSpaceRatio(parcel.zone_class)
  );
}

/** Each pathway's default assumptions, all but the parcel's envelope (see
 *  src/defaults.ts, where they are set). */
export const DEFAULT_INPUTS: Record<ProgramId, SliderInputs> = PATHWAY_DEFAULTS;

/**
 * Model inputs for a parcel: pathway defaults, then `levers` (undefined = not
 * set), then the parcel's envelope. `levers.height_limit` / `max_far` override
 * the envelope, including Bill 7's 60 ft cap. An overridden `max_far` includes
 * any open-space bonus, unless `open_space_bonus_mode` is "off": then it is
 * the FAR built, with no plaza. `opts` is TOD only.
 */
export function parcelInputs(
  program: ProgramId,
  parcel: Parcel,
  levers: Partial<SliderInputs> = {},
  opts: TodEnvelopeOpts = {},
): SliderInputs {
  const set = Object.fromEntries(
    Object.entries(levers).filter(([, value]) => value !== undefined),
  ) as Partial<SliderInputs>;
  const envelope = pathwayEnvelope(program, parcel, opts);
  const inputs: SliderInputs = {
    ...DEFAULT_INPUTS[program],
    ...set,
    program,
    lot_sqft: parcel.lot_sqft,
    zone_class: parcel.zone_class,
    height_limit: set.height_limit ?? envelope.height_limit,
    max_far: set.max_far ?? envelope.max_far,
  };
  if (program === "tod") {
    inputs.max_units = envelope.max_units;
    inputs.open_space_bonus = envelope.open_space_bonus ?? 0;
    if (set.max_far == null)
      inputs.far_without_bonus = envelope.far_without_bonus;
    inputs.front_no_parking_ft = envelope.front_no_parking_ft;
    inputs.tod_permit = set.tod_permit ?? envelope.tod_permit;
    if (envelope.bmx3_uses) inputs.bmx3_uses = true;
  } else if (envelope.open_space_bonus !== undefined) {
    inputs.open_space_bonus = envelope.open_space_bonus;
  }
  // a pathway that doesn't apply to the lot builds nothing, whatever FAR a
  // lever sets (TOD caps its units instead, above)
  if (program !== "tod" && envelope.status === "not_applicable")
    inputs.max_far = 0;
  // a Max FAR override counts the bonus in it, and the plaza stays set aside;
  // with the bonus off, the override is the FAR built, no plaza given up
  if (set.open_space_bonus_mode === "off" && set.max_far != null) {
    inputs.open_space_bonus = 0;
    delete inputs.far_without_bonus;
  }
  // § 21-6.20(a) exemption
  if (program === "bill6" || program === "standard" || program === "h201")
    inputs.parking_exempt = parcel.parking_exempt;
  return inputs;
}

/** `calcSingle(parcelInputs(...))`, with the parcel's TMK on the output.
 *  Throws InvalidInputError when the program, parcel, levers or opts fail
 *  validateParcelRun. */
export function calcParcel(
  program: ProgramId,
  parcel: Parcel,
  levers: Partial<SliderInputs> = {},
  opts: TodEnvelopeOpts = {},
): ParcelOutput {
  assertValid(validateParcelRun(program, parcel, levers, opts));
  const output = calcSingle(parcelInputs(program, parcel, levers, opts));
  return parcel.tmk === undefined ? output : { ...output, tmk: parcel.tmk };
}
