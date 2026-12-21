// The pathways' names and summaries, and the rules of each pathway's law
// that apps show around the model.

import {
  BILL7_FAR,
  BILL7_MAX_HEIGHT,
  TAX_EXEMPTION_YEARS,
} from "./calculations/shared/constants";
import { TOD_MIN_LOT_SQFT, todUseZone } from "./calculations/shared/tod";
import type { ProgramId } from "./calculations/shared/types";
import { commercialFracByZone } from "./calculations/shared/zoning";

export interface PathwayInfo {
  id: ProgramId;
  /** a short name, for buttons and tables */
  name: string;
  /** the full name */
  title: string;
  /** one sentence on what the pathway is */
  summary: string;
  /** the methodology page, relative to the package root */
  doc: string;
}

/** Every pathway, in PROGRAM_IDS order. The ids are historical: `bill6` is
 *  current zoning and `standard` the rules before Ord. 26-7. */
export const PATHWAYS: readonly PathwayInfo[] = [
  {
    id: "bill6",
    name: "Standard",
    title: "Standard (current zoning, Ord. 26-7)",
    summary:
      "Baseline development under the apartment standards as amended by Ord. 26-7.",
    doc: "docs/pathways/bill6.md",
  },
  {
    id: "standard",
    name: "Before Ord. 26-7",
    title: "Standard before Ord. 26-7",
    summary:
      "Baseline development under the apartment standards before Ord. 26-7, for comparison.",
    doc: "docs/pathways/standard.md",
  },
  {
    id: "tod",
    name: "TOD",
    title: "Transit-oriented development (IPD-T / PD-T)",
    summary:
      "Development near rail stations: PD-T and IPD-T permit tiers that raise FAR and height, with no required car parking.",
    doc: "docs/pathways/tod.md",
  },
  {
    id: "h201",
    name: "201H",
    title: "HRS Chapter 201H",
    summary:
      "State affordable housing projects, with at least 50% + 1 of units affordable.",
    doc: "docs/pathways/h201.md",
  },
  {
    id: "bill7",
    name: "Bill 7",
    title: "Bill 7 (ROH Chapter 32)",
    summary: `Affordable rental housing: FAR ${BILL7_FAR.toFixed(1)} and a ${BILL7_MAX_HEIGHT} ft cap, no required parking, most fees waived, grants, and a ${TAX_EXEMPTION_YEARS}-year real property tax exemption.`,
    doc: "docs/pathways/bill7.md",
  },
];

/** A pathway's metadata by id. */
export const pathwayInfo = (id: ProgramId): PathwayInfo =>
  PATHWAYS.find((p) => p.id === id)!;

/** What each pathway's law sets that the app shows around the model. The
 *  model reads `article6_parking` (calcSingle defaults the stalls from it);
 *  `affordable_ami_max` and `lot_sqft` are the law's limits, which the model
 *  does not enforce: a caller can run any AMI or lot size. */
export interface PathwayPolicy {
  /** stalls default to the Article 6 minimum (§ 21-6.20, legalParkingRatio)
   *  when `parking_ratio` is unset; otherwise the pathway needs none */
  article6_parking: boolean;
  /** the highest AMI, %, the law lets affordable units rent at; null where the
   *  model builds no affordable units */
  affordable_ami_max: number | null;
  /** the lot sizes the law allows the pathway on, sq ft: a floor (by zone
   *  where it differs) and a ceiling; null where none applies */
  lot_sqft: {
    min?: number;
    min_by_zone?: Readonly<Record<string, number>>;
    max?: number;
  } | null;
}

export const PATHWAY_POLICY: Readonly<Record<ProgramId, PathwayPolicy>> = {
  bill6: {
    article6_parking: true,
    affordable_ami_max: null,
    // Ord. 26-7
    lot_sqft: { min_by_zone: { "A-1": 5000, "A-2": 5000, "A-3": 5000 } },
  },
  standard: {
    article6_parking: true,
    affordable_ami_max: null,
    lot_sqft: { min_by_zone: { "A-1": 7500, "A-2": 10000, "A-3": 15000 } },
  },
  tod: {
    article6_parking: false,
    // affordable rentals at 80% AMI and below, for at least 30 years
    affordable_ami_max: 80,
    // § 21-9.100-5(b): IPD-T and PD-T approval
    lot_sqft: { min: TOD_MIN_LOT_SQFT },
  },
  h201: {
    article6_parking: true,
    // HRS 201H: 50% + 1 of units at or below 140% AMI
    affordable_ami_max: 140,
    lot_sqft: null,
  },
  bill7: {
    article6_parking: false,
    // ROH Chapter 32: affordable units at or below 100% AMI (80% for the
    // property tax exemption)
    affordable_ami_max: 100,
    lot_sqft: { min: 5000, max: 20000 },
  },
};

/** Whether the model can put ground-floor retail on a lot under a pathway:
 *  the zone's commercial share is above 0. TOD takes the share of the district
 *  whose uses IPD-T imports (todUseZone), not the base district's. */
export function groundFloorRetailAllowed(
  program: ProgramId,
  zone_class: string,
): boolean {
  const use_zone = program === "tod" ? todUseZone(zone_class) : zone_class;
  return commercialFracByZone(use_zone) > 0;
}
