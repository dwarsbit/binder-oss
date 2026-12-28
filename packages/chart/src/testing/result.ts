// The answer to a chart's question: which test fits, what it gives, and whether it can be trusted.
// Fixed rules, so the same table always gets the same answer.

import { valuesOf } from "../cells.js";
import type { Chart, Column } from "../model.js";
import { summaryOf } from "../stats.js";
import {
  dataOf,
  isAnswers,
  type Cells,
  type Counts,
  type Data,
  type Groups,
  type Items,
  type Moments,
  type Numbers,
  type Refusal,
  type TestChoice,
} from "./question.js";
import {
  adjustedGroups,
  alphaOf,
  chiSquare,
  dunn,
  fisher,
  friedman,
  gamesHowell,
  kruskal,
  mannWhitney,
  paired,
  pairedPairs,
  partsApart,
  pearson,
  regression,
  repeated,
  spearman,
  spread,
  total,
  twoWay,
  variance,
  welch,
  welchGroups,
  wilcoxon,
  type Effect,
  type Pair,
  type Term,
} from "./tests.js";

export type TestName =
  | "welch"
  | "welch-anova"
  | "mann-whitney"
  | "kruskal"
  | "ancova"
  | "paired"
  | "repeated"
  | "wilcoxon"
  | "friedman"
  | "two-way"
  | "pearson"
  | "spearman"
  | "regression"
  | "chi-square"
  | "fisher"
  | "alpha";

export type Strength = "tiny" | "small" | "medium" | "large";

/** What was measured of one group or at one moment. */
export interface Measured {
  name: string;
  n: number;
  mean: number;
  sd: number;
  median: number;
}

/** Where the real difference or link probably lies. */
export interface Margin {
  of: "difference" | "link" | "parts";
  value: number;
  low: number;
  high: number;
}

interface Far {
  is: "far";
  /** The values that lie far from the rest, with their row and group. */
  values: Array<{ row: number; value: number; name: string | null }>;
  /** The mean of that group, which one extreme value pulls along. */
  mean: number | null;
}

/** A reason to trust an answer, or to look again. */
export type Check =
  | { is: "apart"; who: string | null }
  | { is: "again"; who: string }
  | { is: "pairs"; who: string | null }
  | { is: "enough"; least: number; each: boolean }
  | { is: "few"; least: number; each: boolean }
  | { is: "even" }
  | Far
  | { is: "bends" }
  | { is: "straight" }
  | { is: "turned"; names: string[] }
  | { is: "overlap"; names: string[] }
  | { is: "sparse"; least: number }
  | { is: "counts" }
  | { is: "reversed"; names: string[] };

interface Common {
  test: TestName;
  /** How many people or things. */
  n: number;
  p: number;
  /** Whether chance alone is an unlikely explanation: p is below .05. */
  clear: boolean;
  checks: Check[];
  /** A test that fits these numbers better. */
  better: "ranks" | null;
  out: number;
}
export interface GroupResult extends Common {
  is: "groups";
  data: Groups | Moments;
  parts: Measured[];
  /** t, F, U and the like, with its degrees of freedom. */
  statistic: { value: number; df: number[] };
  size: { value: number; words: Strength };
  margin: Margin | null;
  /** The means, if the numbers taken into account were the same for everyone. */
  adjusted?: number[];
  /** With more than two groups, or numbers taken into account. */
  pairs: Pair[];
  /**
   * With ranks: how often one of the first group is higher than one of the second, or how many
   * people went up.
   */
  share: number | null;
}
export interface CellResult extends Common {
  is: "cells";
  data: Cells;
  effects: { first: Effect; second: Effect; both: Effect };
}
export interface LinkResult extends Common {
  is: "link";
  data: Numbers;
  r: number;
  df: number;
  words: Strength;
  margin: Margin | null;
}
export interface FitResult extends Common {
  is: "fit";
  data: Numbers;
  f: number;
  df: [number, number];
  r2: number;
  adjusted: number;
  terms: Term[];
}
export interface CountResult extends Common {
  is: "counts";
  data: Counts;
  x: number;
  df: number;
  size: { value: number; words: Strength };
  /** Two by two: the difference between the parts with the first name. */
  margin: Margin | null;
}
export interface ScaleResult extends Common {
  is: "scale";
  data: Items;
  alpha: number;
  /** What it would be without each of the questions. */
  without: number[];
}
export type Result =
  GroupResult | CellResult | LinkResult | FitResult | CountResult | ScaleResult;

