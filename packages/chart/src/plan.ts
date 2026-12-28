// What a chart shows, in the units of its data: its sides, the things between them, and the numbers
// of each group. Nothing here knows about pixels.

import { digitsFor, isMissing, isYears, valuesOf, written } from "./cells.js";
import { columnOf, rowCount, type Chart, type Column, type Design } from "./model.js";
import { summaryOf, trendOf, type Summary, type Trend } from "./stats.js";
import { ENGLISH, type Words } from "./words.js";

/** One name in a column with groups. */
export interface Level {
  name: string;
  /** Its place in the table's own order, which its color goes by. */
  color: number;
}

export type Side =
  | {
      is: "groups";
      label: string;
      groups: Array<{ name: string; n: number }>;
    }
  | {
      is: "values";
      label: string;
      from: number;
      to: number;
      /** 0 is always in sight, as bars start there. */
      zero: boolean;
      /** The ends are what someone chose, or 0 and 100%. */
      fixed: { from: boolean; to: boolean };
      /** Ends at the data instead of at a round number. */
      tight: boolean;
      kind: "numbers" | "whole" | "percent" | "years" | "dates";
    };

/** Which place of how many beside each other in a group. */
export type Slot = readonly [at: number, of: number];
export interface XY {
  x: number;
  y: number;
}

export type Item =
  | {
      is: "bar";
      at: number;
      slot: Slot;
      from: number;
      to: number;
      color: number;
      /** Pale, with the points on it. */
      pale: boolean;
      part: Part;
      /** Its number, on the bar or in it. */
      text?: string;
      /** Above the error bar. */
      over?: number;
      inside?: boolean;
    }
  | {
      is: "box";
      at: number;
      slot: Slot;
      color: number;
      summary: Summary;
      pale: boolean;
      part: Part;
    }
  | {
      is: "error";
      at: number;
      slot: Slot | null;
      from: number;
      to: number;
      color: number | null;
    }
  | { is: "swarm"; at: number; slot: Slot; values: number[]; color: number }
  | { is: "far"; at: number; slot: Slot; values: number[]; color: number }
  | {
      is: "bin";
      from: number;
      to: number;
      low: number;
      high: number;
      color: number;
      part: Part;
    }
  | { is: "dots"; points: Array<XY & { row: number }>; color: number }
  | {
      is: "line";
      points: Array<XY & { part?: Part }>;
      color: number | null;
      dots: boolean;
    }
  | { is: "band"; upper: XY[]; lower: XY[]; color: number | null };

/** What someone points at: a group, or a bar of a histogram. */
export interface Part {
  group: string | null;
  series: string | null;
  color: number;
  /** Of a single dot, which has two numbers. */
  x?: number;
  value: number;
  rows: number[];
  summary: Summary | null;
}

/** A line of the table with numbers under a chart. */
export interface Line {
  group: string | null;
  series: string | null;
  color: number;
  n: number;
  missing: number;
  /** Null when the chart counts rows. */
  summary: Summary | null;
  /** Its part of all rows, when the chart counts them. */
  share: number;
}

export interface FittedLine {
  series: string | null;
  color: number | null;
  trend: Trend;
}

export type Need = "x" | "y";

export interface Plan {
  design: Design;
  across: Side;
  up: Side;
  sideways: boolean;
  items: Item[];
  /** The names of the colors; empty when color says nothing that the side doesn't. */
  legend: Level[];
  /** How many colors there are. */
  colors: number;
  lines: Line[];
  trends: FittedLine[];
  /** Written in a corner of the chart. */
  notes: Array<{ text: string; color: number | null }>;
  /** Rows without a value that the chart needs. */
  out: number;
  used: number;
  /** What it says of itself, for people who can't see it. */
  alt: string;
}

/** More groups than colors can tell apart. */
export const MOST_COLORS = 6;

export const nameOf = (chart: Chart, column: Column, words: Words = ENGLISH): string =>
  column.name.trim() || words.column(chart.columns.indexOf(column) + 1);

