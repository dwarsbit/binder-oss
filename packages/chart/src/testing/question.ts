// Which question a chart asks, and the numbers that answer it. The columns that someone picked for
// the chart say it already: a number up and groups across is "do the groups differ?".

import { isMissing, isYears, valuesOf } from "../cells.js";
import { columnOf, rowCount, type Chart, type Column } from "../model.js";
import { levelsOf } from "../plan.js";
import { different, isId } from "../suggest.js";

/**
 * - differ: whether a number differs between groups, or between moments of the same people
 * - both: the same for two things at once
 * - moments: whether columns differ that hold the same people at several moments
 * - together: whether two numbers go together, or several say something about one
 * - related: whether two columns with names go together
 * - scale: whether several questions measure one thing
 */
export const ASKS = [
  "differ",
  "both",
  "moments",
  "together",
  "related",
  "scale",
] as const;
export type Ask = (typeof ASKS)[number];

/** What someone chose for the test with a chart. It is kept with the chart. */
export interface TestChoice {
  /** Null for the question that the chart asks itself. */
  ask: Ask | null;
  /** Whether the groups are the same people at other moments; null when the table says it. */
  same: boolean | null;
  /** By the order of the values, for which one extreme value matters less. */
  ranks: boolean;
  /** More columns to take into account. */
  more: string[];
}
export const NO_CHOICE: TestChoice = { ask: null, same: null, ranks: false, more: [] };

/** One test that was done with a table, to count them. */
export interface Tried {
  /** What was compared: the same for a test that is done again with other settings. */
  key: string;
  what: string;
  p: number;
}

/** More groups than this say little, and take long. */
export const MOST_GROUPS = 12;
/** More columns than this at once. */
export const MOST_MORE = 10;

interface Factor {
  column: Column;
  names: string[];
  /** The group of each row, or −1. */
  at: number[];
}

const isMeasure = (column: Column | undefined): column is Column =>
  column?.type === "number";

/** A column as groups, with the names in the order of the chart. */
function factorOf(chart: Chart, column: Column | undefined): Factor | null {
  if (!column) return null;
  const found = levelsOf(column, "en", chart.design.order === "name")!;
  return found.levels.length > 1
    ? { column, names: found.levels.map(({ name }) => name), at: found.at }
    : null;
}

/** The columns that split the rows of a chart into groups: none, one or two. */
function factorsOf(chart: Chart): Factor[] {
  const { kind, x, color } = chart.design;
  // Across a scatter plot and along most lines are numbers, not groups.
  const across =
    kind === "histogram" || kind === "scatter" || (kind === "line" && isAlong(chart))
      ? undefined
      : columnOf(chart, x);
  const second = columnOf(chart, color);
  return [across, second === across ? undefined : second].flatMap(
    (column) => factorOf(chart, column) ?? [],
  );
}

/** Whether a line goes along numbers or dates. */
function isAlong(chart: Chart): boolean {
  const x = columnOf(chart, chart.design.x);
  return x !== undefined && x.type !== "text" && different(x) > 5;
}

export const measureOf = (chart: Chart): Column | undefined => {
  const { kind, x, y } = chart.design;
  const column = columnOf(chart, kind === "histogram" ? x : y);
  return isMeasure(column) ? column : undefined;
};

/** Two numbers against each other. */
function linkOf(chart: Chart): { x: Column; y: Column } | null {
  const { kind, x, y } = chart.design;
  const [across, up] = [columnOf(chart, x), columnOf(chart, y)];
  if (!across || !isMeasure(up) || across === up || across.type === "text") return null;
  return kind === "scatter" || (kind === "line" && isAlong(chart))
    ? { x: across, y: up }
    : null;
}

/** Columns with answers on the same scale, such as 1 to 5. */
export function answersIn(columns: Column[]): Column[] {
  const own = columns.filter(
    (column) =>
      isMeasure(column) &&
      !isYears(column) &&
      !isId(column, columns[0]) &&
      isAnswers(column),
  );
  const top = (column: Column) =>
    valuesOf(column).reduce<number>((most, one) => Math.max(most, one ?? 0), 0);
  // The largest set with the same highest answer.
  const sets = new Map<number, Column[]>();
  for (const column of own) {
    const most = top(column) <= 5 ? 5 : top(column) <= 7 ? 7 : 10;
    sets.set(most, [...(sets.get(most) ?? []), column]);
  }
  const [most = []] = [...sets.values()].sort((a, b) => b.length - a.length);
  return most.length > 2 ? most : [];
}

/** Whole numbers from 0 or 1 up to 10 at most, with few different ones: answers on a scale. */
export function isAnswers(column: Column): boolean {
  const values = valuesOf(column).filter((value) => value !== null);
  const found = new Set(values);
  return (
    values.length > 4 &&
    found.size > 2 &&
    found.size <= 11 &&
    values.every((one) => Number.isInteger(one) && one >= 0 && one <= 10) &&
    values.length >= found.size * 2
  );
}

