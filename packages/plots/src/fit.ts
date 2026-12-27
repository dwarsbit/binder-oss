// The curve that lies closest to measured points: the sum of the squares of what it is off by in
// height is as small as it can be. On plain numbers, without anything of a page.

import type { Point } from "./picture.js";

/** A function of x with a few numbers in it that are still open. */
export type Model = (x: number, values: number[]) => number;

export interface Fit {
  /** The numbers that were open, in their order. */
  values: number[];
  /** How much of the spread in height it explains: 1 when it goes through every point. */
  r2: number | null;
}

/** What a model is off by: the sum of the squares. */
export const missOf = (model: Model, points: Point[], values: number[]): number =>
  points.reduce((sum, { x, y }) => sum + (model(x, values) - y) ** 2, 0);

function fitOf(model: Model, points: Point[], values: number[]): Fit | null {
  const miss = missOf(model, points, values);
  if (!Number.isFinite(miss) || !values.every(Number.isFinite)) return null;
  const mean = points.reduce((sum, { y }) => sum + y, 0) / points.length;
  const spread = points.reduce((sum, { y }) => sum + (y - mean) ** 2, 0);
  return { values, r2: spread > 0 ? 1 - miss / spread : null };
}

/** Points that lie above each other count as one place. */
const placesOf = (points: Point[]): number => new Set(points.map(({ x }) => x)).size;

const middleOf = (points: Point[]): number =>
  points.reduce((sum, { x }) => sum + x, 0) / points.length;

export const polynomial: Model = (x, values) =>
  values.reduceRight((sum, value) => sum * x + value, 0);

/** c₀ + c₁x + c₂x² and so on, or null with too few points. */
export function fitPolynomial(points: Point[], degree: number): Fit | null {
  if (placesOf(points) <= degree) return null;
  // Around the middle and in units of the spread: years such as 1990 to 2020 lose no digits.
  const middle = middleOf(points);
  const size = Math.max(...points.map(({ x }) => Math.abs(x - middle)));
  const around = linear(
    points.map(({ x }) =>
      Array.from({ length: degree + 1 }, (_, n) => ((x - middle) / size) ** n),
    ),
    points.map(({ y }) => y),
  );
  if (!around) return null;
  // And back: each ((x − m) / s)ⁿ written out in powers of x.
  const values = Array.from({ length: degree + 1 }, () => 0);
  let power = [1];
  for (const value of around) {
    power.forEach((one, n) => (values[n] += value * one));
    power = [0, ...power].map((one, n) => (one - (power[n] ?? 0) * middle) / size);
  }
  return fitOf(polynomial, points, values);
}

/** a·e^(bx). */
export const exponential: Model = (x, [a, b]) => a * Math.exp(b * x);
/** a·x^b. */
export const powerLaw: Model = (x, [a, b]) => a * x ** b;

export const fitExponential = (points: Point[]): Fit | null =>
  placesOf(points) < 2 ? null : fitModel(exponential, points, 2, [], (x) => x);

/** Only for places above 0: elsewhere x^b has no value for most b. */
export const fitPower = (points: Point[]): Fit | null =>
  placesOf(points) < 2 || points.some(({ x }) => x < 0)
    ? null
    : fitModel(powerLaw, points, 2, [], (x) => (x > 0 ? Math.log(x) : NaN));

interface Found {
  values: number[];
  /** What missOf says of them. */
  miss: number;
}

/** The most places and combinations that are tried for a start. */
const TRIED = 40;
const MOST_STARTS = 6000;

/**
 * The numbers with which a model lies closest to the points. It tries many starts itself; `given`
 * holds what someone says to start from, by its place. Null when nothing works.
 */
