// Small helpers shared across the model.
// Part of the shared model.

// § 21-6.20(b)(1), § 21-6.110(b)(3): a fraction of 0.5 or more rounds up
export function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5 + 1e-9);
}