/** The columns that a chart of this kind still misses. */
export function needsOf(chart: Chart): Need[] {
  const { kind } = chart.design;
  const [x, y] = [columnOf(chart, chart.design.x), columnOf(chart, chart.design.y)];
  const number = (column?: Column) => column !== undefined && column.type !== "text";
  switch (kind) {
    case "bars":
      return x || y?.type === "number" ? [] : ["x"];
    case "box":
      return y?.type === "number" ? [] : ["y"];
    case "histogram":
      return x?.type === "number" ? [] : ["x"];
    case "scatter":
    case "line":
      return [
        ...((kind === "line" ? x : number(x)) ? [] : (["x"] as const)),
        ...(y?.type === "number" ? [] : (["y"] as const)),
      ];
  }
}

/** The names in a column and which one each row has; −1 for a row without. */
export function levelsOf(
  column: Column | undefined,
  language: string,
  byName: boolean,
) {
  if (!column) return null;
  const { cells, type } = column;
  const found = new Map<string, { name: string; value: number; color: number }>();
  const values = type === "text" ? null : valuesOf(column);
  const keys = cells.map((cell, row) => {
    const value = values?.[row];
    if (values ? value === null : isMissing(cell)) return null;
    const key = values ? String(value) : cell.trim();
    if (!found.has(key))
      found.set(key, { name: cell.trim(), value: value ?? 0, color: 0 });
    return key;
  });
  // Numbers and dates go up. Names keep the order of the table: low, middle, high.
  const own = [...found];
  if (values) own.sort(([, a], [, b]) => a.value - b.value);
  own.forEach(([, level], n) => (level.color = n));
  if (byName && !values)
    own.sort(([, a], [, b]) =>
      a.name.localeCompare(b.name, language, { numeric: true, sensitivity: "base" }),
    );
  const places = new Map(own.map(([key], n) => [key, n]));
  return {
    levels: own.map(([, level]) => level),
    at: keys.map((key) => (key === null ? -1 : places.get(key)!)),
  };
}

interface Cell {
  group: number;
  series: number;
  rows: number[];
  /** Of the rows with a number, in the same order as `rows`. */
  values: number[];
  missing: number;
}

const ends = (values: Iterable<number>): [number, number] => {
  let [low, high] = [Infinity, -Infinity];
  for (const one of values) {
    if (one < low) low = one;
    if (one > high) high = one;
  }
  return low > high ? [0, 1] : [low, high];
};

/** What a chart shows, or null while it misses a column or has no values. */
export function planOf(chart: Chart, words: Words = ENGLISH): Plan | null {
  if (needsOf(chart).length) return null;
  const plan = (
    chart.design.kind === "scatter"
      ? scatter
      : chart.design.kind === "histogram"
        ? histogram
        : grouped
  )(chart, words);
  if (!plan || !plan.items.length) return null;
  const { alt, x, y } = chart.labels;
  if (x?.trim()) plan.across.label = x.trim();
  if (y?.trim()) plan.up.label = y.trim();
  if (alt?.trim()) plan.alt = alt.trim();
  return plan;
}

const kindOf = (column: Column) =>
  column.type === "date" ? "dates" : isYears(column) ? "years" : "numbers";

/** Days 1, 2 and 3 have nothing between them. */
const isWhole = (column: Column) =>
  kindOf(column) === "numbers" &&
  valuesOf(column).every((value) => value === null || Number.isInteger(value));

/** The numbers up the side, with the ends that someone chose. */
function valueSide(
  chart: Chart,
  label: string,
  [from, to]: [number, number],
  { zero = false, kind = "numbers" as Extract<Side, { is: "values" }>["kind"] } = {},
): Side {
  const own = chart.design;
  const low = zero ? Math.min(0, from) : from;
  const high = zero ? Math.max(0, to) : to;
  // Bars that don't start at 0 mislead, so only the top of those can be chosen.
  const first = zero ? null : own.from;
  const last = own.to !== null && own.to > (first ?? low) ? own.to : null;
  return {
    is: "values",
    label,
    from: first !== null && first < (last ?? high) ? first : low,
    to: last ?? high,
    zero,
    fixed: { from: first !== null && first < (last ?? high), to: last !== null },
    tight: false,
    kind,
  };
}