export function fitModel(
  model: Model,
  points: Point[],
  count: number,
  given: Array<number | undefined> = [],
  /** What the numbers in the model multiply, when that isn't x itself. */
  scale: (x: number) => number = (x) => x,
): Fit | null {
  if (count === 0) return fitOf(model, points, []);
  const every = Math.max(1, Math.floor(points.length / TRIED));
  const few = points.filter((_, n) => n % every === 0);
  const likely = likelyFor(few, scale);
  const straight = straightIn(model, few, count, likely).filter(
    (n) => given[n] === undefined,
  );
  const bent = Array.from({ length: count }, (_, n) => n).filter(
    (n) => !straight.includes(n),
  );
  const choices = bent.map((n) => (given[n] === undefined ? likely : [given[n]]));

  /** The straight ones follow from the others. */
  const filled = (values: number[]): number[] | null => {
    if (straight.length === 0) return values;
    const bare = values.map((one, n) => (straight.includes(n) ? 0 : one));
    const base = few.map(({ x }) => model(x, bare));
    const rows = few.map(({ x }, row) =>
      straight.map((at) => model(x, bare.with(at, 1)) - base[row]),
    );
    const found = linear(
      rows,
      few.map(({ y }, row) => y - base[row]),
    );
    if (!found) return null;
    straight.forEach((at, n) => (bare[at] = found[n]));
    return bare;
  };

  const starts: Found[] = [];
  for (const choice of combined(choices)) {
    const values = Array.from({ length: count }, () => 0);
    bent.forEach((at, n) => (values[at] = choice[n]));
    const start = filled(values);
    if (!start) continue;
    const miss = missOf(model, few, start);
    if (Number.isFinite(miss)) starts.push({ values: start, miss });
  }
  // Between places at equal distances a fast wave runs through the same points as a slow one.
  const size = (values: number[]) =>
    bent.reduce((sum, n) => sum + Math.abs(values[n]), 0);
  const nothing = 1e-18 * points.reduce((sum, { y }) => sum + y * y, 0);
  const isBetter = (one: Found, other: Found) =>
    Math.abs(one.miss - other.miss) <= 1e-6 * other.miss + nothing
      ? size(one.values) < size(other.values) * (1 - 1e-6)
      : one.miss < other.miss;
  // The best start of each value, so that not all of them end in the same place.
  const seen = bent.map(() => new Set<number>());
  const isNew = ({ values }: Found) =>
    bent.length === 0 ||
    bent.filter((at, n) => !seen[n].has(values[at]) && seen[n].add(values[at])).length >
      0;
  let best: Found | null = null;
  for (const { values } of starts
    .sort((a, b) => a.miss - b.miss)
    .filter(isNew)
    .slice(0, 12)) {
    const found = closer(model, points, values);
    if (found && (!best || isBetter(found, best))) best = found;
  }
  return best && fitOf(model, points, best.values);
}

/** Numbers that are likely in a formula about these places: growth, waves, and the places. */
function likelyFor(points: Point[], scale: (x: number) => number): number[] {
  const all = points.map(({ x }) => scale(x)).filter(Number.isFinite);
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const size = high - low || Math.abs(high) || 1;
  const growth = [0.1, 0.3, 1, 2, 4, 8, 16, 40].flatMap((one) => [
    one / size,
    -one / size,
  ]);
  const waves = Array.from({ length: 14 }, (_, n) => ((n + 1) * Math.PI) / size);
  const places = [-0.2, 0.1, 0.3, 0.5, 0.7, 0.9, 1.2].map((part) => low + part * size);
  const wide = [0.05, 0.15, 0.4].map((part) => part * size);
  return [...growth, ...waves, ...places, ...wide, 0.5, 1, 2, 3, -1];
}

/** All combinations, or as many as there is time for, always the same ones. */
function* combined(choices: number[][]): Generator<number[]> {
  const all = choices.reduce((product, { length }) => product * length, 1);
  if (all <= MOST_STARTS) {
    for (let n = 0; n < all; n++) {
      let rest = n;
      yield choices.map((one) => {
        const at = rest % one.length;
        rest = Math.floor(rest / one.length);
        return one[at];
      });
    }
    return;
  }
  const pick = picker();
  for (let n = 0; n < MOST_STARTS; n++) yield choices.map(pick);
}

/** Takes one at random, but the same ones each time. */
function picker(): (from: number[]) => number {
  let seed = 1;
  return (from) => {
    seed = (seed * 48271) % 2147483647;
    return from[Math.floor((seed / 2147483647) * from.length)];
  };
}

/**
 * Which of the open numbers a model is straight in, all together: a and c in a·e^(kx) + c. Those
 * follow from the points at once, so that only the others need a start.
 */
function straightIn(
  model: Model,
  points: Point[],
  count: number,
  likely: number[],
): number[] {
  const found: number[] = [];
  const spots = points.filter((_, n) => n % Math.ceil(points.length / 5) === 0);
  const pick = picker();
  // Around values that fit these places: far from them a bell is 0, whatever its numbers are.
  const bases = Array.from({ length: 8 }, () =>
    Array.from({ length: count }, () => pick(likely) * (1 + 0.1 * pick([1, 2, 3]))),
  );
  const isStraight = (a: number, b: number) => {
    let told = 0;
    for (const base of bases)
      for (const { x } of spots) {
        const [one, other] = [a, b].map((n) => 0.3 * Math.abs(base[n]));
        const at = (first: number, second: number) => {
          const values = [...base];
          values[a] += first;
          values[b] += second;
          return model(x, values);
        };
        // Along one number alone, or along both at once.
        const [p, q, r, s] =
          a === b
            ? [at(0, 0), at(one, 0), at(one, 0), at(2 * one, 0)]
            : [at(0, 0), at(one, 0), at(0, other), at(one, other)];
        const size = Math.max(Math.abs(p), Math.abs(q), Math.abs(r), Math.abs(s));
        if (!Number.isFinite(size) || (p === q && p === r)) continue;
        if (Math.abs(p - q - r + s) > 1e-9 * size) return false;
        told++;
      }
    return told > 2;
  };
  for (let n = 0; n < count; n++)
    if (isStraight(n, n) && found.every((one) => isStraight(one, n))) found.push(n);
  return found;
}

