import { newChart } from "@scholarkit/chart-editor";
import {
  MOST_COLORS,
  NO_DESIGN,
  newId,
  toLink,
  type Chart,
  type Column,
} from "@scholarkit/chart";
import { currentLanguage, t } from "@scholarkit/i18n";
import { kindLabel, statusLabel, type Item } from "./binder";
import type { Aspect, ListView } from "./list-view";

/** The most bars of names, such as authors: the largest ones. */
export const MOST_BARS = 25;
/** A link that every browser and system still opens. */
const LONGEST_LINK = 30_000;

export const aspectName = (aspect: Aspect): string =>
  ({
    year: t("Year"),
    topic: t("Topic"),
    tag: t("Tag"),
    kind: t("Kind"),
    status: t("Status"),
    author: t("Author"),
    publishedIn: t("Published in"),
  })[aspect];

/** What stands for items without one. */
const noneOf = (aspect: Aspect): string =>
  ({
    year: t("No year"),
    topic: t("No topic"),
    tag: t("No tag"),
    kind: t("No kind"),
    status: t("No status"),
    author: t("No author"),
    publishedIn: t("No publication"),
  })[aspect];

function valuesOf(item: Item, aspect: Aspect): string[] {
  switch (aspect) {
    case "year": {
      const year = Number.parseInt(item.year, 10);
      return Number.isFinite(year) ? [String(year)] : [];
    }
    case "topic":
      return item.topics;
    case "tag":
      return item.tags;
    case "kind":
      return [kindLabel(item.kind)];
    case "status":
      return item.status ? [statusLabel(item.status)] : [];
    case "author":
      return item.authors;
    case "publishedIn":
      return item.publishedIn ? [item.publishedIn] : [];
  }
}

const isYear = (aspect: Aspect) => aspect === "year";
/** Names that can be long, which read best beside their bars. */
const isLong = (aspect: Aspect) =>
  aspect === "author" || aspect === "publishedIn" || aspect === "topic";

export interface ListChart {
  chart: Chart;
  /** The item each row of the table stands for. */
  rows: Item[];
  /** The number of bars, for the height of a chart with its bars on their side. */
  bars: number;
  /** Items without a year, which have no place on an axis of years. */
  without: number;
  /** Names that got no bar, because there are too many. */
  more: number;
  /** Whether some item counts more than once, such as one on two topics. */
  repeats: boolean;
}

/** How many items have each value, the most first. */
function counted(items: Item[], aspect: Aspect): string[] {
  const counts = new Map<string, number>();
  for (const item of items)
    for (const value of new Set(valuesOf(item, aspect)))
      counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort(([, a], [, b]) => b - a).map(([value]) => value);
}

/** The items of a list as a chart, with a row for each value an item has; null without any. */
export function chartOfList(
  name: string,
  items: Item[],
  { across, color: wanted, shares }: ListView,
): ListChart | null {
  // A color for each bar says nothing that its name doesn't.
  const color = wanted === across ? null : wanted;
  const names = isYear(across) ? null : counted(items, across).slice(0, MOST_BARS);
  const bars = names && new Set(names);

  // One color is for the items without a value, and one for all that is left over.
  const all = color ? counted(items, color) : [];
  const blank = color !== null && items.some((item) => !valuesOf(item, color).length);
  const room = MOST_COLORS - (blank ? 1 : 0);
  const shown = all.length > room ? all.slice(0, room - 1) : all;
  const other = t("Other");
  const colors = [
    ...shown,
    ...(all.length > shown.length ? [other] : []),
    ...(blank ? [noneOf(color)] : []),
  ];
  const colorsOf = (item: Item): string[] => {
    if (!color) return [""];
    const own = valuesOf(item, color);
    if (!own.length) return [noneOf(color)];
    return [...new Set(own.map((value) => (shown.includes(value) ? value : other)))];
  };

  const rows: Array<{ item: Item; at: string; color: string }> = [];
  let without = 0;
  let repeats = false;
  for (const item of items) {
    const own = [...new Set(valuesOf(item, across))];
    if (!own.length && isYear(across)) {
      without++;
      continue;
    }
    const places = own.length
      ? own.filter((value) => !bars || bars.has(value))
      : [noneOf(across)];
    const tints = colorsOf(item);
    repeats ||= own.length > 1 || tints.length > 1;
    for (const at of places)
      for (const tint of tints) rows.push({ item, at, color: tint });
  }
  if (!rows.length) return null;
  // Colors go by their first row, so that the most used is the first.
  if (color) rows.sort((a, b) => colors.indexOf(a.color) - colors.indexOf(b.color));

  const column = (label: string, cells: string[], number = false): Column => ({
    id: newId(),
    name: label,
    type: number ? "number" : "text",
    cells,
  });
  const x = column(
    aspectName(across),
    rows.map(({ at }) => at),
    isYear(across),
  );
  const tint =
    color &&
    column(
      aspectName(color),
      rows.map((row) => row.color),
    );
  const columns = [
    column(
      t("Title"),
      rows.map(({ item }) => item.title),
    ),
    x,
    ...(tint ? [tint] : []),
  ];
  const made = newChart(name, columns, { kind: "list", name, mark: "" });
  return {
    chart: {
      ...made,
      design: {
        ...NO_DESIGN,
        x: x.id,
        color: tint ? tint.id : null,
        bars: tint && shares ? "shares" : "stacked",
        order: isYear(across) ? "table" : "size",
        sideways: isLong(across),
      },
      labels: { ...made.labels, y: tint && shares ? null : t("Items") },
    },
    rows: rows.map(({ item }) => item),
    bars: new Set(rows.map(({ at }) => at)).size,
    without,
    more: names ? counted(items, across).length - names.length : 0,
    repeats,
  };
}

/** What stands for an item's place in a chart, as its bar is called. */
export const barName = (chart: Chart, row: number): string => {
  const [, x, tint] = chart.columns;
  return new Intl.ListFormat(currentLanguage(), { type: "unit" }).format(
    [x.cells[row], tint?.cells[row]].filter((name) => name !== undefined),
  );
};

/** The page of Chart that opens a chart: its table is in the link and goes to no server. */
export function chartPage(chart: Chart): string {
  const page = (link: string) => `/chart/#doc=${link}`;
  const whole = page(toLink(chart));
  if (whole.length <= LONGEST_LINK) return whole;
  // The titles are most of a long table, and the chart doesn't use them.
  return page(toLink({ ...chart, columns: chart.columns.slice(1) }));
}
