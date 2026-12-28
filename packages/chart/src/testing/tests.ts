// The tests themselves, on plain lists of numbers. The same outcomes as R and SciPy give with their
// own settings; tests.test.ts holds the numbers they were compared with.

import {
  chiAbove,
  fAbove,
  logGamma,
  normalBeyond,
  rangeAbove,
  tAt,
  tBeyond,
} from "./distributions.js";

export const total = (list: readonly number[]): number =>
  list.reduce((sum, one) => sum + one, 0);
/** Added to the first one, so that large values with a small spread lose no digits. */
export const mean = (list: readonly number[]): number =>
  list[0] + list.reduce((sum, one) => sum + (one - list[0]), 0) / list.length;
export function variance(list: readonly number[]): number {
  const middle = mean(list);
  return list.reduce((sum, one) => sum + (one - middle) ** 2, 0) / (list.length - 1);
}
export const spread = (list: readonly number[]): number => Math.sqrt(variance(list));

/** The place of each value from low to high. Equal values share the middle of their places. */
export function ranksOf(list: readonly number[]): { ranks: number[]; ties: number } {
  const order = list.map((_, n) => n).sort((a, b) => list[a] - list[b]);
  const ranks: number[] = Array.from({ length: list.length }, () => 0);
  let ties = 0;
  for (let start = 0; start < order.length;) {
    let end = start;
    while (end < order.length && list[order[end]] === list[order[start]]) end++;
    for (let n = start; n < end; n++) ranks[order[n]] = (start + end + 1) / 2;
    ties += (end - start) ** 3 - (end - start);
    start = end;
  }
  return { ranks, ties };
}

/** Makes several chances stricter together, after Holm. */
export function holm(chances: readonly number[]): number[] {
  const order = chances.map((_, n) => n).sort((a, b) => chances[a] - chances[b]);
  const out = [...chances];
  let most = 0;
  order.forEach((at, n) => {
    most = Math.max(most, Math.min(1, chances[at] * (chances.length - n)));
    out[at] = most;
  });
  return out;
}

/** Every pair of the first `count` numbers. */
export const pairsOf = (count: number): Array<[number, number]> =>
  Array.from({ length: count }, (_, a) =>
    Array.from({ length: count - a - 1 }, (__, n): [number, number] => [a, a + n + 1]),
  ).flat();

/** A difference with where the real one probably lies. */
export interface Gap {
  diff: number;
  low: number;
  high: number;
  t: number;
  df: number;
  p: number;
}

function gapOf(diff: number, se: number, df: number): Gap {
  const reach = tAt(0.05, df) * se;
  const t = diff / se;
  return { diff, low: diff - reach, high: diff + reach, t, df, p: tBeyond(t, df) };
}

/** Two groups that needn't be spread alike. `g` is the size after Hedges. */
export function welch(
  a: readonly number[],
  b: readonly number[],
): Gap & { size: number } {
  const [u, v] = [variance(a) / a.length, variance(b) / b.length];
  const diff = mean(a) - mean(b);
  const df = (u + v) ** 2 / (u ** 2 / (a.length - 1) + v ** 2 / (b.length - 1));
  const rest = a.length + b.length - 2;
  const pooled = Math.sqrt(
    ((a.length - 1) * variance(a) + (b.length - 1) * variance(b)) / rest,
  );
  return {
    ...gapOf(diff, Math.sqrt(u + v), df),
    size: (diff / pooled) * (1 - 3 / (4 * rest - 1)),
  };
}

/** The same people twice: how `b` differs from `a`. */
export function paired(
  a: readonly number[],
  b: readonly number[],
): Gap & { size: number } {
  const own = a.map((one, n) => b[n] - one);
  const [diff, sd] = [mean(own), spread(own)];
  return {
    ...gapOf(diff, sd / Math.sqrt(own.length), own.length - 1),
    size: diff / sd,
  };
}

export interface Ratio {
  f: number;
  df1: number;
  df2: number;
  p: number;
}
const ratio = (f: number, df1: number, df2: number): Ratio => ({
  f,
  df1,
  df2,
  p: fAbove(f, df1, df2),
});

