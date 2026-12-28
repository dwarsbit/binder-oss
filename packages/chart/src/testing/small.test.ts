import { describe, expect, it } from "vitest";
import type { SmallColumn } from "../small.js";
import { fitsIn, testOfSmall, type SmallTest } from "./small.js";

const cells = (text: string) => text.split(" ");
const runs: SmallColumn[] = [
  { name: "Runner", type: "number", cells: cells("1 2 3 4 5 6") },
  { name: "New", type: "number", cells: cells("22.8 25.0 26.6 27.4 24.1 28.5") },
  { name: "Old", type: "number", cells: cells("23.0 25.1 26.7 27.6 24.7 29.3") },
];
const long: SmallColumn[] = [
  { name: "Person", type: "text", cells: cells("a b c d e a b c d e") },
  {
    name: "Shoe",
    type: "text",
    cells: cells("old old old old old new new new new new"),
  },
  { name: "Time", type: "number", cells: cells("23 25 27 28 25 22 25 26 27 24") },
  { name: "Club", type: "text", cells: cells("x x y y x y y x y x") },
];
const test = (own: Partial<SmallTest>): SmallTest => ({
  sort: "groups",
  first: null,
  second: null,
  same: false,
  ranks: false,
  ...own,
});
const nameOf = (columns: SmallColumn[], own: Partial<SmallTest>) => {
  const found = testOfSmall(columns, test(own));
  return found && found.result.is !== "refusal" ? found.result.test : null;
};

describe("a test on a small table", () => {
  it("answers each sort of question", () => {
    expect(nameOf(long, { first: 2, second: 1 })).toBe("welch");
    expect(nameOf(long, { first: 2, second: 1, same: true })).toBe("paired");
    expect(nameOf(long, { first: 2, second: 1, ranks: true })).toBe("mann-whitney");
    expect(nameOf(runs, { sort: "moments", first: 2, second: 1, same: true })).toBe(
      "paired",
    );
    expect(nameOf(runs, { sort: "numbers", first: 2, second: 1 })).toBe("pearson");
    expect(nameOf(long, { sort: "categories", first: 1, second: 3 })).toMatch(
      /chi-square|fisher/,
    );
  });

  it("takes the first moment first, wherever its column is", () => {
    const found = testOfSmall(
      runs,
      test({ sort: "moments", first: 2, second: 1, same: true }),
    );
    expect(found?.result.is !== "refusal" && found?.result.data).toMatchObject({
      names: ["Old", "New"],
    });
  });

  it("has no answer for columns that don't fit", () => {
    expect(testOfSmall(long, test({ first: 1, second: 2 }))).toBeNull();
    expect(testOfSmall(long, test({ first: 2 }))).toBeNull();
    expect(
      testOfSmall(runs, test({ sort: "moments", first: 2, second: 1 })),
    ).toBeNull();
    expect(fitsIn(long, "groups", "first")).toEqual([2]);
    expect(fitsIn(long, "categories", "second")).toEqual([0, 1, 2, 3]);
  });
});