/** What someone can ask of a chart. The first one is what the chart asks itself. */
export function asksOf(chart: Chart): Ask[] {
  const measure = measureOf(chart);
  const factors = factorsOf(chart);
  const asks: Ask[] = [];
  if (chart.design.kind !== "scatter" && measure) {
    if (factors.length === 2) asks.push("both");
    if (factors.length && !linkOf(chart)) asks.push("differ");
  }
  const link = linkOf(chart);
  if (link) {
    asks.push("together");
    if (isMeasure(link.x) && !isYears(link.x)) asks.push("moments");
  }
  if (!measure && chart.design.kind === "bars" && factors.length === 2)
    asks.push("related");
  if (answersIn(chart.columns).length) asks.push("scale");
  return asks;
}

/** Why there is no answer. `names` are the groups or columns it is about. */
export interface Refusal {
  is: "refusal";
  why:
    | "single"
    | "few"
    | "groups"
    | "same"
    | "equal"
    | "empty"
    | "pairs"
    | "overlap"
    | "nothing";
  names: string[];
}
const refusal = (why: Refusal["why"], ...names: string[]): Refusal => ({
  is: "refusal",
  why,
  names,
});

/** Someone's number, and the row it is in. */
interface Base {
  ask: Ask;
  /** Rows that miss something this needs. */
  out: number;
}
export interface Groups extends Base {
  is: "groups";
  measure: Column;
  factor: Column;
  names: string[];
  groups: number[][];
  /** The row of each of those numbers. */
  rows: number[][];
  /** Numbers to take into account, for each group in the same order. */
  others: Array<{ column: Column; values: number[][] }>;
  /** The column that says who is who, where each one is in one group. */
  who: Column | null;
}
export interface Moments extends Base {
  is: "moments";
  /** The number, when the moments are in a column of their own. */
  measure: Column | null;
  names: string[];
  /** The numbers of the same people, in the same order. */
  moments: number[][];
  rows: number[][];
  who: Column | null;
}
export interface Cells extends Base {
  is: "cells";
  measure: Column;
  factors: [Column, Column];
  names: [string[], string[]];
  cells: number[][][];
  rows: number[][][];
  /** The same people are in more than one of the groups. */
  again: Column | null;
}
export interface Numbers extends Base {
  is: "numbers";
  x: Column[];
  y: Column;
  columns: number[][];
  values: number[];
  rows: number[];
  /** The group of each row, when the chart has colors. */
  groups: { column: Column; names: string[]; at: number[] } | null;
}
export interface Counts extends Base {
  is: "counts";
  factors: [Column, Column];
  names: [string[], string[]];
  counts: number[][];
}
export interface Items extends Base {
  is: "items";
  columns: Column[];
  items: number[][];
}
export type Data = Groups | Moments | Cells | Numbers | Counts | Items;

/** Rows with anything in them. */
const filled = (chart: Chart): number[] =>
  Array.from({ length: rowCount(chart) }, (_, row) => row).filter((row) =>
    chart.columns.some(({ cells }) => cells[row]?.trim()),
  );

/**
 * The column that says who is who, when the same ones are in more than one group: every name once in
 * a group, and most of them in all.
 */
function whoIn(
  columns: Column[],
  rows: number[],
  at: number[],
  groups: number,
): Column | null {
  return (
    columns.find((column) => {
      if (column.type === "date" || isYears(column)) return false;
      const seen = new Map<string, Set<number>>();
      let used = 0;
      for (const row of rows) {
        const name = column.cells[row]?.trim();
        if (isMissing(name) || at[row] < 0) continue;
        const own = seen.get(name) ?? new Set();
        if (own.has(at[row])) return false;
        own.add(at[row]);
        seen.set(name, own);
        used++;
      }
      const all = [...seen.values()].filter(({ size }) => size === groups).length;
      return used > 3 && all > 1 && all >= seen.size * 0.8;
    }) ?? null
  );
}

/** The column that names every row, when no name comes back. */
function nameIn(columns: Column[], rows: number[]): Column | null {
  return (
    columns.find(
      (column) =>
        isId(column, columns[0]) &&
        new Set(rows.map((row) => column.cells[row]?.trim())).size === rows.length,
    ) ?? null
  );
}

