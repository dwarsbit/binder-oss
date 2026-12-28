import {
  ENGLISH,
  type ColumnType,
  type Kind,
  type Say,
  type Words,
} from "@scholarkit/chart";
import { currentLanguage, t, tn } from "@scholarkit/i18n";

/** The words of a test's answer, in the reader's language. */
export const SAY: Say = {
  t,
  tn,
  get capitals() {
    return currentLanguage() === "de";
  },
};

/** What a chart says of itself, in the reader's language. */
export const chartWords = (): Words => ({
  language: currentLanguage(),
  count: t("Count"),
  share: t("Share of the total"),
  mean: (what) => (what ? t("{what}, mean", { what }) : t("mean")),
  median: (what) => (what ? t("{what}, median", { what }) : t("median")),
  total: (what) => (what ? t("{what}, total", { what }) : t("total")),
  column: (n) => t("Column {n}", { n }),
  kinds: {
    bars: t("Bar chart"),
    box: t("Box plot"),
    histogram: t("Histogram"),
    scatter: t("Scatter plot"),
    line: t("Line chart"),
  },
  about: (kind, what, by) =>
    by
      ? t("{kind} of {what} by {by}.", { kind, what, by })
      : t("{kind} of {what}.", { kind, what }),
  group: ENGLISH.group,
  rows: (n) => tn(n, "{count} row.", "{count} rows."),
});

/** The kinds as their buttons name them. */
export const kindName = (kind: Kind): string => {
  switch (kind) {
    case "bars":
      return t("Bars");
    case "box":
      return t("Box plot");
    case "histogram":
      return t("Histogram");
    case "scatter":
      return t("Scatter");
    case "line":
      return t("Line");
  }
};

export const typeName = (type: ColumnType): string =>
  type === "number" ? t("Number") : type === "date" ? t("Date") : t("Text");