/** Three groups or more that needn't be spread alike. `part` is eta squared. */
export function welchGroups(
  groups: ReadonlyArray<readonly number[]>,
): Ratio & { part: number } {
  const count = groups.length;
  const means = groups.map(mean);
  const weights = groups.map((one) => one.length / variance(one));
  const all = total(weights);
  const middle = total(weights.map((one, n) => one * means[n])) / all;
  const between =
    total(weights.map((one, n) => one * (means[n] - middle) ** 2)) / (count - 1);
  const uneven = total(
    weights.map((one, n) => (1 - one / all) ** 2 / (groups[n].length - 1)),
  );
  const f = between / (1 + (2 * (count - 2) * uneven) / (count ** 2 - 1));
  const flat = groups.flat();
  const grand = mean(flat);
  return {
    ...ratio(f, count - 1, (count ** 2 - 1) / (3 * uneven)),
    part:
      total(groups.map((one, n) => one.length * (means[n] - grand) ** 2)) /
      total(flat.map((one) => (one - grand) ** 2)),
  };
}

export interface Pair {
  a: number;
  b: number;
  /** How much higher `b` is. Null where only the order counts. */
  diff: number | null;
  low?: number;
  high?: number;
  p: number;
}

/** Which of the groups differ, after Games and Howell. */
export const gamesHowell = (groups: ReadonlyArray<readonly number[]>): Pair[] =>
  pairsOf(groups.length).map(([a, b]) => {
    const { diff, t, df } = welch(groups[b], groups[a]);
    const p = rangeAbove(Math.abs(t) * Math.SQRT2, groups.length, df);
    return { a, b, diff, p };
  });

/** How likely each sum is by chance, for two groups of `n` and `m` without equal values. */
function sumsOfTwo(n: number, m: number): Float64Array {
  // Grown from smaller groups: the largest value is in one group or in the other.
  let row: Float64Array[] = Array.from({ length: m + 1 }, () => Float64Array.of(1));
  for (let a = 1; a <= n; a++) {
    const next: Float64Array[] = [Float64Array.of(1)];
    for (let b = 1; b <= m; b++) {
      const own = new Float64Array(a * b + 1);
      row[b].forEach((part, u) => (own[u + b] += (part * a) / (a + b)));
      next[b - 1].forEach((part, u) => (own[u] += (part * b) / (a + b)));
      next.push(own);
    }
    row = next;
  }
  return row[m];
}

/** From here on, the curve is as good as counting. The same as in R. */
const FEW = 50;

const bothSides = (chances: Float64Array, at: number, middle: number): number => {
  let sum = 0;
  chances.forEach((part, n) => {
    if (at > middle ? n >= at : n <= at) sum += part;
  });
  return Math.min(1, 2 * sum);
};

/** Two groups, by the order of the values only. `share`: how often one of `a` beats one of `b`. */
export function mannWhitney(
  a: readonly number[],
  b: readonly number[],
): { u: number; p: number; share: number } {
  const { ranks, ties } = ranksOf([...a, ...b]);
  const [n, m] = [a.length, b.length];
  const all = n + m;
  const u = total(ranks.slice(0, n)) - (n * (n + 1)) / 2;
  const middle = (n * m) / 2;
  const share = u / (n * m);
  if (!ties && n < FEW && m < FEW)
    return { u, p: bothSides(sumsOfTwo(n, m), u, middle), share };
  const sd = Math.sqrt(((n * m) / 12) * (all + 1 - ties / (all * (all - 1))));
  const z = Math.max(0, Math.abs(u - middle) - 0.5) / sd;
  return { u, p: sd > 0 ? normalBeyond(z) : 1, share };
}

/** What each person changed, without what a computer adds to 0.3 − 0.1: equal changes stay equal. */
function changesOf(a: readonly number[], b: readonly number[]): number[] {
  const most = [...a, ...b].reduce((top, one) => Math.max(top, Math.abs(one)), 1e-300);
  const unit = 10 ** (Math.ceil(Math.log10(most)) - 13);
  return a.map((one, at) => Math.round((b[at] - one) / unit) * unit);
}

