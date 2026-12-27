// A plot in pgfplots, from the same picture that the page shows.

import type { Look } from "./draw.js";
import type { Named, Picture, Point } from "./picture.js";

const SPECIAL: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};
/** Plain text for LaTeX. What stands between dollar signs is a formula already. */
export const textTex = (text: string): string =>
  text
    .split(/(\$[^$\n]+\$)/)
    .map((part, n) =>
      n % 2 === 1
        ? part
        : part.replace(/[\\~^&%$#_{}]/g, (sign) => SPECIAL[sign] ?? `\\${sign}`),
    )
    .join("");

/** Signs in our own labels that a font for text may lack. */
const labelTex = (text: string): string =>
  textTex(text).replace(/[−π]/g, (sign) => (sign === "−" ? "$-$" : "$\\pi$"));

/** Every third point is plenty on paper. */
const thinned = (points: Point[]): Point[] =>
  points.length < 90
    ? points
    : points.filter((_, n) => n % 3 === 0 || n === points.length - 1);

/** The picture as a tikzpicture, with a legend when it holds more than one thing. */
export function pictureTex(picture: Picture, look: Look, named: Named[]): string {
  const { x, y, areas, lines, dots, marks, notes, area, equal } = picture;
  const asX = (at: number) =>
    x.from + ((at - area.left) / (area.right - area.left)) * (x.to - x.from);
  const asY = (at: number) =>
    y.from + ((area.bottom - at) / (area.bottom - area.top)) * (y.to - y.from);
  const number = (value: number) => String(Number(value.toPrecision(5)));
  const place = (at: Point) => `(${number(asX(at.x))},${number(asY(at.y))})`;
  const { colors } = look;
  const colorOf = (color: number) => `curve${(color % colors.length) + 1}`;
  const used = new Set(
    [0, ...[...areas, ...lines, ...dots, ...named].map(({ color }) => color)].map(
      (color) => color % colors.length,
    ),
  );
  // Under the axis, where it covers no curve.
  const legend =
    named.length > 1
      ? `, legend style={at={(0.5,${x.label ? -0.24 : -0.14})}, anchor=north, draw=none, legend columns=-1, /tikz/every even column/.append style={column sep=1em}}`
      : "";
  const out = [
    "% \\usepackage{pgfplots} \\pgfplotsset{compat=1.18}",
    "\\begin{tikzpicture}",
    ...[...used]
      .toSorted((a, b) => a - b)
      .map(
        (color) =>
          `  \\definecolor{${colorOf(color)}}{HTML}{${colors[color].slice(1).toUpperCase()}}`,
      ),
    `  \\begin{axis}[width=\\linewidth, height=0.5\\linewidth, xmin=${number(x.from)}, xmax=${number(x.to)}, ymin=${number(y.from)}, ymax=${number(y.to)}${x.label ? `, xlabel={${labelTex(x.label)}}` : ""}${y.label ? `, ylabel={${labelTex(y.label)}}` : ""}, grid=major, no marks${equal ? ", axis equal image" : ""}${legend}]`,
  ];
  for (const { color, rings } of areas)
    if (rings.length)
      out.push(
        `    \\fill[${colorOf(color)}, fill opacity=0.16, even odd rule] ${rings
          .map((ring) => {
            const places = thinned(ring).map((at) => `(axis cs:${place(at).slice(1)}`);
            return `${places.join(" -- ")} -- cycle`;
          })
          .join(" ")};`,
      );
  const lineStyle = (color: number, dashed: boolean) =>
    `thick, ${colorOf(color)}${dashed ? ", dashed" : ""}`;
  const dotStyle = (color: number, open = false) =>
    `only marks, mark=*, ${colorOf(color)}${open ? ", mark options={fill=white}" : ""}`;
  const own = named.length > 1 ? ", forget plot" : "";
  const at = (points: Point[]) => `coordinates {${points.map(place).join(" ")}}`;
  for (const { color, dashed, pieces } of lines)
    for (const piece of pieces)
      out.push(
        `    \\addplot[${lineStyle(color, dashed)}${own}] ${at(thinned(piece))};`,
      );
  for (const open of [false, true])
    for (const color of new Set(dots.map((one) => one.color))) {
      const same = dots.filter((one) => one.color === color && one.open === open);
      if (same.length)
        out.push(
          `    \\addplot[${dotStyle(color, open)}${own}] ${at(same.map((one) => one.at))};`,
        );
    }
  for (const { at: point, label, left } of marks)
    out.push(
      `    \\addplot[${dotStyle(0)}${own}] ${at([point])} node[black, above ${left ? "left" : "right"}] {${labelTex(label)}};`,
    );
  for (const { at: middle, text } of notes)
    out.push(
      `    \\node[black, font=\\bfseries] at (axis cs:${place(middle).slice(1)} {${labelTex(text)}};`,
    );
  if (named.length > 1)
    for (const { color, sign, tex } of named)
      out.push(
        `    \\addlegendimage{${sign === "dot" ? dotStyle(color) : lineStyle(color, sign === "dashed")}}`,
        `    \\addlegendentry{$${tex}$}`,
      );
  out.push("  \\end{axis}", "\\end{tikzpicture}");
  return out.join("\n");
}
