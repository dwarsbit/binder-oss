import {
  chartIn,
  columnsOf,
  markOf,
  newId,
  NO_DESIGN,
  NO_LABELS,
  NO_STYLE,
  readChart,
  readTable,
  rowsIn,
  suggest,
  withData,
  type Chart,
  type Column,
  type ReadTable,
  type Source,
} from "@scholarkit/chart";
import { currentLanguage, t, tn } from "@scholarkit/i18n";

export const FILE_END = ".chart";
/** What a file field asks for: tables, and what Chart made itself. */
export const TABLES = ".csv,.tsv,.txt,.xlsx";
export const FILES = `${TABLES},${FILE_END},.json,.svg,.pdf`;

const MOST_BYTES = 30_000_000;

/** Languages that write 1,5 for one and a half get their charts that way too. */
const numbersHere = (): Chart["style"]["numbers"] => {
  const language = currentLanguage();
  return /^(?:nl|de|es)\b/.test(language)
    ? "1.234,5"
    : /^fr\b/.test(language)
      ? "1 234,5"
      : "1,234.5";
};

/** A new chart of a table, with the kind that fits it. */
export const newChart = (name: string, columns: Column[], source?: Source): Chart => ({
  id: newId(),
  name,
  columns,
  design: columns.length ? suggest(columns) : NO_DESIGN,
  style: { ...NO_STYLE, numbers: numbersHere() },
  labels: NO_LABELS,
  ...(source ? { source } : {}),
});

/** Says what of a table had no room, or null when all of it is there. */
export function cutWords(cut: ReadTable["cut"]): string | null {
  if (!cut) return null;
  return [
    cut.rows
      ? tn(
          cut.rows,
          "The table is longer than Chart can take, so its last row is left out.",
          "The table is longer than Chart can take, so its last {count} rows are left out.",
        )
      : null,
    cut.columns
      ? tn(
          cut.columns,
          "The table is wider than Chart can take, so its last column is left out.",
          "The table is wider than Chart can take, so its last {count} columns are left out.",
        )
      : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** One sheet of a workbook, or the only table in a file. */
export interface FileTable {
  name: string;
  rows: string[][];
  comma: boolean;
}

export type ReadFile =
  | { is: "chart"; chart: Chart }
  | { is: "tables"; name: string; tables: FileTable[] }
  | { is: "problem"; text: string };

const plainName = (file: string) => file.replace(/\.[^.]+$/, "");

/** What is in a file: a chart that we made, or tables. */
export async function readFile(file: File): Promise<ReadFile> {
  const problem = (text: string): ReadFile => ({ is: "problem", text });
  if (file.size > MOST_BYTES)
    return problem(
      t("“{name}” is too large for Chart. Try a file with fewer rows.", {
        name: file.name,
      }),
    );
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = plainName(file.name);
  if (/\.xls[xm]$/i.test(file.name)) {
    const tables = await sheetsIn(file).catch(() => null);
    if (!tables)
      return problem(
        t(
          "“{name}” can’t be read. Save it as an .xlsx or .csv file in Excel and try again.",
          { name: file.name },
        ),
      );
    return tables.length ? { is: "tables", name, tables } : empty(file.name);
  }
  if (/\.xls$/i.test(file.name))
    return problem(
      t("“{name}” is an old kind of Excel file. Save it as .xlsx or .csv first.", {
        name: file.name,
      }),
    );
  if (/\.(?:svg|pdf|tex|json|chart)$/i.test(file.name)) {
    const chart = fromJson(bytes) ?? chartIn(bytes);
    return chart
      ? { is: "chart", chart }
      : problem(
          t(
            "“{name}” has no chart in it that can be changed. Pick a file with a table, or a picture you exported here with its data.",
            { name: file.name },
          ),
        );
  }
  const { rows, between } = rowsIn(decoded(bytes));
  return rows.some((row) => row.some((cell) => cell.trim()))
    ? {
        is: "tables",
        name,
        tables: [{ name, rows, comma: between === ";" }],
      }
    : empty(file.name);
}

const empty = (name: string): ReadFile => ({
  is: "problem",
  text: t("“{name}” has no table in it.", { name }),
});

function fromJson(bytes: Uint8Array): Chart | null {
  // “{”
  if (bytes[0] !== 0x7b) return null;
  try {
    return readChart(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

/** Older versions of Excel save CSV files in the letters of Windows, and Unicode text in UTF-16. */
function decoded(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** A cell of a workbook as someone would type it. */
function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  // 0.1 + 0.2 stands in a file as 0.30000000000000004.
  if (typeof value === "number") return String(Number(value.toPrecision(15)));
  return String(value);
}

async function sheetsIn(file: File): Promise<FileTable[]> {
  // Only loads for a workbook.
  const { default: readXlsx } = await import("read-excel-file/browser");
  const sheets = await readXlsx(file);
  return sheets
    .map(({ sheet, data }) => ({
      name: sheet,
      rows: data.map((row) => row.map(cellText)),
      comma: false,
    }))
    .filter(({ rows }) => rows.some((row) => row.some(Boolean)));
}

/** The columns of a table in a file, and where they came from. */
export function columnsIn(
  table: FileTable,
  file: string,
): (ReadTable & { source: Source }) | null {
  const read = columnsOf(table.rows, { comma: table.comma });
  return (
    read && { ...read, source: { kind: "file", name: file, mark: markOf(table.rows) } }
  );
}

/** The sheets of the workbook that a chart came from, while the page is open. */
const workbooks = new Map<string, { file: string; tables: FileTable[] }>();
export const workbookOf = (chart: Chart) => workbooks.get(chart.id);

/** A chart from what a file holds: a new one, or `old` with the new table. */
export function chartOf(
  read: Exclude<ReadFile, { is: "problem" }>,
  old?: Chart,
): { chart: Chart; note: string | null } | null {
  if (read.is === "chart") return { chart: read.chart, note: null };
  const { name, tables } = read;
  const own = columnsIn(tables[0], name);
  if (!own) return null;
  const chart = old
    ? withData(old, own.columns, own.source)
    : newChart(name, own.columns, own.source);
  if (tables.length > 1) workbooks.set(chart.id, { file: name, tables });
  else workbooks.delete(chart.id);
  return { chart, note: cutWords(own.cut) };
}

/** What someone pasted, as a new table; null when there is nothing in it. */
export const pasted = (text: string): ReadTable | null => readTable(text);
