// A chart as files and links. Those can hold the whole table, so that Chart opens them again; the
// reader is asked whether they should.

import {
  hasLetters,
  pack,
  pdfOf,
  svgOf,
  svgStart,
  unpack,
  escaped,
} from "@scholarkit/plots";
import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";
import { layoutOf, ON_PAPER, type Drawn, type Space } from "./layout.js";
import { SIZES, type Chart, type Size, type Style } from "./model.js";
import { readChart } from "./open.js";
import { planOf, type Plan } from "./plan.js";
import { toTex } from "./tex.js";
import { ENGLISH, type Words } from "./words.js";

export const NAME = "scholarkit-chart";
/** A large table takes more room than a drawing does. */
const MOST = 12_000_000;

/** A chart with its table as one line of plain text, to go along in a file. */
export const keptOf = (chart: Chart): string => pack(NAME, chart);

/** The chart in a file we made, or null: a picture, a PDF or LaTeX code. */
export const chartIn = (file: string | Uint8Array): Chart | null =>
  readChart(unpack(NAME, file, MOST));

/** A chart as the end of a link: the whole of it, so nothing is kept on a server. */
export function toLink(chart: Chart): string {
  let text = "";
  for (const byte of zlibSync(strToU8(JSON.stringify(chart)), { level: 9 }))
    text += String.fromCharCode(byte);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** The chart in a link, or null when it isn't one of ours or was cut short. */
export function fromLink(link: string): Chart | null {
  try {
    const text = atob(link.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
    // A buffer of a fixed size: a small link can't unpack to more.
    return readChart(
      JSON.parse(strFromU8(unzlibSync(bytes, { out: new Uint8Array(MOST) }))),
    );
  } catch {
    return null;
  }
}

/** Pixels in a millimeter: 96 in an inch. */
const MM = 96 / 25.4;
/** Points to pixels. */
const PT = 96 / 72;

/** The text of a chart at each size, in points: what journals ask for, and larger on a slide. */
export const LETTERS: Record<Size, number> = { column: 7, wide: 8, page: 8, slide: 14 };

export const spaceOf = ({ size, face }: Pick<Style, "size" | "face">): Space => ({
  width: Math.round(SIZES[size].width * MM * 100) / 100,
  height: Math.round(SIZES[size].height * MM * 100) / 100,
  size: Math.round(LETTERS[size] * PT * 100) / 100,
  face,
});

export interface Made {
  plan: Plan;
  drawn: Drawn;
}

/** A chart as it is on paper; null while there is nothing to draw. */
export function made(chart: Chart, words: Words = ENGLISH): Made | null {
  const plan = planOf(chart, words);
  return (
    plan && {
      plan,
      drawn: layoutOf(plan, chart.style, spaceOf(chart.style), ON_PAPER, words),
    }
  );
}

/** As a picture. `kept` is the chart itself, for opening it again. */
export function toSvg({ plan, drawn }: Made, kept?: string): string {
  const { width, height, size, face, marks } = drawn;
  const start = svgStart(width, height, kept, { size, face }).replace(
    "<svg ",
    `<svg role="img" aria-label="${escaped(plan.alt)}" `,
  );
  return `${start}\n<rect width="100%" height="100%" fill="#fff"/>\n${svgOf(marks, drawn)}\n</svg>`;
}

export const toPdf = ({ drawn }: Made, kept?: string): Uint8Array =>
  pdfOf(drawn.marks, drawn, kept);

/** Letters that a PDF of ours can't show, such as Greek with accents or Chinese. */
export const lostIn = ({ drawn }: Made): string[] => [
  ...new Set(
    drawn.marks.flatMap((mark) =>
      mark.is === "text" ? [...mark.text].filter((char) => !hasLetters(char)) : [],
    ),
  ),
];

export const texOf = ({ plan, drawn }: Made): string => toTex(plan, drawn);