/** Bars, boxes and lines: rows in groups. */
function grouped(chart: Chart, words: Words): Plan | null {
  const { design, style } = chart;
  const { kind } = design;
  const [x, y, color] = [design.x, design.y, design.color].map((id) =>
    columnOf(chart, id),
  );
  const measure = y?.type === "number" ? y : undefined;
  const { language } = words;
  const across = levelsOf(x, language, design.order === "name");
  const colors = levelsOf(color, language, false);
  const same = color !== undefined && color === x;
  const numbers = measure && valuesOf(measure);

  // Rows into groups.
  const cells = new Map<string, Cell>();
  const rows = rowCount(chart);
  let out = 0;
  let used = 0;
  for (let row = 0; row < rows; row++) {
    if (chart.columns.every(({ cells: own }) => !own[row]?.trim())) continue;
    const group = across ? (across.at[row] ?? -1) : 0;
    const own = colors ? (colors.at[row] ?? -1) : 0;
    if (group < 0 || own < 0) {
      out++;
      continue;
    }
    const series = colors ? colors.levels[own].color : 0;
    const key = `${group} ${series}`;
    let cell = cells.get(key);
    if (!cell)
      cells.set(key, (cell = { group, series, rows: [], values: [], missing: 0 }));
    const value = numbers?.[row] ?? null;
    if (numbers && value === null) {
      cell.missing++;
      out++;
      continue;
    }
    used++;
    cell.rows.push(row);
    if (value !== null) cell.values.push(value);
  }

  const piled = kind === "bars" && design.bars !== "beside" && colors !== null && !same;
  const middle = !measure ? "count" : piled ? "total" : design.middle;
  const middleOf = (own: Summary) =>
    middle === "median" ? own.median : middle === "total" ? own.total : own.mean;
  const levels = across?.levels ?? [{ name: "", color: 0 }];
  // The largest first, by what the whole group comes to.
  let places = levels.map((_, n) => n);
  if (design.order === "size" && kind !== "line" && across) {
    const sizes = levels.map((_, group) => {
      const own = [...cells.values()].filter((cell) => cell.group === group);
      const summary = summaryOf(own.flatMap(({ values }) => values));
      if (!measure) return own.reduce((sum, cell) => sum + cell.rows.length, 0);
      if (!summary) return -Infinity;
      return kind === "box" ? summary.median : middleOf(summary);
    });
    places = places.toSorted((a, b) => sizes[b] - sizes[a]);
  }
  const placeOf = places.map((_, group) => places.indexOf(group));
  const all = [...cells.values()].sort(
    (a, b) => placeOf[a.group] - placeOf[b.group] || a.series - b.series,
  );
  const series = colors?.levels ?? [];
  const summaries = new Map(all.map((cell) => [cell, summaryOf(cell.values)]));
  const filled = all.filter(({ rows: own }) => own.length);
  if (!filled.length) return null;

  const single = filled.every(({ values }) => values.length < 2);
  const spread = ends(
    filled.map((cell) => {
      const own = summaries.get(cell);
      return own ? middleOf(own) : cell.rows.length;
    }),
  );
  const digits = measure
    ? Math.max(digitsFor(spread[1] - spread[0] || Math.abs(spread[1]), 2), 0)
    : 0;
  const write = (value: number, most = digits) =>
    written(value, style.numbers, trimmed(value, most));

  const partOf = (cell: Cell, value: number): Part => ({
    group: across ? levels[cell.group].name : null,
    series: colors && !same ? series[cell.series].name : null,
    color: cell.series,
    value,
    rows: cell.rows,
    summary: summaries.get(cell) ?? null,
  });
  const beside = colors && !same && !piled ? series.length : 1;
  const slotOf = (cell: Cell): Slot => [beside > 1 ? cell.series : 0, beside];
  const errorOf = (cell: Cell): number | null => {
    const own = summaries.get(cell);
    if (!own || !measure) return null;
    if (design.error === "column") {
      const column = columnOf(chart, design.errorColumn);
      const values = column && valuesOf(column);
      return cell.rows.length === 1 ? (values?.[cell.rows[0]] ?? null) : null;
    }
    return design.error === "none" || middle !== "mean" ? null : own[design.error];
  };

  const items: Item[] = [];
  const seen: number[] = [];
  let up: Side;
  const what = measure ? nameOf(chart, measure, words) : words.count;

  if (kind === "bars") {
    const under = new Map<number, [number, number]>();
    const totals = new Map<number, number>();
    const valueOf = (cell: Cell) => {
      const own = summaries.get(cell);
      return own ? middleOf(own) : cell.rows.length;
    };
    for (const cell of filled)
      totals.set(cell.group, (totals.get(cell.group) ?? 0) + Math.abs(valueOf(cell)));
    const shares = piled && design.bars === "shares";
    for (const cell of filled) {
      const total = totals.get(cell.group) || 1;
      const value = shares ? (Math.abs(valueOf(cell)) / total) * 100 : valueOf(cell);
      const at = placeOf[cell.group];
      const [low, high] = under.get(cell.group) ?? [0, 0];
      const from = piled ? (value < 0 ? low : high) : 0;
      const to = from + value;
      if (piled) under.set(cell.group, value < 0 ? [to, high] : [low, to]);
      const slot = slotOf(cell);
      const error = piled ? null : errorOf(cell);
      const points = design.points && !piled && !single && measure !== undefined;
      seen.push(from, to);
      if (points) seen.push(...ends(cell.values));
      if (error !== null) seen.push(value - error, value + error);
      items.push({
        is: "bar",
        at,
        slot,
        from,
        to,
        color: cell.series,
        pale: points,
        part: partOf(cell, valueOf(cell)),
        ...(design.values
          ? {
              text: shares ? `${Math.round(value)}%` : write(value),
              inside: piled,
              over:
                value < 0
                  ? Math.min(to, value - (error ?? 0))
                  : Math.max(to, value + (error ?? 0)),
            }
          : {}),
      });
      if (points)
        items.push({ is: "swarm", at, slot, values: cell.values, color: cell.series });
      if (error !== null)
        items.push({
          is: "error",
          at,
          slot,
          from: value - error,
          to: value + error,
          color: null,
        });
    }
    const label = shares
      ? words.share
      : !measure || single
        ? what
        : words[middle === "count" ? "mean" : middle](what);
    up = shares
      ? {
          is: "values",
          label,
          from: 0,
          to: 100,
          zero: true,
          fixed: { from: true, to: true },
          tight: false,
          kind: "percent",
        }
      : valueSide(chart, label, ends(seen), {
          zero: true,
          kind: measure ? "numbers" : "whole",
        });
  } else if (kind === "box") {
    for (const cell of filled) {
      const summary = summaries.get(cell);
      if (!summary) continue;
      const [at, slot] = [placeOf[cell.group], slotOf(cell)];
      seen.push(summary.min, summary.max);
      if (design.points)
        items.push({ is: "swarm", at, slot, values: cell.values, color: cell.series });
      items.push({
        is: "box",
        at,
        slot,
        color: cell.series,
        summary,
        pale: design.points,
        part: partOf(cell, summary.median),
      });
      if (!design.points && summary.far.length)
        items.push({ is: "far", at, slot, values: summary.far, color: cell.series });
    }
    up = valueSide(chart, what, ends(seen));
  } else {
    // A line goes by the value of x when that is a number or a date.
    const place = x!.type === "text" ? null : valuesOf(x!);
    const drawn = same
      ? [0]
      : [...new Set(filled.map((cell) => cell.series))].toSorted((a, b) => a - b);
    for (const one of drawn) {
      const own = same ? filled : filled.filter((cell) => cell.series === one);
      const points = own
        .map((cell) => ({
          x: place ? place[cell.rows[0]]! : placeOf[cell.group],
          y: middleOf(summaries.get(cell)!),
          error: errorOf(cell),
          part: partOf(cell, middleOf(summaries.get(cell)!)),
        }))
        .toSorted((a, b) => a.x - b.x);
      for (const { y: value, error } of points)
        seen.push(value - (error ?? 0), value + (error ?? 0));
      const wide = points.filter(({ error }) => error !== null);
      if (wide.length && place)
        items.push({
          is: "band",
          upper: wide.map((point) => ({ x: point.x, y: point.y + point.error! })),
          lower: wide.map((point) => ({ x: point.x, y: point.y - point.error! })),
          color: one,
        });
      else
        for (const point of wide)
          items.push({
            is: "error",
            at: point.x,
            slot: null,
            from: point.y - point.error!,
            to: point.y + point.error!,
            color: one,
          });
      items.push({
        is: "line",
        points: points.map((point) => ({ x: point.x, y: point.y, part: point.part })),
        color: one,
        dots: points.length <= 40,
      });
    }
    // Bands lie under all lines.
    items.sort((a, b) => Number(b.is === "band") - Number(a.is === "band"));
    up = valueSide(
      chart,
      single ? what : words[middle === "count" ? "mean" : middle](what),
      ends(seen),
    );
  }

  const byValue = kind === "line" && x!.type !== "text";
  // Names say themselves what they are: Adelie, Gentoo. Numbers don't.
  const label = x && x.type !== "text" ? nameOf(chart, x, words) : "";
  const xValues = byValue ? filled.map((cell) => valuesOf(x!)[cell.rows[0]]!) : [];
  const groups = places.map((group) => ({
    name: levels[group].name,
    n: filled
      .filter((cell) => cell.group === group)
      .reduce((sum, cell) => sum + cell.rows.length, 0),
  }));
  const [from, to] = ends(xValues);
  const total = filled.reduce((sum, cell) => sum + cell.rows.length, 0);
  const lines = all.map((cell): Line => ({
    group: across ? levels[cell.group].name : null,
    series: colors && !same ? series[cell.series].name : null,
    color: cell.series,
    n: cell.rows.length,
    missing: cell.missing,
    summary: summaries.get(cell) ?? null,
    share: total ? cell.rows.length / total : 0,
  }));
  const median = kind === "box" || middle === "median";
  return {
    design,
    across: byValue
      ? {
          is: "values",
          label,
          from,
          to,
          zero: false,
          fixed: { from: false, to: false },
          tight: true,
          kind: isWhole(x!) ? "whole" : kindOf(x!),
        }
      : { is: "groups", label, groups },
    up,
    sideways: design.sideways && kind !== "line",
    items,
    legend: colors && !same && series.length > 1 ? series : [],
    colors: Math.max(1, kind === "line" && same ? 1 : series.length),
    lines,
    trends: [],
    notes: [],
    out,
    used,
    alt: altOf(
      words,
      kind,
      what,
      [x, same ? undefined : color].flatMap((column) =>
        column ? [nameOf(chart, column, words)] : [],
      ),
      used,
      lines.flatMap(({ group, series: own, n, summary }) => {
        const name = [group, own].filter(Boolean).join(", ");
        if (!name || !n) return [];
        if (!summary) return [`${name}: ${n}`];
        const value = write(median ? summary.median : middleOf(summary));
        if (single) return [`${name}: ${value}`];
        const said = median ? "median" : middle === "total" ? "total" : "mean";
        return [words.group(name, words[said]("").trim(), value, n)];
      }),
    ),
  };
}

