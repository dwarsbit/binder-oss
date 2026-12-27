import { describe, expect, it } from "vitest";
import {
  chartIn,
  columnsOf,
  dateIn,
  designFor,
  fromLink,
  gathered,
  groupsAcross,
  isoOf,
  keptOf,
  layoutOf,
  lostIn,
  made,
  NO_DESIGN,
  NO_LABELS,
  NO_STYLE,
  needsOf,
  numberIn,
  planOf,
  readChart,
  readTable,
  suggest,
  summaryOf,
  t95,
  texOf,
  toCsv,
  toLink,
  toPdf,
  toSvg,
  trendOf,
  written,
  type Chart,
  type Column,
  type Design,
} from "./index.js";

const chartOf = (columns: Column[], design: Partial<Design> = {}): Chart => ({
  id: "one",
  name: "Test",
  columns,
  design: { ...NO_DESIGN, ...design },
  style: NO_STYLE,
  labels: NO_LABELS,
});
const table = (text: string) => readTable(text)!.columns;
/** Rows of a group with a spread, the same each time. */
const BIRDS = table(
  `species,sex,flipper,mass,year\n${["Adelie", "Gentoo"]
    .flatMap((species, s) =>
      Array.from({ length: 12 }, (_, n) =>
        [
          species,
          n % 2 ? "male" : "female",
          185 + s * 30 + ((n * 7) % 11),
          3500 + s * 1300 + ((n * 37) % 11) * 60,
          2007 + (n % 3),
        ].join(","),
      ),
    )
    .join("\n")}\nGentoo,,217,,2008`,
);
const id = (name: string, columns = BIRDS) =>
  columns.find((column) => column.name === name)!.id;

describe("cells", () => {
  it("reads numbers as people write them", () => {
    expect(
      ["12", "−3.5", "1,234.5", "12%", ".5", "1e-3"].map((one) => numberIn(one)),
    ).toEqual([12, -3.5, 1234.5, 12, 0.5, 0.001]);
    expect(["1.234,5", "0,125", "1 234"].map((one) => numberIn(one, true))).toEqual([
      1234.5, 0.125, 1234,
    ]);
    expect(["0,125", "12a", "", "1,23", "-"].map((one) => numberIn(one))).toEqual(
      Array.from({ length: 5 }, () => null),
    );
  });

  it("reads dates, and leaves out days that don't exist", () => {
    const days = [
      "2026-12-24",
      "24-12-2026",
      "24 Dec 2026",
      "Dec 24, 2026",
      "2026-12-24T10:00",
    ];
    for (const day of days) expect(isoOf(dateIn(day)!)).toBe("2026-12-24");
    expect(isoOf(dateIn("12/24/2026", true)!)).toBe("2026-12-24");
    expect(dateIn("2026-02-30")).toBeNull();
    expect(dateIn("24 foo 2026")).toBeNull();
  });

  it("writes numbers in the style of a paper", () => {
    expect(written(-1234.5, "1,234.5", 1)).toBe("−1,234.5");
    expect(written(1234567.25, "1.234,5", 2)).toBe("1.234.567,25");
    expect(written(1234, "1234.5", 0)).toBe("1234");
    expect(written(-0.001, "1,234.5", 1)).toBe("0.0");
    expect(written(3e12, "1,234.5", 0)).toBe("3e12");
  });
});