/** The columns that someone could take into account beside those of the question. */
export function couldAdd(chart: Chart, data: Data): Column[] {
  const used = new Set<Column>(
    data.is === "groups"
      ? [data.measure, data.factor]
      : data.is === "numbers"
        ? [data.x[0], data.y]
        : [],
  );
  if (data.is === "items") return answersIn(chart.columns);
  if (data.is === "moments" && data.measure) return [];
  if (data.is !== "groups" && data.is !== "numbers" && data.is !== "moments") return [];
  return chart.columns.filter(
    (column) =>
      isMeasure(column) &&
      !used.has(column) &&
      !isId(column, chart.columns[0]) &&
      column.cells.some((cell) => !isMissing(cell)) &&
      (data.is !== "moments" || ![chart.design.x, chart.design.y].includes(column.id)),
  );
}

/** Whether the groups are the same people, as someone chose or else as the table says. */
export function samePeople(chart: Chart, choice: TestChoice): boolean {
  if (choice.same !== null) return choice.same;
  const [factor] = factorsOf(chart);
  const measure = measureOf(chart);
  return Boolean(
    factor &&
    measure &&
    whoIn(
      chart.columns.filter((one) => one !== measure && one !== factor.column),
      filled(chart),
      factor.at,
      factor.names.length,
    ),
  );
}

/** The numbers for a question, or why they can't answer it. */
export function dataOf(chart: Chart, choice: TestChoice): Data | Refusal {
  const asks = asksOf(chart);
  const ask = choice.ask && asks.includes(choice.ask) ? choice.ask : asks[0];
  if (!ask) return refusal("nothing");
  const rows = filled(chart);
  const more = choice.more
    .flatMap((id) => {
      const column = columnOf(chart, id);
      return isMeasure(column) ? [column] : [];
    })
    .slice(0, MOST_MORE);
  switch (ask) {
    case "differ":
      return groupsOf(chart, choice, rows, more);
    case "both":
      return cellsOf(chart, rows);
    case "moments":
      return columnsAsMoments(chart, rows, more);
    case "together":
      return numbersOf(chart, rows, more);
    case "related":
      return countsOf(chart, rows);
    case "scale":
      return itemsOf(chart, choice, rows, more);
  }
}

function groupsOf(
  chart: Chart,
  choice: TestChoice,
  rows: number[],
  more: Column[],
): Groups | Moments | Refusal {
  const measure = measureOf(chart)!;
  const [{ column: factor, names, at }] = factorsOf(chart);
  if (names.length > MOST_GROUPS) return refusal("groups", factor.name);
  const values = valuesOf(measure);
  const beside = chart.columns.filter((one) => one !== measure && one !== factor);
  const who = whoIn(beside, rows, at, names.length);
  if (samePeople(chart, choice)) {
    const lists = names.map((_, group) => rows.filter((row) => at[row] === group));
    if (!who && new Set(lists.map(({ length }) => length)).size > 1)
      return refusal("pairs", factor.name);
    // Without a column that says who, the first row of each group is one person, and so on.
    const people = who
      ? [...new Set(rows.map((row) => who.cells[row]?.trim() ?? ""))].map((name) =>
          lists.map((own) => own.find((row) => who.cells[row]?.trim() === name)),
        )
      : lists[0].map((_, n) => lists.map((own) => own[n]));
    const whole = people.filter((own): own is number[] =>
      own.every((row) => row !== undefined && values[row] != null),
    );
    return momentsFrom({
      is: "moments",
      ask: "differ",
      measure,
      names,
      moments: names.map((_, n) => whole.map((own) => values[own[n]]!)),
      rows: names.map((_, n) => whole.map((own) => own[n])),
      who,
      out: people.length - whole.length,
    });
  }
  const others = more.filter((one) => one !== measure && one !== factor);
  const has = rows.filter(
    (row) =>
      at[row] >= 0 &&
      values[row] != null &&
      others.every((one) => valuesOf(one)[row] != null),
  );
  const own = names
    .map((name, group) => ({ name, rows: has.filter((row) => at[row] === group) }))
    .filter((group) => group.rows.length);
  if (own.length < 2) return refusal("few");
  const lone = own.filter((group) => group.rows.length < 2);
  if (lone.length === own.length) return refusal("single");
  if (lone.length) return refusal("few", ...lone.map(({ name }) => name));
  return {
    is: "groups",
    ask: "differ",
    measure,
    factor,
    names: own.map(({ name }) => name),
    groups: own.map((group) => group.rows.map((row) => values[row]!)),
    rows: own.map((group) => group.rows),
    others: others.map((column) => ({
      column,
      values: own.map((group) => group.rows.map((row) => valuesOf(column)[row]!)),
    })),
    who: nameIn(beside, rows),
    out: rows.length - has.length,
  };
}

function momentsFrom(data: Moments): Moments | Refusal {
  const n = data.moments[0].length;
  if (n < 3) return refusal("few");
  return data;
}

