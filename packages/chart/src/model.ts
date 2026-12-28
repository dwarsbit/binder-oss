// A chart with the table it is made from. This is what is kept in a browser, a file and a link.

import type { TestChoice, Tried } from "./testing/question.js";

export type ColumnType = "number" | "date" | "text";

export interface Column {
  id: string;
  name: string;
  type: ColumnType;
  /** How its cells are written, when that isn't the usual way: 1,5 for one and a half, or 12/31/2026. */
  written?: "comma" | "month-first";
  /** What was typed or read, one for each row. */
  cells: string[];
}

export const KINDS = ["bars", "box", "histogram", "scatter", "line"] as const;
export type Kind = (typeof KINDS)[number];

/** How a chart is built up. Fields that its kind has no use for keep what was chosen. */
export interface Design {
  kind: Kind;
  /** The columns, by their id. Bars without `y` count rows. */
  x: string | null;
  y: string | null;
  color: string | null;
  /** Bars of several colors: beside each other, on each other, or as parts of 100%. */
  bars: "beside" | "stacked" | "shares";
  /** What a bar or a line shows of the values in a group. */
  middle: "mean" | "median" | "total";
  /** Standard deviation, standard error, 95% confidence interval, or a column of their own. */
  error: "none" | "sd" | "se" | "ci" | "column";
  errorColumn: string | null;
  /** Every row as a dot, on bars and boxes. */
  points: boolean;
  /** n = 151 under each group. */
  counts: boolean;
  /** The numbers themselves, on bars, and R² beside a trend. */
  values: boolean;
  /** A straight line through the points: one, or one for each color. */
  trend: "none" | "one" | "each";
  /** Where the line may lie with 95% confidence. */
  band: boolean;
  /** About how many bars a histogram has; null picks a number that fits the data. */
  bins: number | null;
  /** The order of the groups: as in the table, by name, or the largest first. */
  order: "table" | "name" | "size";
  /** Bars and boxes from left to right, with room for long names. */
  sideways: boolean;
  /** Where the numbers along the side begin and end; null fits them to the data. */
  from: number | null;
  to: number | null;
}

export const PALETTES = ["colors", "tints", "grays"] as const;
export type Palette = (typeof PALETTES)[number];
/** Wide enough for one column of a page, one and a half, two, or a slide. In millimeters. */
export const SIZES = {
  column: { width: 89, height: 74 },
  wide: { width: 140, height: 90 },
  page: { width: 183, height: 105 },
  slide: { width: 254, height: 143 },
} as const;
export type Size = keyof typeof SIZES;

export const NUMBERS = ["1,234.5", "1.234,5", "1 234,5", "1234.5"] as const;
export type NumberStyle = (typeof NUMBERS)[number];

export interface Style {
  palette: Palette;
  size: Size;
  face: "sans" | "serif";
  /** How numbers are written. */
  numbers: NumberStyle;
}

/** What someone wrote instead of our own words; null for ours. */
export interface Labels {
  x: string | null;
  y: string | null;
  /** What the chart shows, for people who can't see it. */
  alt: string | null;
}

/** Where the table came from, to see whether it changed since. */
export interface Source {
  /** A table or a database in a page, a file, or a list of works. */
  kind: "table" | "database" | "file" | "list";
  name: string;
  /** A mark of the table as it was. */
  mark: string;
}

export interface Chart {
  id: string;
  name: string;
  columns: Column[];
  design: Design;
  style: Style;
  labels: Labels;
  source?: Source;
  /** The test that goes along with the chart, with what was chosen for it. */
  test?: TestChoice;
  /** The tests that were done with this table, to say when luck becomes likely. */
  tried?: Tried[];
  /** The sentence that went into the document with it, to find it there when it changes. */
  said?: string;
}

/** The most that Chart takes. A page stays quick with this many rows. */
export const LIMITS = { rows: 20_000, columns: 100, cells: 400_000, letters: 2_000 };

export const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(9)), (byte) =>
    (byte % 36).toString(36),
  ).join("");

export const NO_DESIGN: Design = {
  kind: "bars",
  x: null,
  y: null,
  color: null,
  bars: "beside",
  middle: "mean",
  error: "none",
  errorColumn: null,
  points: false,
  counts: false,
  values: false,
  trend: "none",
  band: true,
  bins: null,
  order: "table",
  sideways: false,
  from: null,
  to: null,
};
export const NO_STYLE: Style = {
  palette: "colors",
  size: "column",
  face: "sans",
  numbers: "1,234.5",
};
export const NO_LABELS: Labels = { x: null, y: null, alt: null };

export const rowCount = ({ columns }: Pick<Chart, "columns">): number =>
  columns.reduce((most, { cells }) => Math.max(most, cells.length), 0);

/** Rows up to the last one with something in it: those after it are room to type in. */
export function filledRows(columns: Column[]): number {
  let row = rowCount({ columns });
  while (row > 0 && columns.every(({ cells }) => !cells[row - 1]?.trim())) row--;
  return row;
}

export const columnOf = (
  { columns }: Pick<Chart, "columns">,
  id: string | null,
): Column | undefined =>
  id === null ? undefined : columns.find((column) => column.id === id);

/** An empty table to type in. */
export function emptyColumns(columns = 4, rows = 30): Column[] {
  return Array.from({ length: columns }, () => ({
    id: newId(),
    name: "",
    type: "text",
    cells: Array.from({ length: rows }, () => ""),
  }));
}

export const isEmpty = ({ columns }: Pick<Chart, "columns">): boolean =>
  columns.every(({ name, cells }) => !name.trim() && cells.every((one) => !one.trim()));
