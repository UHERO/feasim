// Transit-oriented development permits: eligibility, FAR and height.
// Part of the shared model.

import { baseFar, INDUSTRIAL_ZONES, openSpaceBonus } from "./zoning";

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
export const DOUBLE_AFTER_BONUS = ["B-2", "BMX-3", "BMX-4", "IMX-1"];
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
export const PDT_SCALED = [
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
/** The PD-T permit ladder, § 21-9.100-8(a)(1). A minor or major special
 *  district permit ("permit") and PD-T approval ("pdt") raise FAR to a fixed
 *  figure in `fixed_far_zones` and to a multiple of base FAR in PDT_SCALED
 *  zones; a minor or major permit raises height by `height_add_ft`, up to
 *  `height_multiple` times the base height (calcFarPdt, todHeightPdt). */
export const PDT_LADDER: {
  fixed_far_zones: readonly string[];
  fixed_far: { permit: number; pdt: number };
  far_multiple: { permit: number; pdt: number };
  height_add_ft: { minor_sd: number; major_sd: number };
  height_multiple: { minor_sd: number; major_sd: number };
} = {
  fixed_far_zones: ["B-2", "BMX-3"],
  fixed_far: { permit: 3.5, pdt: 7.0 },
  far_multiple: { permit: 1.2, pdt: 2.0 },
  height_add_ft: { minor_sd: 60, major_sd: 120 },
  height_multiple: { minor_sd: 2, major_sd: 3 },
};
export function calcFarPdt(
  zone_class: string,
  lot_sqft: number,
  route: TodPermitRoute = "pdt",
): number {
  const base = baseFar(zone_class, lot_sqft);
  if (route === "base") return base;
  const step = route === "pdt" ? "pdt" : "permit";
  if (PDT_LADDER.fixed_far_zones.includes(zone_class)) {
    return PDT_LADDER.fixed_far[step];
  }
  if (PDT_SCALED.includes(zone_class)) {
    return PDT_LADDER.far_multiple[step] * base;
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
  const permitHeight = (tier: "minor_sd" | "major_sd") =>
    Math.min(
      base_height + PDT_LADDER.height_add_ft[tier],
      PDT_LADDER.height_multiple[tier] * base_height,
    );
  const major = permitHeight("major_sd");
  const capped = (height: number) =>
    Math.max(
      base_height,
      map_bonus_height != null ? Math.min(height, map_bonus_height) : height,
    );
  switch (route) {
    case "base":
      return base_height;
    case "minor_sd":
      return capped(permitHeight("minor_sd"));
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
  /** the TOD regimes the station area's lots fall under: "pdt" in an adopted
   *  TOD special district, "ipdt" outside one. A station can have both. */
  regimes: readonly ("pdt" | "ipdt")[];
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
    regimes: ["ipdt"],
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
    regimes: ["ipdt"],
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
    regimes: ["ipdt"],
    source: "Kalihi Neighborhood TOD Plan Fig. 2-7, quarter-mile proxy",
  },
  // no plan height map published; base height governs
  Airport: {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    regimes: ["ipdt"],
    source: "no plan height map published; base height governs",
  },
  // heights come per parcel from TOD_Zoning - Proposed
  "East Kapolei": {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    regimes: ["pdt", "ipdt"],
    source: "per-parcel heights from TOD_Zoning - Proposed",
  },
  // PD-T: the § 21-9.100-8 ladders apply instead
  Waipahu: {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    regimes: ["pdt"],
    source: "PD-T; see § 21-9.100-8(a)(1)",
  },
  "Aiea-Pearl City": {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    regimes: ["pdt"],
    source: "PD-T; see § 21-9.100-8(a)(1)",
  },
  Halawa: {
    core_max_far: null,
    core_max_height: null,
    tiz_max_far: null,
    tiz_max_height: null,
    regimes: ["pdt"],
    source: "PD-T; see § 21-9.100-8(a)(1)",
  },
};

/** The station areas with lots in an adopted TOD special district (PD-T), and
 *  those with lots outside one (IPD-T), in TOD_PLAN_STANDARDS order; a station
 *  with both is in both. */
export const PDT_STATION_AREAS: readonly string[] = Object.keys(
  TOD_PLAN_STANDARDS,
).filter((s) => TOD_PLAN_STANDARDS[s].regimes.includes("pdt"));
export const IPDT_STATION_AREAS: readonly string[] = Object.keys(
  TOD_PLAN_STANDARDS,
).filter((s) => TOD_PLAN_STANDARDS[s].regimes.includes("ipdt"));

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
