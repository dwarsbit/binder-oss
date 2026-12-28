// A test as a question about one holds it: which question it answers, and the columns by their
// place. Primer asks a student to set one up, and an AI app gives them.

import { chartOfSmall, type SmallColumn } from "../small.js";
import type { Chart } from "../model.js";
import { NO_CHOICE, type Ask, type Refusal, type TestChoice } from "./question.js";
import { testOf, type Result } from "./result.js";

/**
 * - groups: whether a number differs between groups
 * - moments: whether two columns of the same people or things differ
 * - numbers: whether two numbers go together
 * - categories: whether two columns with names go together
 */
export const SORTS = ["groups", "moments", "numbers", "categories"] as const;
export type Sort = (typeof SORTS)[number];

export interface SmallTest {
  sort: Sort;
  /** The number to compare, the first moment, or one of two. */
  first: number | null;
  /** The groups, the second moment, or the other one. */
  second: number | null;
  /** Whether the same people or things were measured each time. */
  same: boolean;
  ranks: boolean;
}

const ASK_OF: Record<Sort, Ask> = {
  groups: "differ",
  moments: "moments",
  numbers: "together",
  categories: "related",
};

/** Which columns fit in the places of a test. */
export function fitsIn(
  columns: readonly SmallColumn[],
  sort: Sort,
  place: "first" | "second",
): number[] {
  const number = sort === "numbers" || sort === "moments" || sort === "groups";
  return columns.flatMap(({ type }, at) => {
    const fits =
      sort === "groups" && place === "second"
        ? true
        : number
          ? type === "number"
          : type !== "date";
    return fits ? [at] : [];
  });
}

const EMPTY = { bars: "beside", middle: "mean", error: "none", trend: "none" } as const;

/** The chart that asks what a test answers, and what is chosen for it. Null: nothing can be asked. */
export function chartOfTest(
  columns: readonly SmallColumn[],
  { sort, first, second, same, ranks }: SmallTest,
): { chart: Chart; choice: TestChoice } | null {
  if (first === null || second === null || first === second) return null;
  const [one, other] = [columns[first], columns[second]];
  if (!one || !other) return null;
  if (
    !fitsIn(columns, sort, "first").includes(first) ||
    !fitsIn(columns, sort, "second").includes(second)
  )
    return null;
  // Numbers of different people side by side aren't moments, and have no groups to compare.
  if (sort === "moments" && !same) return null;
  // The first moment comes first, wherever it is in the table.
  const own = [
    ...columns.filter((_, at) => at !== first && at !== second),
    ...[one, other],
  ];
  const [a, b] = [own.length - 2, own.length - 1];
  const chart = chartOfSmall(own, {
    ...EMPTY,
    points: false,
    sideways: false,
    ...(sort === "groups"
      ? { kind: "box", x: b, y: a, color: null }
      : sort === "categories"
        ? { kind: "bars", x: a, y: null, color: b }
        : { kind: "scatter", x: a, y: b, color: null }),
  });
  return {
    chart,
    choice: {
      ...NO_CHOICE,
      ask: ASK_OF[sort],
      same: sort === "groups" ? same : null,
      ranks,
    },
  };
}

/** The answer of a test to a table. Null when the columns don't fit what it asks. */
export function testOfSmall(
  columns: readonly SmallColumn[],
  test: SmallTest,
): { chart: Chart; result: Result | Refusal } | null {
  const made = chartOfTest(columns, test);
  if (!made) return null;
  const result = testOf(made.chart, made.choice);
  // A chart that can't ask this asks something else by itself.
  if (result.is !== "refusal" && result.data.ask !== ASK_OF[test.sort]) return null;
  return { chart: made.chart, result };
}
