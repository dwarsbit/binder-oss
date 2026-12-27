// A plot as a picture of its own, SVG or PDF.

import { pdfOf, svgOf, svgStart, type Mark } from "./marks.js";
import { legendLine, type Picture } from "./picture.js";

export interface Look {
  ink: string;
  quiet: string;
  grid: string;
  /** For each thing in it; a plot with more starts again. */
  colors: string[];
}

/** For paper. The first color is the app's own. The others stay apart from it and from each other in
    every app, for people with red-green color blindness too (OKLab distance 0.08 or more). */
export const lookOf = (tint: string): Look => ({
  ink: "#1c1917",
  quiet: "#6b6670",
  grid: "#e4e2e6",
  colors: [tint, "#2454A5", "#C58D04", "#6397EE", "#BC6EA3", "#7C271C"],
});

function* marksOf(picture: Picture, look: Look): Generator<Mark> {
  const { area, areas, x, y, zero, lines, dots, marks, notes, toX, toY } = picture;
  const colorAt = (color: number) => look.colors[color % look.colors.length];
  const styleOf = (color: number, dashed: boolean) => ({
    color: colorAt(color),
    width: dashed ? 1.5 : 2.25,
    ...(dashed ? { dash: [5, 4] } : {}),
  });
  for (const { at } of y.ticks)
    yield {
      is: "line",
      points: [
        { x: area.left, y: toY(at) },
        { x: area.right, y: toY(at) },
      ],
      color: look.grid,
      width: 1,
    };
  for (const { color, rings } of areas)
    if (rings.length) yield { is: "area", rings, color: colorAt(color), clipped: true };
  if (zero.y !== null)
    yield {
      is: "line",
      points: [
        { x: area.left, y: zero.y },
        { x: area.right, y: zero.y },
      ],
      color: look.quiet,
      width: 1,
    };
  if (zero.x !== null)
    yield {
      is: "line",
      points: [
        { x: zero.x, y: area.top },
        { x: zero.x, y: area.bottom },
      ],
      color: look.quiet,
      width: 1,
    };
  for (const { at, label } of y.ticks)
    yield {
      is: "text",
      at: { x: area.left - 8, y: toY(at) + 4 },
      text: label,
      color: look.quiet,
      anchor: "end",
    };
  for (const { at, label } of x.ticks)
    yield {
      is: "text",
      at: { x: toX(at), y: area.bottom + 18 },
      text: label,
      color: look.quiet,
      anchor: "middle",
    };
  if (x.label)
    yield {
      is: "text",
      at: { x: area.right, y: area.bottom + 36 },
      text: x.label,
      color: look.quiet,
      anchor: "end",
    };
  if (y.label)
    yield {
      is: "text",
      at: { x: 4, y: 14 },
      text: y.label,
      color: look.quiet,
      anchor: "start",
    };
  for (const { color, dashed, pieces } of lines)
    for (const points of pieces)
      yield {
        is: "line",
        points,
        ...styleOf(color, dashed),
        clipped: true,
      };
  for (const { at, color, open } of dots)
    yield { is: "dot", at, color: colorAt(color), open };
  for (const { at, label, left } of marks) {
    yield { is: "dot", at, color: look.colors[0] };
    yield {
      is: "text",
      at: { x: at.x + (left ? -10 : 10), y: at.y - 8 },
      text: label,
      color: look.ink,
      anchor: left ? "end" : "start",
      bold: true,
    };
  }
  for (const { at, text } of notes)
    yield {
      is: "text",
      at: { x: at.x, y: at.y + 4 },
      text,
      color: look.ink,
      anchor: "middle",
      bold: true,
      clear: true,
    };
  for (const one of picture.legend ?? []) {
    const { at, size, name, color, sign } = one;
    const [from, to] = legendLine(one);
    yield sign === "dot"
      ? { is: "dot", at: { x: (from.x + to.x) / 2, y: from.y }, color: colorAt(color) }
      : { is: "line", points: [from, to], ...styleOf(color, sign === "dashed") };
    yield typeof name === "string"
      ? { is: "text", at, text: name, color: look.ink, anchor: "start" }
      : { is: "outline", at, size, path: name.path, color: look.ink };
  }
}

export const toSvg = (picture: Picture, look: Look, kept?: string): string =>
  `${svgStart(picture.width, picture.height, kept)}\n${svgMarks(picture, look)}\n</svg>`;

/** A plot's own part of an SVG. Plots in one picture each need an id for their edge. */
export const svgMarks = (picture: Picture, look: Look, id?: string): string =>
  svgOf(marksOf(picture, look), picture, id);

export const toPdf = (picture: Picture, look: Look, kept?: string): Uint8Array =>
  pdfOf(marksOf(picture, look), picture, kept);
