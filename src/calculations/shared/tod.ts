// Transit-oriented development permits: eligibility, FAR and height.
// Part of the shared model (re-exported by ../calc-shared.ts).

import { INDUSTRIAL_ZONES, ZONE_GROUPS } from "./constants";
import { calcFAR } from "./helpers";
import { APARTMENT_ZONES, BUSINESS_FAR } from "./zoning";

// ── Transit permits — see the model documentation ────────────────────────

// § 21-9.100-5(b)(5)
export const TOD_ELIGIBLE_DISTRICTS = [
  "A-1",
  "A-2",
  "A-3",
  "AMX-1",
  "AMX-2",
  "AMX-3",
  "B-1",
  "B-2",
  "BMX-3",
  "BMX-4",
  "Resort",
  "ResCom",
  "ResMix",
  "I-1",
  "I-2",
  "I-3",
  "IMX-1",
];

// § 21-9.100-5(b)(3), single-lot floor
export const TOD_MIN_LOT_SQFT = 20000;

// § 21-9.100-5(e)
export const TOD_MAX_FAR = 7.5;
export const TOD_MAX_HEIGHT_FT = 450;

/** whether the IPD-T bonuses are available at all */
export function todEligible(zone_class: string, lot_sqft: number): boolean {
  return (
    TOD_ELIGIBLE_DISTRICTS.includes(zone_class) && lot_sqft >= TOD_MIN_LOT_SQFT
  );
}

// § 21-9.100-5(d)(1). Use-driven only; the envelope keeps the real district.
export function todUseZone(zone_class: string): string {
  return zone_class === "BMX-4" ? "BMX-4" : "BMX-3";
}

// § 21-9.100-5(e)(1). DOUBLE_AFTER_BONUS orders it 2 x (base + bonus).
// § 21-9.100-5(e)(1)(C): FAR doubles after the open-space bonus in these only
const DOUBLE_AFTER_BONUS = ["B-2", "BMX-3", "BMX-4", "IMX-1"];

// § 21-3.120-2(c) ceilings; the bonus is the gap from base FAR
export const OPEN_SPACE_FAR_CEILING: Record<string, number> = {
  "B-2": 3.5,
  "BMX-3": 3.5,
  "BMX-4": 7.5,
};

/**
 * Base FAR by district family: Table 21-3.3 for the apartment districts,
 * calcFAR (Table 21-3.4 and the others) for the rest.
 */
export function baseFar(zone_class: string, lot_sqft = 0): number {
  // calcFAR still holds the older lot-scaled formulas other pathways depend
  // on, so calcFarBill6 supplies Table 21-3.3's current flat figures
  if (APARTMENT_ZONES.includes(zone_class)) return calcFarBill6(zone_class);
  return calcFAR(zone_class, lot_sqft);
}

/** largest open-space bonus the district allows, in FAR */
export function openSpaceBonus(zone_class: string): number {
  return openSpaceBonusOver(zone_class, baseFar(zone_class));
}

/** open-space bonus on top of a pathway's own FAR, up to the district ceiling */
export function openSpaceBonusOver(zone_class: string, far: number): number {
  const ceiling = OPEN_SPACE_FAR_CEILING[zone_class];
  return ceiling == null ? 0 : Math.max(0, ceiling - far);
}

// floor area earned per sq ft of public open space: 5 in B-2 and BMX-3
// (§ 21-3.110-1(c)(5), § 21-3.120-2(c)(7)), 10 in BMX-4 (§ 21-3.120-2(c)(8)).
// Arcades (3:1, 5:1 in BMX-4) are not modeled.
export const OPEN_SPACE_FLOOR_PER_SQFT: Record<string, number> = {
  "B-2": 5,
  "BMX-3": 5,
  "BMX-4": 10,
};

/** floor area earned per sq ft of public open space in the district (5 elsewhere) */
export function openSpaceRatio(zone_class?: string): number {
  return (zone_class && OPEN_SPACE_FLOOR_PER_SQFT[zone_class]) || 5;
}

/** lot left for the building once the bonus's public open space is set aside */
export function lotAfterOpenSpace(
  lot_sqft: number,
  bonus = 0,
  zone_class?: string,
): number {
  return (
    lot_sqft -
    Math.min(lot_sqft, (bonus * lot_sqft) / openSpaceRatio(zone_class))
  );
}

