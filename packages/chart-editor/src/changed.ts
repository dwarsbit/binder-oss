import {
  chartIn,
  columnOf,
  columnsOf,
  withData,
  type Chart,
  type Column,
} from "@scholarkit/chart";
import {
  chartFiles,
  sentenceBefore,
  sourceOf,
  type ChartFiles,
  type Sentence,
  type TableHere,
} from "./files";

/** The columns that a chart shows, by name. */
const shownNames = ({ columns, design }: Chart): string[] =>
  [
    design.x,
    design.y,
    design.color,
    design.error === "column" ? design.errorColumn : null,
  ].flatMap((id) => columnOf({ columns }, id)?.name ?? []);

/**
 * The table that a chart was made from, when it changed since; null when it is as it was, when it
 * is gone, and when more than one could be it.
 */
export function newerTable(
  chart: Chart,
  tables: readonly TableHere[],
): { table: TableHere; columns: Column[] } | null {
  const { source } = chart;
  if (!source || source.kind === "file") return null;
  const same = tables.filter(({ kind }) => kind === source.kind);
  if (same.some((table) => sourceOf(table).mark === source.mark)) return null;
  const names = shownNames(chart);
  const could = same.flatMap((table) => {
    // A database keeps its name. A table in a text may have none.
    if (source.kind !== "table" && table.name !== source.name) return [];
    const columns = columnsOf(table.rows, { header: table.header })?.columns;
    return columns && names.every((name) => columns.some((own) => own.name === name))
      ? [{ table, columns }]
      : [];
  });
  const named = could.filter(({ table }) => source.name && table.name === source.name);
  const found = named.length ? named : could;
  return found.length === 1 ? found[0] : null;
}

/** A chart's file against the tables around it: how to follow the change, or to leave it. */
export function changesIn(
  file: string | Uint8Array,
  tables: readonly TableHere[],
): {
  updated: () => ChartFiles;
  kept: () => ChartFiles;
  /** What the document says of its test. */
  before: Sentence | null;
} | null {
  const chart = chartIn(file);
  const newer = chart && newerTable(chart, tables);
  if (!newer) return null;
  const source = sourceOf(newer.table);
  return {
    updated: () => chartFiles(withData(chart, newer.columns, source)),
    // The same chart, which knows this version of the table too.
    kept: () => chartFiles({ ...chart, source }),
    before: sentenceBefore(chart),
  };
}
