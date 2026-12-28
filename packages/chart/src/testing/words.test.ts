import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  deleteColumns,
  luckOf,
  NO_CHOICE,
  NO_DESIGN,
  NO_LABELS,
  NO_STYLE,
  readChart,
  pilesOf,
  readTable,
  refusalWords,
  saidOf,
  shufflesOf,
  testOf,
  toHtml,
  toLatex,
  toMarkdown,
  toPlain,
  withTable,
  withTried,
  type Chart,
  type Design,
  type Kind,
  type Result,
  type Said,
  type TestChoice,
} from "../index.js";

/** A made-up study: 60 students who quizzed themselves or read again. */
const STUDY = readFileSync(new URL("./study.csv", import.meta.url), "utf8");

/** A chart of a table, with its columns by their names. */
function chartOf(
  csv: string,
  kind: Kind,
  use: Partial<Record<"x" | "y" | "color", string>>,
): Chart {
  const { columns } = readTable(csv)!;
  const design: Design = { ...NO_DESIGN, kind };
  for (const [key, name] of Object.entries(use))
    design[key as "x"] = columns.find((one) => one.name === name)!.id;
  return { id: "a", name: "", columns, design, style: NO_STYLE, labels: NO_LABELS };
}

type Choice = Partial<Omit<TestChoice, "more">> & { more?: string[] };
const choiceOf = (chart: Chart, { more = [], ...choice }: Choice): TestChoice => ({
  ...NO_CHOICE,
  ...choice,
  more: more.map((name) => chart.columns.find((one) => one.name === name)!.id),
});
function resultOf(chart: Chart, choice: Choice = {}): Result {
  const result = testOf(chart, choiceOf(chart, choice));
  if (result.is === "refusal") throw new Error(refusalWords(result));
  return result;
}
const said = (chart: Chart, choice: Choice = {}): Said =>
  saidOf(chart, resultOf(chart, choice));
const paper = (chart: Chart, choice: Choice = {}) =>
  toPlain(said(chart, choice).paper).replace(/\u00a0/g, " ");
const refused = (chart: Chart, choice: Choice = {}) => {
  const result = testOf(chart, choiceOf(chart, choice));
  return result.is === "refusal" ? result.why : null;
};

const groups = chartOf(STUDY, "box", { x: "Method", y: "Score" });
const link = chartOf(STUDY, "scatter", { x: "Sleep (h)", y: "Score" });

describe("two groups", () => {
  it("says what differs, by how much, and how likely luck is", () => {
    const answer = said(groups);
    expect(answer.question).toBe("Do the groups differ?");
    expect(answer.answer).toBe("Score is 2.2 higher for Quizzed than for Reread.");
    expect(answer.why).toBe(
      "If there were no real difference, a gap this large would still turn up in about 1 of 100 studies like this one.",
    );
    expect(answer.checks.every(({ ok }) => ok)).toBe(true);
    expect(answer.better).toBeNull();
    expect(answer.test).toBe("Welch’s t-test");
    expect(paper(groups)).toBe(
      "Score was higher for Quizzed (M = 14.23, SD = 2.92) than for Reread (M = 12.00, SD = 3.53), t(56.0) = 2.67, p = .010, 95% CI [0.56, 3.91], g = 0.68.",
    );
  });

  it("compares ranks, and takes other numbers into account", () => {
    expect(paper(groups, { ranks: true })).toBe(
      "Score was higher for Quizzed (Mdn = 15.00) than for Reread (Mdn = 11.50), U = 618.5, p = .013, r = .37.",
    );
    expect(paper(groups, { more: ["Before"] })).toBe(
      "Score was higher for Quizzed (adjusted M = 14.10) than for Reread (adjusted M = 12.13), F(1, 57) = 9.04, p = .004, 95% CI [0.66, 3.29], η²ₚ = .14 (before taken into account).",
    );
  });

  it("points at an extreme value, and doesn't call an unclear result none", () => {
    const coffee = chartOf(
      "Drink,Time (min)\nCoffee,9\nCoffee,11\nCoffee,10\nCoffee,12\nCoffee,11\nCoffee,13\nCoffee,48\nWater,8\nWater,9\nWater,7\nWater,10\nWater,9\nWater,8\nWater,11",
      "box",
      { x: "Drink", y: "Time (min)" },
    );
    const answer = said(coffee);
    expect(answer.answer).toBe("There is no clear difference.");
    expect(answer.why).toContain("That doesn’t show that there is no difference");
    const [far] = answer.checks;
    expect(far).toMatchObject({ ok: false, rows: [6] });
    expect(far.text).toMatch(/^Row 7 has 48\.0\smin/);
    expect(answer.better?.choice).toEqual({ ranks: true });
    // With ranks there is nothing better to offer.
    expect(said(coffee, { ranks: true }).better).toBeNull();
  });

  it("writes numbers the way of the chart", () => {
    const dutch = { ...groups, style: { ...NO_STYLE, numbers: "1.234,5" as const } };
    expect(paper(dutch)).toContain("t(56,0) = 2,67, p = 0,010, 95% CI [0,56; 3,91]");
  });
});