/** From where p is taken for more than chance, as nearly every field does. */
export const LEVEL = 0.05;
/** With this many in each group, the shape of the numbers matters little. */
const ENOUGH = 30;
const FEW = 10;

/** Small, medium and large, after Cohen. */
function sizeOf(value: number, [small, medium, large]: readonly number[]): Strength {
  const own = Math.abs(value);
  return own < small
    ? "tiny"
    : own < medium
      ? "small"
      : own < large
        ? "medium"
        : "large";
}
const GAP = [0.2, 0.5, 0.8];
const LINK = [0.1, 0.3, 0.5];
const PART = [0.01, 0.06, 0.14];

const partOf = (name: string, values: number[]): Measured => {
  const summary = summaryOf(values)!;
  return {
    name,
    n: summary.n,
    mean: summary.mean,
    sd: summary.sd ?? 0,
    median: summary.median,
  };
};

/** Values more than three times the middle half away: far out, also for a small group. */
function farIn(
  lists: number[][],
  rows: number[][],
  names: Array<string | null>,
): Far | null {
  const found = lists.flatMap((values, at) => {
    const { q1, q3 } = summaryOf(values)!;
    const reach = 3 * (q3 - q1);
    // In half of the rows the same number: then nothing can be called far.
    if (!(reach > 0)) return [];
    return values.flatMap((value, n) =>
      value < q1 - reach || value > q3 + reach
        ? [{ row: rows[at][n], value, name: names[at], at }]
        : [],
    );
  });
  if (!found.length) return null;
  const mean = found.length === 1 ? summaryOf(lists[found[0].at])!.mean : null;
  return {
    is: "far",
    values: found.map(({ row, value, name }) => ({ row, value, name })),
    mean,
  };
}

/** The points far from a line, by what the line misses of them. */
function farFrom(misses: number[], { rows, y }: Numbers): Far | null {
  const far = farIn([misses], [rows], [null]);
  return (
    far && {
      is: "far",
      values: far.values.map((one) => ({ ...one, value: valuesOf(y)[one.row]! })),
      mean: null,
    }
  );
}

/** What a list of numbers for each group says about how far to trust an average. */
function shapeOf(
  lists: number[][],
  rows: number[][],
  names: Array<string | null>,
  each: boolean,
): { checks: Check[]; /** An average can't be trusted here. */ pulled: boolean } {
  const least = Math.min(...lists.map(({ length }) => length));
  const far = farIn(lists, rows, names);
  return {
    checks: [
      ...(far ? [far] : []),
      { is: least < FEW ? "few" : "enough", least, each },
      ...(far ? [] : [{ is: "even" } as const]),
    ],
    pulled: far !== null && least < ENOUGH,
  };
}

const constant = (values: number[]) => values.every((one) => one === values[0]);

