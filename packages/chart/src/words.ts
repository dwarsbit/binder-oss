import type { Kind } from "./model.js";

/** What a chart says of itself. An app gives these in the reader's language. */
export interface Words {
  /** For the names of months. */
  language: string;
  /** Up the side of a chart that counts rows. */
  count: string;
  /** Up the side of one that shows parts of 100%. */
  share: string;
  /** “Mass (g), mean”, or only “mean” without a name. */
  mean: (what: string) => string;
  median: (what: string) => string;
  total: (what: string) => string;
  /** A column that has no name yet. */
  column: (n: number) => string;
  kinds: Record<Kind, string>;
  /** “Box plot of Mass by Species”. */
  about: (kind: string, what: string, by: string | null) => string;
  /** “Adelie: median 3,700, n = 151” */
  group: (name: string, middle: string, value: string, n: number) => string;
  /** “Number of rows: 344” */
  rows: (n: number) => string;
}

export const ENGLISH: Words = {
  language: "en",
  count: "Count",
  share: "Share of the total",
  mean: (what) => (what ? `${what}, mean` : "mean"),
  median: (what) => (what ? `${what}, median` : "median"),
  total: (what) => (what ? `${what}, total` : "total"),
  column: (n) => `Column ${n}`,
  kinds: {
    bars: "Bar chart",
    box: "Box plot",
    histogram: "Histogram",
    scatter: "Scatter plot",
    line: "Line chart",
  },
  about: (kind, what, by) => `${kind} of ${what}${by ? ` by ${by}` : ""}.`,
  group: (name, middle, value, n) => `${name}: ${middle} ${value}, n = ${n}`,
  rows: (n) => `${n} ${n === 1 ? "row" : "rows"}.`,
};
