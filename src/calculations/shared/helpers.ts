// Small helpers shared across the pipeline.
// Part of the shared model (re-exported by ../calc-shared.ts).

import { ZONE_GROUPS } from "./constants";
import { BUSINESS_FAR } from "./zoning";

// =========================================================
// HELPER FUNCTIONS
// =========================================================

// zone-based FAR formula
export function calcFAR(zone_class: string, lot_sqft: number): number {
  if (ZONE_GROUPS.lowDensity.includes(zone_class)) {
    if (lot_sqft < 10000) return 0.00003 * lot_sqft + 0.3;
    if (lot_sqft <= 40000) return 0.00001 * lot_sqft + 0.5;
    return 0.9;
  }
  if (zone_class === "A-2" || zone_class === "AMX-2") {
    if (lot_sqft < 10000) return 0.00009 * lot_sqft + 0.4;
    if (lot_sqft <= 40000) return 0.00002 * lot_sqft + 1.1;
    return 1.9;
  }
  if (zone_class === "A-3" || zone_class === "AMX-3") {
    if (lot_sqft < 10000) return 0.00014 * lot_sqft + 0.6;
    if (lot_sqft <= 20000) return 0.00004 * lot_sqft + 1.6;
    if (lot_sqft <= 40000) return 0.00002 * lot_sqft + 2.0;
    return 2.8;
  }
  if (ZONE_GROUPS.waikiki.includes(zone_class)) {
    if (lot_sqft < 20000) return 0.00003 * lot_sqft + 1.3;
    return 1.9;
  }
  // Resort, Table 21-3.4
  if (
    zone_class === "Resort" ||
    zone_class === "ResMix" ||
    zone_class === "ResCom"
  ) {
    if (lot_sqft < 10000) return 0.00006 * lot_sqft + 0.4;
    if (lot_sqft <= 30000) return 0.00002 * lot_sqft + 0.8;
    return 1.4;
  }
  // Industrial, Table 21-3.5
  if (zone_class === "I-1") return 1.0;
  if (zone_class === "I-2" || zone_class === "I-3") return 2.5;
  // IMX-1 § 21-3.140-1(c)(1) scales with the use mix; a residential model
  // takes the base rung.
  if (zone_class === "IMX-1") return 1.5;
  // Table 21-3.4 (BUSINESS_FAR, shared with calcFarBill6); the open-space
  // bonus (§ 21-3.120-2(c)) is added by each pathway that allows it
  // (openSpaceBonusOver)
  if (zone_class in BUSINESS_FAR) return BUSINESS_FAR[zone_class];
  return 0;
}
