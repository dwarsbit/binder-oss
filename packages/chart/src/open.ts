// Reads a chart from outside: a file, a link, or what the browser kept. Whoever made it, what comes
// out is a chart that the rest can trust.

import {
  KINDS,
  LIMITS,
  newId,
  NO_DESIGN,
  NO_LABELS,
  NO_STYLE,
  NUMBERS,
  PALETTES,
  SIZES,
  type Chart,
  type Column,
  type Design,
  type Labels,
  type Source,
  type Style,
} from "./model.js";

import { readTest, readTried } from "./testing/chosen.js";

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields =>
  value !== null && typeof value === "object" ? (value as Fields) : {};
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.slice(0, most) : "";
const one = <T extends string>(value: unknown, from: readonly T[], otherwise: T): T =>
  from.includes(value as T) ? (value as T) : otherwise;
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function readColumn(value: unknown, most: number): Column | null {
  const own = fields(value);
  if (!Array.isArray(own.cells)) return null;
  const type = one(own.type, ["number", "date", "text"] as const, "text");
  return {
    id: text(own.id, 40) || newId(),
    name: text(own.name, 300),
    type,
    ...(own.written === "comma" && type === "number"
      ? { written: "comma" as const }
      : {}),
    ...(own.written === "month-first" && type === "date"
      ? { written: "month-first" as const }
      : {}),
    cells: own.cells.slice(0, most).map((cell) => text(cell, LIMITS.letters)),
  };
}

export function readDesign(value: unknown, columns: Column[]): Design {
  const own = fields(value);
  const column = (id: unknown) => columns.find((other) => other.id === id)?.id ?? null;
  const flag = (key: "points" | "counts" | "values" | "band" | "sideways") =>
    typeof own[key] === "boolean" ? own[key] : NO_DESIGN[key];
  const bins = number(own.bins);
  return {
    kind: one(own.kind, KINDS, "bars"),
    x: column(own.x),
    y: column(own.y),
    color: column(own.color),
    bars: one(own.bars, ["beside", "stacked", "shares"] as const, "beside"),
    middle: one(own.middle, ["mean", "median", "total"] as const, "mean"),
    error: one(own.error, ["none", "sd", "se", "ci", "column"] as const, "none"),
    errorColumn: column(own.errorColumn),
    points: flag("points"),
    counts: flag("counts"),
    values: flag("values"),
    trend: one(own.trend, ["none", "one", "each"] as const, "none"),
    band: flag("band"),
    bins: bins === null ? null : Math.min(100, Math.max(2, Math.round(bins))),
    order: one(own.order, ["table", "name", "size"] as const, "table"),
    sideways: flag("sideways"),
    from: number(own.from),
    to: number(own.to),
  };
}

function readStyle(value: unknown): Style {
  const own = fields(value);
  return {
    palette: one(own.palette, PALETTES, NO_STYLE.palette),
    size: one(own.size, Object.keys(SIZES) as Array<keyof typeof SIZES>, NO_STYLE.size),
    face: one(own.face, ["sans", "serif"] as const, NO_STYLE.face),
    numbers: one(own.numbers, NUMBERS, NO_STYLE.numbers),
  };
}

function readLabels(value: unknown): Labels {
  const own = fields(value);
  const said = (key: keyof Labels) =>
    typeof own[key] === "string" ? own[key].slice(0, 2000) : NO_LABELS[key];
  return { x: said("x"), y: said("y"), alt: said("alt") };
}

function readSource(value: unknown): Source | undefined {
  const own = fields(value);
  const kind = ["table", "database", "file", "list"].includes(own.kind as string);
  return kind
    ? {
        kind: own.kind as Source["kind"],
        name: text(own.name, 300),
        mark: text(own.mark, 60),
      }
    : undefined;
}

/** A chart, or null when it isn't one. It gets an id of its own. */
export function readChart(value: unknown): Chart | null {
  const own = fields(value);
  if (!Array.isArray(own.columns) || !own.design) return null;
  const count = Math.min(own.columns.length, LIMITS.columns);
  const most = Math.min(LIMITS.rows, Math.floor(LIMITS.cells / Math.max(1, count)));
  const taken = new Set<string>();
  const columns = own.columns
    .slice(0, count)
    .map((column) => readColumn(column, most))
    .filter((column) => {
      if (!column || taken.has(column.id)) return false;
      taken.add(column.id);
      return true;
    }) as Column[];
  if (!columns.length) return null;
  const source = readSource(own.source);
  const test = readTest(own.test, columns);
  const tried = readTried(own.tried);
  const said = text(own.said, LIMITS.letters);
  return {
    id: newId(),
    name: text(own.name, 200),
    columns,
    design: readDesign(own.design, columns),
    style: readStyle(own.style),
    labels: readLabels(own.labels),
    ...(source ? { source } : {}),
    ...(test ? { test } : {}),
    ...(tried ? { tried } : {}),
    ...(said ? { said } : {}),
  };
}