// § 21-3.120-1(a)(1): BMX-4 above 350 ft needs a project of at least 35,000
// sq ft (and a major special district permit and 35% public open space, which
// are not modeled). B-1's 40 ft (Table 21-3.4) is in the parcel data as its
// zoned height, like every other district's; it is a starting point the Max
// Height lever can raise, not a cap.
export const BMX4_TALL_HEIGHT = 350;
export const BMX4_TALL_MIN_LOT_SQFT = 35000;

/** the zoned height the district's own rules allow on this lot (the starting
 *  height; levers can still set another) */
export function zoneHeightCap(
  zone_class: string,
  lot_sqft: number,
  height: number,
): number {
  if (zone_class === "BMX-4" && lot_sqft < BMX4_TALL_MIN_LOT_SQFT)
    return Math.min(height, BMX4_TALL_HEIGHT);
  return height;
}

export function calcFarTod(
  zone_class: string,
  lot_sqft: number,
  // defaults to the district ceiling; 0 = no public open space provided
  density_bonus?: number,
  plan_far?: number,
): number {
  if (!todEligible(zone_class, lot_sqft)) {
    return baseFar(zone_class, lot_sqft);
  }
  const base = baseFar(zone_class, lot_sqft);
  const bonus = density_bonus ?? openSpaceBonus(zone_class);
  const doubled = DOUBLE_AFTER_BONUS.includes(zone_class)
    ? 2 * (base + bonus)
    : 2 * base + bonus;
  const capped = Math.min(doubled, TOD_MAX_FAR);
  return plan_far != null && plan_far > capped ? plan_far : capped;
}

// § 21-9.100-8(a)(1)(A). B-1, BMX-4 and resort are absent from the ladder.
export type TodPermitRoute = "base" | "minor_sd" | "major_sd" | "pdt";

const PDT_SCALED = [
  "A-1",
  "A-2",
  "A-3",
  "AMX-1",
  "AMX-2",
  "AMX-3",
  "I-1",
  "I-2",
  "I-3",
  "IMX-1",
];

export function calcFarPdt(
  zone_class: string,
  lot_sqft: number,
  route: TodPermitRoute = "pdt",
): number {
  const base = baseFar(zone_class, lot_sqft);
  if (route === "base") return base;
  if (zone_class === "BMX-3" || zone_class === "B-2") {
    return route === "pdt" ? 7.0 : 3.5;
  }
  if (PDT_SCALED.includes(zone_class)) {
    return route === "pdt" ? 2.0 * base : 1.2 * base;
  }
  // B-1, BMX-4, resort: no uplift path
  return base;
}

// § 21-9.100-8(a)(1)(D): every route goes up to the map's parenthetical bonus
// height where one is shown; PD-T approval reaches the parenthetical, or the
// major permit height where the map shows none.
export function todHeightPdt(
  base_height: number,
  route: TodPermitRoute = "pdt",
  map_bonus_height?: number,
): number {
  const major = Math.min(base_height + 120, 3 * base_height);
  const capped = (height: number) =>
    Math.max(
      base_height,
      map_bonus_height != null ? Math.min(height, map_bonus_height) : height,
    );
  switch (route) {
    case "base":
      return base_height;
    case "minor_sd":
      return capped(Math.min(base_height + 60, 2 * base_height));
    case "major_sd":
      return capped(major);
    case "pdt":
      return Math.max(base_height, map_bonus_height ?? major);
  }
}

// Table 21-5.1 bars multi-unit dwelling in industrial districts; IPD-T lifts
// that via the BMX-3 use import (§ 21-9.100-5(d)(1)). Under PD-T only IMX-1
// may have dwellings: up to 10 per zoning lot above the ground floor, with a
// special district permit (§ 21-9.100-7(c)).
export const IMX1_PDT_MAX_UNITS = 10;

export type ResidentialUse = "permitted" | "discretionary" | "not_permitted";

export function residentialUse(
  zone_class: string,
  regime: "pdt" | "ipdt",
): ResidentialUse {
  if (!INDUSTRIAL_ZONES.includes(zone_class)) return "permitted";
  if (regime === "ipdt") return "permitted"; // BMX-3 uses imported
  return zone_class === "IMX-1" ? "discretionary" : "not_permitted";
}

// Community-benefit ceilings by precinct. A null falls back to the
// § 21-9.100-5(e)(1)(A) formula, correct where a plan is silent.
export interface TodPlanStandards {
  /** core TOD Precinct, <= 1/4 mile */
  core_max_far: number | null;