function groupResult(data: Groups, choice: TestChoice): Result | Refusal {
  const { groups, names, measure, others } = data;
  if (constant(groups.flat()))
    return { is: "refusal", why: "equal", names: [measure.name] };
  const parts = groups.map((values, n) => partOf(names[n], values));
  const n = total(parts.map((part) => part.n));
  const shape = shapeOf(groups, data.rows, names, true);
  const checks: Check[] = [
    ...shape.checks.filter(({ is }) => is === "far"),
    { is: "apart", who: data.who?.name.trim() || null },
    ...shape.checks.filter(({ is }) => is !== "far"),
  ];
  const base = { is: "groups" as const, data, parts, n, checks, out: data.out };
  if (others.length) {
    const at = groups.flatMap((values, group) => values.map(() => group));
    const found = adjustedGroups(
      groups.flat(),
      at,
      groups.length,
      others.map(({ values }) => values.flat()),
    );
    if (!found || found.df2 < 1)
      return {
        is: "refusal",
        why: "overlap",
        names: others.map(({ column }) => column.name),
      };
    const [first] = found.pairs;
    return {
      ...base,
      test: "ancova",
      p: found.p,
      clear: found.p < LEVEL,
      statistic: { value: found.f, df: [found.df1, found.df2] },
      size: { value: found.part, words: sizeOf(found.part, PART) },
      margin:
        groups.length === 2
          ? {
              of: "difference",
              value: -first.diff,
              low: -first.high,
              high: -first.low,
            }
          : null,
      pairs: found.pairs,
      adjusted: found.means,
      share: null,
      better: null,
    };
  }
  // Without any spread in a group there is nothing to weigh its average by.
  const flat = groups.filter((values) => !(variance(values) > 0)).length;
  const ranks = choice.ranks || (groups.length > 2 ? flat > 0 : flat === 2);
  const better =
    !ranks && (shape.pulled || (isAnswers(measure) && n < 200)) ? "ranks" : null;
  if (groups.length === 2) {
    const [a, b] = groups;
    if (ranks) {
      const { u, p, share } = mannWhitney(a, b);
      return {
        ...base,
        test: "mann-whitney",
        p,
        clear: p < LEVEL,
        statistic: { value: u, df: [] },
        size: { value: 2 * share - 1, words: sizeOf(2 * share - 1, LINK) },
        margin: null,
        pairs: [],
        share,
        better: null,
      };
    }
    const { t, df, p, diff, low, high, size } = welch(a, b);
    return {
      ...base,
      test: "welch",
      p,
      clear: p < LEVEL,
      statistic: { value: t, df: [df] },
      size: { value: size, words: sizeOf(size, GAP) },
      margin: { of: "difference", value: diff, low, high },
      pairs: [],
      share: null,
      better,
    };
  }
  if (ranks) {
    const { x, df, p, part } = kruskal(groups);
    return {
      ...base,
      test: "kruskal",
      p,
      clear: p < LEVEL,
      statistic: { value: x, df: [df] },
      size: { value: part, words: sizeOf(part, PART) },
      margin: null,
      pairs: dunn(groups),
      share: null,
      better: null,
    };
  }
  const { f, df1, df2, p, part } = welchGroups(groups);
  return {
    ...base,
    test: "welch-anova",
    p,
    clear: p < LEVEL,
    statistic: { value: f, df: [df1, df2] },
    size: { value: part, words: sizeOf(part, PART) },
    margin: null,
    pairs: gamesHowell(groups),
    share: null,
    better,
  };
}

function momentResult(data: Moments, choice: TestChoice): Result | Refusal {
  const { moments, names } = data;
  const changes = moments
    .slice(1)
    .map((moment) => moment.map((one, n) => one - moments[0][n]));
  if (constant(changes.flat()) && changes[0][0] === 0)
    return { is: "refusal", why: "same", names };
  const n = moments[0].length;
  const parts = moments.map((values, at) => partOf(names[at], values));
  const shape = shapeOf(
    changes,
    data.rows.slice(1),
    changes.map(() => null),
    false,
  );
  const checks: Check[] = [
    ...shape.checks.filter(({ is }) => is === "far"),
    { is: "pairs", who: data.who?.name.trim() || null },
    ...shape.checks.filter(({ is }) => is !== "far"),
  ];
  const base = {
    is: "groups" as const,
    data,
    parts,
    n,
    checks,
    out: data.out,
    share: null,
  };
  // Everyone changed by the same amount: no spread to weigh it by.
  const ranks = choice.ranks || changes.some((own) => !(spread(own) > 0));
  const answers =
    data.measure !== null &&
    isAnswers(data.measure) &&
    valuesOf(data.measure).length < 400;
  const better = !ranks && (shape.pulled || answers) ? "ranks" : null;
  if (moments.length === 2) {
    const [a, b] = moments;
    if (ranks) {
      const { w, p, share } = wilcoxon(a, b);
      return {
        ...base,
        test: "wilcoxon",
        p,
        clear: p < LEVEL,
        statistic: { value: w, df: [] },
        size: { value: 2 * share - 1, words: sizeOf(2 * share - 1, LINK) },
        margin: null,
        pairs: [],
        share: a.filter((one, at) => b[at] > one).length / n,
        better: null,
      };
    }
    const { t, df, p, diff, low, high, size } = paired(a, b);
    return {
      ...base,
      test: "paired",
      p,
      clear: p < LEVEL,
      statistic: { value: t, df: [df] },
      size: { value: size, words: sizeOf(size, GAP) },
      margin: { of: "difference", value: diff, low, high },
      pairs: [],
      better,
    };
  }
  if (ranks) {
    const { x, df, p, part } = friedman(moments);
    return {
      ...base,
      test: "friedman",
      p,
      clear: p < LEVEL,
      statistic: { value: x, df: [df] },
      size: { value: part, words: sizeOf(part, LINK) },
      margin: null,
      pairs: pairedPairs(moments, true),
      better: null,
    };
  }
  const { f, df1, df2, p, part } = repeated(moments);
  return {
    ...base,
    test: "repeated",
    p,
    clear: p < LEVEL,
    statistic: { value: f, df: [df1, df2] },
    size: { value: part, words: sizeOf(part, PART) },
    margin: null,
    pairs: pairedPairs(moments, false),
    better,
  };
}

