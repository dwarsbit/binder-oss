// A drawing as LaTeX, with the chemfig package. Molecules keep their angles and lengths; where they
// stand in a reaction is up to LaTeX, as with the words around them.

import {
  chargeLeft,
  showsPairs,
  freeAngles,
  insideOf,
  labelAt,
  ON_PAPER,
  pairAngles,
  pairsOf,
  showsNames,
  SIZES,
  takenAt,
  type Handed,
} from "./draw.js";
import { wordRuns, type Run } from "./facts.js";
import { graphOf, moleculesOf, ringsOf, type Molecule } from "./graph.js";
import type { Arrow, Bond, Curve, Drawing, Note, Place } from "./model.js";

const SIGNS: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
  "°": "$^\\circ$",
  "−": "$-$",
  "±": "$\\pm$",
  "·": "$\\cdot$",
  "×": "$\\times$",
  "→": "$\\to$",
  α: "$\\alpha$",
  β: "$\\beta$",
  γ: "$\\gamma$",
  δ: "$\\delta$",
  Δ: "$\\Delta$",
  λ: "$\\lambda$",
  µ: "$\\mu$",
  μ: "$\\mu$",
  π: "$\\pi$",
  σ: "$\\sigma$",
};
/** Words as they are, in LaTeX. */
export const escapeTex = (text: string): string =>
  [...text]
    .map((one) => SIGNS[one] ?? (/[&%$#_{}]/.test(one) ? `\\${one}` : one))
    .join("");

const minus = (text: string) => text.replace("−", "-");
/** Words with formulas in them, as LaTeX text. */
const texRuns = (runs: readonly Run[]): string =>
  runs
    .map(({ text, is }) =>
      is ? `$${is === "sub" ? "_" : "^"}{${minus(text)}}$` : escapeTex(text),
    )
    .join("");
const linesOf = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Runs of a label, in math as chemfig sets its atoms. */
const inMath = (runs: readonly Run[]) =>
  runs.map(({ text, is }) => (is === "sub" ? `_{${text}}` : text)).join("");
/** chemfig starts a new atom at each capital. */
const pieces = (text: string) => text.match(/^[^A-Z]+|[A-Z]/g)?.length ?? 0;

const rounded = (value: number) => String(Math.round(value * 100) / 100);
/** Against the clock from the right, as LaTeX counts. */
const degrees = (angle: number) => (Math.round((-angle * 180) / Math.PI) + 720) % 360;

interface Written {
  /** Up to and with the letters that the bonds hold on to. */
  main: string;
  after: string;
  /** The number of those letters among the atom's pieces; null when there is only one. */
  hold: number | null;
}

/** What to write, and names for what the curved arrows start and end at. */
interface Way {
  look: Drawing["look"];
  marks: ReadonlyMap<string, string>;
  handed: Handed | undefined;
}

function writtenAt(net: Molecule, { look, marks, handed }: Way, id: string): Written {
  const graph = graphOf(net);
  const label = labelAt({ graph, ends: look.ends }, id);
  const atom = graph.atoms.get(id)!;
  const taken = takenAt(graph, id, label);
  const around: string[] = [];
  if (showsPairs(atom, look)) {
    const pairs = pairAngles(taken, pairsOf(graph, id));
    around.push(...pairs.map((angle) => `${degrees(angle)}=\\:`));
    taken.push(...pairs);
  }
  const side = look.stereo && handed?.get(id);
  if (side) {
    const angle = degrees(freeAngles(taken, 1)[0]);
    around.push(`${angle}:${label ? 2 : 4}pt=$\\scriptscriptstyle\\mathrm{${side}}$`);
  }
  const mark = marks.has(id) ? `@{${marks.get(id)}}` : "";
  const beside = (code: string) =>
    around.length ? `\\charge{${around.join(",")}}{${code}}` : code;
  if (!label) return { main: `${mark}${beside("")}`, after: "", hold: null };
  const color = look.colors && ON_PAPER.atoms[atom.el];
  const inked = (code: string) =>
    color && code ? `{\\color[HTML]{${color.slice(1)}}${code}}` : code;
  let main = beside(inked(label.main));
  if (label.above) main = `\\chemabove{${main}}{${inked(inMath(label.above))}}`;
  if (label.below) main = `\\chembelow{${main}}{${inked(inMath(label.below))}}`;
  const charge = label.charge ? `^{${minus(label.charge)}}` : "";
  const left = chargeLeft(graph, id, label);
  const before = left ? charge : inMath(label.before);
  const after = inMath(label.after);
  return {
    main: `${before}${before && "|"}${mark}${main}`,
    after: `${after && "|"}${after}${left ? "" : charge}`,
    hold: before ? pieces(before) + 1 : after ? 1 : null,
  };
}

/** A molecule as the inside of \chemfig: a walk over its atoms, with rings closed by hooks. */
function chemfigOf(net: Molecule, way: Way): string {
  const graph = graphOf(net);
  const rings = ringsOf(net);
  const written = new Map(net.atoms.map(({ id }) => [id, writtenAt(net, way, id)]));
  const tree = treeOf(net);
  const near = new Map<string, Bond[]>(net.atoms.map(({ id }) => [id, []]));
  for (const bond of tree) for (const id of [bond.a, bond.b]) near.get(id)!.push(bond);
  const hooks = new Map<string, Array<{ name: number; bond: Bond }>>();
  net.bonds
    .filter((bond) => !tree.has(bond))
    .forEach((bond, n) => {
      for (const id of [bond.a, bond.b])
        hooks.set(id, [...(hooks.get(id) ?? []), { name: n + 1, bond }]);
    });
  const opened = new Set<number>();
  /** The code from an atom on, and how many bonds the longest way has. */
  const go = (id: string, from?: Bond): { code: string; long: number } => {
    const atom = graph.atoms.get(id)!;
    const own = written.get(id)!;
    const ways = near
      .get(id)!
      .filter((bond) => bond !== from)
      .map((bond) => ({
        bond,
        long: longest(near, bond.a === id ? bond.b : bond.a, bond),
      }))
      // The longest way last, so that the code reads as one chain with branches.
      .sort((a, b) => a.long - b.long);
    const closed = (hooks.get(id) ?? [])
      .map(({ name, bond }) => {
        const second = opened.has(name);
        opened.add(name);
        return `?[r${name}${second && bond.order > 1 ? `,${bond.order}` : ""}]`;
      })
      .join("");
    const branches = ways.map(({ bond }) => {
      const other = graph.atoms.get(bond.a === id ? bond.b : bond.a)!;
      const size = Math.hypot(other.x - atom.x, other.y - atom.y);
      const mark = way.marks.has(bond.id) ? `@{${way.marks.get(bond.id)}}` : "";
      const more = [
        degrees(Math.atan2(other.y - atom.y, other.x - atom.x)),
        Math.abs(size - 1) > 0.03 ? rounded(size) : "",
        own.hold ?? "",
        written.get(other.id)!.hold ?? "",
      ]
        .join(",")
        .replace(/,+$/, "");
      return `${kindOf(bond, id)}[${mark}:${more}]${go(other.id, bond).code}`;
    });
    const last = branches.pop() ?? "";
    return {
      code: `${own.main}${closed}${own.after}${branches.map((code) => `(${code})`).join("")}${last}`,
      long: ways.at(-1)?.long ?? 0,
    };
  };
  const kindOf = (bond: Bond, from: string): string => {
    if (bond.wedge) {
      const [narrow, wide] = bond.wedge === "up" ? ["<", ">"] : ["<:", ">:"];
      return bond.a === from ? narrow : wide;
    }
    if (bond.order !== 2) return bond.order === 1 ? "-" : "~";
    const inside = insideOf(bond, graph, rings);
    if (!inside) return "=";
    const [a, b] = [
      graph.atoms.get(from)!,
      graph.atoms.get(bond.a === from ? bond.b : bond.a)!,
    ];
    const off = (b.x - a.x) * (inside.y - a.y) - (b.y - a.y) * (inside.x - a.x);
    return off > 0 ? "=_" : "=^";
  };
  // From the end at the left, where reading starts.
  const [first] = [...net.atoms].sort(
    (a, b) => near.get(a.id)!.length - near.get(b.id)!.length || a.x - b.x,
  );
  return go(first.id).code;
}

function longest(near: ReadonlyMap<string, Bond[]>, id: string, from: Bond): number {
  return near
    .get(id)!
    .filter((bond) => bond !== from)
    .reduce(
      (most, bond) =>
        Math.max(most, 1 + longest(near, bond.a === id ? bond.b : bond.a, bond)),
      0,
    );
}

/** Bonds that reach every atom once. The rings are cut at a plain bond where they have one. */
function treeOf({ atoms, bonds }: Molecule): Set<Bond> {
  const home = new Map(atoms.map(({ id }) => [id, id]));
  const root = (id: string): string => {
    const up = home.get(id)!;
    return up === id ? id : root(up);
  };
  const special = ({ order, wedge }: Bond) => Number(order === 1 && !wedge);
  const tree = new Set<Bond>();
  for (const bond of [...bonds].sort((a, b) => special(a) - special(b))) {
    const [a, b] = [root(bond.a), root(bond.b)];
    if (a === b) continue;
    home.set(a, b);
    tree.add(bond);
  }
  return tree;
}

type Item =
  | { is: "molecule"; molecule: Molecule; x: number; y: number }
  | { is: "note"; note: Note; x: number; y: number }
  | {
      is: "arrow";
      arrow: Arrow;
      over: Molecule[];
      under: Molecule[];
      x: number;
      y: number;
    };

const steep = ({ from, to }: Arrow) =>
  Math.abs(to.y - from.y) > Math.abs(to.x - from.x);

/** Rows from the top, each from left to right. An arrow that goes down is a row of its own. */
function rowsOf(drawing: Drawing): Item[][] {
  const arrows = drawing.arrows.map((arrow) => ({
    is: "arrow" as const,
    arrow,
    over: [] as Molecule[],
    under: [] as Molecule[],
    x: (arrow.from.x + arrow.to.x) / 2,
    y: (arrow.from.y + arrow.to.y) / 2,
  }));
  const items: Item[] = [...arrows];
  for (const molecule of moleculesOf(drawing)) {
    const { box } = molecule;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    // A catalyst that is drawn over an arrow goes along with it.
    const on = arrows.find(
      ({ arrow, y: line }) =>
        !steep(arrow) &&
        box.x > Math.min(arrow.from.x, arrow.to.x) - 0.3 &&
        box.x + box.width < Math.max(arrow.from.x, arrow.to.x) + 0.3 &&
        Math.abs(y - line) < box.height / 2 + 2.5,
    );
    if (on) (y < on.y ? on.over : on.under).push(molecule);
    else items.push({ is: "molecule", molecule, x, y });
  }
  items.push(
    ...drawing.notes.map((note) => ({
      is: "note" as const,
      note,
      x: note.x,
      y: note.y,
    })),
  );
  const lines = arrows.filter(({ arrow }) => !steep(arrow)).map(({ y }) => y);
  const rows: Array<{ y: number; items: Item[] }> = [];
  for (const item of items.sort((a, b) => a.y - b.y)) {
    // Each belongs to the line of the arrow it is nearest to.
    const line =
      item.is === "arrow" && steep(item.arrow)
        ? item.y
        : (lines
            .filter((y) => Math.abs(y - item.y) < 3)
            .sort((a, b) => Math.abs(a - item.y) - Math.abs(b - item.y))[0] ?? item.y);
    const row = rows.find(({ y }) => Math.abs(y - line) < 1.2);
    if (row) row.items.push(item);
    else rows.push({ y: line, items: [item] });
  }
  return rows
    .sort((a, b) => a.y - b.y)
    .map((row) => row.items.sort((a, b) => a.x - b.x));
}

const ARROWS = { one: "->", both: "<=>", resonance: "<->" };

export interface TexOptions {
  /** R and S, as the drawing shows them. */
  handed?: Handed | undefined;
}

/** About how wide a letter of the text is, in points. */
const LETTER = 5;

/** What goes in the document. It needs \usepackage{chemfig}. */
export function texOf(drawing: Drawing, { handed }: TexOptions = {}): string {
  const { look } = drawing;
  const names = showsNames(drawing);
  const sizes = SIZES[look.style];
  const marks = new Map<string, string>();
  for (const { from, to } of drawing.curves)
    for (const place of [from, to]) {
      const id = idOf(place);
      if (!marks.has(id)) marks.set(id, `m${marks.size + 1}`);
    }
  // A bond is held in its middle.
  const named = new Map(
    [...marks].map(([id, name]) => [
      id,
      drawing.bonds.some((bond) => bond.id === id) ? `${name},0.5` : name,
    ]),
  );
  const way: Way = { look, marks: named, handed };
  /** In a row, the middles are at one height. */
  const molecule = (own: Molecule, inRow = true) => {
    const code = `\\chemfig{${chemfigOf(own, way)}}`;
    const figure = inRow ? `$\\vcenter{\\hbox{${code}}}$` : code;
    const { name, count } = own.part;
    const lines = names ? linesOf(name) : [];
    // LaTeX gives a name no width of its own: room for what sticks out on both sides.
    const long = Math.max(0, ...lines.map((line) => line.length)) * LETTER;
    const out = Math.round((long - own.box.width * sizes.bond) / 2);
    const room = out > 0 ? `\\hspace{${out}pt}` : "";
    const whole = lines.length
      ? `${room}\\chemname{${figure}}{${lines.map(escapeTex).join("\\\\")}}${room}`
      : figure;
    return count > 1 ? `${count}\\,${whole}` : whole;
  };
  const words = (text: string, drawnHere: readonly Molecule[]) => {
    const lines = [
      ...drawnHere.map((own) => `\\chemfig{${chemfigOf(own, way)}}`),
      ...linesOf(text).map((line) => texRuns(wordRuns(line))),
    ];
    return lines.length > 1 ? `\\shortstack{${lines.join("\\\\")}}` : (lines[0] ?? "");
  };
  const arrow = ({ arrow: own, over, under }: Item & { is: "arrow" }) => {
    const labels = [words(own.above, over), words(own.below, under)];
    const most = Math.max(
      0,
      ...linesOf(`${own.above}\n${own.below}`).map((line) => line.length),
      ...[...over, ...under].map(({ box }) => box.width * 4),
    );
    const angle = degrees(Math.atan2(own.to.y - own.from.y, own.to.x - own.from.x));
    const long = Math.max(1, most / 6 + 0.4);
    const more = [angle || "", long > 1 ? rounded(long) : ""]
      .join(",")
      .replace(/,+$/, "");
    const text = labels.some(Boolean)
      ? labels.map((label) => `[{${label}}]`).join("")
      : "";
    // Names below would pull an arrow down with them.
    const ends = names && !angle ? "(.mid east--.mid west)" : "";
    return `\\arrow${ends}{${ARROWS[own.kind]}${text}}${more && `[${more}]`}`;
  };
  const rows = rowsOf(drawing);
  const alone =
    rows.length === 1 && rows[0].length === 1 && rows[0][0].is === "molecule";
  const codeOf = (item: Item) =>
    item.is === "molecule"
      ? molecule(item.molecule, !alone)
      : item.is === "arrow"
        ? arrow(item)
        : item.note.text === "+"
          ? "\\+"
          : linesOf(item.note.text)
              .map((line) => texRuns(wordRuns(line)))
              .join(" ");
  const schemes: string[][] = [];
  let joins = false;
  for (const row of rows) {
    const down = row.length === 1 && row[0].is === "arrow" && steep(row[0].arrow);
    const codes = row.flatMap((item, n) =>
      item.is === "molecule" && row[n - 1]?.is === "molecule"
        ? [`\\hspace{${sizes.bond}pt}`, codeOf(item)]
        : [codeOf(item)],
    );
    if ((down || joins) && schemes.length) schemes.at(-1)!.push(...codes);
    else schemes.push(codes);
    joins = down;
  }
  const curves = drawing.curves.map((curve) =>
    curveOf(drawing, curve, marks, sizes.bond),
  );
  const setup = [
    `atom sep=${sizes.bond}pt`,
    `bond offset=${sizes.margin}pt`,
    `double bond sep=${sizes.double}pt`,
    `cram width=${sizes.wedge}pt`,
    `cram dash width=${sizes.line}pt`,
    `cram dash sep=${sizes.stripes}pt`,
    `bond style={line width=${sizes.line}pt}`,
  ];
  return [
    "{",
    `\\setchemfig{${setup.join(", ")}}%`,
    ...(look.style === "slide"
      ? [`\\fontsize{${sizes.letters}}{${sizes.letters * 1.2}}\\selectfont`]
      : []),
    ...(alone
      ? [codeOf(rows[0][0])]
      : schemes.flatMap((codes, n) => [
          ...(n ? ["\\par\\bigskip"] : []),
          "\\schemestart",
          ...codes.map((code) => `  ${code}`),
          "\\schemestop",
        ])),
    ...(names && drawing.parts.some(({ name }) => name) ? ["\\chemnameinit{}"] : []),
    ...(curves.length
      ? ["\\chemmove{", ...curves.map((line) => `  ${line}`), "}"]
      : []),
    "}",
  ].join("\n");
}

const idOf = (place: Place) => ("atom" in place ? place.atom : place.bond);

/** A curved arrow, which bends to the same side as in the drawing. */
function curveOf(
  drawing: Drawing,
  { from, to, bend }: Curve,
  marks: ReadonlyMap<string, string>,
  bond: number,
): string {
  const { atoms } = graphOf(drawing);
  const spot = (place: Place) => {
    if ("atom" in place) return atoms.get(place.atom)!;
    const own = drawing.bonds.find(({ id }) => id === place.bond)!;
    const [a, b] = [atoms.get(own.a)!, atoms.get(own.b)!];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const [a, b] = [spot(from), spot(to)];
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const side = angle - (Math.PI / 2) * Math.sign(bend || 1);
  const long = rounded(Math.max(0.5, Math.abs(bend) * 1.33) * bond);
  const room = ("atom" in from ? 4 : 1.5).toString();
  const end = ("atom" in to ? 5 : 1.5).toString();
  const lean = (turn: number) => `+(${degrees(side + turn)}:${long}pt)`;
  const turn = 0.25 * Math.sign(bend || 1);
  return (
    `\\draw[->, shorten <=${room}pt, shorten >=${end}pt](${marks.get(idOf(from))})` +
    `..controls ${lean(turn)} and ${lean(-turn)}..(${marks.get(idOf(to))});`
  );
}
