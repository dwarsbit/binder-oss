// The numbers that sum up a group. The same ones that R gives with its own settings.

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
  let [low, high] = [0, 1000];
  for (let n = 0; n < 80; n++) {
    const t = (low + high) / 2;
    // The part of the values that lies further out than t.
    if (beta(freedom / 2, 0.5, freedom / (freedom + t * t)) > 0.05) low = t;
    else high = t;
  }
  known.set(freedom, low);
  return low;
}

/** The regularized incomplete beta function, by its continued fraction. */
function beta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  return x < (a + 1) / (a + b + 2)
    ? (front * fraction(a, b, x)) / a
    : 1 - (front * fraction(b, a, 1 - x)) / b;
}

function fraction(a: number, b: number, x: number): number {
  const tiny = 1e-300;
  let c = 1;
  let d = 1 / (1 - ((a + b) * x) / (a + 1) || tiny);
  let sum = d;
  for (let m = 1; m < 1000; m++) {
    for (const step of [
      (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)),
      (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1)),
    ]) {
      d = 1 / (1 + step * d || tiny);
      c = 1 + step / c || tiny;
      sum *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-14) break;
  }
  return sum;
}

/** Lanczos. */
function logGamma(z: number): number {
  const parts = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406,
    12.507343278686905, -0.13857109526572012, 9.984369578019572e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  const x = z - 1;
  const t = x + 7.5;
  const sum = parts.reduce(
    (total, part, n) => total + part / (x + n + 1),
    0.9999999999998099,
  );
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(sum);
}
