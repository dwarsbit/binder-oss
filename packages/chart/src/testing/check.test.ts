import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkTest,
  NO_CHOICE,
  NO_DESIGN,
  NO_LABELS,
  NO_STYLE,
  readTable,
  saidOf,
  testOf,
  testsIn,
  toLatex,
  toMarkdown,
  type Chart,
  type Markup,
} from "../index.js";

const read = (source: string, markup: Markup = "markdown") =>
  testsIn(source, markup).map((found) => ({ ...found, ...checkTest(found, source) }));
const said = (source: string, markup: Markup = "markdown") =>
  read(source, markup).map((one) => one.said);
const only = (source: string, markup: Markup = "markdown") => {
  const all = read(source, markup);
  expect(all).toHaveLength(1);
  return all[0]!;
};

describe("reading results in a text", () => {
  it("reads LaTeX, and says where the result is", () => {
    const source = [
      "Recall was better after quizzing,",
      "$t(56) = 2.67$, $p = .010$.",
      "",
      "In the second study the groups differed",
      "too, $t(38) = 1.31$, $p = .026$.",
      "Method and passing were not related,",
      String.raw`$\chi^2(1, N = 60) = 2.45$, $p = .117$, and \textit{F}(2,\,57) = 4.11, \textit{p}~=~.021`,
    ].join("\n");
    const all = read(source, "latex");
    expect(all.map((one) => [one.said, one.line, one.matches])).toEqual([
      ["t(56) = 2.67, p = .010", 2, true],
      ["t(38) = 1.31, p = .026", 5, false],
      ["χ²(1, N = 60) = 2.45, p = .117", 7, true],
      ["F(2, 57) = 4.11, p = .021", 7, true],
    ]);
    expect(all.map(({ from, to }) => source.slice(from, to))).toEqual([
      "$t(56) = 2.67$, $p = .010$",
      "$t(38) = 1.31$, $p = .026$",
      String.raw`$\chi^2(1, N = 60) = 2.45$, $p = .117$`,
      String.raw`\textit{F}(2,\,57) = 4.11, \textit{p}~=~.021`,
    ]);
  });

  it("reads Markdown, also over the end of a line and with other numbers before the p", () => {
    expect(
      said(
        "Quizzing helped, *t*(56.0) = 2.67,\n95% CI \\[0.56, 3.91\\], *d* = 0.68, _p_ = .010. Sleep did too, *r*(58)\u00a0=\u00a0.41, *p*\u00a0\\<\u00a0.01, and χ²(1) = 2.45, p = .117.",
      ),
    ).toEqual([
      "t(56.0) = 2.67, 95% CI [0.56, 3.91], d = 0.68, p = .010",
      "r(58) = .41, p < .01",
      "χ²(1) = 2.45, p = .117",
    ]);
  });

  it("reads the other ways people write them", () => {
    expect(only("$F_{2,57} = 4.11$, $p < 0.05$").matches).toBe(true);
    expect(only("F(2,57)=4.11, p=.021").matches).toBe(true);
    expect(only("t = 2.31, df = 38, p = 0.026").matches).toBe(true);
    expect(only("(t = -2.31, df = 38; p-value = 0.026)").matches).toBe(true);
    expect(only("z = 1.96, p = .05").matches).toBe(true);
    expect(only("t(38) = 1,31; p = 0,198").matches).toBe(true);
    expect(only("t(38) = 1.31, n.s.").matches).toBe(true);
    expect(only("H(2) = 7.5, p = .024").matches).toBe(true);
    expect(only("F(1, 1,024) = 3.85, p = .05").df[1]!.value).toBe(1024);
    expect(only("t(38) = 7.1, p = 1.7 × 10^-8^").matches).toBe(true);
    expect(
      only(String.raw`$t(38) = 7.1$, $p = 1.7 \times 10^{-8}$`, "latex").matches,
    ).toBe(true);
    expect(only("t(38) = −2.31, p = .026").said).toBe("t(38) = -2.31, p = .026");
  });

  it("leaves alone what isn't a test with its p", () => {
    for (const source of [
      "The mean was 14.23 (SD = 2.92), p. 31.",
      "t(38) = 1.31. A second study found p = .026.",
      "t(38) = 1.31\n\np = .026",
      "The cost(38) = 2.31, p = .026",
      "```\nt(38) = 1.31, p = .026\n```",
      "r = .41, p = .001",
      "t(0) = 1.2, p = .2",
      "U = 618.5, p = .013",
    ])
      expect(said(source)).toEqual([]);
    expect(
      said("% t(38) = 1.31, p = .026\n5\\% of t(38) = 2.31, p = .026", "latex"),
    ).toEqual(["t(38) = 2.31, p = .026"]);
  });

  it("goes on with the test that the p belongs to", () => {
    expect(said("with t(38) = 1.31, t(39) = 2.31, p = .026")).toEqual([
      "t(39) = 2.31, p = .026",
    ]);
  });

  it("counts results that read the same", () => {
    expect(
      read("t(38) = 1.31, p = .2; t(38) = 1.31, p = .2").map((one) => one.nth),
    ).toEqual([0, 1]);
  });

  it("is quick in a long text", () => {
    const long = "t(38) = 1, a = 2, b = 3, (c = 4), word p ".repeat(20000);
    const start = performance.now();
    read(long);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe("checking a p", () => {
  it("gives the right p, whether it changes the outcome, and the digit that may be wrong", () => {
    const one = only("t(38) = 1.31, p = .026");
    expect(one).toMatchObject({
      matches: false,
      right: ".198",
      turns: "unclear",
      slip: "2.31",
    });
    expect(only("t(38) = 2.31, p = 0.062")).toMatchObject({
      matches: false,
      right: "0.026",
      turns: "clear",
      slip: null,
    });
    expect(only("t(38) = 1,31, p = ,026").right).toBe(",198");
    expect(only("t(38) = 6.31, p = .026").right).toBe("< .001");
  });

  it("allows for rounding", () => {
    // 2.306 and 2.314 give p = .0266 and .0261; the text may have rounded either.
    expect(only("t(38) = 2.31, p = .027").matches).toBe(true);
    expect(only("t(38) = 2.31, p = .029").matches).toBe(false);
    expect(only("t(38) = 2.3, p = .03").matches).toBe(true);
    expect(only("F(1, 38) < 1, p > .3").matches).toBe(true);
    // The number of people in place of the degrees of freedom.
    expect(only("r(20) = .44, p = .052").matches).toBe(true);
  });

  it("doesn't say that the outcome changes when it stays on the same side", () => {
    expect(only("t(38) = 2.31, p = .012").turns).toBeNull();
    expect(only("t(38) = 2.31, p < .01")).toMatchObject({
      matches: false,
      turns: null,
    });
    expect(only("t(38) = 1.31, p < .05").turns).toBe("unclear");
    expect(only("t(38) = 2.31, p > .05").turns).toBe("clear");
  });

  it("knows a one-sided test", () => {
    expect(only("t(38) = 1.72, p = .047")).toMatchObject({
      matches: false,
      half: true,
    });
    expect(only("A one-tailed test gave t(38) = 1.72, p = .047").matches).toBe(true);
    expect(only("F(1, 38) = 2.96, p = .047").half).toBe(false);
  });

  it("knows a p that was corrected for more tests", () => {
    expect(only("With Bonferroni's correction, t(38) = 2.31, p = .078").corrected).toBe(
      true,
    );
    expect(only("t(38) = 2.31, p = .078").corrected).toBe(false);
  });
});

describe("the sentences that Chart writes", () => {
  const csv = readFileSync(new URL("./study.csv", import.meta.url), "utf8");
  const { columns } = readTable(csv)!;
  const id = (name: string) => columns.find((one) => one.name === name)!.id;
  const names = columns.map((one) => one.name);

  it("are read and match, in Markdown and in LaTeX", () => {
    let read = 0;
    for (const x of names)
      for (const y of names)
        for (const ranks of [false, true]) {
          if (x === y) continue;
          const numbers = columns.find((one) => one.name === x)!.type === "number";
          const chart: Chart = {
            id: "a",
            name: "",
            columns,
            design: {
              ...NO_DESIGN,
              kind: numbers ? "scatter" : "box",
              x: id(x),
              y: id(y),
            },
            style: NO_STYLE,
            labels: NO_LABELS,
          };
          const result = testOf(chart, { ...NO_CHOICE, ranks });
          if (result.is === "refusal") continue;
          const { paper } = saidOf(chart, result);
          for (const [text, markup] of [
            [toMarkdown(paper), "markdown"],
            [toLatex(paper), "latex"],
          ] as const)
            for (const found of testsIn(text, markup)) {
              read++;
              expect([found.said, checkTest(found, text)]).toMatchObject([
                found.said,
                { matches: true },
              ]);
            }
        }
    expect(read).toBeGreaterThan(8);
  });
});
