// The numbers that sum up a group. The same ones that R gives with its own settings.

import { tAt } from "./testing/distributions.js";

export interface Summary {
  n: number;
  mean: number;
  /** Null for a single value, which has no spread. */
  sd: number | null;
  se: number | null;
  /** Half the width of the 95% confidence interval of the mean. */
  ci: number | null;
  min: number;
  /** The middle half of the values lies between these two. */
  q1: number;
  median: number;
  q3: number;
  max: number;
  total: number;
  /** Where the whiskers of a box end: the last value within 1.5 times the middle half. */
  low: number;
  high: number;
  /** The values beyond the whiskers. */
  far: number[];
}

/** Between two values in a sorted list: type 7 of R, which Excel and NumPy use too. */
function quantile(sorted: number[], part: number): number {
  const at = (sorted.length - 1) * part;
  const below = Math.floor(at);
  const next = sorted[Math.min(below + 1, sorted.length - 1)];
  return sorted[below] + (at - below) * (next - sorted[below]);
}

export function summaryOf(values: number[]): Summary | null {
  const n = values.length;
  if (!n) return null;
  const sorted = values.toSorted((a, b) => a - b);
  // Added to the first one, so that large values with a small spread lose no digits.
  const mean = sorted[0] + sorted.reduce((sum, one) => sum + (one - sorted[0]), 0) / n;
  const sd =
    n > 1
      ? Math.sqrt(sorted.reduce((sum, one) => sum + (one - mean) ** 2, 0) / (n - 1))
      : null;
  const se = sd === null ? null : sd / Math.sqrt(n);
  const [q1, median, q3] = [0.25, 0.5, 0.75].map((part) => quantile(sorted, part));
  const reach = 1.5 * (q3 - q1);
  const near = sorted.filter((one) => one >= q1 - reach && one <= q3 + reach);
  return {
    n,
    mean,
    sd,
    se,
    ci: se === null ? null : t95(n - 1) * se,
    min: sorted[0],
    q1,
    median,
    q3,
    max: sorted[n - 1],
    total: sorted.reduce((sum, one) => sum + one, 0),
    low: near[0] ?? q1,
    high: near.at(-1) ?? q3,
    far: sorted.filter((one) => one < q1 - reach || one > q3 + reach),
  };
}

export interface Trend {
  n: number;
  slope: number;
  start: number;
  /** How much of the spread in height the line explains; null when there is none. */
  r2: number | null;
  at: (x: number) => number;
  /** How far the 95% band goes up and down from the line; null with two points. */
  band: ((x: number) => number) | null;
  from: number;
  to: number;
}

/** The straight line closest to the points, or null when they don't say one. */
export function trendOf(points: Array<{ x: number; y: number }>): Trend | null {
  const n = points.length;
  if (n < 2) return null;
  const [mx, my] = [
    points.reduce((sum, { x }) => sum + x, 0) / n,
    points.reduce((sum, { y }) => sum + y, 0) / n,
  ];
  let [xx, xy, yy] = [0, 0, 0];
  for (const { x, y } of points) {
    xx += (x - mx) ** 2;
    xy += (x - mx) * (y - my);
    yy += (y - my) ** 2;
  }
  if (!(xx > 0)) return null;
  const slope = xy / xx;
  const miss = points.reduce(
    (sum, { x, y }) => sum + (y - my - slope * (x - mx)) ** 2,
    0,
  );
  const off = n > 2 ? Math.sqrt(miss / (n - 2)) * t95(n - 2) : null;
  const xs = points.map(({ x }) => x);
  return {
    n,
    slope,
    start: my - slope * mx,
    r2: yy > 0 ? 1 - miss / yy : null,
    at: (x) => my + slope * (x - mx),
    band: off === null ? null : (x) => off * Math.sqrt(1 / n + (x - mx) ** 2 / xx),
    from: xs.reduce((a, b) => Math.min(a, b)),
    to: xs.reduce((a, b) => Math.max(a, b)),
  };
}

const known = new Map<number, number>();

/** Student's t for 95%, both sides: 12.71 with one degree of freedom, 1.96 with very many. */
export function t95(freedom: number): number {
  const found = known.get(freedom);
  if (found !== undefined) return found;
  const t = tAt(0.05, freedom);
  known.set(freedom, t);
  return t;
}