function columnsAsMoments(
  chart: Chart,
  rows: number[],
  more: Column[],
): Moments | Refusal {
  const link = linkOf(chart)!;
  const chosen = new Set([link.x, link.y, ...more]);
  // In the order of the table: first before, then after.
  const columns = chart.columns.filter((column) => chosen.has(column));
  if (columns.length > MOST_GROUPS) return refusal("groups");
  const whole = rows.filter((row) =>
    columns.every((column) => valuesOf(column)[row] != null),
  );
  return momentsFrom({
    is: "moments",
    ask: "moments",
    measure: null,
    names: columns.map(({ name }) => name.trim()),
    moments: columns.map((column) => whole.map((row) => valuesOf(column)[row]!)),
    rows: columns.map(() => whole),
    who: nameIn(chart.columns, rows),
    out: rows.length - whole.length,
  });
}

function cellsOf(chart: Chart, rows: number[]): Cells | Refusal {
  const measure = measureOf(chart)!;
  const [a, b] = factorsOf(chart);
  for (const { names, column } of [a, b])
    if (names.length > MOST_GROUPS) return refusal("groups", column.name);
  const values = valuesOf(measure);
  const has = rows.filter(
    (row) => a.at[row] >= 0 && b.at[row] >= 0 && values[row] != null,
  );
  const found = a.names.map((_, i) =>
    b.names.map((__, j) => has.filter((row) => a.at[row] === i && b.at[row] === j)),
  );
  for (const [i, row] of found.entries())
    for (const [j, own] of row.entries())
      if (!own.length) return refusal("empty", a.names[i], b.names[j]);
  if (found.flat().every(({ length }) => length < 2)) return refusal("single");
  const beside = chart.columns.filter(
    (one) => one !== measure && one !== a.column && one !== b.column,
  );
  return {
    is: "cells",
    ask: "both",
    measure,
    factors: [a.column, b.column],
    names: [a.names, b.names],
    cells: found.map((row) => row.map((own) => own.map((one) => values[one]!))),
    rows: found,
    again:
      whoIn(beside, rows, a.at, a.names.length) ??
      whoIn(beside, rows, b.at, b.names.length),
    out: rows.length - has.length,
  };
}

function numbersOf(chart: Chart, rows: number[], more: Column[]): Numbers | Refusal {
  const { x, y } = linkOf(chart)!;
  const columns = [x, ...more.filter((one) => one !== x && one !== y)];
  const has = rows.filter((row) =>
    [y, ...columns].every((column) => valuesOf(column)[row] != null),
  );
  if (has.length < columns.length + 3) return refusal("few");
  const flat = [y, ...columns].find(
    (column) => new Set(has.map((row) => valuesOf(column)[row])).size < 2,
  );
  if (flat) return refusal("equal", flat.name);
  const [color] = factorsOf(chart);
  return {
    is: "numbers",
    ask: "together",
    x: columns,
    y,
    columns: columns.map((column) => has.map((row) => valuesOf(column)[row]!)),
    values: has.map((row) => valuesOf(y)[row]!),
    rows: has,
    groups:
      color && color.names.length <= MOST_GROUPS
        ? {
            column: color.column,
            names: color.names,
            at: has.map((row) => color.at[row]),
          }
        : null,
    out: rows.length - has.length,
  };
}

function countsOf(chart: Chart, rows: number[]): Counts | Refusal {
  const [a, b] = factorsOf(chart);
  for (const { names, column } of [a, b])
    if (names.length > MOST_GROUPS) return refusal("groups", column.name);
  const has = rows.filter((row) => a.at[row] >= 0 && b.at[row] >= 0);
  const counts = a.names.map((_, i) =>
    b.names.map(
      (__, j) => has.filter((row) => a.at[row] === i && b.at[row] === j).length,
    ),
  );
  const empty = (list: number[]) => list.every((count) => !count);
  if (
    counts.some(empty) ||
    b.names.some((_, j) => empty(counts.map((row) => row[j]))) ||
    has.length < 4
  )
    return refusal("few");
  return {
    is: "counts",
    ask: "related",
    factors: [a.column, b.column],
    names: [a.names, b.names],
    counts,
    out: rows.length - has.length,
  };
}

function itemsOf(
  chart: Chart,
  choice: TestChoice,
  rows: number[],
  more: Column[],
): Items | Refusal {
  const columns =
    choice.ask === "scale" && more.length ? more : answersIn(chart.columns);
  if (columns.length < 2) return refusal("few");
  const has = rows.filter((row) =>
    columns.every((column) => valuesOf(column)[row] != null),
  );
  if (has.length < 3) return refusal("few");
  const items = columns.map((column) => has.map((row) => valuesOf(column)[row]!));
  const flat = items.findIndex((item) => new Set(item).size < 2);
  if (flat >= 0) return refusal("equal", columns[flat].name);
  return { is: "items", ask: "scale", columns, items, out: rows.length - has.length };
}