/** No more digits than say something: 4950, not 4950.00. */
const trimmed = (value: number, most: number): number => {
  const [, rest = ""] = String(Number(value.toFixed(most))).split(".");
  return Math.min(most, rest.length);
};

const MOST_SAID = 12;
const altOf = (
  words: Words,
  kind: Design["kind"],
  what: string,
  by: string[],
  rows: number,
  groups: string[],
) =>
  [
    words.about(words.kinds[kind], what, by.join(", ") || null),
    groups.length && groups.length <= MOST_SAID
      ? `${groups.join("; ")}.`
      : words.rows(rows),
  ].join(" ");

/** Two numbers against each other. */
function scatter(chart: Chart, words: Words): Plan | null {
  const { design, style } = chart;
  const [x, y] = [columnOf(chart, design.x)!, columnOf(chart, design.y)!];
  const color = columnOf(chart, design.color);
  const colors = levelsOf(color, words.language, false);
  const [xs, ys] = [valuesOf(x), valuesOf(y)];
  const series = colors?.levels ?? [{ name: "", color: 0 }];
  const points = series.map((): Array<XY & { row: number }> => []);
  let out = 0;
  for (let row = 0; row < rowCount(chart); row++) {
    if (chart.columns.every(({ cells }) => !cells[row]?.trim())) continue;
    const [a, b, own] = [
      xs[row] ?? null,
      ys[row] ?? null,
      colors ? (colors.at[row] ?? -1) : 0,
    ];
    if (a === null || b === null || own < 0) out++;
    else points[own].push({ x: a, y: b, row });
  }
  const all = points.flat();
  if (!all.length) return null;
  const fits: FittedLine[] = [];
  if (design.trend !== "none") {
    const each = design.trend === "each" && colors !== null;
    for (const [n, own] of (each ? points : [all]).entries()) {
      const trend = trendOf(own);
      if (trend)
        fits.push({
          series: each ? series[n].name : null,
          color: each || !colors ? n : null,
          trend,
        });
    }
  }
  const [from, to] = ends(all.map((one) => one.x));
  const items: Item[] = [];
  const seen = all.map((one) => one.y);
  const steps = Array.from({ length: 41 }, (_, n) => n / 40);
  if (design.band)
    for (const { trend, color: own } of fits) {
      const { band } = trend;
      if (!band) continue;
      const places = steps.map((part) => trend.from + part * (trend.to - trend.from));
      items.push({
        is: "band",
        upper: places.map((at) => ({ x: at, y: trend.at(at) + band(at) })),
        lower: places.map((at) => ({ x: at, y: trend.at(at) - band(at) })),
        color: own,
      });
    }
  points.forEach((own, n) => {
    if (own.length) items.push({ is: "dots", points: own, color: n });
  });
  for (const { trend, color: own } of fits) {
    const line = [trend.from, trend.to].map((at) => ({ x: at, y: trend.at(at) }));
    seen.push(...line.map((one) => one.y));
    items.push({ is: "line", points: line, color: own, dots: false });
  }
  const [xName, yName] = [nameOf(chart, x, words), nameOf(chart, y, words)];
  const r2 = (trend: Trend) =>
    trend.r2 === null ? "" : `R² = ${written(trend.r2, style.numbers, 2)}`;
  const notes = design.values
    ? fits.flatMap(({ trend, series: name, color: own }) =>
        trend.r2 === null
          ? []
          : [{ text: name ? `${name}: ${r2(trend)}` : r2(trend), color: own }],
      )
    : [];
  return {
    design,
    across: {
      is: "values",
      label: xName,
      from,
      to,
      zero: false,
      fixed: { from: false, to: false },
      tight: kindOf(x) !== "numbers",
      kind: kindOf(x),
    },
    up: valueSide(chart, yName, ends(seen)),
    sideways: false,
    items,
    legend: colors && series.length > 1 ? series : [],
    colors: series.length,
    lines: points.map((own, n): Line => ({
      group: null,
      series: colors ? series[n].name : null,
      color: n,
      n: own.length,
      missing: 0,
      summary: summaryOf(own.map((one) => one.y)),
      share: own.length / all.length,
    })),
    trends: fits,
    notes,
    out,
    used: all.length,
    alt: altOf(
      words,
      "scatter",
      yName,
      [xName, ...(color ? [nameOf(chart, color, words)] : [])],
      all.length,
      fits.length
        ? [
            `n = ${all.length}`,
            ...fits.map(({ trend, series: name }) =>
              [name, r2(trend)].filter(Boolean).join(": "),
            ),
          ]
        : [],
    ),
  };
}