function cellResult(data: Cells): Result | Refusal {
  const { cells, rows, names, measure } = data;
  const flat = cells.flat();
  if (constant(flat.flat()))
    return { is: "refusal", why: "equal", names: [measure.name] };
  const effects = twoWay(cells);
  if (!effects || !Number.isFinite(effects.both.f))
    return { is: "refusal", why: "few", names: [] };
  const labels = names[0].flatMap((a) => names[1].map((b) => `${a}, ${b}`));
  const { checks } = shapeOf(flat, rows.flat(), labels, true);
  const p = Math.min(effects.first.p, effects.second.p, effects.both.p);
  return {
    is: "cells",
    test: "two-way",
    data,
    effects,
    n: total(flat.map(({ length }) => length)),
    p,
    clear: p < LEVEL,
    checks: [
      ...checks.filter(({ is }) => is === "far"),
      ...(data.again ? [{ is: "again", who: data.again.name.trim() } as const] : []),
      ...checks.filter(({ is }) => is !== "far"),
    ],
    better: null,
    out: data.out,
  };
}

/** Groups in which two numbers go the other way than over all rows. */
function turnedIn({ groups, columns, values }: Numbers, r: number): string[] {
  if (!groups) return [];
  const own = groups.names.flatMap((name, group) => {
    const at = groups.at.flatMap((one, n) => (one === group ? [n] : []));
    if (at.length < 5) return [];
    const link = pearson(
      at.map((n) => columns[0][n]),
      at.map((n) => values[n]),
    );
    return Number.isFinite(link.r) ? [{ name, r: link.r }] : [];
  });
  const turned = own.filter((one) => one.r * r < 0 && Math.abs(one.r) > 0.1);
  return turned.length > own.length / 2 ? turned.map(({ name }) => name) : [];
}

function linkResult(data: Numbers, choice: TestChoice): Result | Refusal {
  const { columns, values, x, y } = data;
  const n = values.length;
  if (columns.length > 1) return fitResult(data);
  const [across] = columns;
  const straight = pearson(across, values);
  const order = spearman(across, values);
  // The order goes together clearly better than a straight line does.
  const bends = Math.abs(order.r) - Math.abs(straight.r) > 0.1;
  const fit = regression(columns, values);
  const points = fit && farFrom(fit.misses, data);
  const turned = turnedIn(data, straight.r);
  const checks: Check[] = [
    ...(turned.length ? [{ is: "turned", names: turned } as const] : []),
    ...(points ? [points] : []),
    ...(choice.ranks ? [] : [{ is: bends ? "bends" : "straight" } as const]),
    { is: n < FEW ? "few" : "enough", least: n, each: false },
    ...(points ? [] : [{ is: "even" } as const]),
  ];
  const { r, df, p, low, high } = choice.ranks ? order : straight;
  const answers = [...x, y].some(isAnswers);
  return {
    is: "link",
    test: choice.ranks ? "spearman" : "pearson",
    data,
    n,
    r,
    df,
    p,
    clear: p < LEVEL,
    words: sizeOf(r, LINK),
    margin: low === null || high === null ? null : { of: "link", value: r, low, high },
    checks,
    better:
      !choice.ranks && (bends || answers || (points !== null && n < ENOUGH))
        ? "ranks"
        : null,
    out: data.out,
  };
}

function fitResult(data: Numbers): Result | Refusal {
  const { columns, values, x } = data;
  const fit = regression(columns, values);
  const names = (list: Column[]) => list.map(({ name }) => name.trim());
  if (!fit) return { is: "refusal", why: "overlap", names: names(x) };
  const points = farFrom(fit.misses, data);
  const overlap = x.filter((_, at) => fit.terms[at].shared > 10);
  // Ten people for each number that is taken into account.
  const least = Math.floor(fit.n / columns.length);
  return {
    is: "fit",
    test: "regression",
    data,
    n: fit.n,
    f: fit.f,
    df: [fit.df1, fit.df2],
    p: fit.p,
    clear: fit.p < LEVEL,
    r2: fit.r2,
    adjusted: fit.adjusted,
    terms: fit.terms,
    checks: [
      ...(overlap.length ? [{ is: "overlap", names: names(overlap) } as const] : []),
      ...(points ? [points] : []),
      { is: least < FEW ? "few" : "enough", least: fit.n, each: false },
      ...(points ? [] : [{ is: "even" } as const]),
    ],
    better: null,
    out: data.out,
  };
}

