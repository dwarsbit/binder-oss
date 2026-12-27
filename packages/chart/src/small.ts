// A chart as a question about one holds it: a table that isn't large, and what is drawn of it with
// the columns by their place. Primer keeps these in quizzes, and an AI app gives them.

import { isoOf, valuesOf } from "./cells.js";
import {
  columnOf,
  NO_DESIGN,
  NO_LABELS,
  NO_STYLE,
  rowCount,
  type Chart,
  type Column,
  type Design,
} from "./model.js";
import type { Part, Plan } from "./plan.js";

export interface SmallColumn {
  name: string;
  type: "number" | "text" | "date";
  cells: string[];
}

/** What a chart shows, with its columns by their place in the table. */
export interface SmallLook extends Pick<
  Design,
  "kind" | "bars" | "middle" | "trend" | "points" | "sideways"
> {
  x: number | null;
  y: number | null;
  color: number | null;
  error: Exclude<Design["error"], "column">;
}

/** The groups in a chart of bars, boxes or a line, as they are pointed at. */
export const partsIn = (plan: Plan): Part[] =>
  plan.items.flatMap((item) =>
    item.is === "bar" || item.is === "box"
      ? [item.part]
      : item.is === "line"
        ? item.points.flatMap(({ part }) => part ?? [])
        : [],
  );

/** What a group is called: "Adelie", or "Adelie, Male" with colors. */
export const partName = ({ group, series }: Part): string =>
  [group, series].filter((one) => one?.trim()).join(", ");

const idOf = (at: number) => `c${at}`;

export function chartOfSmall(
  columns: readonly SmallColumn[],
  { x, y, color, ...look }: SmallLook,
): Chart {
  const id = (at: number | null) => (at === null || !columns[at] ? null : idOf(at));
  return {
    id: "small",
    name: "",
    columns: columns.map((column, at) => ({ id: idOf(at), ...column })),
    design: { ...NO_DESIGN, ...look, x: id(x), y: id(y), color: id(color) },
    style: NO_STYLE,
    labels: NO_LABELS,
  };
}

/** Cells that say the same without a note on how they are written: 1,5 as 1.5. */
function plainCells(column: Column, rows: number): string[] {
  const values = column.written ? valuesOf(column) : null;
  return Array.from({ length: rows }, (_, row) => {
    const value = values?.[row] ?? null;
    if (value === null) return (column.cells[row] ?? "").trim();
    return column.type === "date" ? isoOf(value) : String(value);
  });
}

/** The other way round. */
export function smallOf(chart: Chart): { columns: SmallColumn[]; look: SmallLook } {
  const { design } = chart;
  const at = (id: string | null) => {
    const column = columnOf(chart, id);
    return column ? chart.columns.indexOf(column) : null;
  };
  return {
    columns: chart.columns.map((column) => ({
      name: column.name.trim(),
      type: column.type,
      cells: plainCells(column, rowCount(chart)),
    })),
    look: {
      kind: design.kind,
      x: at(design.x),
      y: at(design.y),
      color: at(design.color),
      bars: design.bars,
      middle: design.middle,
      error: design.error === "column" ? "none" : design.error,
      trend: design.trend,
      points: design.points,
      sideways: design.sideways,
    },
  };
}
