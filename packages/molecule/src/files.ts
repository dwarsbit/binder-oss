// A drawing as files and links. Those hold the drawing itself, so that Molecule opens them again.

import {
  escaped,
  hasLetters,
  pack,
  pdfOf,
  svgOf,
  svgStart,
  unpack,
  type Paper,
} from "@scholarkit/plots";
import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";
import { drawn, ON_PAPER, SIZES, type Drawn, type Handed } from "./draw.js";
import type { Drawing } from "./model.js";
import { readDrawing } from "./open.js";
import { texOf } from "./tex.js";

const NAME = "scholarkit-molecule";
const MOST = 1_000_000;

/** With short ids, which take less room and are the same for the same drawing. */
export function renumbered(drawing: Drawing): Drawing {
  const own = new Map<string, string>();
  const to = (id: string) => {
    const known = own.get(id) ?? own.size.toString(36);
    own.set(id, known);
    return known;
  };
  const place = (one: Drawing["curves"][number]["from"]) =>
    "atom" in one ? { atom: to(one.atom) } : { bond: to(one.bond) };
  const named = <T extends { id: string }>(all: T[]) =>
    all.map((one) => ({ ...one, id: to(one.id) }));
  return {
    ...drawing,
    id: "",
    atoms: named(drawing.atoms),
    bonds: named(drawing.bonds).map((bond) => ({
      ...bond,
      a: to(bond.a),
      b: to(bond.b),
    })),
    arrows: named(drawing.arrows),
    notes: named(drawing.notes),
    curves: named(drawing.curves).map((curve) => ({
      ...curve,
      from: place(curve.from),
      to: place(curve.to),
    })),
    parts: drawing.parts.map((part) => ({ ...part, atom: to(part.atom) })),
  };
}

/** A drawing as one line of plain text, to go along in a file. */
export const keptOf = (drawing: Drawing): string => pack(NAME, renumbered(drawing));

/** The drawing in a file we made, or null: a picture, a PDF or LaTeX code. */
export const drawingIn = (file: string | Uint8Array): Drawing | null =>
  readDrawing(unpack(NAME, file, MOST));

/** A drawing as the end of a link: the whole of it, so nothing is kept on a server. */
export function toLink(drawing: Drawing): string {
  let text = "";
  for (const byte of zlibSync(strToU8(JSON.stringify(renumbered(drawing))), {
    level: 9,
  }))
    text += String.fromCharCode(byte);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** The drawing in a link, or null when it isn't one of ours or was cut short. */
export function fromLink(link: string): Drawing | null {
  try {
    const text = atob(link.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
    // A buffer of a fixed size: a small link can't unpack to more.
    return readDrawing(
      JSON.parse(strFromU8(unzlibSync(bytes, { out: new Uint8Array(MOST) }))),
    );
  } catch {
    return null;
  }
}

/** A drawing on paper, with a little room around it. */
export interface Page extends Paper {
  drawn: Drawn;
}

/** In pixels. */
const ROOM = 4;

export function pageOf(drawing: Drawing, handed?: Handed): Page {
  const own = drawn(drawing, { handed });
  const { x, y, width, height } = own.box;
  const [w, h] = [Math.ceil(width + 2 * ROOM), Math.ceil(height + 2 * ROOM)];
  const by = { x: ROOM - x, y: ROOM - y };
  const at = (point: { x: number; y: number }) => ({
    x: point.x + by.x,
    y: point.y + by.y,
  });
  return {
    width: w,
    height: h,
    area: { left: 0, top: 0, right: w, bottom: h },
    face: "sans",
    size: (SIZES[drawing.look.style].letters * 96) / 72,
    color: ON_PAPER.paper,
    drawn: {
      ...own,
      marks: own.marks.map((mark) =>
        mark.is === "line"
          ? { ...mark, points: mark.points.map(at) }
          : mark.is === "area"
            ? { ...mark, rings: mark.rings.map((ring) => ring.map(at)) }
            : { ...mark, at: at(mark.at) },
      ),
    },
  };
}

/**
 * As a picture. `alt` says what is in it; `kept` is the drawing, for opening it again. With a
 * `scale` it shows larger than on paper.
 */
export function toSvg(page: Page, alt: string, kept?: string, scale = 1): string {
  const [width, height] = [page.width, page.height];
  const start = svgStart(width, height, kept, page)
    .replace("<svg ", `<svg role="img" aria-label="${escaped(alt)}" `)
    // Only its size on the page changes: what is in it keeps its own measure.
    .replace(
      `width="${width}" height="${height}"`,
      `width="${width * scale}" height="${height * scale}"`,
    );
  return `${start}\n<rect width="100%" height="100%" fill="#fff"/>\n${svgOf(page.drawn.marks, page)}\n</svg>`;
}

export const toPdf = (page: Page, kept?: string): Uint8Array =>
  pdfOf(page.drawn.marks, page, kept);

/** Letters that a PDF of ours can't show, such as Chinese. */
export const lostIn = ({ drawn: { marks } }: Page): string[] => [
  ...new Set(
    marks.flatMap((mark) =>
      mark.is === "text" ? [...mark.text].filter((char) => !hasLetters(char)) : [],
    ),
  ),
];

/** The first line of LaTeX code that opens again, before the drawing's name. */
export const CODE_LINE = "% Made in Molecule: ";

/** As LaTeX code in a file of its own, with the drawing in a comment for opening it again. */
export const toCode = (drawing: Drawing, handed: Handed | undefined, name: string) =>
  `${CODE_LINE}${name.replace(/\s+/g, " ").trim()}\n% ${keptOf(drawing)}\n${texOf(drawing, { handed })}\n`;
