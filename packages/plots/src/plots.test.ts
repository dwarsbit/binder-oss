import { describe, expect, it } from "vitest";
import { levelLines, shadeOf, simplified } from "./contour.js";
import { lookOf, toPdf, toSvg } from "./draw.js";
import { pack, unpack } from "./kept.js";
import {
  frameOf,
  withLegend,
  type Named,
  type Outline,
  type Picture,
} from "./picture.js";
import { pictureTex, textTex } from "./tex.js";
import { ticksOf } from "./ticks.js";
import { traced } from "./trace.js";

const look = lookOf("#1A8458");
const frame = frameOf(
  { width: 720, height: 280 },
  { from: 0, to: 10, label: "t (min)" },
  { from: -5, to: 5, label: "" },
);
const at = (x: number, y: number) => ({ x: frame.toX(x), y: frame.toY(y) });
const full: Picture = {
  ...frame,
  areas: [{ color: 1, rings: [[at(0, 0), at(5, 0), at(5, 5)]] }],
  lines: [
    { color: 0, dashed: false, pieces: [[at(0, 0), at(10, 5)]] },
    { color: 1, dashed: true, pieces: [[at(0, 2), at(10, 2)]] },
  ],
  dots: [
    { color: 2, at: at(1, 1), open: false },
    { color: 0, at: at(2, 2), open: true },
  ],
  marks: [],
  notes: [{ at: at(4, 2), text: "12.5" }],
  equal: false,
};
const named: Named[] = [
  { color: 0, sign: "line", tex: "\\frac{x}{2}" },
  { color: 1, sign: "dashed", tex: "2", plain: "2" },
  { color: 2, sign: "dot", tex: "T" },
];

it("has round numbers along its sides", () => {
  const labels = (to: number, count: number) =>
    ticksOf(0, to, count).map(({ label }) => label);
  expect(labels(1, 5)).toEqual(["0", "0.2", "0.4", "0.6", "0.8", "1"]);
  expect(labels(10, 4)).toEqual(["0", "2.5", "5", "7.5", "10"]);
  expect(frame.zero).toEqual({ x: frame.toX(0), y: frame.toY(0) });
});

it("breaks a line where the function does", () => {
  expect(traced((x) => 1 / x, [-5, 5], [-5, 5])).toHaveLength(2);
  expect(traced((x) => x, [-5, 5], [-5, 5])).toHaveLength(1);
});

describe("a function of two numbers", () => {
  const circle = (x: number, y: number) => x * x + y * y - 4;
  const lines = (f: (x: number, y: number) => number) =>
    levelLines(f, [-6, 6], [-3, 3], 240, 120);

  it("is followed where it is 0", () => {
    const [ring, ...others] = lines(circle);
    expect(others).toHaveLength(0);
    expect(ring[0]).toEqual(ring.at(-1));
    for (const { x, y } of ring) expect(Math.hypot(x, y)).toBeCloseTo(2, 5);
    // A curve that leaves the picture ends at its edge.
    const [line] = lines((x, y) => x - 2 * y);
    expect(Math.abs(line[0].x)).toBeCloseTo(6, 6);
  });

  it("has no line at a pole, a jump, or the edge of where it exists", () => {
    expect(lines((x) => 1 / (x - 0.013))).toEqual([]);
    expect(lines((x) => Math.floor(x + 0.013) + 0.5)).toEqual([]);
    expect(lines((x) => Math.sqrt(x) + 1)).toEqual([]);
  });

  it("is shaded where it is above 0", () => {
    const size = (ring: { x: number; y: number }[]) =>
      Math.abs(
        ring.slice(1).reduce((sum, b, n) => sum + ring[n].x * b.y - b.x * ring[n].y, 0),
      ) / 2;
    const [disk] = shadeOf((x, y) => -circle(x, y), [-6, 6], [-3, 3], 240, 120);
    expect(size(disk)).toBeCloseTo(4 * Math.PI, 1);
    // All but the disk: the edge of the picture, and the hole.
    const around = shadeOf(circle, [-6, 6], [-3, 3], 240, 120).map(size);
    expect(around.toSorted((a, b) => b - a)[0]).toBeCloseTo(72, 6);
    expect(around).toHaveLength(2);
    const [half] = shadeOf((x) => Math.sqrt(x) + 1, [-6, 6], [-3, 3], 240, 120);
    expect(size(half)).toBeCloseTo(36, 1);
  });

  it("needs few points for a straight line", () => {
    const line = Array.from({ length: 50 }, (_, n) => ({
      x: n,
      y: n < 25 ? 0 : n - 24,
    }));
    expect(simplified(line)).toHaveLength(3);
  });
});

