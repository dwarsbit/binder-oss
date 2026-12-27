// A chart in pgfplots, from the same marks that the page shows, so it looks the same in a paper.

import { textTex, type Mark, type Point } from "@scholarkit/plots";
import type { Drawn } from "./layout.js";
import type { Plan } from "./plan.js";

const number = (value: number) => String(Number(value.toPrecision(7)));
const label = (text: string) =>
  textTex(text.replaceAll("$", "\\$").replaceAll("\\$", "\u0000"))
    .replaceAll("\u0000", "\\$")
    .replace(/[−²…≥≤µμ\u202f]/g, (sign) => SIGNS[sign] ?? sign);
const SIGNS: Record<string, string> = {
  "−": "$-$",
  "²": "$^2$",
  "…": "\\dots{}",
  "≥": "$\\geq$",
  "≤": "$\\leq$",
  µ: "$\\mu$",
  μ: "$\\mu$",
  "\u202f": "\\,",
};
const named = (text: string) => label(text).replace(/^n = /, "$n$ = ");

/** What the preamble of a paper needs. */
export const PREAMBLE = "\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}";

/** More dots than this take LaTeX very long, so a PDF is the better way in. */
export const MOST_DOTS = 3000;
export const dotsIn = ({ data }: Drawn): number =>
  data.reduce((sum, mark) => sum + (mark.is === "dot" ? 1 : 0), 0);

