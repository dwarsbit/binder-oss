// A plot as it is drawn: places in pixels, and which color each thing has. The page, SVG, PDF and
// LaTeX all draw the same picture.

import { ticksOf, turnTicks, type Tick } from "./ticks.js";
import { wideOf } from "./times.js";

export interface Point {
  x: number;
  y: number;
}
/** What one side of a plot counts. */
export interface Side {
  from: number;
  to: number;
  label: string;
  /** With numbers such as π/2. */
  turns?: boolean;
}
/** The axes, before anything is drawn on them. */
export interface Frame {
  width: number;
  height: number;
  /** Where the lines are drawn. */
  area: { left: number; top: number; right: number; bottom: number };
  x: { from: number; to: number; ticks: Tick[]; label: string };
  y: { from: number; to: number; ticks: Tick[]; label: string };
  /** Where the other axis crosses, when 0 is in sight. */
  zero: { x: number | null; y: number | null };
  toX: (x: number) => number;
  toY: (y: number) => number;
}
export interface PlotLine {
  /** Which of the plot's colors it has. */
  color: number;
  dashed: boolean;
  /** One piece for each stretch without a gap. */
  pieces: Point[][];
}
export interface PlotArea {
  color: number;
  /** Closed lines around it. One inside another is a hole. */
  rings: Point[][];
}
export interface PlotDot {
  color: number;
  at: Point;
  /** Only its edge, for a place that doesn't belong to the line. */
  open: boolean;
}
/** A point with its place written beside it. */
export interface PlotMark {
  at: Point;
  label: string;
  /** Left of the point where there is no room on its right. */
  left: boolean;
}
/** A few words in the middle of a shade. */
export interface PlotNote {
  at: Point;
  text: string;
}
export interface Picture extends Frame {
  areas: PlotArea[];
  lines: PlotLine[];
  dots: PlotDot[];
  marks: PlotMark[];
  notes: PlotNote[];
  /** One along x is as long as one along y, so that a circle is round. */
  equal: boolean;
  /** Only in a file, where nothing else says what is what. */
  legend?: LegendName[];
}

/** About as wide as a letter on the page is. */
const LETTER = 7;

export function frameOf(
  { width, height }: { width: number; height: number },
  x: Side,
  y: Side,
): Frame {
  const ticks = (side: Side, count: number) =>
    side.turns
      ? turnTicks(side.from, side.to, count + 1)
      : ticksOf(side.from, side.to, count);
  const yTicks = ticks(y, Math.max(3, Math.round(height / 52)));
  const widest = Math.max(...yTicks.map(({ label }) => label.length), 1);
  const area = {
    left: Math.max(38, 16 + widest * LETTER),
    top: y.label ? 30 : 14,
    right: width - 16,
    bottom: height - (x.label ? 44 : 28),
  };
  const toX = (at: number) =>
    area.left + ((at - x.from) / (x.to - x.from)) * (area.right - area.left);
  const toY = (at: number) =>
    area.bottom - ((at - y.from) / (y.to - y.from)) * (area.bottom - area.top);
  return {
    width,
    height,
    area,
    x: {
      from: x.from,
      to: x.to,
      ticks: ticks(x, Math.max(3, Math.round(width / 90))),
      label: x.label,
    },
    y: { from: y.from, to: y.to, ticks: yTicks, label: y.label },
    zero: {
      x: x.from <= 0 && x.to >= 0 ? toX(0) : null,
      y: y.from <= 0 && y.to >= 0 ? toY(0) : null,
    },
    toX,
    toY,
  };
}

/** A point on the axes with a label beside it, on the side where there is room. */
export const markAt = ({ area }: Frame, at: Point, label: string): PlotMark => ({
  at,
  label,
  left: at.x + 14 + label.length * LETTER > area.right,
});

/** A formula as an outline, in parts of the text's size, its letters standing at 0, 0. */
export interface Outline {
  path: ReadonlyArray<readonly [string, ...number[]]>;
  width: number;
  up: number;
  down: number;
}
/** Sets a formula; null for one it can't set. */
export type Setter = (tex: string) => Outline | null;

/** What something in the plot is called. */
export interface Named {
  color: number;
  /** What stands before the name. */
  sign: "line" | "dashed" | "dot";
  /** The name as a formula. */
  tex: string;
  /** The same without LaTeX, where the formula can't be set. */
  plain?: string | null;
}
export interface LegendName {
  color: number;
  sign: Named["sign"];
  /** Where the letters of its name stand. */
  at: Point;
  size: number;
  /** Text when it can't be set as a formula. */
  name: Outline | string;
}

/** Of a legend: how large its names are, the piece of line before each, and the room between. */
const NAMES = { size: 13, line: 18, gap: 7, between: 22, row: 8 };

/** The picture with a list of what is in it under it, when that is more than one thing. */
export function withLegend(own: Picture, named: Named[], set: Setter): Picture {
  if (named.length < 2) return own;
  const rows: LegendName[][] = [[]];
  let x = own.area.left;
  for (const { color, sign, tex, plain } of named) {
    const name = set(tex) ?? (plain || tex);
    const long = typeof name === "string" ? wideOf(name) : name.width;
    const wide = NAMES.line + NAMES.gap + long * NAMES.size;
    if (rows.at(-1)!.length && x + wide > own.area.right) {
      rows.push([]);
      x = own.area.left;
    }
    const at = { x: x + NAMES.line + NAMES.gap, y: 0 };
    rows.at(-1)!.push({ color, sign, name, at, size: NAMES.size });
    x += wide + NAMES.between;
  }
  let { height } = own;
  for (const row of rows) {
    const most = (part: "up" | "down", least: number) =>
      Math.max(
        ...row.map(({ name }) => (typeof name === "string" ? 0 : name[part])),
        least,
      ) * NAMES.size;
    const y = height + most("up", 0.75);
    for (const one of row) one.at.y = y;
    height = y + most("down", 0.25) + NAMES.row;
  }
  return { ...own, height: Math.ceil(height), legend: rows.flat() };
}

/** The piece of line before a name in a legend. */
export const legendLine = ({ at }: LegendName): Point[] => [
  { x: at.x - NAMES.gap - NAMES.line, y: at.y - 0.3 * NAMES.size },
  { x: at.x - NAMES.gap, y: at.y - 0.3 * NAMES.size },
];