/** How often values come up. */
function histogram(chart: Chart, words: Words): Plan | null {
  const { design } = chart;
  const x = columnOf(chart, design.x)!;
  const color = columnOf(chart, design.color);
  const colors = color === x ? null : levelsOf(color, words.language, false);
  const series = colors?.levels ?? [{ name: "", color: 0 }];
  const values = valuesOf(x);
  const own: Array<{ value: number; row: number; series: number }> = [];
  const missing = series.map(() => 0);
  let out = 0;
  for (let row = 0; row < rowCount(chart); row++) {
    if (chart.columns.every(({ cells }) => !cells[row]?.trim())) continue;
    const [value, at] = [values[row] ?? null, colors ? (colors.at[row] ?? -1) : 0];
    if (value === null || at < 0) {
      out++;
      if (at >= 0) missing[at]++;
    } else own.push({ value, row, series: at });
  }
  if (!own.length) return null;
  const [low, high] = ends(own.map(({ value }) => value));
  const edges = binsOf(
    own.map(({ value }) => value),
    low,
    high,
    design.bins,
  );
  const step = edges[1] - edges[0];
  const bins = series.map(() => edges.slice(1).map((): number[] => []));
  for (const { value, row, series: at } of own) {
    const n = Math.floor((value - edges[0]) / step + 1e-9);
    bins[at][Math.min(edges.length - 2, Math.max(0, n))].push(row);
  }
  const items: Item[] = [];
  const heights = edges.slice(1).map(() => 0);
  bins.forEach((counts, at) =>
    counts.forEach((rows, n) => {
      if (!rows.length) return;
      items.push({
        is: "bin",
        from: edges[n],
        to: edges[n + 1],
        low: heights[n],
        high: heights[n] + rows.length,
        color: at,
        part: {
          group: null,
          series: colors ? series[at].name : null,
          color: at,
          value: rows.length,
          rows,
          summary: null,
        },
      });
      heights[n] += rows.length;
    }),
  );
  const what = nameOf(chart, x, words);
  const lines = series.map(({ name }, at): Line => {
    const mine = own.filter((one) => one.series === at);
    return {
      group: null,
      series: colors ? name : null,
      color: at,
      n: mine.length,
      missing: missing[at],
      summary: summaryOf(mine.map(({ value }) => value)),
      share: mine.length / own.length,
    };
  });
  return {
    design,
    across: {
      is: "values",
      label: what,
      from: edges[0],
      to: edges.at(-1)!,
      zero: false,
      fixed: { from: true, to: true },
      tight: true,
      kind: kindOf(x),
    },
    up: valueSide(chart, words.count, [0, Math.max(...heights)], {
      zero: true,
      kind: "whole",
    }),
    sideways: false,
    items,
    legend: colors && series.length > 1 ? series : [],
    colors: series.length,
    lines,
    trends: [],
    notes: [],
    out,
    used: own.length,
    alt: altOf(
      words,
      "histogram",
      what,
      color && colors ? [nameOf(chart, color, words)] : [],
      own.length,
      [],
    ),
  };
}

/** The edges of the bars: round numbers, about as many as the root of how many values there are. */
function binsOf(
  values: number[],
  low: number,
  high: number,
  wanted: number | null,
): number[] {
  const whole = values.every(Number.isInteger);
  const count =
    wanted ?? Math.min(24, Math.max(6, Math.round(Math.sqrt(values.length))));
  const raw = (high - low || Math.abs(high) || 1) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const round = whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  let step = round.map((one) => one * power).find((one) => one >= raw * 0.999)!;
  // Half a person doesn't exist: bars narrower than 1 would leave gaps.
  if (whole) step = Math.max(1, step);
  const first = Math.floor(low / step + 1e-9);
  // The last bar takes the highest value too, unless each whole number has a bar of its own.
  const last = Math.max(
    first + 1,
    whole && step === 1 ? high + 1 : Math.ceil(high / step - 1e-9),
  );
  // Divided rather than multiplied where that keeps 0.3 from being 0.30000000000000004.
  const parts = Math.round(1 / step);
  const clean = step < 1 && Math.abs(parts * step - 1) < 1e-9;
  return Array.from({ length: last - first + 1 }, (_, n) =>
    clean ? (first + n) / parts : (first + n) * step,
  );
}