/** The same people twice, by order only. `share`: how much of the change goes up. */
export function wilcoxon(
  a: readonly number[],
  b: readonly number[],
): { w: number; n: number; p: number; share: number } {
  const own = changesOf(a, b).filter((one) => one !== 0);
  const n = own.length;
  if (!n) return { w: 0, n, p: 1, share: 0.5 };
  const { ranks, ties } = ranksOf(own.map(Math.abs));
  const w = total(ranks.filter((_, at) => own[at] > 0));
  const most = (n * (n + 1)) / 2;
  const share = w / most;
  if (!ties && n === a.length && n < FEW) {
    let chances = Float64Array.of(1);
    for (let rank = 1; rank <= n; rank++) {
      const next = new Float64Array(chances.length + rank);
      chances.forEach((part, at) => {
        next[at] += part / 2;
        next[at + rank] += part / 2;
      });
      chances = next;
    }
    return { w, n, p: bothSides(chances, w, most / 2), share };
  }
  const sd = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - ties / 48);
  const z = Math.max(0, Math.abs(w - most / 2) - 0.5) / sd;
  return { w, n, p: normalBeyond(z), share };
}

export interface Chi {
  x: number;
  df: number;
  p: number;
}

/** Three groups or more, by order only. */
export function kruskal(
  groups: ReadonlyArray<readonly number[]>,
): Chi & { part: number } {
  const { ranks, ties } = ranksOf(groups.flat());
  const all = ranks.length;
  let from = 0;
  let sum = 0;
  for (const { length } of groups) {
    sum += total(ranks.slice(from, (from += length))) ** 2 / length;
  }
  const x =
    ((12 / (all * (all + 1))) * sum - 3 * (all + 1)) / (1 - ties / (all ** 3 - all));
  const df = groups.length - 1;
  return { x, df, p: chiAbove(x, df), part: x / (all - 1) };
}

/** Which of the groups differ by order, after Dunn and Holm. */
export function dunn(groups: ReadonlyArray<readonly number[]>): Pair[] {
  const { ranks, ties } = ranksOf(groups.flat());
  const all = ranks.length;
  let from = 0;
  const means = groups.map(({ length }) => mean(ranks.slice(from, (from += length))));
  const unit = (all * (all + 1)) / 12 - ties / (12 * (all - 1));
  const pairs = pairsOf(groups.length);
  const chances = pairs.map(([a, b]) =>
    normalBeyond(
      (means[a] - means[b]) /
        Math.sqrt(unit * (1 / groups[a].length + 1 / groups[b].length)),
    ),
  );
  const strict = holm(chances);
  return pairs.map(([a, b], n) => ({ a, b, diff: null, p: strict[n] }));
}

/** The same people more than twice, by order only. `part` is Kendall's W. */
export function friedman(
  moments: ReadonlyArray<readonly number[]>,
): Chi & { part: number } {
  const [n, count] = [moments[0].length, moments.length];
  const sums = moments.map(() => 0);
  let ties = 0;
  for (let row = 0; row < n; row++) {
    const own = ranksOf(moments.map((moment) => moment[row]));
    own.ranks.forEach((rank, at) => (sums[at] += rank));
    ties += own.ties;
  }
  const x =
    ((12 / (n * count * (count + 1))) * total(sums.map((one) => one ** 2)) -
      3 * n * (count + 1)) /
    (1 - ties / (n * (count ** 3 - count)));
  const df = count - 1;
  return { x, df, p: chiAbove(x, df), part: x / (n * df) };
}

/**
 * The same people more than twice. The degrees of freedom are made smaller after Greenhouse and
 * Geisser, for changes that aren't spread alike. `part` is partial eta squared.
 */
export function repeated(
  moments: ReadonlyArray<readonly number[]>,
): Ratio & { part: number; epsilon: number } {
  const [n, count] = [moments[0].length, moments.length];
  const means = moments.map(mean);
  const grand = mean(means);
  const people = moments[0].map((_, row) => mean(moments.map((moment) => moment[row])));
  const between = n * total(means.map((one) => (one - grand) ** 2));
  const rest = total(
    moments.map((moment, at) =>
      total(moment.map((one, row) => (one - means[at] - people[row] + grand) ** 2)),
    ),
  );
  const [df1, df2] = [count - 1, (count - 1) * (n - 1)];
  const together = moments.map((a, i) =>
    moments.map(
      (b, j) =>
        total(a.map((one, row) => (one - means[i]) * (b[row] - means[j]))) / (n - 1),
    ),
  );
  const rows = together.map(mean);
  const middle = mean(rows);
  const centered = together.map((row, i) =>
    row.map((one, j) => one - rows[i] - rows[j] + middle),
  );
  const epsilon = Math.min(
    1,
    total(centered.map((row, at) => row[at])) ** 2 /
      (df1 * total(centered.flat().map((one) => one ** 2))),
  );
  return {
    ...ratio(between / df1 / (rest / df2), df1 * epsilon, df2 * epsilon),
    part: between / (between + rest),
    epsilon,
  };
}

