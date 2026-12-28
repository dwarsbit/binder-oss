import { describe, expect, it } from "vitest";
import { chiAbove, fAbove, rangeAbove, tAt, tBeyond } from "./distributions.js";
import { peopleNeeded, power } from "./power.js";
// Made with SciPy, statsmodels, pingouin and scikit-posthocs, from made-up numbers.
import reference from "./reference.json" with { type: "json" };
import {
  adjustedGroups,
  alphaOf,
  chiSquare,
  dunn,
  fisher,
  friedman,
  gamesHowell,
  kruskal,
  mannWhitney,
  paired,
  pairedPairs,
  partsApart,
  pearson,
  regression,
  repeated,
  spearman,
  twoWay,
  welch,
  welchGroups,
  wilcoxon,
} from "./tests.js";

/** The same number, to seven digits. Games-Howell to five: Python rounds its own steps there. */
const same = (
  ours: number | null,
  theirs: number | null,
  what: string,
  part = 1e-7,
) => {
  if (theirs === null) return;
  const off = Math.abs((ours ?? NaN) - theirs);
  if (!(off <= Math.max(part / 100, part * Math.abs(theirs))))
    throw new Error(`${what}: ${ours} is not ${theirs}`);
};
const all = (
  ours: Record<string, unknown>,
  theirs: Record<string, unknown>,
  what: string,
) => {
  for (const [key, value] of Object.entries(theirs))
    if (typeof value === "number") same(ours[key] as number, value, `${what}, ${key}`);
};
const list = (ours: number[], theirs: number[], what: string, part?: number) => {
  expect(ours).toHaveLength(theirs.length);
  ours.forEach((one, n) => same(one, theirs[n], `${what}, ${n}`, part));
};

describe.each(reference.map((one, n) => [n, one] as const))("set %i", (_, set) => {
  const { given, found } = set;
  const moments = [given.p1, given.p2, given.p3];
  const chances = (pairs: Array<{ p: number }>) => pairs.map(({ p }) => p);

  it("compares groups as Python does", () => {
    all({ ...welch(given.a, given.b) }, found.welch, "Welch");
    all({ ...welchGroups(given.g) }, found.groups, "Welch's ANOVA");
    list(chances(gamesHowell(given.g)), found.gamesHowell, "Games-Howell", 1e-4);
    all({ ...mannWhitney(given.a, given.b) }, found.mannWhitney, "Mann-Whitney");
    all(
      { ...mannWhitney(given.few1, given.few2) },
      found.mannWhitneyFew,
      "Mann-Whitney, few",
    );
    all({ ...kruskal(given.g) }, found.kruskal, "Kruskal-Wallis");
    list(chances(dunn(given.g)), found.dunn, "Dunn");
    const adjusted = adjustedGroups(given.p3, given.at, 3, [given.p1])!;
    all({ ...adjusted }, found.adjusted, "adjusted");
    list(
      adjusted.pairs.map(({ diff }) => diff),
      found.adjusted.diffs,
      "adjusted differences",
    );
    list(chances(adjusted.pairs), found.adjusted.ps, "adjusted pairs");
  });

  it("compares the same people as Python does", () => {
    all({ ...paired(given.p1, given.p2) }, found.paired, "paired");
    all({ ...wilcoxon(given.p1, given.p2) }, found.wilcoxon, "Wilcoxon");
    all({ ...wilcoxon(given.few1p, given.few2p) }, found.wilcoxonFew, "Wilcoxon, few");
    all({ ...repeated(moments) }, found.repeated, "repeated measures");
    all({ ...friedman(moments) }, found.friedman, "Friedman");
    list(chances(pairedPairs(moments, false)), found.pairedPairs, "pairs");
  });

  it("relates as Python does", () => {
    all({ ...chiSquare(given.tab) }, found.chiSquare, "chi-square");
    same(fisher(given.t22), found.fisher, "Fisher");
    const [[a, b], [c, d]] = given.t22;
    all({ ...partsApart(a, a + b, c, c + d) }, found.partsApart, "parts");
    all({ ...pearson(given.p1, given.p2) }, found.pearson, "Pearson");
    all({ ...spearman(given.p1, given.p2) }, found.spearman, "Spearman");
    const fit = regression([given.p1, given.p2], given.p3)!;
    all({ ...fit }, found.regression, "regression");
    fit.terms.forEach((term, n) =>
      all({ ...term }, found.regression.terms[n], `term ${n}`),
    );
    same(alphaOf(moments), found.alpha, "alpha");
  });

  it("takes two things at once as Python does", () => {
    if (!("twoWay" in found) || !found.twoWay) return;
    const [rows, columns] = [given.fa, given.fb].map((names) => [...new Set(names)]);
    const cells = rows.map((row) =>
      columns.map((column) =>
        given.y.filter((__, n) => given.fa[n] === row && given.fb[n] === column),
      ),
    );
    const ours = twoWay(cells)!;
    for (const key of ["first", "second", "both"] as const)
      all({ ...ours[key] }, found.twoWay[key], key);
  });

  it("knows how much a study would find", () => {
    same(power("two", given.d, given.n), found.power.two, "two");
    same(power("same", given.d, given.n), found.power.same, "same");
    same(power("groups", given.d / 2, given.n, 4), found.power.groups, "groups");
  });
});

describe("the curves", () => {
  it("give what the tables in a textbook do", () => {
    expect(tAt(0.05, 1)).toBeCloseTo(12.706, 3);
    expect(tAt(0.05, 1e6)).toBeCloseTo(1.96, 4);
    expect(tBeyond(-2.045, 29)).toBeCloseTo(0.05, 4);
    expect(tBeyond(Infinity, 29)).toBe(0);
    expect(fAbove(4.26, 2, 9)).toBeCloseTo(0.05, 3);
    expect(chiAbove(3.841, 1)).toBeCloseTo(0.05, 4);
    expect(rangeAbove(3.506, 3, 27)).toBeCloseTo(0.05, 4);
  });
});

describe("how many people a study needs", () => {
  it("is what R’s pwr gives", () => {
    expect([0.2, 0.5, 0.8].map((effect) => peopleNeeded("two", effect))).toEqual([
      394, 64, 26,
    ]);
    expect([0.2, 0.5, 0.8].map((effect) => peopleNeeded("same", effect))).toEqual([
      199, 34, 15,
    ]);
    expect([0.1, 0.3, 0.5].map((effect) => peopleNeeded("link", effect))).toEqual([
      782, 85, 29,
    ]);
    expect([0.1, 0.25, 0.4].map((effect) => peopleNeeded("groups", effect))).toEqual([
      323, 53, 22,
    ]);
    expect(peopleNeeded("two", 0.0001)).toBeNull();
  });
});

describe("tests that can't be done", () => {
  it("say so instead of giving a number", () => {
    expect(
      twoWay([
        [[1, 2], []],
        [
          [2, 3],
          [4, 5],
        ],
      ]),
    ).toBeNull();
    expect(
      regression(
        [
          [1, 2, 3, 4],
          [2, 4, 6, 8],
        ],
        [1, 3, 2, 5],
      ),
    ).toBeNull();
    expect(regression([[1, 1, 1, 1]], [1, 3, 2, 5])).toBeNull();
  });
});
