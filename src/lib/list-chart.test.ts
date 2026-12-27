import { columnOf, fromLink, planOf, rowCount } from "@scholarkit/chart";
import { chartWords } from "@scholarkit/chart-editor";
import { describe, expect, it } from "vitest";
import { newItemSource, readItem, type Item } from "./binder";
import { barName, chartOfList, chartPage, MOST_BARS } from "./list-chart";
import type { ListView } from "./list-view";

const item = (title: string, own: Partial<Item> = {}): Item => ({
  ...readItem(
    `items/${title}.md`,
    newItemSource({ title, kind: "article" }, "2026-12-24"),
  ),
  ...own,
});
const view = (own: Partial<ListView>): ListView => ({
  across: "year",
  color: null,
  shares: false,
  ...own,
});
const barsOf = (items: Item[], own: Partial<ListView>) => {
  const list = chartOfList("Review", items, view(own))!;
  const plan = planOf(list.chart, chartWords())!;
  return plan.items.flatMap((bar) =>
    bar.is === "bar" ? [[bar.part.group, bar.part.series, bar.part.value]] : [],
  );
};

describe("a list as a chart", () => {
  it("counts the items of each year, and says which have none", () => {
    const items = [
      item("A", { year: "2024" }),
      item("B", { year: "2021" }),
      item("C", { year: "2024a" }),
      item("D", { year: "" }),
    ];
    expect(barsOf(items, {})).toEqual([
      ["2021", null, 1],
      ["2024", null, 2],
    ]);
    const list = chartOfList("Review", items, view({}))!;
    expect(list.without).toBe(1);
    expect(list.repeats).toBe(false);
  });

  it("counts an item once for each of its topics", () => {
    const items = [
      item("A", { year: "2024", topics: ["Diet", "Climate"] }),
      item("B", { year: "2024", topics: ["Climate"] }),
      item("C", { year: "2024" }),
    ];
    // The most used topic is the first color, and what has none is the last.
    expect(barsOf(items, { color: "topic" })).toEqual([
      ["2024", "Climate", 2],
      ["2024", "Diet", 1],
      ["2024", "No topic", 1],
    ]);
    expect(chartOfList("Review", items, view({ color: "topic" }))!.repeats).toBe(true);
    expect(barsOf(items, { across: "topic" }).map(([name]) => name)).toEqual([
      "Climate",
      "Diet",
      "No topic",
    ]);
  });

  it("puts what has no color of its own together", () => {
    const items = Array.from({ length: 9 }, (_, n) =>
      item(`I${n}`, { year: "2020", tags: n === 8 ? [] : [`t${n}`, "all"] }),
    );
    const names = barsOf(items, { color: "tag" }).map(([, color]) => color);
    expect(names).toEqual(["all", "t0", "t1", "t2", "Other", "No tag"]);
  });

  it("knows the items of a bar, also when they sit in many rows", () => {
    const items = [
      item("A", { year: "2020", topics: ["X", "Y"] }),
      item("B", { year: "2021", topics: ["Y"] }),
    ];
    const list = chartOfList("Review", items, view({ color: "topic" }))!;
    expect(list.rows).toHaveLength(rowCount(list.chart));
    list.rows.forEach((own, row) =>
      expect(list.chart.columns[0].cells[row]).toBe(own.title),
    );
    expect(barName(list.chart, 0)).toBe("2020, Y");
  });

  it("draws the names with the most items only", () => {
    const items = Array.from({ length: 40 }, (_, n) =>
      item(`I${n}`, { authors: [`Author ${n}`, "Everyone"] }),
    );
    const list = chartOfList("Review", items, view({ across: "author" }))!;
    expect(list.bars).toBe(MOST_BARS);
    expect(list.more).toBe(41 - MOST_BARS);
    expect(barsOf(items, { across: "author" })[0]).toEqual(["Everyone", null, 40]);
  });

  it("is nothing for a list without years", () => {
    expect(chartOfList("Review", [item("A")], view({}))).toBeNull();
    expect(chartOfList("Review", [item("A")], view({ across: "kind" }))).not.toBeNull();
  });

  it("goes to Chart in a link, without the titles of a long list", () => {
    const some = chartOfList("Review", [item("A", { year: "2020" })], view({}))!;
    const opened = fromLink(chartPage(some.chart).split("#doc=")[1])!;
    expect(opened.name).toBe("Review");
    expect(opened.columns.map(({ name }) => name)).toEqual(["Title", "Year"]);
    const word = (n: number) => ((n * 7919) % 1_000_003).toString(36);
    const many = chartOfList(
      "Review",
      Array.from({ length: 4000 }, (_, n) =>
        item(`${word(n)} ${word(n * 31)} ${word(n * 77)} ${word(n * 131)}`, {
          year: String(1990 + (n % 30)),
        }),
      ),
      view({}),
    )!;
    const page = chartPage(many.chart);
    expect(page.length).toBeLessThan(30_000);
    const long = fromLink(page.split("#doc=")[1])!;
    expect(columnOf(long, long.design.x)!.cells).toHaveLength(4000);
  });
});