/** Which moments differ, stricter after Holm. */
export function pairedPairs(
  moments: ReadonlyArray<readonly number[]>,
  ranks: boolean,
): Pair[] {
  const pairs = pairsOf(moments.length).map(([a, b]) => ({
    a,
    b,
    diff: ranks ? null : paired(moments[a], moments[b]).diff,
    p: (ranks ? wilcoxon : paired)(moments[a], moments[b]).p,
  }));
  const strict = holm(pairs.map(({ p }) => (Number.isNaN(p) ? 1 : p)));
  return pairs.map((pair, n) => ({ ...pair, p: strict[n] }));
}

/** Counts in rows and columns: whether the one goes with the other. `size` is Cramér's V. */
export function chiSquare(
  counts: ReadonlyArray<readonly number[]>,
): Chi & { size: number; expected: number[][] } {
  const rows = counts.map(total);
  const columns = counts[0].map((_, at) => total(counts.map((row) => row[at])));
  const all = total(rows);
  const expected = rows.map((row) => columns.map((column) => (row * column) / all));
  const x = total(
    counts.flatMap((row, i) =>
      row.map((count, j) => (count - expected[i][j]) ** 2 / expected[i][j]),
    ),
  );
  const df = (rows.length - 1) * (columns.length - 1);
  const size = Math.sqrt(x / (all * Math.min(rows.length - 1, columns.length - 1)));
  return { x, df, p: chiAbove(x, df), size, expected };
}

/** Two by two with small counts: every table that could have come out, after Fisher. */
export function fisher([[a, b], [c, d]]: ReadonlyArray<readonly number[]>): number {
  const all = a + b + c + d;
  const [row, column] = [a + b, a + c];
  const log = (n: number) => logGamma(n + 1);
  const chance = (x: number) =>
    Math.exp(
      log(row) +
        log(all - row) +
        log(column) +
        log(all - column) -
        log(all) -
        log(x) -
        log(row - x) -
        log(column - x) -
        log(all - row - column + x),
    );
  const own = chance(a) * (1 + 1e-7);
  let sum = 0;
  for (let x = Math.max(0, row + column - all); x <= Math.min(row, column); x++) {
    const part = chance(x);
    if (part <= own) sum += part;
  }
  return Math.min(1, sum);
}

const Z95 = 1.959963984540054;

/** The difference between two parts, such as 26 of 30 and 21 of 30, after Newcombe. */
export function partsApart(
  a: number,
  n: number,
  b: number,
  m: number,
): { diff: number; low: number; high: number } {
  const ends = (count: number, of: number) => {
    const part = count / of;
    const middle = part + Z95 ** 2 / (2 * of);
    const reach = Z95 * Math.sqrt((part * (1 - part)) / of + Z95 ** 2 / (4 * of ** 2));
    const by = 1 + Z95 ** 2 / of;
    return [part, (middle - reach) / by, (middle + reach) / by];
  };
  const [p, pLow, pHigh] = ends(a, n);
  const [q, qLow, qHigh] = ends(b, m);
  return {
    diff: p - q,
    low: p - q - Math.hypot(p - pLow, qHigh - q),
    high: p - q + Math.hypot(pHigh - p, q - qLow),
  };
}

export interface Link {
  r: number;
  df: number;
  p: number;
  /** Null with too few values to say. */
  low: number | null;
  high: number | null;
}

