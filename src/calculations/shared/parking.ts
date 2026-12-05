// Parking, loading and bicycle requirements (ROH Article 6).
// Part of the shared model.

import { roundHalfUp } from "./helpers";
import { mixUnitSize } from "./units";
import { INDUSTRIAL_ZONES } from "./zoning";

// parking
export const PARKING = {
  /** @deprecated not read by the model; each pathway's parking default is
   *  `parking_ratio` in src/defaults.ts (TOD and 201H 0.9) */
  stalls_per_unit: 0.9,
  // gross sqft per stall incl. drive aisles (Ulupono 2020)
  stall_sqft: 330,
  monthly_rent_per_stall: 100,
  // RLB Q2 2026 Honolulu above-ground parking, low end of $190–245
  cost_per_sqft: 190,
  // surface lot: Ulupono 2020 on-grade construction, adjusted to 2026 + margin
  surface_stall_sqft: 360,
  surface_cost_per_sqft: 30,
};
// § 21-6.20 minimum off-street parking (Table 21-6.1) and § 21-6.30(g) joint
// use (Table 21-6.2), for pathways that must provide parking
export const PARKING_MINIMUM = {
  // 1 stall per 1,000 sqft of private dwelling area, common areas excluded
  residential_sqft_per_stall: 1000,
  // Commercial 1 (retail and sales, eating and drinking, offices): 1 per 500
  retail_sqft_per_stall: 500,
  // housing and retail sharing the stalls and loading
  joint_use: 0.9,
};
// § 21-6.110 off-street loading (Table 21-6.5) and § 21-6.130 space sizes
export const LOADING = {
  // lots of this size or less need no loading space
  min_lot_sqft: 7500,
  // 19 ft x 8 ft 6 in
  small_sqft: 19 * 8.5,
  // 35 ft x 12 ft, for a third of the spaces when more than one is required
  large_sqft: 35 * 12,
};
/** legal minimum stalls per unit: 1 per 1,000 sqft of private dwelling area;
 *  exempt parcels (§ 21-6.20(a)) pass `parking_exempt` instead */
export function legalParkingRatio(unit_type: string): number {
  return mixUnitSize(unit_type) / PARKING_MINIMUM.residential_sqft_per_stall;
}
/** Table 21-6.5: loading spaces for multifamily (by units) and retail (by
 *  floor area), with the joint-use rate when both need one */
export function loadingSpaces(
  units: number,
  retail_sqft: number,
  joint_use = 1,
): number {
  const multifamily =
    units < 20
      ? 0
      : units <= 150
        ? 1
        : units <= 300
          ? 2
          : 2 + roundHalfUp((units - 300) / 200);
  const retail =
    retail_sqft < 2000
      ? 0
      : retail_sqft <= 10000
        ? 1
        : retail_sqft <= 20000
          ? 2
          : retail_sqft <= 40000
            ? 3
            : retail_sqft <= 60000
              ? 4
              : 4 + roundHalfUp((retail_sqft - 60000) / 50000);
  const joint = multifamily > 0 && retail > 0 ? joint_use : 1;
  return roundHalfUp(joint * (multifamily + retail));
}
/** § 21-6.130(a): ground area the loading spaces take, sqft */
export function loadingSqft(spaces: number): number {
  if (spaces <= 0) return 0;
  if (spaces === 1) return LOADING.small_sqft;
  const large = roundHalfUp(spaces / 3);
  return large * LOADING.large_sqft + (spaces - large) * LOADING.small_sqft;
}
/** Article 6 inputs to podiumEnvelope for a pathway that must provide
 *  parking: retail stalls, the joint-use rate and loading. An exempt lot
 *  (§ 21-6.20(a)) needs no stalls but still needs loading (§ 21-6.110). */
export function article6Parking(lot_sqft: number, parking_exempt = false) {
  return {
    retail_stalls_per_sqft: parking_exempt
      ? 0
      : 1 / PARKING_MINIMUM.retail_sqft_per_stall,
    joint_use: PARKING_MINIMUM.joint_use,
    loading: lot_sqft > LOADING.min_lot_sqft,
    bicycle: true,
  };
}
// bicycle parking
// § 21-6.40, Table 21-6.3. Costs are installed costs per space (GoodLockers,
// Nov 2025): a U-rack for short-term, a locker for long-term.
export const BICYCLE_PARKING = {
  short_term: {
    // residential: 1 per 10 units; commercial: 1 per 2,000 sqft or portion,
    // or 1 per 10 vehicle spaces or portion, whichever is greater
    units_per_space: 10,
    retail_sqft_per_space: 2000,
    stalls_per_space: 10,
    cost_per_space: 225,
  },
  long_term: {
    // residential: 1 per 2 units; commercial: 1 per 12,000 sqft, or 1 per 30
    // vehicle spaces or portion, whichever is greater
    units_per_space: 2,
    retail_sqft_per_space: 12000,
    stalls_per_space: 30,
    cost_per_space: 1250,
  },
  // § 21-6.40(d)(1): 2 ft x 6 ft, plus 5 ft clear on the 2 ft access side
  sqft_per_space: 2 * 6 + 2 * 5,
};
/** § 21-6.40(a): the districts that require bicycle parking (apartment,
 *  AMX, business, BMX, resort and Waikiki; not industrial) */
export function bicycleRequired(zone_class: string): boolean {
  return !INDUSTRIAL_ZONES.includes(zone_class);
}
/** Table 21-6.3: short- and long-term spaces for the housing and the retail,
 *  with a fraction of 0.5 or more rounded up (§ 21-6.40(b)) */
export function bicycleSpaces(
  units: number,
  retail_sqft: number,
  retail_stalls: number,
): { short_term: number; long_term: number } {
  const st = BICYCLE_PARKING.short_term;
  const lt = BICYCLE_PARKING.long_term;
  const up = (x: number) => Math.ceil(x - 1e-9);
  const retail = retail_sqft > 0;
  const short_retail = retail
    ? Math.max(
        up(retail_sqft / st.retail_sqft_per_space),
        up(retail_stalls / st.stalls_per_space),
      )
    : 0;
  const long_retail = retail
    ? Math.max(
        retail_sqft / lt.retail_sqft_per_space,
        up(retail_stalls / lt.stalls_per_space),
      )
    : 0;
  return {
    short_term: roundHalfUp(units / st.units_per_space + short_retail),
    long_term: roundHalfUp(units / lt.units_per_space + long_retail),
  };
}