describe("the same people", () => {
  const shoes = [
    "Runner,Shoe,Time (min)",
    ...[25, 28, 31, 27, 30, 26, 29, 33].flatMap((time, n) =>
      ["Old", "New", "Light"].map(
        (shoe, at) => `${n + 1},${shoe},${time - at * 0.4 + ((n * at) % 3) / 5}`,
      ),
    ),
  ].join("\n");

  it("sees them in the table", () => {
    const chart = chartOf(shoes, "box", { x: "Shoe", y: "Time (min)" });
    const answer = said(chart);
    expect(answer.question).toBe("Did it change?");
    expect(answer.test).toBe("Repeated measures ANOVA");
    expect(answer.pairs?.list).toHaveLength(3);
    expect(answer.checks[0].text).toBe("Every Runner is compared with itself.");
    expect(answer.checks[0].offer?.choice).toEqual({ same: false });
    expect(said(chart, { same: false }).test).toBe("Welch’s ANOVA");
    expect(said(chart, { ranks: true }).test).toBe("Friedman test");
  });

  it("compares two columns of one table", () => {
    const before = chartOf(STUDY, "scatter", { x: "Before", y: "Score" });
    expect(said(before).question).toBe("Do they go together?");
    expect(paper(before, { ask: "moments" })).toBe(
      "Score (M = 13.12, SD = 3.41) was higher than Before (M = 9.98, SD = 2.35), t(59) = 9.00, p < .001, 95% CI [2.44, 3.83], d = 1.16.",
    );
  });

  it("asks who is who when it can't know", () => {
    const uneven = "Shoe,Time\nOld,3\nOld,4\nOld,5\nOld,7\nNew,4\nNew,3\nNew,6";
    const chart = chartOf(uneven, "box", { x: "Shoe", y: "Time" });
    expect(refused(chart)).toBeNull();
    expect(refused(chart, { same: true })).toBe("pairs");
  });
});

describe("other questions", () => {
  it("tests a link", () => {
    expect(said(link).answer).toBe("Higher sleep goes with higher score.");
    expect(paper(link)).toMatch(/^Higher sleep went with higher score, r\(58\) = \.41/);
    const more = said(link, { more: ["Before"] });
    expect(more.test).toBe("Multiple regression");
    expect(more.facts).toHaveLength(4);
  });

  it("tests two things at once", () => {
    const both = chartOf(STUDY, "bars", { x: "Method", y: "Score", color: "Year" });
    expect(said(both).test).toBe("Two-way ANOVA");
    expect(said(both, { ask: "differ" }).test).toBe("Welch’s t-test");
  });

  it("tests two columns with names", () => {
    const counts = chartOf(STUDY, "bars", { x: "Method", color: "Passed" });
    const answer = said(counts);
    expect(answer.question).toBe("Do they go together?");
    expect(answer.test).toBe("Chi-square test");
    expect(toPlain(answer.paper)).toMatch(/χ²\(1, N = 60\) = \d/);
  });

  it("says whether questions measure one thing", () => {
    const rows = Array.from({ length: 40 }, (_, n) => {
      const own = 1 + ((n * 7) % 5);
      const near = (by: number) => Math.min(5, Math.max(1, own + ((n * by) % 3) - 1));
      return [near(2), near(5), near(7), 6 - near(4)].join(",");
    });
    const chart = chartOf(
      ["Calm,Rested,Focused,Tired", ...rows].join("\n"),
      "scatter",
      {
        x: "Calm",
        y: "Rested",
      },
    );
    expect(said(chart, { ask: "scale" }).answer).toMatch(/^No,/);
    expect(said(chart, { ask: "scale" }).checks[0].text).toMatch(/^Tired goes down/);
    const three = said(chart, { ask: "scale", more: ["Calm", "Rested", "Focused"] });
    expect(three.answer).toBe("Yes, these questions measure one thing well.");
  });

  it("refuses what can't be tested", () => {
    const one = chartOf("A,B\nx,1\ny,2\nz,3", "bars", { x: "A", y: "B" });
    expect(refused(one)).toBe("single");
    const equal = chartOf("A,B\nx,1\nx,1\ny,1\ny,1", "bars", { x: "A", y: "B" });
    expect(refused(equal)).toBe("equal");
    expect(refused(chartOf(STUDY, "histogram", { x: "Score" }))).toBe("nothing");
  });
});