describe("tables", () => {
  it("come from a spreadsheet, a file with semicolons, and quotes", () => {
    expect(table("a\tb\n1\t2").map(({ name, type }) => [name, type])).toEqual([
      ["a", "number"],
      ["b", "number"],
    ]);
    const [place, value] = table('plaats;waarde\n"Den ""Haag""; NL";1,5\nLeiden;2,25');
    expect(place.cells[0]).toBe('Den "Haag"; NL');
    expect(value).toMatchObject({ type: "number", written: "comma" });
    expect(table("name,score\nA,1\nB,NA\nC,3")[1]).toMatchObject({ type: "number" });
  });

  it("know whether the first row holds names", () => {
    expect(table("1,2\n3,4").map(({ name, cells }) => [name, cells])).toEqual([
      ["", ["1", "3"]],
      ["", ["2", "4"]],
    ]);
    expect(table("Country,2007,2008\nNL,1,2\nBE,3,4").map(({ name }) => name)).toEqual([
      "Country",
      "2007",
      "2008",
    ]);
    expect(table("a,a\n1,2").map(({ name }) => name)).toEqual(["a", "a 2"]);
  });

  it("find out which way dates are written", () => {
    expect(table("day\n03/04/2026\n25/04/2026")[0]).toMatchObject({ type: "date" });
    expect(table("day\n03/04/2026\n04/25/2026")[0].written).toBe("month-first");
  });

  it("can put columns with groups under each other", () => {
    const columns = table("Country,2007,2008\nNL,1,2\nBE,3,4");
    const long = gathered(columns, groupsAcross(columns)!, {
      group: "Year",
      value: "Value",
    });
    expect(long.map(({ name, cells }) => [name, ...cells])).toEqual([
      ["Country", "NL", "BE", "NL", "BE"],
      ["Year", "2007", "2007", "2008", "2008"],
      ["Value", "1", "3", "2", "4"],
    ]);
    expect(groupsAcross(BIRDS)).toBeNull();
  });

  it("go back to a file that a spreadsheet can't run", () => {
    const csv = toCsv(
      columnsOf([
        ["a", "b"],
        ["=1+1", 'x "y", z'],
        ["-3", ""],
      ])!.columns,
    );
    expect(csv).toBe('a,b\n\'=1+1,"x ""y"", z"\n-3,\n');
  });

  it("say what doesn't fit", () => {
    const rows = Array.from({ length: 20_010 }, (_, n) => String(n));
    expect(readTable(["n", ...rows].join("\n"))!.cut).toEqual({ rows: 10, columns: 0 });
  });
});

describe("numbers", () => {
  it("are the ones R gives", () => {
    const own = summaryOf([2, 4, 4, 4, 5, 5, 7, 9])!;
    expect(own).toMatchObject({
      n: 8,
      mean: 5,
      q1: 4,
      median: 4.5,
      q3: 5.5,
      low: 2,
      high: 7,
      far: [9],
    });
    expect(own.sd).toBeCloseTo(2.13809, 5);
    expect(own.ci).toBeCloseTo(1.787488, 5);
    expect(summaryOf([3])).toMatchObject({
      mean: 3,
      sd: null,
      ci: null,
      low: 3,
      high: 3,
    });
    expect(summaryOf([])).toBeNull();
    expect(summaryOf([1e9 + 1, 1e9 + 2, 1e9 + 3])!.sd).toBeCloseTo(1, 9);
  });

  it("have the right t", () => {
    expect([1, 10, 100, 10_000].map((one) => t95(one).toFixed(4))).toEqual([
      "12.7062",
      "2.2281",
      "1.9840",
      "1.9602",
    ]);
  });

  it("fit a line as Anscombe's first set says", () => {
    const x = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5];
    const y = [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68];
    const own = trendOf(x.map((one, n) => ({ x: one, y: y[n] })))!;
    expect(own.slope).toBeCloseTo(0.50009, 5);
    expect(own.start).toBeCloseTo(3.00009, 5);
    expect(own.r2).toBeCloseTo(0.66654, 5);
    expect(own.band!(9)).toBeCloseTo(0.84344, 4);
    expect(
      trendOf([
        { x: 1, y: 1 },
        { x: 1, y: 2 },
      ]),
    ).toBeNull();
  });
});

describe("the first chart", () => {
  const first = (text: string) => {
    const columns = table(text);
    const design = suggest(columns);
    const name = (own: string | null) =>
      columns.find((one) => one.id === own)?.name ?? null;
    return [design.kind, name(design.x), name(design.y), name(design.color)];
  };

  it("fits the columns", () => {
    expect(suggest(BIRDS)).toMatchObject({
      kind: "box",
      x: id("species"),
      points: true,
    });
    expect(first("species,sex,mass\na,f,1\na,m,2\nb,f,3\nb,m,4")).toEqual([
      "bars",
      "species",
      "mass",
      "sex",
    ]);
    expect(first("day,sales\n2026-01-01,3\n2026-01-02,5\n2026-01-03,4")).toEqual([
      "line",
      "day",
      "sales",
      null,
    ]);
    expect(first("height,mass\n1.7,60\n1.8,72.5\n1.6,55")[0]).toBe("scatter");
    expect(first("id,mass\n1,60\n2,72\n3,55\n4,80")).toEqual([
      "histogram",
      "mass",
      null,
      null,
    ]);
    expect(
      first("day,plot,yield\n1,A,2.1\n2,A,3.4\n3,A,4\n1,B,1.2\n2,B,2\n3,B,3"),
    ).toEqual(["line", "day", "yield", "plot"]);
    expect(first("answer\nyes\nno\nyes")).toEqual(["bars", "answer", null, null]);
  });

  it("keeps what still fits when the kind changes", () => {
    const box = suggest(BIRDS);
    const bars = designFor("bars", BIRDS, box);
    expect(bars).toMatchObject({ x: box.x, y: box.y, error: "ci" });
    expect(designFor("histogram", BIRDS, box)).toMatchObject({ x: box.y, y: null });
    const back = designFor("box", BIRDS, designFor("histogram", BIRDS, box));
    expect(needsOf(chartOf(BIRDS, back))).toEqual([]);
    expect(back.y).toBe(box.y);
    for (const kind of ["bars", "box", "histogram", "scatter", "line"] as const)
      expect(planOf(chartOf(BIRDS, designFor(kind, BIRDS, box)))).not.toBeNull();
  });
});

