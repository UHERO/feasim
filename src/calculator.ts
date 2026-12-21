// The calculator (the dashboard's Project View): the model run on a
// hypothetical lot the user describes. These are the assumptions the
// calculator page makes in turning its lot into model inputs, so that an API
// or another app can reproduce its results without copying them.

import { type ProgramId, type SliderInputs } from "./calculations/shared/types";
import { EXAMPLE_LOTS } from "./defaults";
import {
  parcelInputs,
  type Parcel,
  type TodEnvelopeOpts,
  type TodTier,
} from "./parcels";
import type { TOD_PRECINCTS, TOD_REGIMES } from "./calculations/shared/types";

/** The calculator's hypothetical lot. Outside TOD its height is the height
 *  limit built to (Bill 7's 60 ft cap included: the lever overrides it);
 *  under TOD it is the zoned height, which the tier's envelope builds on. */
export type CalculatorLot = Required<
  Pick<SliderInputs, "lot_sqft" | "zone_class" | "height_limit">
>;

/** The calculator's TOD choices. */
export interface CalculatorTodOpts {
  tod_regime?: (typeof TOD_REGIMES)[number];
  tier?: TodTier;
  /** a key into TOD_PLAN_STANDARDS; unset is no station plan */
  station_area?: string;
  tod_precinct?: (typeof TOD_PRECINCTS)[number];
}

/** The calculator's TOD defaults, and the two assumptions it makes about
 *  every TOD lot: it is entirely in the State urban district (so only the zone
 *  and lot size can rule TOD out), and it has no map parenthetical (so PD-T
 *  approval takes the major permit height). */
export const CALCULATOR_TOD = {
  tod_regime: "ipdt",
  tier: "base",
  tod_precinct: "core",
  slu_urban: true,
  generous_height: true,
} as const satisfies Required<
  Pick<CalculatorTodOpts, "tod_regime" | "tier" | "tod_precinct">
> &
  Pick<Parcel, "slu_urban"> &
  Pick<TodEnvelopeOpts, "generous_height">;

/** The calculator's lot as a parcel. TOD adds the regime, station area and
 *  precinct (CALCULATOR_TOD for any not given) and an urban lot. */
export function calculatorParcel(
  program: ProgramId,
  lot: CalculatorLot,
  tod: CalculatorTodOpts = {},
): Parcel {
  const parcel: Parcel = {
    lot_sqft: lot.lot_sqft,
    zone_class: lot.zone_class,
    height: lot.height_limit,
  };
  if (program !== "tod") return parcel;
  return {
    ...parcel,
    tod_regime: tod.tod_regime ?? CALCULATOR_TOD.tod_regime,
    slu_urban: CALCULATOR_TOD.slu_urban,
    ...(tod.station_area && { station_area: tod.station_area }),
    tod_precinct: tod.tod_precinct ?? CALCULATOR_TOD.tod_precinct,
  };
}

/** The envelope options the calculator runs: TOD's tier with the generous
 *  PD-T height. Special district permits exist only under PD-T, so an IPD-T
 *  lot at minor_sd or major_sd runs base. */
export function calculatorEnvelopeOpts(
  program: ProgramId,
  tod: CalculatorTodOpts = {},
): TodEnvelopeOpts {
  if (program !== "tod") return {};
  const regime = tod.tod_regime ?? CALCULATOR_TOD.tod_regime;
  const asked = tod.tier ?? CALCULATOR_TOD.tier;
  const tier: TodTier =
    regime === "ipdt" && (asked === "minor_sd" || asked === "major_sd")
      ? "base"
      : asked;
  return { tier, generous_height: CALCULATOR_TOD.generous_height };
}

/**
 * The inputs the calculator runs `calcSingle` on: the pathway's defaults, then
 * `levers`, then the lot's envelope, as `parcelInputs` builds them. Outside
 * TOD the lot's height is the height limit; under TOD it is the zoned height
 * and the tier's envelope sets the limit. Max FAR follows the envelope unless
 * a lever sets it, and the TOD permit fees follow the tier (`tod_permit`).
 */
export function calculatorInputs(
  program: ProgramId,
  lot: CalculatorLot = EXAMPLE_LOTS[program],
  levers: Partial<SliderInputs> = {},
  tod: CalculatorTodOpts = {},
): SliderInputs {
  const set: Partial<SliderInputs> =
    program === "tod" || levers.height_limit !== undefined
      ? levers
      : { ...levers, height_limit: lot.height_limit };
  return parcelInputs(
    program,
    calculatorParcel(program, lot, tod),
    set,
    calculatorEnvelopeOpts(program, tod),
  );
}