/** Whether two numbers go together in a straight line. */
export function pearson(x: readonly number[], y: readonly number[]): Link {
  const n = x.length;
  const [mx, my] = [mean(x), mean(y)];
  let [xx, xy, yy] = [0, 0, 0];
  for (let at = 0; at < n; at++) {
    xx += (x[at] - mx) ** 2;
    xy += (x[at] - mx) * (y[at] - my);
    yy += (y[at] - my) ** 2;
  }
  const r = Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));
  const df = n - 2;
  const reach = Z95 / Math.sqrt(n - 3);
  const sure = n > 3 && Math.abs(r) < 1;
  return {
    r,
    df,
    p: tBeyond(r * Math.sqrt(df / (1 - r * r)), df),
    low: sure ? Math.tanh(Math.atanh(r) - reach) : null,
    high: sure ? Math.tanh(Math.atanh(r) + reach) : null,
  };
}

/** Whether two numbers go together, by order only. */
export const spearman = (x: readonly number[], y: readonly number[]): Link => ({
  ...pearson(ranksOf(x).ranks, ranksOf(y).ranks),
  low: null,
  high: null,
});

/** The inverse of a square matrix with ones on its diagonal; null when it has none. */
function inverse(matrix: number[][]): number[][] | null {
  const size = matrix.length;
  const work = matrix.map((row, i) => [
    ...row,
    ...row.map((_, j) => (i === j ? 1 : 0)),
  ]);
  for (let at = 0; at < size; at++) {
    let pivot = at;
    for (let row = at; row < size; row++)
      if (Math.abs(work[row][at]) > Math.abs(work[pivot][at])) pivot = row;
    if (!(Math.abs(work[pivot][at]) > 1e-9)) return null;
    [work[at], work[pivot]] = [work[pivot], work[at]];
    const by = work[at][at];
    work[at] = work[at].map((one) => one / by);
    for (let row = 0; row < size; row++) {
      const times = work[row][at];
      if (row !== at && times)
        work[row] = work[row].map((one, n) => one - times * work[at][n]);
    }
  }
  return work.map((row) => row.slice(size));
}

export interface Term extends Gap {
  /** In spreads instead of in units, so that terms can be compared. */
  beta: number;
  /** How much of it the other terms say already: 1 is nothing. */
  shared: number;
}

export interface Fit extends Ratio {
  n: number;
  r2: number;
  adjusted: number;
  /** One for each column with numbers. */
  terms: Term[];
  /** What the line leaves. */
  left: number;
  misses: number[];
}

/** What several numbers together say about another one; null when two say the same. */
export function regression(
  columns: ReadonlyArray<readonly number[]>,
  y: readonly number[],
  weights?: readonly number[],
): Fit | null {
  const n = y.length;
  const weight = weights ?? y.map(() => 1);
  const all = total(weight);
  const middle = (list: readonly number[]) =>
    total(list.map((one, at) => weight[at] * one)) / all;
  const scaled = columns.map((column) => {
    const own = middle(column);
    const size = Math.sqrt(
      total(column.map((one, at) => weight[at] * (one - own) ** 2)),
    );
    return { size, values: column.map((one) => (one - own) / size) };
  });
  if (scaled.some(({ size }) => !(size > 0))) return null;
  const my = middle(y);
  const up = y.map((one) => one - my);
  const spreadUp = total(up.map((one, at) => weight[at] * one ** 2));
  const times = (a: readonly number[], b: readonly number[]) => {
    let sum = 0;
    for (let at = 0; at < n; at++) sum += weight[at] * a[at] * b[at];
    return sum;
  };
  const inside = inverse(
    scaled.map((a) => scaled.map((b) => times(a.values, b.values))),
  );
  if (!inside) return null;
  const along = scaled.map(({ values }) => times(values, up));
  const slopes = inside.map((row) => total(row.map((one, at) => one * along[at])));
  const misses = up.map(
    (one, at) =>
      one -
      scaled.reduce((sum, { values }, term) => sum + slopes[term] * values[at], 0),
  );
  const left = total(misses.map((one, at) => weight[at] * one ** 2));
  const df1 = columns.length;
  const df2 = n - df1 - 1;
  const r2 = 1 - left / spreadUp;
  return {
    ...ratio((spreadUp - left) / df1 / (left / df2), df1, df2),
    n,
    r2,
    adjusted: 1 - ((1 - r2) * (n - 1)) / df2,
    terms: slopes.map((slope, at) => ({
      ...gapOf(
        slope / scaled[at].size,
        Math.sqrt((left / df2) * inside[at][at]) / scaled[at].size,
        df2,
      ),
      beta: slope / Math.sqrt(spreadUp),
      shared: inside[at][at],
    })),
    left,
    misses,
  };
}