  core_max_height: number | null;
  /** TIZ Precinct, 1/4 to 1/2 mile */
  tiz_max_far: number | null;
  tiz_max_height: number | null;
  /** figures came from the quarter-mile proxy, not the plan's own polygons */
  approximate?: boolean;
  source: string;
}

export const TOD_PLAN_STANDARDS: Record<string, TodPlanStandards> = {
  // Figs. 5-3 / 5-4, quarter-mile proxy
  "Ala Moana": {
    core_max_far: 10.0,
    core_max_height: 400,
    tiz_max_far: 7.0,
    tiz_max_height: 350,
    approximate: true,
    source:
      "Ala Moana Neighborhood TOD Plan Figs. 5-3 / 5-4, quarter-mile proxy; corroborated by Res. 20-174 (KCR 10.0/400ft), 17-175 (9.95/400ft), 17-221 (9.215/400ft), 20-315 (7.0/400ft)",
  },
  // Figs. 2-6 / 2-7, same proxy.
  Downtown: {
    core_max_far: 7.5,
    core_max_height: 400,
    tiz_max_far: 4.5,
    tiz_max_height: 250,
    approximate: true,
    source:
      "Downtown Neighborhood TOD Plan Figs. 2-6 / 2-7, quarter-mile proxy",
  },
  // Maps published but not yet read; parcels stay not_modeled.
  // Fig. 2-7. FAR map not transcribed.
  Kalihi: {
    core_max_far: null,
    core_max_height: 200,
    tiz_max_far: null,
    tiz_max_height: 150,
    approximate: true,
    source: "Kalihi Neighborhood TOD Plan Fig. 2-7, quarter-mile proxy",
  },
  // no plan height map published; base height governs
  Airport: {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    source: "no plan height map published; base height governs",
  },
  // heights come per parcel from TOD_Zoning - Proposed
  "East Kapolei": {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    source: "per-parcel heights from TOD_Zoning - Proposed",
  },
  // PD-T: the § 21-9.100-8 ladders apply instead
  Waipahu: {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    source: "PD-T; see § 21-9.100-8(a)(1)",
  },
  "Aiea-Pearl City": {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    source: "PD-T; see § 21-9.100-8(a)(1)",
  },
  Halawa: {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    source: "PD-T; see § 21-9.100-8(a)(1)",
  },
};

/** nulls where the plan is silent or untranscribed */
export function todPlanCeiling(
  station_area: string | null,
  precinct: "core" | "tiz",
): { far: number | null; height: number | null; approximate: boolean } {
  const std = station_area ? TOD_PLAN_STANDARDS[station_area] : undefined;
  if (!std) return { far: null, height: null, approximate: false };
  const approximate = std.approximate === true;
  return precinct === "core"
    ? { far: std.core_max_far, height: std.core_max_height, approximate }
    : { far: std.tiz_max_far, height: std.tiz_max_height, approximate };
}

// § 21-9.100-5(e)(2): where there is no draft neighborhood TOD plan, height may
// be up to twice the underlying limit or 450 ft, whichever is lower. Where a
// draft or approved plan exists its maximum governs, except that an existing
// higher limit prevails.
export function todHeightLimit(
  zone_class: string,
  lot_sqft: number,
  base_height: number,
  plan_height?: number,
): number {
  if (!todEligible(zone_class, lot_sqft)) return base_height;
  if (plan_height != null) return Math.max(plan_height, base_height);
  return Math.max(base_height, Math.min(2 * base_height, TOD_MAX_HEIGHT_FT));
}

// calculate FAR based on bill 6 ordinanace (ONLY USE FOR BILL 6 PATH)
export function calcFarBill6(zone_class: string): number {
  // Ord. 26-7 changed the apartment districts only; business districts keep
  // Table 21-3.4
  if (zone_class in BUSINESS_FAR) return BUSINESS_FAR[zone_class];
  if (ZONE_GROUPS.lowDensity.includes(zone_class)) return 2.0;
  if (zone_class === "A-2" || zone_class === "AMX-2") return 3.0;
  if (
    zone_class === "A-3" ||
    zone_class === "AMX-3" ||
    ZONE_GROUPS.waikiki.includes(zone_class)
  )
    return 4.0;
  return 0;
}
