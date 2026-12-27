// Tables as text: what someone pastes, a CSV file, and back.

import { isMissing, numberIn, typeOf } from "./cells.js";
import { LIMITS, newId, rowCount, type Column } from "./model.js";

/** Splits text into rows and cells. Handles quotes, and finds out what stands between the cells. */
export function rowsIn(text: string): { rows: string[][]; between: string } {
  const clean = text.replace(/^\ufeff/, "");
  const between = betweenIn(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = "";
  };
  for (let at = 0; at < clean.length; at++) {
    const char = clean[at];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (clean[at + 1] === '"') {
        cell += '"';
        at++;
      } else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === between) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && clean[at + 1] === "\n") at++;
      endRow();
    } else cell += char;
  }
  if (cell || row.length) endRow();
  return { rows, between };
}

/** A tab, a semicolon, a comma or a bar: the one that cuts the first rows into equal numbers of cells. */
function betweenIn(text: string): string {
  const lines = text
    .slice(0, 20_000)
    .replace(/"[^"]*"/g, "")
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim())
    .slice(0, 20);
  let best = ",";
  let most = 0;
  for (const sign of ["\t", ";", ",", "|"]) {
    const counts = lines.map((line) => line.split(sign).length - 1);
    const least = Math.min(...counts);
    // Commas in 1,5 also cut each line, so an equal count of a tab or semicolon comes first.
    const score =
      least > 0 ? least + (counts.every((one) => one === least) ? 1000 : 0) : 0;
    if (score > most) [best, most] = [sign, score];
  }
  return best;
}

export interface ReadTable {
  columns: Column[];
  /** Rows or columns that Chart has no room for. */
  cut: { rows: number; columns: number } | null;
}

/** Columns from rows of text. The first row holds the names, unless it reads like data. */
export function columnsOf(
  all: string[][],
  { comma = false, header }: { comma?: boolean; header?: boolean } = {},
): ReadTable | null {
  const filled = all
    .map((row) => row.map((cell) => cell.trim().slice(0, LIMITS.letters)))
    .filter((row) => row.some(Boolean));
  if (!filled.length) return null;
  // Columns with nothing in them, such as those at the end of a spreadsheet, go.
  const wide = filled.reduce((most, row) => Math.max(most, row.length), 0);
  const used = Array.from({ length: wide }, (_, at) => at).filter((at) =>
    filled.some((row) => row[at]),
  );
  const kept = used.slice(0, LIMITS.columns);
  const named = header ?? hasNames(filled, kept, comma);
  const body = named ? filled.slice(1) : filled;
  const most = Math.min(LIMITS.rows, Math.floor(LIMITS.cells / kept.length));
  const rows = body.slice(0, most);
  const taken = new Set<string>();
  const columns = kept.map((at): Column => {
    const cells = rows.map((row) => row[at] ?? "");
    const name = named ? free(filled[0][at] ?? "", taken) : "";
    if (name) taken.add(name);
    return { id: newId(), name, ...typeOf(cells, comma), cells };
  });
  const cut = { rows: body.length - rows.length, columns: used.length - kept.length };
  return { columns, cut: cut.rows || cut.columns ? cut : null };
}

function free(name: string, taken: Set<string>): string {
  if (!name || !taken.has(name)) return name;
  let n = 2;
  while (taken.has(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

function hasNames(rows: string[][], used: number[], comma: boolean): boolean {
  const [first, ...rest] = rows;
  if (!rest.length) return false;
  const own = used.filter((at) => first[at]);
  const isNumber = (cell: string) =>
    numberIn(cell) !== null || (comma && numberIn(cell, true) !== null);
  const numbers = own.filter((at) => isNumber(first[at]));
  if (!numbers.length) return true;
  // Years as names: Country, 2007, 2008.
  return (
    numbers.length < used.length &&
    numbers.every((at) => /^(?:1[89]|20)\d\d$/.test(first[at]))
  );
}

/** What someone pasted or a CSV file, as columns; null when there is nothing in it. */
export function readTable(text: string, header?: boolean): ReadTable | null {
  const { rows, between } = rowsIn(text);
  return columnsOf(rows, { comma: between === ";", header });
}

const quoted = (cell: string, between: string) =>
  cell.includes(between) || /["\n\r]/.test(cell) || cell !== cell.trim()
    ? `"${cell.replaceAll('"', '""')}"`
    : cell;

/** Rows as text, with commas for a file or tabs for a spreadsheet. */
export const textOf = (rows: string[][], between: "," | "\t" = ","): string =>
  rows.map((row) => row.map((cell) => quoted(cell, between)).join(between)).join("\n");

/** A cell that a spreadsheet would run as a formula. */
const FORMULA = /^[=+@\t\r]|^-(?![\d.,])/;

/** The whole table as a CSV file. */
export function toCsv(columns: Column[]): string {
  const rows = Array.from({ length: rowCount({ columns }) }, (_, at) =>
    columns.map(({ cells }) => cells[at] ?? ""),
  );
  const filled = rows.filter((row) => row.some(Boolean));
  const safe = (cell: string) =>
    FORMULA.test(cell) && numberIn(cell) === null ? `'${cell}` : cell;
  return `${textOf([columns.map(({ name }) => name), ...filled].map((row) => row.map(safe)))}\n`;
}

/** A table with a group in each column, such as Country, 2007, 2008: which columns those are. */
export function groupsAcross(columns: Column[]): Column[] | null {
  const numbers = columns.filter(({ type }) => type === "number");
  const names = columns.filter(({ type }) => type !== "number");
  if (numbers.length < 2 || names.length !== 1) return null;
  const filled = names[0].cells.filter((cell) => !isMissing(cell));
  if (new Set(filled).size < filled.length || filled.length > 200) return null;
  return numbers;
}

/** The same table with those columns under each other: one with their names and one with the values. */
export function gathered(
  columns: Column[],
  across: Column[],
  names: { group: string; value: string },
): Column[] {
  const rest = columns.filter((column) => !across.includes(column));
  const rows = rowCount({ columns });
  const times = (column: Column): Column => ({
    ...column,
    cells: across.flatMap(() =>
      Array.from({ length: rows }, (_, at) => column.cells[at] ?? ""),
    ),
  });
  const group = across.flatMap(({ name }) => Array.from({ length: rows }, () => name));
  const values = across.flatMap(({ cells }) =>
    Array.from({ length: rows }, (_, at) => cells[at] ?? ""),
  );
  const { written } = across[0];
  return [
    ...rest.map(times),
    { id: newId(), name: names.group, ...typeOf(group), cells: group },
    {
      id: newId(),
      name: names.value,
      type: "number",
      ...(written ? { written } : {}),
      cells: values,
    },
  ];
}

/** A short mark of a table's text, to see later whether it is still the same. */
export function markOf(rows: string[][]): string {
  // FNV-1a: only a change has to show, nobody has to be kept from faking one.
  let hash = 0x811c9dc5;
  const text = JSON.stringify(rows.map((row) => row.map((cell) => cell.trim())));
  for (let at = 0; at < text.length; at++)
    hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193);
  return `${text.length}-${(hash >>> 0).toString(36)}`;
}