/** Columns of 1, 0 and −1 that together say which group a row is in. */
const codes = (at: readonly number[], groups: number): number[][] =>
  Array.from({ length: groups - 1 }, (_, own) =>
    at.map((one) => (one === own ? 1 : one === groups - 1 ? -1 : 0)),
  );

export interface Adjusted extends Ratio {
  part: number;
  /** The mean of each group, if the other numbers were the same for everyone. */
  means: number[];
  pairs: Array<Pair & Gap>;
}

/** Whether groups differ when other numbers are taken into account; null when those say the same. */
export function adjustedGroups(
  y: readonly number[],
  at: readonly number[],
  groups: number,
  others: ReadonlyArray<readonly number[]>,
): Adjusted | null {
  const full = regression([...codes(at, groups), ...others], y);
  const without = regression(others, y);
  if (!full || !without) return null;
  const more = without.left - full.left;
  const pairs = pairsOf(groups).map(([a, b]) => {
    // Against group a, so that the term of b is the difference.
    const names = Array.from({ length: groups }, (_, n) => n).filter((n) => n !== a);
    const fit = regression(
      [...names.map((own) => at.map((one) => (one === own ? 1 : 0))), ...others],
      y,
    )!;
    return { ...fit.terms[names.indexOf(b)], a, b };
  });
  const strict = holm(pairs.map(({ p }) => p));
  // What each group lies from the first one, around the mean of all rows.
  const apart = Array.from(
    { length: groups },
    (_, n) => pairs.find(({ a, b }) => a === 0 && b === n)?.diff ?? 0,
  );
  const base = mean(y) - mean(at.map((one) => apart[one]));
  return {
    means: apart.map((one) => base + one),
    ...ratio(more / (groups - 1) / (full.left / full.df2), groups - 1, full.df2),
    part: more / (more + full.left),
    pairs: pairs.map((pair, n) => ({ ...pair, p: strict[n] })),
  };
}

export interface Effect extends Ratio {
  part: number;
}

/**
 * Two things at once, and whether the one changes what the other does: sums of squares of type III,
 * as SPSS gives. `cells[i][j]` are the values of group i of the first and j of the second. Null when
 * a combination has no values, or none has two.
 */
export function twoWay(
  cells: ReadonlyArray<ReadonlyArray<readonly number[]>>,
): { first: Effect; second: Effect; both: Effect } | null {
  const [rows, columns] = [cells.length, cells[0].length];
  const flat = cells.flat();
  const all = total(flat.map(({ length }) => length));
  if (flat.some(({ length }) => !length) || all <= rows * columns) return null;
  const means = flat.map(mean);
  const weights = flat.map(({ length }) => length);
  const within = total(
    flat.map((cell, at) => total(cell.map((one) => (one - means[at]) ** 2))),
  );
  const df2 = all - rows * columns;
  const first = codes(
    flat.map((_, at) => Math.floor(at / columns)),
    rows,
  );
  const second = codes(
    flat.map((_, at) => at % columns),
    columns,
  );
  const both = first.flatMap((a) => second.map((b) => a.map((one, at) => one * b[at])));
  // What the means of the cells still differ without one of the three.
  const effect = (kept: number[][], df1: number): Effect => {
    const more = regression(kept, means, weights)?.left ?? 0;
    return {
      ...ratio(more / df1 / (within / df2), df1, df2),
      part: more / (more + within),
    };
  };
  return {
    first: effect([...second, ...both], first.length),
    second: effect([...first, ...both], second.length),
    both: effect([...first, ...second], both.length),
  };
}

/** Whether questions measure one thing, after Cronbach: 1 is as one. */
export function alphaOf(items: ReadonlyArray<readonly number[]>): number {
  const sums = items[0].map((_, row) => total(items.map((item) => item[row])));
  const count = items.length;
  return (count / (count - 1)) * (1 - total(items.map(variance)) / variance(sums));
}
