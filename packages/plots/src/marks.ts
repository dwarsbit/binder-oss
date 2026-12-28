// The writers behind every picture: marks at their places in pixels, as SVG and as PDF. The PDF has
// the fonts every reader has, Times or Helvetica with Symbol, so it stays small and sharp in a paper.

import { strToU8, zlibSync } from "fflate";
import type { Outline, Point } from "./picture.js";
import { charOf, wideOf, type Face } from "./times.js";

export type Mark =
  | {
      is: "line";
      points: Point[];
      color: string;
      width: number;
      dash?: number[];
      /** With round ends, for lines that meet. */
      round?: boolean;
      clipped?: boolean;
    }
  | {
      is: "area";
      rings: Point[][];
      color: string;
      /** How much of its color it has; a shade when it isn't said. */
      cover?: number;
      clipped?: boolean;
    }
  | {
      is: "dot";
      at: Point;
      color: string;
      /** Only its edge. */
      open?: boolean;
      size?: number;
      /** How much of its color it has. A dot that shows what is under it has no edge. */
      cover?: number;
    }
  | { is: "outline"; at: Point; size: number; path: Outline["path"]; color: string }
  | {
      is: "text";
      at: Point;
      text: string;
      color: string;
      anchor: "start" | "middle" | "end";
      bold?: boolean;
      /** Its size, when it isn't that of the picture. */
      size?: number;
      /** With paper around the letters, so that they read on a line too. */
      clear?: boolean;
    };

/** What the marks stand on. */
export interface Paper {
  width: number;
  height: number;
  /** Where the marks that are clipped show. */
  area: { left: number; top: number; right: number; bottom: number };
  /** The size of its text. */
  size?: number;
  face?: Face;
  /** White, unless it is on a screen with something else behind it. */
  color?: string;
}

const SIZE = 12;
/** How much of its color a shade has. */
export const SHADE = 0.16;
const WHITE = "#fff";

const FAMILIES: Record<Face, string> = {
  serif: "'Times New Roman', Times, serif",
  sans: "Helvetica, Arial, sans-serif",
};

/** An outline's steps at their size and place, x and y in turn. */
export const placed = (
  path: Outline["path"],
  size: number,
  { x, y }: Point,
): Array<[string, number[]]> =>
  path.map(([step, ...rest]) => [
    step,
    rest.map((one, n) => round(one * size + (n % 2 ? y : x))),
  ]);

const round = (value: number) => Math.round(value * 100) / 100;
export const escaped = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const pathOf = (points: Point[]) =>
  points.map(({ x, y }, n) => `${n ? "L" : "M"}${round(x)} ${round(y)}`).join("");

/** The start of a picture as SVG, with what the file keeps for the app that opens it again. */
export const svgStart = (
  width: number,
  height: number,
  kept?: string,
  { size = SIZE, face = "serif" }: Pick<Paper, "size" | "face"> = {},
): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FAMILIES[face]}" font-size="${size}">${kept ? `\n<metadata>${escaped(kept)}</metadata>` : ""}`;

const coverOf = (cover: number) => (cover < 1 ? ` fill-opacity="${cover}"` : "");

/** The marks as the inside of an SVG. Two in one picture each need an id for their edge. */
export function svgOf(marks: Iterable<Mark>, paper: Paper, id = "area"): string {
  const { area, color: white = WHITE } = paper;
  const out = [
    `<clipPath id="${id}"><rect x="${round(area.left)}" y="${round(area.top)}" width="${round(area.right - area.left)}" height="${round(area.bottom - area.top)}"/></clipPath>`,
  ];
  const clip = (mark: { clipped?: boolean }) =>
    mark.clipped ? ` clip-path="url(#${id})"` : "";
  for (const mark of marks)
    if (mark.is === "line")
      out.push(
        `<path d="${pathOf(mark.points)}" fill="none" stroke="${mark.color}" stroke-width="${round(mark.width)}" stroke-linejoin="round"${mark.round ? ' stroke-linecap="round"' : ""}${mark.dash ? ` stroke-dasharray="${mark.dash.join(" ")}"` : ""}${clip(mark)}/>`,
      );
    else if (mark.is === "area")
      out.push(
        `<path d="${mark.rings.map((ring) => `${pathOf(ring)}Z`).join("")}" fill="${mark.color}"${coverOf(mark.cover ?? SHADE)} fill-rule="evenodd"${clip(mark)}/>`,
      );
    else if (mark.is === "dot") {
      const { at, color, open, size = open ? 3.5 : 4, cover } = mark;
      const look = open
        ? `fill="${white}" stroke="${color}" stroke-width="2"`
        : cover === undefined
          ? `fill="${color}" stroke="${white}" stroke-width="1.5"`
          : `fill="${color}"${coverOf(cover)}`;
      out.push(
        `<circle cx="${round(at.x)}" cy="${round(at.y)}" r="${round(size)}" ${look}/>`,
      );
    } else if (mark.is === "outline")
      out.push(
        `<path fill="${mark.color}" d="${placed(mark.path, mark.size, mark.at)
          .map(([step, at]) => step + at.join(" "))
          .join("")}"/>`,
      );
    else
      out.push(
        `<text x="${round(mark.at.x)}" y="${round(mark.at.y)}" fill="${mark.color}" text-anchor="${mark.anchor}"${mark.bold ? ' font-weight="bold"' : ""}${mark.size ? ` font-size="${round(mark.size)}"` : ""}${mark.clear ? ` stroke="${white}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"` : ""}>${escaped(mark.text)}</text>`,
      );
  return out.join("\n");
}

/** Pixels to points. */
const POINT = 0.75;

