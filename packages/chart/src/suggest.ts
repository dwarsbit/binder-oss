// The first chart for a table, by fixed rules: the same table always gets the same one.

import { isMissing, isYears, valuesOf } from "./cells.js";
import { NO_DESIGN, type Column, type Design, type Kind } from "./model.js";

/** Numbers that only count the rows, or name them. */
export function isId(column: Column, first: Column | undefined): boolean {
  if (
    /^(?:#|nr|no|id|index|row|rij|zeile|participant|subject)\.?(?:[ _-]?(?:id|nr|no))?$/i.test(
      column.name.trim(),
    )
  )
    return true;
  const values = valuesOf(column);
  return (
    column === first &&
    values.length > 3 &&
    values.every((one, row) => one === (values[0] ? 1 : 0) + row)
  );
}

export const different = (column: Column): number =>
  new Set(column.cells.filter((cell) => !isMissing(cell)).map((cell) => cell.trim()))
    .size;

/** More points than this per group hide what they show. */
const MOST_POINTS = 200;

/** What a chart of this kind starts with, for a table with these columns. */
export function designFor(
  kind: Kind,
  columns: Column[],
  old: Design = NO_DESIGN,
): Design {
  const has = (id: string | null, good: (column: Column) => boolean) => {
    const column = columns.find((one) => one.id === id);
    return column && good(column) ? column.id : null;
  };
  const isNumber = ({ type }: Column) => type === "number";
  const isPlace = ({ type }: Column) => type !== "text";
  const measures = columns.filter(
    (one) => isNumber(one) && !isYears(one) && !isId(one, columns[0]),
  );
  const names = columns.filter(({ type }) => type === "text");
  const few = names.filter((one) => {
    const count = different(one);
    return count > 1 && count <= 24;
  });
  const times = columns.filter((one) => one.type === "date" || isYears(one));
  const group = few[0]?.id ?? times[0]?.id ?? names[0]?.id ?? null;
  const measure = measures.at(-1)?.id ?? null;
  const base = { ...old, kind, from: null, to: null };
  const anything = () => true;
  switch (kind) {
    case "bars":
    case "box": {
      // From a histogram, the number goes up.
      const y =
        has(old.y, isNumber) ??
        (old.kind === "histogram" ? has(old.x, isNumber) : null) ??
        measure;
      const x =
        old.x !== y
          ? (has(
              old.x,
              old.kind === "scatter" ? ({ type }) => type === "text" : anything,
            ) ?? group)
          : group;
      const next = { ...base, x, y, color: has(old.color, anything) };
      const rows = largestGroup(columns, [next.x, next.color], y);
      return {
        ...next,
        points: rows > 1 && rows <= MOST_POINTS && (kind === "box" || old.points),
        error:
          kind === "bars" && rows > 1 && next.error === "none"
            ? "ci"
            : rows > 1
              ? next.error
              : "none",
        sideways:
          old.kind === "bars" || old.kind === "box" ? old.sideways : isLong(columns, x),
      };
    }
    case "histogram": {
      const x = has(old.y, isNumber) ?? has(old.x, isNumber) ?? measure;
      return {
        ...base,
        x,
        y: null,
        color: has(old.color, ({ type }) => type === "text"),
      };
    }
    case "scatter": {
      const y = has(old.y, isNumber) ?? measure;
      const x =
        has(old.x, (one) => isPlace(one) && one.id !== y) ??
        measures.filter(({ id }) => id !== y).at(-1)?.id ??
        columns.find((one) => isPlace(one) && one.id !== y)?.id ??
        null;
      const color =
        has(old.color, anything) ??
        (few.length && different(few[0]) <= 6 ? few[0].id : null);
      return { ...base, x, y, color, trend: old.trend === "none" ? "one" : old.trend };
    }
    case "line": {
      const y = has(old.y, isNumber) ?? measure;
      const x = times[0]?.id ?? has(old.x, (one) => one.id !== y) ?? group;
      const color = has(old.color, (one) => one.id !== x) ?? null;
      const rows = largestGroup(columns, [x, color], y);
      return {
        ...base,
        x,
        y,
        color,
        error:
          rows > 1 && base.error === "none" ? "ci" : rows > 1 ? base.error : "none",
      };
    }
  }
}