describe("a picture", () => {
  it("draws everything in it, and keeps what it is given", () => {
    const svg = toSvg(full, look, "kept <1>");
    expect(svg).toContain("<metadata>kept &lt;1&gt;</metadata>");
    expect(svg).toContain('fill="#2454A5" fill-opacity="0.16" fill-rule="evenodd"');
    expect(svg).toContain('fill="#fff" stroke="#1A8458" stroke-width="2"');
    expect(svg).toContain(">12.5</text>");
    expect(svg).not.toMatch(/NaN|undefined/);
    const pdf = new TextDecoder("latin1").decode(toPdf(full, look, "kept (1)"));
    expect(pdf).toContain("/Keywords (kept \\(1\\))");
    expect(pdf).toContain("/ExtGState << /A1 << /ca 0.16 >> >>");
  });

  it("says what is what when there is more than one thing", () => {
    const box: Outline = {
      path: [["M", 0, 0], ["L", 1, 0], ["C", 1, 0, 1, -1, 0, -1], ["Z"]],
      width: 3,
      up: 1,
      down: 0.2,
    };
    const set = (tex: string) => (tex.includes("frac") ? box : null);
    const own = withLegend(full, named, set);
    expect(own.height).toBeGreaterThan(full.height);
    expect(own.legend!.map(({ name }) => name)).toEqual([box, "2", "T"]);
    expect(toSvg(own, look)).toMatch(/<path fill="#1c1917" d="M[\d.]+ [\d.]+L/);
    expect(withLegend(full, named.slice(0, 1), set).legend).toBeUndefined();
    // Names that don't fit beside each other go on more rows.
    const wide = withLegend(full, named, () => ({ ...box, width: 30 }));
    expect(new Set(wide.legend!.map((one) => one.at.y)).size).toBe(3);
  });

  it("is written for LaTeX", () => {
    const tex = pictureTex(full, look, named);
    expect(tex).toContain("xlabel={t (min)}");
    expect(tex).toContain(
      "\\fill[curve2, fill opacity=0.16, even odd rule] (axis cs:0,0) -- (axis cs:5,0) -- (axis cs:5,5) -- cycle;",
    );
    expect(tex).toContain(
      "\\addplot[only marks, mark=*, curve1, mark options={fill=white}, forget plot] coordinates {(2,2)};",
    );
    expect(tex).toContain("\\addlegendimage{only marks, mark=*, curve3}");
    expect(tex).toContain("at (axis cs:4,2) {12.5};");
    expect(pictureTex(full, look, [])).not.toMatch(/legend|forget/);
  });
});

it("escapes text for LaTeX, but not its formulas", () => {
  expect(textTex("50% of $x_1$ & a_b\\")).toBe(
    "50\\% of $x_1$ \\& a\\_b\\textbackslash{}",
  );
});

it("keeps the work behind a picture in its file", () => {
  const work = { name: "Café (π)", rows: [1, 2] };
  const kept = pack("chart", work);
  for (const file of [toSvg(full, look, kept), toPdf(full, look, kept), `% ${kept}`])
    expect(unpack("chart", file)).toEqual(work);
  expect(unpack("sheet", toSvg(full, look, kept))).toBeNull();
  expect(unpack("chart", "chart:AAAA")).toBeNull();
});
