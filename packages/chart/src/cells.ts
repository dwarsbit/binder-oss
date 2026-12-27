// What stands in a cell: a number, a date, a name, or nothing.

import type { Column, NumberStyle } from "./model.js";

/** What programs and people write where there is no value. */
const NOTHING = new Set([
  "",
  "na",
  "n/a",
  "#n/a",
  "nan",
  "null",
  "-",
  "–",
  "—",
  ".",
  "?",
  "#div/0!",
  "#value!",
]);
export const isMissing = (cell: string | undefined): boolean =>
  cell === undefined || NOTHING.has(cell.trim().toLowerCase());

const POINT = /^[+-]?(?:[1-9]\d{0,2}(?:,\d{3})+|\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i;
const COMMA = /^[+-]?(?:[1-9]\d{0,2}(?:[. ]\d{3})+|\d*)(?:,\d+)?(?:e[+-]?\d+)?$/i;

/** A number as someone wrote it, also as 1,234.5, 12% or −3; null when it is none. */
export function numberIn(cell: string, comma = false): number | null {
  const text = cell
    .trim()
    .replace(/[\u2212–]/, "-")
    .replace(/[\u00a0\u2009\u202f]/g, " ")
    .replace(/\s*%$/, "");
  if (!/\d/.test(text) || !(comma ? COMMA : POINT).test(text)) return null;
  const plain = comma
    ? text.replace(/[. ]/g, "").replace(",", ".")
    : text.replaceAll(",", "");
  const value = Number(plain);
  return Number.isFinite(value) ? value : null;
}

const DAY = 86_400_000;
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

/** A date as days since 1970; null when it is none. */
export function dateIn(cell: string, monthFirst = false): number | null {
  const text = cell.trim().replace(/[T ]\d{1,2}:\d{2}.*$/, "");
  let found = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(text);
  if (found) return dayOf(Number(found[1]), Number(found[2]), Number(found[3] ?? 1));
  found = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
  if (found) {
    const [first, second, year] = found.slice(1).map(Number);
    return monthFirst ? dayOf(year, first, second) : dayOf(year, second, first);
  }
  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  found = /^(\d{1,2})\.? ([a-z]{3,9})\.? (\d{4})$/i.exec(text);
  if (found) return dayOf(Number(found[3]), month(found[2]), Number(found[1]));
  found = /^([a-z]{3,9})\.?(?: (\d{1,2}),?)? (\d{4})$/i.exec(text);
  if (found) return dayOf(Number(found[3]), month(found[1]), Number(found[2] ?? 1));
  return null;
}

function dayOf(year: number, month: number, day: number): number | null {
  const at = new Date(Date.UTC(year, month - 1, day));
  return at.getUTCMonth() === month - 1 && at.getUTCDate() === day && year > 999
    ? at.getTime() / DAY
    : null;
}
export const dateOf = (days: number): Date => new Date(days * DAY);
export const isoOf = (days: number): string => dateOf(days).toISOString().slice(0, 10);

/** One stray word in a column of numbers doesn't make it a column of words. */
const MOST = 0.9;

/** What a column holds, from what is in it. `comma` says that the table writes 1,5. */
export function typeOf(
  cells: string[],
  comma = false,
): Pick<Column, "type" | "written"> {
  const own = cells.filter((cell) => !isMissing(cell));
  if (!own.length) return { type: "text" };
  const part = (reads: (cell: string) => unknown) =>
    own.reduce((sum, cell) => sum + (reads(cell) === null ? 0 : 1), 0) / own.length;
  const enough = own.length >= 10 ? MOST : 1;
  const [point, commas] = [false, true].map((as) => part((cell) => numberIn(cell, as)));
  if (Math.max(point, commas) >= enough)
    return commas > point || (comma && commas === point)
      ? { type: "number", written: "comma" }
      : { type: "number" };
  const [days, months] = [false, true].map((as) => part((cell) => dateIn(cell, as)));
  if (Math.max(days, months) >= enough)
    return months > days ? { type: "date", written: "month-first" } : { type: "date" };
  return { type: "text" };
}

const read = new WeakMap<Column, Array<number | null>>();

/** The numbers or dates of a column; null for a cell without one. */
export function valuesOf(column: Column): Array<number | null> {
  let values = read.get(column);
  if (!values) {
    const { type, written, cells } = column;
    values = cells.map((cell) =>
      isMissing(cell) || type === "text"
        ? null
        : type === "date"
          ? dateIn(cell, written === "month-first")
          : numberIn(cell, written === "comma"),
    );
    read.set(column, values);
  }
  return values;
}

/** Whether something stands in a cell that its column can't read. */
export const isStray = (column: Column, row: number): boolean =>
  column.type !== "text" &&
  !isMissing(column.cells[row]) &&
  valuesOf(column)[row] === null;

const YEAR = /(?:^|[^a-z])(?:years?|yr|jaar|jaren|jahr|ann[ée]e|an|año)(?:$|[^a-z])/i;
/** A column with years: 2007 isn't 2,007. */
export function isYears(column: Column): boolean {
  if (column.type !== "number" || !YEAR.test(column.name)) return false;
  return valuesOf(column).every(
    (one) => one === null || (Number.isInteger(one) && one > 999 && one < 3000),
  );
}

/** What stands between the thousands, and before the parts of one. */
const SIGNS: Record<NumberStyle | "plain", [string, string]> = {
  "1,234.5": [",", "."],
  "1.234,5": [".", ","],
  "1 234,5": ["\u202f", ","],
  "1234.5": ["", "."],
  plain: ["", "."],
};

/** A number as a chart writes it, with so many digits after the point at most. */
export function written(
  value: number,
  style: NumberStyle | "plain",
  digits: number,
): string {
  if (value !== 0 && (Math.abs(value) >= 1e9 || Math.abs(value) < 1e-5)) {
    const [base, power] = value.toExponential(2).split("e");
    return `${Number(base)}e${Number(power)}`.replaceAll("-", "−");
  }
  const [whole, rest = ""] = Math.abs(value).toFixed(Math.min(10, digits)).split(".");
  const [group, point] = SIGNS[style];
  const text = whole.replace(/\B(?=(\d{3})+$)/g, group) + (rest ? point + rest : "");
  return value < 0 && /[1-9]/.test(text) ? `−${text}` : text;
}

/** How many digits after the point say something about values that lie this far apart. */
export const digitsFor = (spread: number, more = 1): number =>
  spread > 0
    ? Math.min(6, Math.max(0, more - Math.floor(Math.log10(spread) + 1e-9)))
    : 2;
