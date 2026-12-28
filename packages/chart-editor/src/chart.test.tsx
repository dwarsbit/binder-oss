// @vitest-environment happy-dom
import { chartIn, KINDS, NO_CHOICE, readTable } from "@scholarkit/chart";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { changesIn } from "./changed";
import { ChartView } from "./ChartView";
import { chartFiles, chartFrom } from "./files";
import { chartOf, newChart, pasted, readFile } from "./read";

const TABLE = "Group;Mass\nA;1,5\nB;2,5\nA;3,0\nB;4,25";
const file = (name: string, text: string | Uint8Array) =>
  new File([text as BlobPart], name);

describe("files", () => {
  it("with semicolons have commas in their numbers", async () => {
    const read = await readFile(file("mass.csv", TABLE));
    if (read.is !== "tables") throw new Error("no table");
    const { chart } = chartOf(read)!;
    expect(chart.name).toBe("mass");
    expect(chart.columns.map(({ type }) => type)).toEqual(["text", "number"]);
    expect(chart.source).toMatchObject({ kind: "file", name: "mass" });
  });

  it("from an older Excel keep their letters", async () => {
    const read = await readFile(
      file("a.csv", new Uint8Array([0x6e, 0x0a, 0x4a, 0xf6, 0x72, 0x67])),
    );
    expect(read).toMatchObject({ tables: [{ rows: [["n"], ["Jörg"]] }] });
  });

  it("say what is wrong with them", async () => {
    for (const [name, text, says] of [
      ["empty.csv", "\n\n", "no table"],
      ["old.xls", "x", "old kind"],
      ["broken.xlsx", "x", "can’t be read"],
      ["photo.svg", "<svg></svg>", "no chart in it"],
    ])
      expect(await readFile(file(name, text))).toMatchObject({
        is: "problem",
        text: expect.stringContaining(says) as string,
      });
  });

  it("that we made open as the same chart", async () => {
    const chart = newChart("Mass", pasted(TABLE)!.columns);
    const read = await readFile(file("mass.chart.svg", chartFiles(chart).svg));
    expect(read).toMatchObject({
      is: "chart",
      chart: { name: "Mass", design: chart.design },
    });
  });
});

describe("a chart of a table in a document", () => {
  const rows = [
    ["Species", "Mass"],
    ["Adelie", "3,700"],
    ["Gentoo", "5,076"],
  ];
  it("remembers which table it was, and holds it only in the SVG", () => {
    const chart = chartFrom({ kind: "table", name: "Results", rows, header: true })!;
    expect(chart.source).toMatchObject({ kind: "table", name: "Results" });
    const files = chartFiles(chart);
    expect(chartIn(files.svg)?.source?.mark).toBe(chart.source!.mark);
    expect(chartIn(files.pdf())).toBeNull();
    expect(files.tex()).toContain("\\begin{tikzpicture}");
    expect(files.alt).toContain("Mass");
  });

  it("is nothing without a table", () => {
    expect(chartFrom({ kind: "table", name: "", rows: [["", ""]] })).toBeNull();
    expect(() => chartFiles(newChart("", []))).toThrow(/no chart yet/);
  });
});

it.each(KINDS)("shows %s with its settings and numbers", (kind) => {
  const chart = newChart("", readTable("G\tX\tY\nA\t1\t2\nB\t2\t3\nA\t3\t5")!.columns);
  const text = renderToStaticMarkup(
    <ChartView
      chart={{ ...chart, design: { ...chart.design, kind } }}
      onChange={() => {}}
    />,
  );
  expect(text).not.toMatch(/undefined|NaN|\{\w+\}/);
});

describe("a chart of a table", () => {
  const table = (rows: string[][], name = "") => ({
    kind: "table" as const,
    name,
    header: true,
    rows: [["Day", "Yield"], ...rows],
  });
  const first = table([
    ["1", "2.1"],
    ["2", "3.4"],
    ["3", "4"],
  ]);
  const { svg } = chartFiles(chartFrom(first, "")!);
  const later = table([
    ["1", "2.1"],
    ["2", "9.9"],
    ["3", "4"],
  ]);

  it("is as it was while its table is there", () => {
    expect(changesIn(svg, [later, first])).toBeNull();
    expect(changesIn(svg, [])).toBeNull();
  });

  it("follows a change in its table, or leaves it", () => {
    const changes = changesIn(svg, [
      { ...later, rows: [["Name"], ["Ada"], ["Kurt"]] },
      later,
    ])!;
    const updated = chartIn(changes.updated().svg)!;
    expect(updated.columns[1].cells).toEqual(["2.1", "9.9", "4"]);
    const kept = changes.kept().svg;
    expect(chartIn(kept)!.columns[1].cells).toEqual(["2.1", "3.4", "4"]);
    expect(changesIn(kept, [later])).toBeNull();
  });

  it("holds the sentence of its test, which a new table changes", () => {
    const rows = [2.1, 3.4, 4, 4.2, 6].map((n, day) => [String(day), String(n)]);
    const chart = chartFrom(table(rows), "")!;
    const [x, y] = chart.columns.map(({ id }) => id);
    const files = chartFiles({
      ...chart,
      design: { ...chart.design, kind: "scatter", x, y },
      test: NO_CHOICE,
    });
    const said = (sentence: typeof files.sentence) =>
      sentence!.pieces.map(({ text }) => text).join("");
    expect(said(files.sentence)).toContain("r(3) = ");
    expect(files.sentence!.tex).toContain("\\textit{r}(3) = ");
    const changes = changesIn(files.svg, [table([...rows, ["5", "5.5"]])])!;
    expect(said(changes.before)).toBe(said(files.sentence));
    expect(said(changes.updated().sentence)).not.toBe(said(files.sentence));
    expect(changesIn(svg, [later])!.before).toBeNull();
  });

  it("doesn't guess between two tables", () => {
    const other = table([["5", "6"]]);
    expect(changesIn(svg, [later, other])).toBeNull();
    const named = { ...first, name: "Plot A" };
    const file = chartFiles(chartFrom(named, "")!).svg;
    expect(changesIn(file, [{ ...later, name: "Plot A" }, other])).not.toBeNull();
  });
});