function countResult(data: Counts): Result {
  const { counts } = data;
  const chi = chiSquare(counts);
  const expected = chi.expected.flat();
  const small = expected.filter((one) => one < 5).length;
  const two = counts.length === 2 && counts[0].length === 2;
  const exact = two && small > 0;
  const p = exact ? fisher(counts) : chi.p;
  const [first, second] = counts.map(total);
  // V counts for more with more columns.
  const free = Math.min(counts.length, counts[0].length) - 1;
  return {
    is: "counts",
    test: exact ? "fisher" : "chi-square",
    data,
    n: first + total(counts.slice(1).flat()),
    x: chi.x,
    df: chi.df,
    p,
    clear: p < LEVEL,
    size: { value: chi.size, words: sizeOf(chi.size * Math.sqrt(free), LINK) },
    margin: two
      ? (({ diff, low, high }) => ({ of: "parts" as const, value: diff, low, high }))(
          partsApart(counts[0][0], first, counts[1][0], second),
        )
      : null,
    checks: [
      { is: "counts" },
      ...(!exact && small > expected.length / 5
        ? [{ is: "sparse", least: Math.min(...expected) } as const]
        : [{ is: "enough", least: total(counts.flat()), each: false } as const]),
    ],
    better: null,
    out: data.out,
  };
}

function scaleResult(data: Items): Result {
  const { items, columns } = data;
  const n = items[0].length;
  const reversed = columns.filter((_, at) => {
    const rest = items[0].map((__, row) =>
      total(items.flatMap((item, other) => (other === at ? [] : [item[row]]))),
    );
    return pearson(items[at], rest).r < 0;
  });
  return {
    is: "scale",
    test: "alpha",
    data,
    n,
    p: NaN,
    clear: true,
    alpha: alphaOf(items),
    without:
      items.length > 2
        ? items.map((_, at) => alphaOf(items.filter((__, other) => other !== at)))
        : [],
    checks: [
      ...(reversed.length
        ? [{ is: "reversed", names: reversed.map(({ name }) => name.trim()) } as const]
        : []),
      { is: n < ENOUGH ? "few" : "enough", least: n, each: false },
    ],
    better: null,
    out: data.out,
  };
}

function answer(data: Data, choice: TestChoice): Result | Refusal {
  switch (data.is) {
    case "groups":
      return groupResult(data, choice);
    case "moments":
      return momentResult(data, choice);
    case "cells":
      return cellResult(data);
    case "numbers":
      return linkResult(data, choice);
    case "counts":
      return countResult(data);
    case "items":
      return scaleResult(data);
  }
}

/** The answer to what a chart asks, or why it has none. */
export function testOf(chart: Chart, choice: TestChoice): Result | Refusal {
  const data = dataOf(chart, choice);
  return data.is === "refusal" ? data : answer(data, choice);
}

/** The usual test for some numbers, and the one that only looks at their order; null without one. */
export function testsFor(data: Data): { usual: TestName; ranks: TestName | null } {
  switch (data.is) {
    case "groups":
      return data.others.length
        ? { usual: "ancova", ranks: null }
        : data.groups.length > 2
          ? { usual: "welch-anova", ranks: "kruskal" }
          : { usual: "welch", ranks: "mann-whitney" };
    case "moments":
      return data.moments.length > 2
        ? { usual: "repeated", ranks: "friedman" }
        : { usual: "paired", ranks: "wilcoxon" };
    case "cells":
      return { usual: "two-way", ranks: null };
    case "numbers":
      return data.x.length > 1
        ? { usual: "regression", ranks: null }
        : { usual: "pearson", ranks: "spearman" };
    case "counts":
      return { usual: "chi-square", ranks: null };
    case "items":
      return { usual: "alpha", ranks: null };
  }
}

/** How likely it is that at least one of so many tests looks real by luck. */
export const luckOf = (tests: number): number => 1 - (1 - LEVEL) ** tests;
