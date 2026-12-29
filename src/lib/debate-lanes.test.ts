import { describe, expect, it } from "vitest";
import type { DebateLink, Work } from "./debate";
import { BOX_HEIGHT, laneMap } from "./debate-lanes";

const work = (who: string, year: number | null, title = "Work"): Work => ({
  path: `items/${who} ${title} ${year}.md`,
  item: { title } as Work["item"],
  authors: [who],
  who,
  date: null,
  year,
});
const link = (from: Work, to: Work): DebateLink => ({
  key: `${from.path}\n${to.path}`,
  from,
  to,
  answers: [],
  named: [],
});

const clifford = work("Clifford", 1877);
const james = work("James", 1907);
const other = work("James", 1907, "Second");
const moore = work("Moore", 1907);
const undated = work("Pratt", null);
const works = [clifford, james, other, moore, undated];
const links = [
  link(james, clifford),
  link(moore, james),
  link(other, moore),
  link(undated, clifford),
];

describe("the lanes of a debate", () => {
  const map = laneMap(links, works, 900);

  it("gives each author a lane and each year a column, works without a date last", () => {
    expect(map.lanes.map((lane) => [lane.name, lane.works])).toEqual([
      ["Clifford", 1],
      ["James", 2],
      ["Moore", 1],
      ["Pratt", 1],
    ]);
    expect(map.columns.map((column) => column.year)).toEqual([1877, 1907, null]);
    expect(map.columns.map((column) => column.gap !== null)).toEqual([
      false,
      true,
      false,
    ]);
  });

  it("stacks works of one author and year without overlap", () => {
    const [a, b] = map.works.filter(({ work: w }) => w.who === "James");
    expect(a.left).toBe(b.left);
    expect(b.top - a.top).toBeGreaterThanOrEqual(BOX_HEIGHT);
  });

  it("draws every line, with labels apart from each other", () => {
    expect(map.links).toHaveLength(4);
    for (const one of map.links)
      for (const two of map.links)
        if (one !== two)
          expect(Math.hypot(one.x - two.x, one.y - two.y)).toBeGreaterThan(12);
  });

  it("gets wider than its room when there are many years", () => {
    const many = Array.from({ length: 20 }, (_, i) => work("James", 1900 + i));
    const wide = laneMap([], many, 600);
    expect(wide.width).toBeGreaterThan(20 * 100);
    expect(laneMap([], [james], 600).width).toBe(600);
  });
});
