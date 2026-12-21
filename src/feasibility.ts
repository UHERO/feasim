import type { ParcelOutput } from "./calculations/shared/types";

// Shared Feasibility Model
// scored on the four metrics the feasibility call is actually based on:
// return on cost, residual land value, equity multiple, and levered IRR

export type Level = "poor" | "marginal" | "strong";

/** The levels a metric takes, worst first. */
export const LEVELS = ["poor", "marginal", "strong"] as const satisfies Level[];

export function getLevel(value: number, lo: number, hi: number): Level {
  if (value < lo) return "poor";
  if (value < hi) return "marginal";
  return "strong";
}

/** One metric's cut-offs: below `marginal` is poor, below `strong` marginal,
 *  and `strong` or above strong (getLevel). */
export interface MetricThreshold {
  /** the result field the metric reads, or the function that derives it */
  metric: string;
  description: string;
  /** the cut-offs, as fractions or ratios */
  marginal: number;
  strong: number;
  /** "offset": the cut-offs are added to the result's dev_target_roc;
   *  "absolute": they are compared with the metric as they are */
  basis: "absolute" | "offset";
}

/** The four metrics the verdict scores, in the order scoredLevels lists them,
 *  and their cut-offs. rocLevel, rlvLevel, equityMultipleLevel and irrLevel
 *  read these. */
export const VERDICT_THRESHOLDS = {
  roc: {
    metric: "dev_roc",
    description:
      "Return on cost against the result's target (dev_target_roc): poor more than 1 point below it, marginal within 1 point, strong at or above it.",
    marginal: -0.01,
    strong: 0,
    basis: "offset",
  },
  rlv: {
    metric: "rlvRatio",
    description:
      "Residual land value per sq ft as a share of the land price: poor under 90%, marginal 90% to 110%, strong at 110% or more.",
    marginal: 0.9,
    strong: 1.1,
    basis: "absolute",
  },
  equity_multiple: {
    metric: "dev_equity_multiple",
    description:
      "Equity multiple: poor under 2.0x, marginal 2.0x to 2.5x, strong at 2.5x or more.",
    marginal: 2.0,
    strong: 2.5,
    basis: "absolute",
  },
  irr: {
    metric: "dev_levered_irr",
    description:
      "Levered IRR over the hold: poor under 8%, marginal 8% to 12%, strong at 12% or more.",
    marginal: 0.08,
    strong: 0.12,
    basis: "absolute",
  },
} as const satisfies Record<string, MetricThreshold>;

/** How overallLevel combines the scored metrics (a metric that can't be
 *  scored, such as an infinite IRR, is left out): poor when at least
 *  `poor_share` of them are poor (rounded up); strong when none is poor and at
 *  least `strong_share` are strong (rounded up); marginal otherwise. With no
 *  metric scored, `no_metrics`. */
export const OVERALL_RULE = {
  poor_share: 0.5,
  strong_share: 0.75,
  no_metrics: "poor",
} as const satisfies {
  poor_share: number;
  strong_share: number;
  no_metrics: Level;
};

// market land price per sqft; 0 when the parcel carries no land basis
export function landPricePerSqft(r: ParcelOutput): number {
  return r.lot_sqft > 0 ? r.dev_land_cost / r.lot_sqft : 0;
}

// supportable land bid as a share of the market land price
export function rlvRatio(r: ParcelOutput): number | null {
  const land = landPricePerSqft(r);
  return isFinite(r.rlv_sqft) && land > 0 ? r.rlv_sqft / land : null;
}

export function rocLevel(r: ParcelOutput): Level | null {
  if (!isFinite(r.dev_roc)) return null;
  const { marginal, strong } = VERDICT_THRESHOLDS.roc;
  return getLevel(
    r.dev_roc,
    r.dev_target_roc + marginal,
    r.dev_target_roc + strong,
  );
}

export function rlvLevel(r: ParcelOutput): Level | null {
  const ratio = rlvRatio(r);
  const { marginal, strong } = VERDICT_THRESHOLDS.rlv;
  return ratio == null ? null : getLevel(ratio, marginal, strong);
}

export function equityMultipleLevel(r: ParcelOutput): Level | null {
  const { marginal, strong } = VERDICT_THRESHOLDS.equity_multiple;
  return isFinite(r.dev_equity_multiple)
    ? getLevel(r.dev_equity_multiple, marginal, strong)
    : null;
}

export function irrLevel(r: ParcelOutput): Level | null {
  const { marginal, strong } = VERDICT_THRESHOLDS.irr;
  return isFinite(r.dev_levered_irr)
    ? getLevel(r.dev_levered_irr, marginal, strong)
    : null;
}

export function scoredLevels(r: ParcelOutput): Level[] {
  return [rocLevel(r), rlvLevel(r), equityMultipleLevel(r), irrLevel(r)].filter(
    (l): l is Level => l !== null,
  );
}

/** The verdict: the scored metrics combined by OVERALL_RULE. */
export function overallLevel(r: ParcelOutput): Level {
  const levels = scoredLevels(r);
  if (levels.length === 0) return OVERALL_RULE.no_metrics;
  const strong = levels.filter((l) => l === "strong").length;
  const poor = levels.filter((l) => l === "poor").length;
  if (poor >= Math.ceil(levels.length * OVERALL_RULE.poor_share)) return "poor";
  if (
    poor === 0 &&
    strong >= Math.ceil(levels.length * OVERALL_RULE.strong_share)
  )
    return "strong";
  return "marginal";
}

export const LEVEL_COLOR: Record<Level, string> = {
  poor: "#ef4444",
  marginal: "#facc15",
  strong: "#22c55e",
};