export function toTex(plan: Plan, drawn: Drawn): string {
  const { area, scale, data, ticks, colors, size, marks } = drawn;
  const inX = (at: number) =>
    scale.x[0] +
    ((at - area.left) / (area.right - area.left)) * (scale.x[1] - scale.x[0]);
  const inY = (at: number) =>
    scale.y[0] +
    ((area.bottom - at) / (area.bottom - area.top)) * (scale.y[1] - scale.y[0]);
  const at = ({ x, y }: Point) => `(${number(inX(x))},${number(inY(y))})`;
  const cs = ({ x, y }: Point) => `(axis cs:${number(inX(x))},${number(inY(y))})`;
  const points = (pixels: number) => `${number(Math.round(pixels * 75) / 100)}bp`;
  const names = new Map<string, string>();
  const colorOf = (hex: string) => {
    const known = names.get(hex);
    if (known) return known;
    const n = colors.indexOf(hex);
    const name =
      n < 0
        ? `chartink${names.size ? names.size : ""}`
        : `chart${"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[n] ?? `X${n}`}`;
    names.set(hex, name);
    return name;
  };
  const flipped = scale.y[0] > scale.y[1];
  const { across, up, sideways } = plan;
  const [xLabel, yLabel] = sideways
    ? [up.label, across.label]
    : [across.label, up.label];
  const places = (own: Drawn["ticks"]["x"]) =>
    own.map((tick) => number(tick.at)).join(",");
  const texts = (own: Drawn["ticks"]["x"]) =>
    own.map(({ lines }) => `{${lines.map(named).join("\\\\")}}`).join(",");

  const body: string[] = [];
  // Dots of one look go in one command.
  const run = { style: "", at: [] as string[] };
  const flush = () => {
    if (run.at.length)
      body.push(
        `    \\addplot[${run.style}, forget plot] coordinates {${run.at.join(" ")}};`,
      );
    run.at = [];
  };
  const inside = marks
    .slice(marks.lastIndexOf(data.at(-1)!) + 1)
    .filter(
      (mark): mark is Extract<Mark, { is: "text" }> =>
        mark.is === "text" &&
        mark.at.x > area.left &&
        mark.at.x <= area.right &&
        mark.at.y > area.top - size * 0.6 &&
        mark.at.y < area.bottom,
    );
  for (const mark of data) {
    if (mark.is === "dot") {
      const { color, size: radius = size * 0.3, cover } = mark;
      const style = `only marks, mark=*, mark size=${points(radius)}, ${colorOf(color)}${cover !== undefined && cover < 1 ? `, fill opacity=${cover}, draw opacity=0` : ""}`;
      if (run.style !== style) flush();
      run.style = style;
      run.at.push(at(mark.at));
      continue;
    }
    flush();
    if (mark.is === "area")
      body.push(
        `    \\fill[${colorOf(mark.color)}${(mark.cover ?? 1) < 1 ? `, fill opacity=${mark.cover}` : ""}] ${mark.rings
          .map((ring) => `${ring.map(cs).join(" -- ")} -- cycle`)
          .join(" ")};`,
      );
    else if (mark.is === "line")
      body.push(
        `    \\draw[${colorOf(mark.color)}, line width=${points(mark.width)}] ${mark.points.map(cs).join(" -- ")};`,
      );
  }
  flush();
  // The line where the bars stand comes over their feet.
  const ground = marks[marks.indexOf(data.at(-1)!) + 1];
  if (ground?.is === "line")
    body.push(
      `    \\draw[chartquiet, line width=${points(ground.width)}] ${ground.points.map(cs).join(" -- ")};`,
    );
  for (const mark of inside)
    body.push(
      `    \\node[${colorOf(mark.color)}, anchor=base${mark.anchor === "middle" ? "" : mark.anchor === "start" ? " west" : " east"}, inner sep=0pt${mark.bold ? ", font=\\footnotesize\\bfseries" : ""}] at ${cs(mark.at)} {${label(mark.text)}};`,
    );
  const legend = plan.legend.flatMap(({ name, color }) => [
    `    \\addlegendimage{fill=${colorOf(colors[color % colors.length])}}`,
    `    \\addlegendentry{${label(name)}}`,
  ]);
  const options = [
    "scale only axis",
    `width=${points(area.right - area.left)}`,
    `height=${points(area.bottom - area.top)}`,
    `xmin=${number(scale.x[0])}, xmax=${number(scale.x[1])}`,
    `ymin=${number(Math.min(...scale.y))}, ymax=${number(Math.max(...scale.y))}`,
    ...(flipped ? ["y dir=reverse"] : []),
    `xtick={${places(ticks.x)}}`,
    `xticklabels={${texts(ticks.x)}}`,
    `ytick={${places(ticks.y)}}`,
    `yticklabels={${texts(ticks.y)}}`,
    sideways ? "xmajorgrids" : "ymajorgrids",
    "grid style={chartgrid}",
    "axis line style={draw=none}",
    "tick style={draw=none}",
    "scaled ticks=false",
    "clip=false",
    "font=\\footnotesize",
    `xticklabel style={align=center${ticks.x.length && plan.across.is === "groups" && !sideways ? "" : ", text=chartquiet"}}`,
    `yticklabel style={align=right${sideways ? "" : ", text=chartquiet"}}`,
    ...(xLabel ? [`xlabel={${label(xLabel)}}`, "xlabel style={text=chartquiet}"] : []),
    ...(yLabel
      ? [
          `ylabel={${label(yLabel)}}`,
          "ylabel style={at={(ticklabel* cs:1)}, rotate=-90, anchor=south west, text=chartquiet}",
        ]
      : []),
    ...(legend.length
      ? [
          `legend style={at={(0,1)}, yshift=${yLabel ? "4.5ex" : "1.5ex"}, anchor=south west, draw=none, fill=none, legend columns=-1, /tikz/every even column/.append style={column sep=1em}}`,
          "legend image code/.code={\\fill[#1, draw=none] (0,-0.6ex) rectangle (1.4ex,0.8ex);}",
        ]
      : []),
  ];
  return [
    "% \\usepackage{pgfplots} \\pgfplotsset{compat=1.18}",
    "\\begin{tikzpicture}",
    "  \\definecolor{chartquiet}{HTML}{57534E}",
    "  \\definecolor{chartgrid}{HTML}{E0DFE2}",
    ...[...names].map(
      ([hex, name]) =>
        `  \\definecolor{${name}}{HTML}{${(hex.length === 4 ? hex.slice(1).replace(/./g, "$&$&") : hex.slice(1)).toUpperCase()}}`,
    ),
    "  \\begin{axis}[",
    ...options.map((option) => `    ${option},`),
    "  ]",
    ...body,
    ...legend,
    "  \\end{axis}",
    "\\end{tikzpicture}",
  ].join("\n");
}

/** The text column of an article on A4 or Letter, in millimeters. */
const COLUMN = 121;

/** What a paper needs to show the picture of a chart; a wide one fits itself to the text. */
export const figureOf = (name: string, stem: string, width: number): string =>
  [
    "\\begin{figure}[htbp]",
    "  \\centering",
    `  \\includegraphics${width > COLUMN ? "[width=\\linewidth]" : ""}{${stem}}`,
    `  \\caption{${label(name)}}`,
    `  \\label{fig:${stem.slice(stem.lastIndexOf("/") + 1)}}`,
    "\\end{figure}",
  ].join("\n");
