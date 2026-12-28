// How values spread by chance alone: the curves that turn the outcome of a test into a chance.

/** Lanczos. */
export function logGamma(z: number): number {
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

/** The regularized incomplete beta function, by its continued fraction. */
export function beta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x),
  );
  return x < (a + 1) / (a + b + 2)
    ? (front * fraction(a, b, x)) / a
    : 1 - (front * fraction(b, a, 1 - x)) / b;
}

const TINY = 1e-300;

function fraction(a: number, b: number, x: number): number {
  let c = 1;
  let d = 1 / (1 - ((a + b) * x) / (a + 1) || TINY);
  let sum = d;
  for (let m = 1; m < 5000; m++) {
    for (const step of [
      (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)),
      (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1)),
    ]) {
      d = 1 / (1 + step * d || TINY);
      c = 1 + step / c || TINY;
      sum *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-15) break;
  }
  return sum;
}

/** The upper part of the regularized incomplete gamma function. */
function gammaAbove(a: number, x: number): number {
  if (x <= 0) return 1;
  const front = Math.exp(-x + a * Math.log(x) - logGamma(a));
  if (x < a + 1) {
    let part = 1 / a;
    let sum = part;
    for (let n = 1; n < 5000; n++) {
      part *= x / (a + n);
      sum += part;
      if (part < sum * 1e-16) break;
    }
    return 1 - sum * front;
  }
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let product = d;
  for (let n = 1; n < 5000; n++) {
    const step = -n * (n - a);
    b += 2;
    d = 1 / (step * d + b || TINY);
    c = b + step / c || TINY;
    product *= d * c;
    if (Math.abs(d * c - 1) < 1e-15) break;
  }
  return product * front;
}

/** The part of Student's t that lies at least this far from 0, on both sides. */
export const tBeyond = (t: number, df: number): number =>
  Number.isFinite(t) ? beta(df / 2, 0.5, df / (df + t * t)) : 0;

/** The part of F that is at least this large. */
export const fAbove = (f: number, df1: number, df2: number): number =>
  Number.isFinite(f) ? beta(df2 / 2, df1 / 2, df2 / (df2 + df1 * f)) : 0;

/** The part of chi-square that is at least this large. */
export const chiAbove = (x: number, df: number): number => gammaAbove(df / 2, x / 2);

/** The part of the normal curve at least this far from 0, on both sides. */
export const normalBeyond = (z: number): number => gammaAbove(0.5, (z * z) / 2);
export const normalBelow = (z: number): number =>
  z < 0 ? normalBeyond(z) / 2 : 1 - normalBeyond(z) / 2;
const normalAt = (z: number): number => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);

/** Where `above` turns false, between two ends. */
function halve(above: (x: number) => boolean, low: number, high: number): number {
  for (let n = 0; n < 200 && low < high; n++) {
    const middle = (low + high) / 2;
    if (middle === low || middle === high) break;
    if (above(middle)) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** The t that this part lies beyond: 0.05 and very many degrees of freedom give 1.96. */
export const tAt = (part: number, df: number): number =>
  halve((t) => tBeyond(t, df) > part, 0, 1e4);
export const fAt = (part: number, df1: number, df2: number): number =>
  halve((f) => fAbove(f, df1, df2) > part, 0, 1e6);
export const normalFor = (part: number): number =>
  halve((z) => normalBeyond(z) > part, 0, 40);

/** Points and weights to integrate with, after Gauss and Legendre. */
const POINTS = ((count) =>
  Array.from({ length: count }, (_, n): [number, number] => {
    let x = Math.cos((Math.PI * (n + 0.75)) / (count + 0.5));
    let slope = 1;
    for (let round = 0; round < 50; round++) {
      let [now, before] = [1, 0];
      for (let j = 1; j <= count; j++)
        [now, before] = [((2 * j - 1) * x * now - (j - 1) * before) / j, now];
      slope = (count * (x * now - before)) / (x * x - 1);
      const step = now / slope;
      x -= step;
      if (Math.abs(step) < 1e-15) break;
    }
    return [x, 2 / ((1 - x * x) * slope * slope)];
  }))(64);

/** The area under a smooth curve, in two halves. */
function area(curve: (x: number) => number, from: number, to: number): number {
  const half = (to - from) / 4;
  let sum = 0;
  for (const middle of [from + half, to - half])
    for (const [x, weight] of POINTS) sum += weight * curve(middle + x * half);
  return sum * half;
}

/** The average of `of` over how far a measured spread can be from the real one. */
function overSpread(df: number, of: (spread: number) => number): number {
  const start = Math.log(2) + (df / 2) * Math.log(df / 2) - logGamma(df / 2);
  const wide = 9 / Math.sqrt(2 * df);
  return area(
    (u) =>
      u <= 0 ? 0 : Math.exp(start + (df - 1) * Math.log(u) - (df * u * u) / 2) * of(u),
    Math.max(0, 1 - wide),
    1 + wide + (df < 8 ? 2 : 0),
  );
}

/** The part of the studentized range that is at least this large, for `groups` groups. */
export function rangeAbove(q: number, groups: number, df: number): number {
  const below = (w: number) =>
    w <= 0
      ? 0
      : groups *
        area(
          (z) => normalAt(z) * (normalBelow(z) - normalBelow(z - w)) ** (groups - 1),
          -8,
          8,
        );
  if (!Number.isFinite(q)) return 0;
  const part = df > 5000 ? below(q) : overSpread(df, (u) => below(q * u));
  return Math.min(1, Math.max(0, 1 - part));
}

/** How often |t| is beyond `limit` when the real difference puts it around `shift`. */
export const shiftedBeyond = (limit: number, df: number, shift: number): number =>
  1 -
  overSpread(
    df,
    (u) => normalBelow(limit * u - shift) - normalBelow(-limit * u - shift),
  );

/** How often F is above `limit` when real differences shift it by `shift`. */
export function shiftedAbove(
  limit: number,
  df1: number,
  df2: number,
  shift: number,
): number {
  const x = (df1 * limit) / (df1 * limit + df2);
  const middle = Math.floor(shift / 2);
  let below = 0;
  const part = (n: number) =>
    Math.exp(-shift / 2 + n * Math.log(shift / 2 || TINY) - logGamma(n + 1)) *
    beta(df1 / 2 + n, df2 / 2, x);
  for (let n = middle; n >= 0; n--) {
    const own = part(n);
    below += own;
    if (own < 1e-14 && n < middle - 5) break;
  }
  for (let n = middle + 1; n < middle + 5000; n++) {
    const own = part(n);
    below += own;
    if (own < 1e-14) break;
  }
  return Math.min(1, Math.max(0, 1 - below));
}
