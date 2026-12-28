// Changes to a table, and the chart that goes along. Every change gives a new table.

import { isMissing, typeOf, valuesOf } from "./cells.js";
import {
  LIMITS,
  newId,
  NO_DESIGN,
  rowCount,
  type Chart,
  type Column,
  type ColumnType,
  type Design,
  type Source,
} from "./model.js";
import { needsOf } from "./plan.js";
import { suggest } from "./suggest.js";
import { testWith } from "./testing/chosen.js";

/** The row of the names, above the first row of cells. */
export const NAMES = -1;

/** Whether at least half of what is in a column reads as its type. */
function reads(column: Column): boolean {
  const own = column.cells.filter((cell) => !isMissing(cell)).length;
  return valuesOf(column).filter((value) => value !== null).length >= own / 2;
}

/** A column that nobody chose a type for keeps up with what is typed in it. */
function kept(column: Column, cells: string[]): Column {
  const next = { ...column, cells };
  const { written: _, ...rest } = next;
  // One wrong cell doesn't make words of a column with numbers. Other words in it do.
  if (column.type !== "text")
    return reads(next) || !reads(column) ? next : { ...rest, ...typeOf(cells) };
  return typeOf(column.cells).type === "text" ? { ...rest, ...typeOf(cells) } : next;
}

const emptyColumn = (rows: number): Column => ({
  id: newId(),
  name: "",
  type: "text",
  cells: Array.from({ length: rows }, () => ""),
});

/** Writes a block of cells with its first one at `row` and `at`. The table grows where it has to. */
export function setCells(
  columns: Column[],
  row: number,
  at: number,
  block: string[][],
): Column[] {
  const wide = block.reduce((most, one) => Math.max(most, one.length), 0);
  const count = Math.min(LIMITS.columns, Math.max(columns.length, at + wide));
  const most = Math.min(LIMITS.rows, Math.floor(LIMITS.cells / Math.max(1, count)));
  const old = rowCount({ columns });
  const rows = Math.min(most, Math.max(old, row + block.length));
  return Array.from({ length: count }, (_, n) => {
    const column = columns[n] ?? emptyColumn(rows);
    const mine = n >= at && n < at + wide;
    if (!mine && column.cells.length >= rows) return column;
    let { name } = column;
    const cells = [...column.cells];
    while (cells.length < rows) cells.push("");
    if (mine)
      block.forEach((one, line) => {
        const cell = one[n - at];
        if (cell === undefined || row + line >= rows) return;
        const text = cell.trim().slice(0, LIMITS.letters);
        if (row + line === NAMES) name = text;
        else cells[row + line] = text;
      });
    return kept({ ...column, name }, cells);
  });
}

export const insertRows = (columns: Column[], at: number, count = 1): Column[] =>
  rowCount({ columns }) + count > LIMITS.rows
    ? columns
    : columns.map((column) => {
        const cells = [...column.cells];
        while (cells.length < at) cells.push("");
        cells.splice(at, 0, ...Array.from({ length: count }, () => ""));
        return { ...column, cells };
      });

export const deleteRows = (columns: Column[], from: number, to: number): Column[] =>
  columns.map((column) => ({
    ...column,
    cells: column.cells.filter((_, row) => row < from || row > to),
  }));

export const insertColumn = (columns: Column[], at: number): Column[] =>
  columns.length >= LIMITS.columns
    ? columns
    : columns.toSpliced(at, 0, emptyColumn(rowCount({ columns })));

export const deleteColumns = (columns: Column[], from: number, to: number): Column[] =>
  columns.length > to - from + 1
    ? columns.filter((_, n) => n < from || n > to)
    : [emptyColumn(rowCount({ columns }))];

/** Reads a column as numbers, dates or words, whatever it looked like. */
export function setType(
  columns: Column[],
  id: string,
  type: ColumnType,
  written?: Column["written"],
): Column[] {
  return columns.map((column) => {
    if (column.id !== id) return column;
    const { written: _, ...rest } = column;
    return { ...rest, type, ...(written ? { written } : {}) };
  });
}

const FIELDS = Object.keys(NO_DESIGN) as Array<keyof Design>;
const isSame = (a: Design, b: Design) => FIELDS.every((key) => a[key] === b[key]);

/**
 * A chart after a change to its table. While it is still the one that Chart picked itself, it is
 * picked again: someone who types a table sees the chart come about.
 */
export function withTable(chart: Chart, columns: Column[]): Chart {
  if (isSame(chart.design, NO_DESIGN) || isSame(chart.design, suggest(chart.columns)))
    return {
      ...chart,
      ...testWith(chart, columns),
      columns,
      design: suggest(columns),
    };
  const has = (id: string | null) =>
    id !== null && columns.some((column) => column.id === id) ? id : null;
  const { design } = chart;
  const next: Chart = {
    ...chart,
    ...testWith(chart, columns),
    columns,
    design: {
      ...design,
      x: has(design.x),
      y: has(design.y),
      color: has(design.color),
      errorColumn: has(design.errorColumn),
      ...(design.error === "column" && !has(design.errorColumn)
        ? { error: "none" as const }
        : {}),
    },
  };
  return needsOf(next).length && !needsOf(chart).length
    ? { ...next, design: suggest(columns) }
    : next;
}

/**
 * The same chart of another table, such as a newer version of it. Columns with the same name take
 * the old one's place, so the chart stays as it was made.
 */
export function withData(chart: Chart, columns: Column[], source?: Source): Chart {
  const free = [...chart.columns];
  const matched = columns.map((column): Column => {
    const at = free.findIndex(
      ({ name }) => name.trim() !== "" && name.trim() === column.name.trim(),
    );
    if (at < 0) return column;
    const [old] = free.splice(at, 1);
    return { ...column, id: old.id };
  });
  const { source: _, tried, ...rest } = chart;
  // Another table: what was tested in the old one says nothing about it.
  const known = matched.some(({ id }) => chart.columns.some((old) => old.id === id));
  return {
    ...withTable(rest, matched),
    ...(tried && known ? { tried } : {}),
    ...(source ? { source } : {}),
  };
}