/** The most rows that end up in one group. */
function largestGroup(
  columns: Column[],
  by: Array<string | null>,
  y: string | null,
): number {
  const own = by.flatMap((id) => columns.find((one) => one.id === id) ?? []);
  const measure = columns.find(({ id }) => id === y);
  if (!measure) return 0;
  const counts = new Map<string, number>();
  valuesOf(measure).forEach((value, row) => {
    if (value === null) return;
    const key = own.map(({ cells }) => cells[row]?.trim() ?? "").join("\u0000");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return Math.max(0, ...counts.values());
}

/** Whether a number goes up by the same steps in every group, once per step. */
function isSteps(column: Column, group: Column): boolean {
  const last = new Map<string, number>();
  const values = valuesOf(column);
  const rising = values.every((value, row) => {
    const name = group.cells[row]?.trim() ?? "";
    if (value === null || !name) return true;
    const before = last.get(name);
    last.set(name, value);
    return before === undefined || value > before;
  });
  const steps = different(column);
  const filled = values.filter((value) => value !== null).length;
  return rising && last.size > 1 && steps > 2 && steps <= (filled / last.size) * 1.5;
}

/** Names that don't fit beside each other under a chart. */
function isLong(columns: Column[], id: string | null): boolean {
  const column = columns.find((one) => one.id === id);
  if (column?.type !== "text") return false;
  const names = [...new Set(column.cells.filter((cell) => !isMissing(cell)))];
  const longest = Math.max(0, ...names.map(({ length }) => length));
  return names.length * Math.min(longest, 24) > 60 && longest > 9;
}

/** The first chart for a table. */
export function suggest(columns: Column[]): Design {
  const filled = columns.filter(({ cells }) => cells.some((cell) => !isMissing(cell)));
  const measures = filled.filter(
    (one) => one.type === "number" && !isYears(one) && !isId(one, columns[0]),
  );
  const names = filled.filter(({ type }) => type === "text");
  const groups = names.filter((one) => {
    const count = different(one);
    return count > 1 && count <= 24;
  });
  const times = filled.filter((one) => one.type === "date" || isYears(one));
  if (!measures.length) {
    // Only names: how often each comes up, in the colors of a second one.
    const [first, second] = groups.length ? groups : [...times, ...names];
    return {
      ...NO_DESIGN,
      x: first?.id ?? null,
      color: second && different(second) <= 6 ? second.id : null,
      bars: second ? "stacked" : "beside",
      sideways: isLong(columns, first?.id ?? null),
    };
  }
  const y = measures.at(-1)!.id;
  if (groups.length) {
    const [first, second] = groups;
    const color = second && different(second) <= 6 ? second.id : null;
    // A line for a number that goes on over time.
    if (
      times.length &&
      largestGroup(filled, [times[0].id, first.id], y) === 1 &&
      different(times[0]) > 2
    )
      return designFor("line", filled, {
        ...NO_DESIGN,
        x: times[0].id,
        y,
        color: different(first) <= 6 ? first.id : null,
      });
    // So is a number that each group goes up by: the days 1, 2, 3 of plot A, then of plot B.
    const steps = measures.find((one) => one.id !== y && isSteps(one, first));
    if (steps && different(first) <= 6)
      return designFor("line", filled, {
        ...NO_DESIGN,
        x: steps.id,
        y,
        color: first.id,
      });
    if (
      largestGroup(filled, [first.id], y) <= 1 ||
      largestGroup(filled, [first.id, color], y) <= 1
    ) {
      const one = largestGroup(filled, [first.id], y) <= 1;
      return designFor("bars", filled, {
        ...NO_DESIGN,
        x: first.id,
        y,
        color: one ? null : color,
        sideways: isLong(filled, first.id),
        kind: "bars",
      });
    }
    return designFor("box", filled, {
      ...NO_DESIGN,
      kind: "box",
      x: first.id,
      y,
      color: different(first) <= 6 ? first.id : null,
      sideways: isLong(filled, first.id),
    });
  }
  if (times.length && different(times[0]) > 2)
    return designFor("line", filled, { ...NO_DESIGN, x: times[0].id, y });
  if (measures.length > 1)
    return designFor("scatter", filled, { ...NO_DESIGN, x: measures.at(-2)!.id, y });
  // One name for each row: a bar for each of them.
  if (
    names.length &&
    different(names[0]) <= 40 &&
    largestGroup(filled, [names[0].id], y) <= 1
  )
    return designFor("bars", filled, {
      ...NO_DESIGN,
      x: names[0].id,
      y,
      sideways: isLong(filled, names[0].id),
      kind: "bars",
    });
  return designFor("histogram", filled, { ...NO_DESIGN, y });
}