/** Goes downhill from a start (Levenberg–Marquardt). */
function closer(model: Model, points: Point[], start: number[]): Found | null {
  let values = start;
  let miss = missOf(model, points, values);
  if (!Number.isFinite(miss)) return null;
  let brake = 1e-3;
  for (let round = 0; round < 200; round++) {
    const slopes = points.map(({ x }) =>
      values.map((value, n) => {
        const step = 1e-6 * Math.max(1e-3, Math.abs(value));
        const at = (by: number) => model(x, values.with(n, value + by));
        return (at(step) - at(-step)) / (2 * step);
      }),
    );
    const off = points.map(({ x, y }) => y - model(x, values));
    const square = values.map((_, a) =>
      values.map((__, b) => slopes.reduce((sum, row) => sum + row[a] * row[b], 0)),
    );
    const down = values.map((_, a) =>
      slopes.reduce((sum, row, n) => sum + row[a] * off[n], 0),
    );
    if (![...square.flat(), ...down].every(Number.isFinite)) break;
    let moved = false;
    for (let tries = 0; tries < 12 && !moved; tries++) {
      const step = solved(
        square.map((row, a) =>
          row.map((one, b) => (a === b ? one * (1 + brake) + 1e-300 : one)),
        ),
        down,
      );
      const next = step && values.map((value, n) => value + step[n]);
      const nextMiss = next ? missOf(model, points, next) : Infinity;
      if (next && nextMiss < miss) {
        const gain = miss - nextMiss;
        [values, moved] = [next, true];
        brake = Math.max(1e-12, brake / 8);
        const isThere = gain <= 1e-14 * miss;
        miss = nextMiss;
        if (isThere) return { values, miss };
      } else brake *= 6;
    }
    if (!moved) break;
  }
  return { values, miss };
}

/** The numbers with which the rows come closest to what they should give. */
function linear(rows: number[][], gives: number[]): number[] | null {
  const count = rows[0].length;
  const columns = Array.from({ length: count }, (_, n) => rows.map((row) => row[n]));
  if (!rows.flat().every(Number.isFinite)) return null;
  // By making the columns stand square on each other, twice, which keeps the digits.
  const made: number[][] = [];
  const upper = columns.map(() => columns.map(() => 0));
  for (let n = 0; n < count; n++) {
    const own = [...columns[n]];
    const size = Math.hypot(...own);
    for (let turn = 0; turn < 2; turn++)
      made.forEach((other, m) => {
        const part = other.reduce((sum, one, row) => sum + one * own[row], 0);
        upper[m][n] += part;
        other.forEach((one, row) => (own[row] -= part * one));
      });
    const left = Math.hypot(...own);
    if (!(left > 1e-11 * size)) return null;
    upper[n][n] = left;
    made.push(own.map((one) => one / left));
  }
  const values = made.map((own) =>
    own.reduce((sum, one, row) => sum + one * gives[row], 0),
  );
  for (let n = count - 1; n >= 0; n--) {
    for (let m = n + 1; m < count; m++) values[n] -= upper[n][m] * values[m];
    values[n] /= upper[n][n];
  }
  return values.every(Number.isFinite) ? values : null;
}

/** As many equations as unknowns, by elimination. */
function solved(square: number[][], gives: number[]): number[] | null {
  const rows = square.map((row, n) => [...row, gives[n]]);
  const count = rows.length;
  for (let n = 0; n < count; n++) {
    let top = n;
    for (let m = n + 1; m < count; m++)
      if (Math.abs(rows[m][n]) > Math.abs(rows[top][n])) top = m;
    if (!(Math.abs(rows[top][n]) > 0)) return null;
    [rows[n], rows[top]] = [rows[top], rows[n]];
    for (let m = n + 1; m < count; m++) {
      const part = rows[m][n] / rows[n][n];
      for (let at = n; at <= count; at++) rows[m][at] -= part * rows[n][at];
    }
  }
  const values = rows.map((row) => row[count]);
  for (let n = count - 1; n >= 0; n--) {
    for (let m = n + 1; m < count; m++) values[n] -= rows[n][m] * values[m];
    values[n] /= rows[n][n];
  }
  return values.every(Number.isFinite) ? values : null;
}