describe("the sentence for a paper", () => {
  const { paper: sentence } = said(groups);
  it("keeps its italics everywhere", () => {
    expect(toMarkdown(sentence)).toContain("*t*(56.0) = 2.67, *p* = .010");
    expect(toHtml(sentence)).toContain("<i>t</i>(56.0) = 2.67, <i>p</i> = .010");
    expect(toLatex("p < .001 for A > B")).toBe("p $<$ .001 for A $>$ B");
    expect(toLatex(sentence)).toContain("\\textit{t}(56.0) = 2.67");
    expect(toPlain(sentence)).not.toMatch(/[\uE000\uE001]/);
  });
});

describe("the test in a chart", () => {
  it("comes back from a file, without what it can't use", () => {
    const [column] = groups.columns;
    const read = readChart({
      ...groups,
      test: { ask: "differ", same: "yes", ranks: true, more: [column.id, "gone", 3] },
      tried: [{ key: "a", what: "A by B", p: 0.2 }, { key: "b", what: "", p: 7 }, null],
    });
    expect(read?.test).toEqual({
      ask: "differ",
      same: null,
      ranks: true,
      more: [column.id],
    });
    expect(read?.tried).toEqual([{ key: "a", what: "A by B", p: 0.2 }]);
    expect(readChart(groups)).not.toHaveProperty("test");
  });

  it("loses a column that is deleted", () => {
    const at = groups.columns.findIndex(({ name }) => name === "Before");
    const chart = { ...groups, test: choiceOf(groups, { more: ["Before"] }) };
    const next = withTable(chart, deleteColumns(chart.columns, at, at));
    expect(next.test).toEqual(NO_CHOICE);
  });

  it("counts comparisons, not ways to calculate one", () => {
    const first = withTried(undefined, resultOf(groups));
    expect(first).toMatchObject([{ what: "Score by Method" }]);
    const again = withTried(first, resultOf(groups, { ranks: true }));
    expect(again).toHaveLength(1);
    expect(again[0].p).toBeCloseTo(0.013, 3);
    expect(withTried(again, resultOf(link))).toHaveLength(2);
    expect(luckOf(14)).toBeCloseTo(0.512, 3);
  });
});

describe("the shuffles behind p", () => {
  /** The same chances every time. */
  const chances = () => {
    let seed = 7;
    return () => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
  };
  const moments = chartOf(STUDY, "scatter", { x: "Before", y: "Score" });
  const counts = chartOf(STUDY, "bars", { x: "Method", color: "Passed" });
  it.each([
    ["groups", groups, {}],
    ["ranks", groups, { ranks: true }],
    ["several groups", { ...groups, design: { ...groups.design, x: "" } }, {}],
    ["moments", moments, { ask: "moments" }],
    ["a link", link, {}],
    ["counts", counts, {}],
  ] as const)("come close to the test, for %s", (what, given, choice) => {
    const year = given.columns.find(({ name }) => name === "Year")!.id;
    const chart =
      what === "several groups"
        ? { ...given, design: { ...given.design, x: year } }
        : given;
    const result = resultOf(chart, choice);
    const shuffles = shufflesOf(result, chances())!;
    const times = shuffles.found.length;
    expect(times).toBe(10_000);
    // A shuffle counts what the test calculates. With few different values they differ a little.
    expect(Math.abs(shuffles.as / times - result.p)).toBeLessThan(
      what === "counts" ? 0.1 : 0.03,
    );
    const piles = pilesOf(shuffles);
    expect(piles.reduce((sum, { less, as }) => sum + less + as, 0)).toBe(times);
    expect(piles.reduce((sum, { as }) => sum + as, 0)).toBe(shuffles.as);
  });
  it("aren't there for two things at once", () => {
    const both = chartOf(STUDY, "bars", { x: "Method", y: "Score", color: "Year" });
    expect(shufflesOf(resultOf(both))).toBeNull();
  });
});