export function pdfOf(
  marks: Iterable<Mark>,
  { width, height, area, size: letters = SIZE, face = "serif" }: Paper,
  kept?: string,
): Uint8Array {
  // PDF counts from the bottom left, up. This turns the page to count as we do.
  const out = [`${POINT} 0 0 ${-POINT} 0 ${round(height * POINT)} cm 1 j`];
  const steps = (points: Point[]) =>
    points.map(({ x, y }, n) => `${round(x)} ${round(y)} ${n ? "l" : "m"}`).join(" ");
  const edge = `${round(area.left)} ${round(area.top)} ${round(area.right - area.left)} ${round(area.bottom - area.top)} re W n`;
  const clip = (mark: { clipped?: boolean }) => (mark.clipped ? ` ${edge}` : "");
  // How much of their color things have, each under a name of its own.
  const covers = new Map<number, string>();
  const covered = (cover: number) => {
    const name = covers.get(cover) ?? `/A${covers.size + 1}`;
    covers.set(cover, name);
    return `${name} gs`;
  };
  for (const mark of marks) {
    if (mark.is === "area") {
      const rings = mark.rings.map((ring) => `${steps(ring)} h`).join(" ");
      out.push(
        `q${clip(mark)} ${covered(mark.cover ?? SHADE)} ${colorOf(mark.color)} rg ${rings} f* Q`,
      );
    } else if (mark.is === "line") {
      out.push(
        `q${clip(mark)} ${colorOf(mark.color)} RG ${round(mark.width)} w${mark.round ? " 1 J" : ""} [${(mark.dash ?? []).join(" ")}] 0 d ${steps(mark.points)} S Q`,
      );
    } else if (mark.is === "dot") {
      const { open, cover, size = open ? 3.5 : 4 } = mark;
      const color = colorOf(mark.color);
      const p = (x: number, y: number) =>
        `${round(mark.at.x + x * size)} ${round(mark.at.y + y * size)}`;
      const k = 0.5523;
      const circle = `${p(1, 0)} m ${p(1, k)} ${p(k, 1)} ${p(0, 1)} c ${p(-k, 1)} ${p(-1, k)} ${p(-1, 0)} c ${p(-1, -k)} ${p(-k, -1)} ${p(0, -1)} c ${p(k, -1)} ${p(1, -k)} ${p(1, 0)} c h`;
      out.push(
        open
          ? `1 1 1 rg ${color} RG 2 w ${circle} B`
          : cover === undefined
            ? `1 1 1 RG ${color} rg 1.5 w ${circle} B`
            : `q ${covered(cover)} ${color} rg ${circle} f Q`,
      );
    } else if (mark.is === "outline") {
      const path = placed(mark.path, mark.size, mark.at).map(([step, at]) =>
        step === "Z" ? "h" : `${at.join(" ")} ${step.toLowerCase()}`,
      );
      out.push(`${colorOf(mark.color)} rg ${path.join(" ")} f`);
    } else {
      const size = mark.size ?? letters;
      const wide = wideOf(mark.text, face) * size;
      const start =
        mark.at.x -
        (mark.anchor === "end" ? wide : mark.anchor === "middle" ? wide / 2 : 0);
      // First the paper around the letters, then the letters.
      for (const drawn of mark.clear ? ["1 1 1 RG 3 w 1 Tr", "0 Tr"] : ["0 Tr"]) {
        let x = start;
        for (const char of mark.text) {
          const { code, symbol, width: own } = charOf(char, face);
          out.push(
            `BT ${drawn} ${colorOf(mark.color)} rg /${symbol ? "S" : mark.bold ? "B" : "T"} ${round(size)} Tf 1 0 0 -1 ${round(x)} ${round(mark.at.y)} Tm <${code.toString(16).padStart(2, "0")}> Tj ET`,
          );
          x += own * size;
        }
      }
    }
  }
  const content = zlibSync(strToU8(out.join("\n")));
  const font = (name: string, encoding = " /Encoding /WinAnsiEncoding") =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${name}${encoding} >>`;
  const states = [...covers].map(([cover, name]) => `${name} << /ca ${cover} >>`);
  return fileOf(
    [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${round(width * POINT)} ${round(height * POINT)}] /Contents 4 0 R /Resources << /Font << /T 5 0 R /B 6 0 R /S 7 0 R >> /ExtGState << ${states.join(" ")} >> >> >>`,
      [`<< /Length ${content.length} /Filter /FlateDecode >>`, content],
      font(face === "sans" ? "Helvetica" : "Times-Roman"),
      font(face === "sans" ? "Helvetica-Bold" : "Times-Bold"),
      font("Symbol", ""),
      ...(kept ? [`<< /Keywords (${kept.replace(/[\\()]/g, "\\$&")}) >>`] : []),
    ],
    kept ? 8 : null,
  );
}

const colorOf = (hex: string) =>
  [1, 3, 5].map((at) => round(parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ");

function fileOf(
  objects: Array<string | [string, Uint8Array]>,
  info: number | null,
): Uint8Array {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? strToU8(part, true) : part;
    chunks.push(bytes);
    size += bytes.length;
  };
  write("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  const places = objects.map((object, n) => {
    const place = size;
    write(`${n + 1} 0 obj\n`);
    if (typeof object === "string") write(object);
    else {
      write(`${object[0]}\nstream\n`);
      write(object[1]);
      write("\nendstream");
    }
    write("\nendobj\n");
    return place;
  });
  const table = size;
  write(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((place) => `${String(place).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${info ? ` /Info ${info} 0 R` : ""} >>\nstartxref\n${table}\n%%EOF\n`,
  );
  const file = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    file.set(chunk, offset);
    offset += chunk.length;
  }
  return file;
}