describe("a chart", () => {
  it("counts what it leaves out", () => {
    const plan = planOf(
      chartOf(BIRDS, { kind: "box", x: id("species"), y: id("mass") }),
    )!;
    expect([plan.used, plan.out]).toEqual([24, 1]);
    expect(plan.lines.map(({ group, n, missing }) => [group, n, missing])).toEqual([
      ["Adelie", 12, 0],
      ["Gentoo", 12, 1],
    ]);
    expect(plan.alt).toMatch(
      /^Box plot of mass by species\. Adelie: median [\d,]+, n = 12;/,
    );
  });

  it("starts bars at 0, whatever someone chose", () => {
    const plan = planOf(
      chartOf(BIRDS, { x: id("species"), y: id("mass"), from: 3000, to: 9000 }),
    )!;
    expect(plan.up).toMatchObject({ from: 0, to: 9000 });
    expect(plan.up.label).toBe("mass, mean");
  });

  it("adds shares up to 100", () => {
    const plan = planOf(
      chartOf(BIRDS, {
        x: id("species"),
        color: id("sex"),
        bars: "shares",
        values: true,
      }),
    )!;
    const tops = plan.items.flatMap((item) => (item.is === "bar" ? [item.to] : []));
    expect(tops).toEqual([50, 100, 50, 100]);
  });

  it("puts bars below 0 under the line", () => {
    const columns = table("a,b\nx,-2\ny,3");
    const { drawn } = made(
      chartOf(columns, { x: columns[0].id, y: columns[1].id, values: true }),
    )!;
    const [low, high] = drawn.spots;
    expect(low.top).toBeCloseTo(high.bottom, 6);
  });

  it("puts each value in one bar of a histogram", () => {
    for (const values of [
      [1, 2, 3, 4, 5, 5],
      [0.1, 0.2, 0.30000000000000004, 1],
      [7],
      [0, 100],
    ]) {
      const columns = table(`v\n${values.join("\n")}`);
      const plan = planOf(chartOf(columns, { kind: "histogram", x: columns[0].id }))!;
      const counts = plan.items.map((item) =>
        item.is === "bin" ? item.high - item.low : 0,
      );
      expect(counts.reduce((sum, one) => sum + one, 0)).toBe(values.length);
    }
  });

  it("orders groups by size without changing their colors", () => {
    const design = {
      x: id("species"),
      y: id("mass"),
      color: id("species"),
      order: "size",
    } as const;
    const plan = planOf(chartOf(BIRDS, design))!;
    expect(plan.across).toMatchObject({
      groups: [{ name: "Gentoo" }, { name: "Adelie" }],
    });
    const colors = plan.items.flatMap((item) =>
      item.is === "bar" ? [item.color] : [],
    );
    expect(colors).toEqual([1, 0]);
  });

  it("says what it misses", () => {
    expect(needsOf(chartOf(BIRDS, { kind: "scatter", x: id("mass") }))).toEqual(["y"]);
    expect(planOf(chartOf(BIRDS, { kind: "box", y: id("species") }))).toBeNull();
    expect(planOf(chartOf(table("a,b\nx,\ny,"), {}))).toBeNull();
  });

  it("stays within its size, in every kind and direction", () => {
    const box = suggest(BIRDS);
    for (const kind of ["bars", "box", "histogram", "scatter", "line"] as const)
      for (const sideways of [false, true])
        for (const size of ["column", "slide"] as const) {
          const design = {
            ...designFor(kind, BIRDS, { ...box, color: id("sex") }),
            sideways,
            counts: true,
            values: true,
          };
          const own = made({
            ...chartOf(BIRDS, design),
            style: { ...NO_STYLE, size },
          })!;
          const svg = toSvg(own);
          expect(svg).not.toMatch(/NaN|undefined|Infinity/);
          for (const mark of own.drawn.marks) {
            const points =
              mark.is === "line"
                ? mark.points
                : mark.is === "area"
                  ? mark.rings.flat()
                  : [mark.at];
            for (const { x, y } of points) {
              expect(x).toBeGreaterThanOrEqual(0);
              expect(x).toBeLessThanOrEqual(own.drawn.width + 0.01);
              expect(y).toBeGreaterThanOrEqual(0);
              expect(y).toBeLessThanOrEqual(own.drawn.height + 0.01);
            }
          }
        }
  });

  it("breaks long names and says when they don't fit", () => {
    const columns = table(
      `q,n\n${["I feel at home at my university", "Internationalization", "My supervisor has time"].map((one, n) => `${one},${n + 1}`).join("\n")}`,
    );
    const design = suggest(columns);
    expect(design.sideways).toBe(true);
    const plan = planOf(chartOf(columns, { ...design, sideways: false }))!;
    const narrow = layoutOf(plan, NO_STYLE, { width: 200, height: 200, size: 12 });
    expect(narrow.cut).toBe(true);
    expect(layoutOf(plan, NO_STYLE, { width: 900, height: 300, size: 12 }).cut).toBe(
      false,
    );
  });

  it("draws many rows quickly", () => {
    const rows = Array.from(
      { length: 10_000 },
      (_, n) => `g${n % 3},${(n * 7919) % 1000}`,
    );
    const columns = table(`g,v\n${rows.join("\n")}`);
    const start = performance.now();
    made(
      chartOf(columns, {
        kind: "box",
        x: columns[0].id,
        y: columns[1].id,
        points: true,
      }),
    );
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe("files", () => {
  const chart = chartOf(BIRDS, {
    ...suggest(BIRDS),
    counts: true,
  });
  const same = ({ id: _, ...rest }: Chart) => rest;

  it("hold the table only when they are given it", () => {
    const own = made(chart)!;
    const kept = keptOf(chart);
    for (const file of [
      toSvg(own, kept),
      toPdf(own, kept),
      `% ${kept}\n${texOf(own)}`,
    ]) {
      const found = chartIn(file);
      expect(found && same(found)).toEqual(same(chart));
    }
    expect(chartIn(toSvg(own))).toBeNull();
    expect(chartIn(toPdf(own))).toBeNull();
    expect(toSvg(own)).toContain('role="img" aria-label="Box plot of mass by species.');
  });

  it("fit in a link", () => {
    expect(same(fromLink(toLink(chart))!)).toEqual(same(chart));
    expect(fromLink(toLink(chart).slice(0, -20))).toBeNull();
    expect(fromLink("nonsense")).toBeNull();
  });

  it("are checked when they come from outside", () => {
    expect(readChart({ columns: [], design: {} })).toBeNull();
    expect(readChart(null)).toBeNull();
    const odd = readChart({
      columns: [
        { name: 3, cells: [1, "a"] },
        "x",
        { id: "b", type: "number", cells: ["1"] },
      ],
      design: { kind: "pie", x: "b", y: "gone", bins: 1e9, from: "0" },
      style: { size: "constructor", palette: 3 },
    })!;
    expect(odd.columns.map(({ name, cells }) => [name, cells])).toEqual([
      ["", ["", "a"]],
      ["", ["1"]],
    ]);
    expect(odd.design).toMatchObject({
      kind: "bars",
      x: "b",
      y: null,
      bins: 100,
      from: null,
    });
    expect(odd.style).toEqual(NO_STYLE);
  });

  it("are LaTeX with the same places as the picture", () => {
    const columns = table("group_1,50% of all\nA & B,2\nC,4");
    const own = made(chartOf(columns, { x: columns[0].id, y: columns[1].id }))!;
    const tex = texOf(own);
    expect(tex).toContain("xticklabels={{A \\& B},{C}}");
    expect(tex).toContain("ylabel={50\\% of all}");
    // The first bar goes from 0 to 2, around the middle of the first group.
    expect(tex).toMatch(
      /\\fill\[chartA\] \(axis cs:0\.\d+,0\) -- \(axis cs:0\.\d+,0\) -- \(axis cs:0\.\d+,2\)/,
    );
    expect(tex).toContain("ymin=0, ymax=4");
  });

  it("say which letters a PDF can't show", () => {
    const columns = table("a,b\n中文,2\nÉcole,4");
    expect(
      lostIn(made(chartOf(columns, { x: columns[0].id, y: columns[1].id }))!),
    ).toEqual(["中", "文"]);
  });
});
