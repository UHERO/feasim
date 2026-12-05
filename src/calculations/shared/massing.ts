// Building massing: height step-backs, floor plates and the parking podium.
// Part of the shared model.

import { EFFICIENCY } from "./constants";
import { roundHalfUp } from "./helpers";
import {
  BICYCLE_PARKING,
  bicycleSpaces,
  loadingSpaces,
  loadingSqft,
  PARKING,
} from "./parking";
import { type SliderInputs } from "./types";
import { MAX_GROUND_LOBBY_SQFT, yardFootprint, ZONE_GROUPS } from "./zoning";

// height step-back ("wedding cake"), side and rear yards unless front is set
export type StepBack = {
  trigger_ft: number;
  above_ft: number;
  ft_per_10ft: number;
  front?: boolean;
};
// LUO height setbacks: § 21-3.80-1(c), § 21-3.90-1(c), Ord. 17-55,
// § 21-3.100-1(c), § 21-9.80-5(c); B-2 § 21-3.110-1(c)(3), BMX-3
// § 21-3.120-2(c)(2). BMX-4 has no such step-back: its rule is a 65° plane from
// the street centerline over at least half the frontage (§ 21-3.120-2(c)(5)),
// which a tower can meet by its placement, so it is not modeled. B-1 has only
// transitional setbacks next to residential lots (§ 21-3.110-1(c)(2)), which
// need the neighbouring zoning and are not modeled.
export const STEPBACK_ABOVE_40 = [
  "A-2",
  "A-3",
  "AMX-2",
  "AMX-3",
  "B-2",
  "BMX-3",
  "IMX-1",
];
export function zoneStepBack(zone_class: string): StepBack | undefined {
  if (STEPBACK_ABOVE_40.includes(zone_class))
    return { trigger_ft: 40, above_ft: 40, ft_per_10ft: 1 };
  if (zone_class === "Resort")
    return { trigger_ft: 30, above_ft: 30, ft_per_10ft: 1 };
  if (ZONE_GROUPS.waikiki.includes(zone_class))
    return { trigger_ft: 40, above_ft: 40, ft_per_10ft: 1, front: true };
  return undefined;
}
// the sliders' step-back if set, otherwise the zone's own
export function stepBackOf(
  s: SliderInputs,
  zone_default?: StepBack,
): StepBack | undefined {
  if (s.stepback_trigger_ft == null) return zone_default;
  return {
    trigger_ft: s.stepback_trigger_ft,
    above_ft: s.stepback_above_ft ?? 40,
    ft_per_10ft: s.stepback_ft_per_10ft ?? 1,
  };
}
// floor plate of each storey, ground first
export function floorPlates(i: {
  floors: number;
  floor_height: number;
  height_limit: number;
  lot_sqft: number;
  coverage_plate: number;
  setback: number;
  stepback?: StepBack;
}): number[] {
  const plates: number[] = [];
  for (let k = 1; k <= i.floors; k++) {
    let extra = 0;
    if (i.stepback && i.height_limit > i.stepback.trigger_ft) {
      const above = k * i.floor_height - i.stepback.above_ft;
      if (above > 0)
        extra = Math.ceil(above / 10 - 1e-9) * i.stepback.ft_per_10ft;
    }
    plates.push(
      Math.max(
        0,
        Math.min(
          i.coverage_plate,
          yardFootprint(
            i.lot_sqft,
            i.setback + (i.stepback?.front ? extra : 0),
            i.setback + extra,
            i.setback + extra,
          ),
        ),
      ),
    );
  }
  return plates;
}
// smallest footprint that fits `area` within each storey's plate
export function slimFootprint(plates: number[], area: number): number {
  const fits = (f: number) =>
    plates.reduce((sum, p) => sum + Math.min(f, p), 0) >= area - 1e-6;
  let lo = 0;
  let hi = plates[0] ?? 0;
  if (!fits(hi)) return hi;
  for (let n = 0; n < 60; n++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}
// one podiumEnvelope layout, with loading and bicycle parking sized for at
// most `sizing_units` units
export function podiumLayout(
  i: {
    plates: number[];
    far_cap: number;
    // most ground-floor retail the zone allows (sqft); 0 for none
    retail_cap: number;
    retail_share: number;
    // nonresidential floor area that must be built (§ 21-5.50-1(c)(1)(B)), on the
    // ground floor; a ground floor too small for it builds no housing
    retail_min?: number;
    // no housing on the ground floor but a lobby (§ 21-5.50-1(c)(1)(A))
    housing_above?: boolean;
    unit_size: number;
    parking_ratio: number;
    // stalls required per sqft of ground-floor retail (Table 21-6.1); 0 for none
    retail_stalls_per_sqft?: number;
    // Table 21-6.2 rate when housing and retail share stalls and loading. It
    // reduces required stalls only
    joint_use?: number;
    // parking_ratio is the legal minimum, so its stalls take that rate too; a
    // ratio the user sets is built as given
    legal_ratio?: boolean;
    // § 21-6.110: reserve ground for the required loading spaces
    loading?: boolean;
    // § 21-6.40: reserve ground for the required bicycle parking
    bicycle?: boolean;
    // ground-floor area along the front where no stalls or loading may go
    // (§ 21-9.100-8(c)); the building's frontage holds retail, lobby or housing
    front_strip_sqft?: number;
    // a legal cap on units (Bill 7)
    max_units?: number;
    // a cap on the unit count; only the floor area those units need is built
    unit_cap?: number;
  },
  // units the loading and bicycle parking are sized for (see podiumEnvelope)
  sizing_units = Infinity,
) {
  const plates = i.plates;
  const floors = plates.length;
  const ground = plates[0] ?? 0;
  const retail_sqft = Math.max(
    0,
    Math.min(
      Math.max(i.retail_cap, i.retail_min ?? 0),
      Math.max(i.retail_share * ground, i.retail_min ?? 0),
      i.far_cap,
      ground,
    ),
  );
  // no housing at all where the required nonresidential space doesn't fit
  const housing_above = i.housing_above ?? false;
  const no_housing =
    retail_sqft < (i.retail_min ?? 0) - 1e-6 ||
    (housing_above && retail_sqft <= 0);
  const retail_stalls = retail_sqft * (i.retail_stalls_per_sqft ?? 0);
  const parking = i.parking_ratio > 0 || retail_stalls > 0;
  // housing and retail share the required stalls (Table 21-6.2)
  const joint =
    i.parking_ratio > 0 && retail_stalls > 0 ? (i.joint_use ?? 1) : 1;
  const housing_joint = i.legal_ratio ? joint : 1;
  const stallsFor = (units: number) =>
    roundHalfUp(
      housing_joint * i.parking_ratio * units + joint * retail_stalls,
    );
  // most units whose stalls fit `capacity`; stallsFor rises with units
  const unitsFor = (capacity: number) => {
    if (stallsFor(0) > capacity) return 0;
    if (i.parking_ratio <= 0) return Infinity;
    let lo = 0;
    let hi = 1;
    while (stallsFor(hi) <= capacity) hi *= 2;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (stallsFor(mid) <= capacity) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const above = new Array<number>(floors + 1).fill(0);
  for (let j = floors - 1; j >= 0; j--) above[j] = above[j + 1] + plates[j];
  if (no_housing) above.fill(0);
  // the first storey housing may use, and the ground-floor retail that shares
  // its storeys
  const first_housing = housing_above ? Math.min(1, floors) : 0;
  const beside_retail = housing_above ? 0 : retail_sqft;
  const housingRoom = () =>
    Math.max(
      0,
      Math.min(i.far_cap - retail_sqft, above[first_housing] - beside_retail),
    );
  // a unit-count cap limits the floor area, so only those units are built
  if (i.unit_cap != null)
    i = {
      ...i,
      far_cap: Math.min(
        i.far_cap,
        retail_sqft + (i.unit_cap * i.unit_size) / EFFICIENCY + 1e-6,
      ),
    };
  const stallsOn = (sqft: number) => Math.floor(sqft / PARKING.stall_sqft);
  // storeys needed to hold `sqft`, filling from the first
  const storeysFor = (storeys: number[], sqft: number) => {
    let count = 0;
    for (
      let j = 0, filled = 0;
      j < storeys.length && filled < sqft - 1e-9;
      j++
    ) {
      filled += storeys[j];
      count++;
    }
    return count;
  };

  // loading spaces, sized for the most units the envelope holds
  const most_units = Math.min(
    Math.floor((housingRoom() * EFFICIENCY) / i.unit_size),
    i.max_units ?? Infinity,
    sizing_units,
  );
  const loading_spaces = i.loading
    ? loadingSpaces(most_units, retail_sqft, i.joint_use ?? 1)
    : 0;
  // § 21-6.40: bicycle parking, sized the same way
  const bicycle = i.bicycle
    ? bicycleSpaces(most_units, retail_sqft, retail_stalls)
    : { short_term: 0, long_term: 0 };
  // loading and bicycle parking take ground in the parking area
  const loading_sqft =
    loadingSqft(loading_spaces) +
    (bicycle.short_term + bicycle.long_term) * BICYCLE_PARKING.sqft_per_space;
  // the front strip keeps parking and loading behind the building's frontage
  const front_strip = Math.min(ground, i.front_strip_sqft ?? 0);

  // surface lot first: if every stall fits on the ground plate a slimmer
  // building leaves open, no parking is built into the building
  if (parking) {
    const residential_sqft = housingRoom();
    const units = Math.min(
      Math.floor((residential_sqft * EFFICIENCY) / i.unit_size),
      i.max_units ?? Infinity,
    );
    const stalls = stallsFor(units);
    // (A) puts the retail and a lobby on the ground floor, the housing above
    const in_storeys = residential_sqft + beside_retail;
    const ground_lobby = housing_above
      ? Math.min(MAX_GROUND_LOBBY_SQFT, Math.max(0, ground - retail_sqft))
      : 0;
    const footprint = Math.max(
      slimFootprint(plates.slice(first_housing), in_storeys),
      housing_above ? retail_sqft + ground_lobby : 0,
    );
    // the building fronts the street; open ground in the strip stays unpaved
    const open = Math.max(0, ground - Math.max(footprint, front_strip));
    if (
      stalls <= Math.floor((open - loading_sqft) / PARKING.surface_stall_sqft)
    ) {
      const parking_sqft = stalls * PARKING.surface_stall_sqft + loading_sqft;
      // the building only slims as far as the lot needs
      const built = Math.max(
        footprint,
        Math.min(ground - parking_sqft, in_storeys),
      );
      const gross_sqft =
        residential_sqft + retail_sqft + ground_lobby + parking_sqft;
      let living_stories = 0;
      for (
        let j = first_housing, filled = 0;
        j < floors && filled < residential_sqft - 1e-9;
        j++
      ) {
        filled += Math.min(built, plates[j]);
        living_stories++;
      }
      return {
        residential_sqft,
        retail_sqft,
        lobby_sqft: ground_lobby,
        units,
        stalls,
        surface_stalls: stalls,
        ground_floor_stalls: 0,
        podium_stalls: 0,
        loading_spaces,
        bicycle_short_term: bicycle.short_term,
        bicycle_long_term: bicycle.long_term,
        podium_levels: 0,
        built_floors:
          first_housing +
          storeysFor(
            plates.slice(first_housing).map((plate) => Math.min(built, plate)),
            in_storeys,
          ),
        parking_sqft,
        parking_cost: parking_sqft * PARKING.surface_cost_per_sqft,
        parking_share: gross_sqft > 0 ? parking_sqft / gross_sqft : 0,
        living_stories,
        sized_units: most_units,
      };
    }
  }

  const firstResidential = (podium_levels: number) =>
    parking ? Math.min(floors, 1 + podium_levels) : first_housing;
  const residentialAt = (podium_levels: number) => {
    const by_height = parking
      ? above[firstResidential(podium_levels)]
      : housing_above
        ? above[first_housing]
        : above[0] - retail_sqft - loading_sqft;
    const residential_sqft = Math.max(
      0,
      Math.min(i.far_cap - retail_sqft, by_height),
    );
    const by_area = Math.floor((residential_sqft * EFFICIENCY) / i.unit_size);
    const units = Math.min(by_area, i.max_units ?? Infinity);
    return { residential_sqft, units };
  };

  // without a podium, the ground floor left after its stalls is housing when
  // a unit fits there
  const ground_stalls = parking
    ? stallsOn(
        Math.max(0, ground - loading_sqft - Math.max(retail_sqft, front_strip)),
      )
    : 0;
  const groundLeft = (stalls: number) =>
    Math.max(
      0,
      ground - retail_sqft - loading_sqft - stalls * PARKING.stall_sqft,
    );
  const groundHousing = (stalls: number) =>
    !housing_above &&
    !no_housing &&
    groundLeft(stalls) >= i.unit_size / EFFICIENCY
      ? groundLeft(stalls)
      : 0;
  const fit = (sqft: number) =>
    Math.min(
      Math.floor((sqft * EFFICIENCY) / i.unit_size),
      i.max_units ?? Infinity,
    );

  // units at a podium height: the fewer of what the floors hold and what
  // the stalls allow, settled since stalls take ground-floor housing
  const optionAt = (podium_levels: number, capacity: number) => {
    const room = (stalls: number) =>
      Math.max(
        0,
        Math.min(
          i.far_cap - retail_sqft,
          above[firstResidential(podium_levels)] +
            (podium_levels === 0 ? groundHousing(stalls) : 0),
        ),
      );
    const by_stalls = unitsFor(capacity);
    // the most units whose stalls leave room for them; more units need more
    // stalls and so leave less room, so the test only fails above the answer
    const fits = (u: number) => fit(room(stallsFor(u))) >= u;
    let lo = 0;
    let hi = Math.min(fit(room(0)), by_stalls);
    if (fits(hi)) lo = hi;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    const units = lo;
    const sqft = room(stallsFor(units));
    const by_area = fit(sqft);
    return {
      units,
      // build only the floor area the parked units need
      residential_sqft:
        units < by_area
          ? Math.min(sqft, (units * i.unit_size) / EFFICIENCY)
          : sqft,
      stall_bound: units < by_area,
    };
  };

  // keep the podium that yields the most units
  let podium_levels = 0;
  let res = residentialAt(0);
  if (parking) {
    let capacity = ground_stalls;
    let best = -1;
    for (let k = 0; k < Math.max(1, floors); k++) {
      if (k > 0) capacity += stallsOn(plates[k]);
      const option = optionAt(k, capacity);
      if (option.units > best) {
        best = option.units;
        podium_levels = k;
        res = option;
      }
      // once stalls stop limiting units, a taller podium only loses floors
      if (!option.stall_bound) break;
    }
  }
  const stalls = stallsFor(res.units);
  const ground_housing =
    parking && podium_levels === 0 ? groundHousing(stalls) : 0;

  const ground_parking_sqft =
    Math.min(stalls, ground_stalls) * PARKING.stall_sqft;
  // podium floors are built whole, however full the top one is
  const podium_sqft = parking
    ? above[Math.min(1, floors)] - above[firstResidential(podium_levels)]
    : 0;
  // ground floor too small for a unit: lobby, loading, circulation. Under (A)
  // the lobby stops at 1,500 sqft and the rest of the ground is left open
  const lobby_sqft =
    housing_above || (parking && ground_housing === 0)
      ? Math.min(
          housing_above ? MAX_GROUND_LOBBY_SQFT : Infinity,
          Math.max(
            0,
            ground - retail_sqft - loading_sqft - ground_parking_sqft,
          ),
        )
      : 0;
  const parking_sqft = ground_parking_sqft + podium_sqft + loading_sqft;
  const gross_sqft =
    res.residential_sqft + retail_sqft + lobby_sqft + parking_sqft;

  const storeys = [
    ...(ground_housing > 0 ? [ground_housing] : []),
    ...plates.slice(firstResidential(podium_levels)),
  ];
  let living_stories = 0;
  for (
    let j = 0, filled = 0;
    j < storeys.length && filled < res.residential_sqft - 1e-9;
    j++
  ) {
    filled += storeys[j];
    living_stories++;
  }

  // with parking: the ground floor, the podium, then the housing above them
  const built_floors = !parking
    ? housing_above
      ? first_housing +
        storeysFor(plates.slice(first_housing), res.residential_sqft)
      : storeysFor(plates, res.residential_sqft + retail_sqft + loading_sqft)
    : res.units === 0 && retail_sqft === 0
      ? 0
      : 1 +
        podium_levels +
        storeysFor(
          plates.slice(firstResidential(podium_levels)),
          res.residential_sqft - ground_housing,
        );

  return {
    residential_sqft: res.residential_sqft,
    retail_sqft,
    lobby_sqft,
    units: res.units,
    stalls,
    surface_stalls: 0,
    ground_floor_stalls: Math.min(stalls, ground_stalls),
    podium_stalls: stalls - Math.min(stalls, ground_stalls),
    loading_spaces,
    bicycle_short_term: bicycle.short_term,
    bicycle_long_term: bicycle.long_term,
    podium_levels,
    built_floors,
    parking_sqft,
    parking_cost: parking_sqft * PARKING.cost_per_sqft,
    parking_share: gross_sqft > 0 ? parking_sqft / gross_sqft : 0,
    living_stories,
    sized_units: most_units,
  };
}
// building envelope with surface or podium parking; parking counts toward
// height, not FAR. Loading (§ 21-6.110) and bicycle parking (§ 21-6.40) are
// sized for the units built, not the most the envelope could hold, so a
// limit that doesn't bind can't change the building. Takes the smallest
// sizing that covers the units built, unless sizing for the most builds more.
export function podiumEnvelope(
  i: Parameters<typeof podiumLayout>[0],
): Omit<ReturnType<typeof podiumLayout>, "sized_units"> {
  const strip = ({ sized_units: _, ...out }: ReturnType<typeof podiumLayout>) =>
    out;
  const first = podiumLayout(i);
  if (!(i.loading || i.bicycle) || first.units >= first.sized_units)
    return strip(first);
  // units built mostly fall as the sizing rises, so "covers what it builds"
  // holds from some sizing up: find the smallest. Floors and podium levels
  // are whole, so the fall isn't strictly monotonic; the comparison below
  // keeps the result from ever building fewer units than `first`.
  let best = first;
  let lo = first.units;
  let hi = first.sized_units;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const layout = podiumLayout(i, mid);
    if (layout.units <= mid) {
      best = layout;
      hi = mid;
    } else lo = mid + 1;
  }
  return strip(best.units >= first.units ? best : first);
}
