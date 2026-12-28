// A drawing as marks at their places: lines, filled shapes and letters. The screen, SVG and PDF all
// show these. Sizes follow the style that journals of the American Chemical Society ask for.

import { wideOf, type Mark } from "@scholarkit/plots";
import { hydrogensOf } from "./elements.js";
import { chargeText, wordRuns, type Run } from "./facts.js";
import { graphOf, moleculesOf, ringsOf, type Graph, type Net } from "./graph.js";
import { GROUPS, isAnything } from "./groups.js";
import type {
  Atom,
  Box,
  Bond,
  Curve,
  Drawing,
  Look,
  Note,
  Place,
  Point,
  StyleName,
} from "./model.js";

/** Sizes in points of paper. */
export interface Sizes {
  /** How long a bond is. */
  bond: number;
  line: number;
  letters: number;
  /** The wide end of a wedge. */
  wedge: number;
  /** Between the stripes of a hashed bond. */
  stripes: number;
  /** Between the lines of a double bond. */
  double: number;
  /** Around letters. */
  margin: number;
}
export const SIZES: Record<StyleName, Sizes> = {
  acs: {
    bond: 14.4,
    line: 0.6,
    letters: 10,
    wedge: 2.4,
    stripes: 1.9,
    double: 2.6,
    margin: 1.3,
  },
  slide: {
    bond: 30,
    line: 1.9,
    letters: 20,
    wedge: 5.6,
    stripes: 4.2,
    double: 5.4,
    margin: 3,
  },
};
/** Points to the pixels that marks are in: 96 of these are an inch, as 72 points are. */
const PX = 96 / 72;
/** How many pixels of paper one bond has. */
export const unitOf = (style: StyleName): number => SIZES[style].bond * PX;

export interface Inks {
  ink: string;
  /** Names, and R and S. */
  quiet: string;
  curve: string;
  /** What is behind the drawing. */
  paper: string;
  /** With "Color the atoms". */
  atoms: Record<string, string>;
}
export const ON_PAPER: Inks = {
  ink: "#111111",
  quiet: "#44403c",
  curve: "#214FA8",
  paper: "#ffffff",
  atoms: {
    O: "#C4311F",
    N: "#2B57C9",
    S: "#8F6A00",
    P: "#B4530A",
    F: "#1E7F3C",
    Cl: "#1E7F3C",
    Br: "#8A3B1C",
    I: "#6D3A9C",
  },
};

export interface Drawn {
  marks: Mark[];
  box: Box;
  /** Pixels in one bond. */
  unit: number;
}
/** R or S by the atom it is at. */
export type Handed = ReadonlyMap<string, string>;

/** How high the middle of a capital is above the line, in parts of its size. */
const MIDDLE = 0.36;
const SMALL = 0.72;

const wide = (text: string, size: number) => wideOf(text, "sans") * size;

/** Letters beside each other, some lower or higher and smaller. */
const widthOf = (runs: readonly Run[], size: number) =>
  runs.reduce((sum, { text, is }) => sum + wide(text, is ? size * SMALL : size), 0);

/** Where the hydrogens of an atom stand. */
type Side = "right" | "left" | "top" | "bottom";

export interface Label {
  /** The letters that stand on the atom itself. */
  main: string;
  /** What is before and after these, as formulas. */
  before: Run[];
  after: Run[];
  /** H₂ over or under the letters. */
  above?: Run[];
  below?: Run[];
  charge: string;
}

const digits = (text: string): Run[] =>
  [...text.matchAll(/\d+|\D+/g)].map(([part]) =>
    /\d/.test(part) ? { text: part, is: "sub" } : { text: part },
  );

/** What is written at an atom; null for a carbon that is only a corner. */
export function labelAt(
  { graph, ends }: { graph: Graph; ends: boolean },
  id: string,
): Label | null {
  const { el, charge, x, y } = graph.atoms.get(id)!;
  const near = graph.around(id);
  const group = GROUPS.get(el);
  let [vx, vy] = [0, 0];
  for (const { atom } of near) {
    vx += atom.x - x;
    vy += atom.y - y;
  }
  if (group || isAnything(el)) {
    // With its bond at the right, a group is written the other way around: MeO, not OMe.
    const left = Boolean(near.length) && vx > 0.1 && !/^R./.test(el);
    const text = (left ? group?.left : group?.right) ?? el;
    const at = left ? text.length - 1 : 0;
    return {
      main: text[at],
      before: digits(text.slice(0, at)),
      after: digits(text.slice(at + 1)),
      charge: chargeText(charge),
    };
  }
  const end = near.length === 1 && ends;
  if (el === "C" && near.length && !charge && !end) {
    // Two double bonds in one line would hide that there is an atom.
    const middle = near.length === 2 && near.every(({ bond }) => bond.order === 2);
    if (!middle) return null;
  }
  const hydrogens = hydrogensOf(el, graph.bondsOf(id), charge);
  const own: Label = { main: el, before: [], after: [], charge: chargeText(charge) };
  if (!hydrogens) return own;
  const runs = digits(hydrogens > 1 ? `H${hydrogens}` : "H");
  const side = sideOf(el, near.length, vx, vy);
  if (side === "right") own.after = runs;
  else if (side === "left") own.before = runs;
  else if (side === "top") own.above = runs;
  else own.below = runs;
  return own;
}

function sideOf(el: string, bonds: number, vx: number, vy: number): Side {
  if (!bonds)
    return ["O", "S", "Se", "F", "Cl", "Br", "I"].includes(el) ? "left" : "right";
  if (bonds > 1 && Math.abs(vy) > Math.abs(vx) + 0.2) return vy > 0 ? "top" : "bottom";
  return vx > 0.1 ? "left" : "right";
}

/** How many lone pairs an atom has; 0 for what we don't know them of. */
export function pairsOf(graph: Graph, id: string): number {
  const { el, charge } = graph.atoms.get(id)!;
  const outer = OUTER[el];
  if (outer === undefined) return 0;
  const bonds = graph.bondsOf(id);
  const left = outer - charge - bonds - hydrogensOf(el, bonds, charge);
  return Math.max(0, Math.min(4, Math.floor(left / 2)));
}
const OUTER: Record<string, number> = {
  ...{ H: 1, B: 3, C: 4, Si: 4, N: 5, P: 5, As: 5 },
  ...{ O: 6, S: 6, Se: 6, Te: 6, F: 7, Cl: 7, Br: 7, I: 7 },
};

/** On carbon only where one is free, as in cyanide: nobody draws the others. */
export const showsPairs = ({ el, charge, pairs }: Atom, look: Look): boolean =>
  Boolean(pairs || (look.pairs && (el !== "C" || charge < 0)));

/** The angles that nothing uses yet, the most open first. Text at an atom takes room too. */
export function freeAngles(taken: readonly number[], count: number): number[] {
  const full = 2 * Math.PI;
  const own = taken.map((angle) => ((angle % full) + full) % full);
  const found: number[] = [];
  for (let n = 0; n < count; n++) {
    if (!own.length) {
      found.push(-Math.PI / 2);
      own.push(1.5 * Math.PI);
      continue;
    }
    own.sort((a, b) => a - b);
    let [best, at] = [-1, 0];
    own.forEach((angle, i) => {
      const gap = (own[i + 1] ?? own[0] + full) - angle;
      if (gap > best + 0.01) [best, at] = [gap, angle + gap / 2];
    });
    found.push(at);
    own.push(at % full);
  }
  return found;
}

const SIDES = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

/** Three or four pairs stand at the sides of the letters, as in a book, where those are free. */
export function pairAngles(taken: readonly number[], count: number): number[] {
  const free = SIDES.filter((side) =>
    // A charge is at a corner, which leaves room at the sides beside it.
    taken.every((angle) => Math.cos(angle - side) < Math.cos(Math.PI / 4.5)),
  );
  return count > 2 && free.length >= count
    ? free.slice(0, count)
    : freeAngles(taken, count);
}

const bondAngles = (graph: Graph, id: string): number[] => {
  const { x, y } = graph.atoms.get(id)!;
  return graph.around(id).map(({ atom }) => Math.atan2(atom.y - y, atom.x - x));
};

/** A charge is at the top right, or at the left when a bond is there. */
export const chargeLeft = (
  graph: Graph,
  id: string,
  { before, after }: Label,
): boolean =>
  !after.length &&
  !before.length &&
  graph.around(id).some(({ atom, bond }) => {
    const { x, y } = graph.atoms.get(id)!;
    const angle = Math.atan2(atom.y - y, atom.x - x);
    // The three lines of a triple bond reach up to the charge sooner.
    return Math.cos(angle + Math.PI / 4) > (bond.order > 2 ? 0.6 : 0.8);
  });

/** The angles that bonds, letters and a charge take at an atom. */
export function takenAt(graph: Graph, id: string, label: Label | null): number[] {
  const angles = bondAngles(graph, id);
  if (!label) return angles;
  if (label.before.length) angles.push(Math.PI);
  if (label.after.length) angles.push(0);
  if (label.above) angles.push(-Math.PI / 2);
  if (label.below) angles.push(Math.PI / 2);
  if (label.charge)
    angles.push((chargeLeft(graph, id, label) ? -3 : -1) * (Math.PI / 4));
  return angles;
}

export const between = (a: Point, b: Point, part = 0.5): Point => ({
  x: a.x + (b.x - a.x) * part,
  y: a.y + (b.y - a.y) * part,
});

/** Names tell molecules apart. One alone has its name in the text around it. */
export const showsNames = (drawing: Drawing): boolean =>
  drawing.look.names && (drawing.arrows.length > 0 || moleculesOf(drawing).length > 1);

/** Draws a drawing. `unit` is how many pixels a bond has; without it, as many as on paper. */
export function drawn(
  drawing: Drawing,
  {
    inks = ON_PAPER,
    handed,
    unit = unitOf(drawing.look.style),
    names = showsNames(drawing),
  }: {
    inks?: Inks;
    handed?: Handed | undefined;
    unit?: number;
    /** Writes the names under the molecules. */
    names?: boolean;
  } = {},
): Drawn {
  const { look } = drawing;
  const graph = graphOf(drawing);
  const sizes = SIZES[look.style];
  const px = unit / sizes.bond;
  const [size, line, margin] = [sizes.letters * px, sizes.line * px, sizes.margin * px];
  const marks: Mark[] = [];
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  const reach = (x: number, y: number, by = 0) => {
    left = Math.min(left, x - by);
    top = Math.min(top, y - by);
    right = Math.max(right, x + by);
    bottom = Math.max(bottom, y + by);
  };
  const at = ({ x, y }: Point): Point => ({ x: x * unit, y: y * unit });
  const stroke = (points: Point[], color = inks.ink, width = line) => {
    points.forEach(({ x, y }) => reach(x, y, width / 2));
    marks.push({ is: "line", points, color, width, round: true });
  };
  const fill = (ring: Point[], color = inks.ink) => {
    ring.forEach(({ x, y }) => reach(x, y));
    marks.push({ is: "area", rings: [ring], color, cover: 1 });
  };
  /** Writes runs from a place on the line, and gives where they end. */
  const write = (
    runs: readonly Run[],
    x: number,
    y: number,
    color: string,
    own = size,
  ) => {
    let next = x;
    for (const { text, is } of runs) {
      const height = is ? own * SMALL : own;
      const base = y + (is === "sub" ? own * 0.2 : is === "sup" ? -own * 0.38 : 0);
      marks.push({
        is: "text",
        at: { x: next, y: base },
        text,
        color,
        anchor: "start",
        size: height,
      });
      reach(next, base - height * 0.76);
      next += wide(text, height);
      reach(next, base + (/[gjpqy,;()]/.test(text) ? height * 0.22 : 0));
    }
    return next;
  };

  const labels = new Map(
    drawing.atoms.map(({ id }) => [id, labelAt({ graph, ends: look.ends }, id)]),
  );
  /** How much of a bond the letters at an atom cover. */
  const cut = (id: string, dx: number, dy: number): number => {
    const label = labels.get(id);
    if (!label) return 0;
    // Letters beside the main ones are only in the way of a bond on their side.
    const beside = dx > 0.3 ? label.after : dx < -0.3 ? label.before : [];
    const rx = wide(label.main, size) / 2 + widthOf(beside, size) + margin;
    const ry = size * MIDDLE + margin;
    const own = 1 / Math.hypot(dx / rx, dy / ry);
    // H₂ over or under the letters is in the way as well.
    const stack = (dy < -0.5 && label.above) || (dy > 0.5 && label.below);
    return stack ? own + size * 0.86 : own;
  };
  const rings = ringsOf(drawing);

  const bondMarks = (bond: Bond) => {
    const [a, b] = [graph.atoms.get(bond.a)!, graph.atoms.get(bond.b)!];
    const [p, q] = [at(a), at(b)];
    const long = Math.hypot(q.x - p.x, q.y - p.y);
    if (long < 0.01) return;
    const [ux, uy] = [(q.x - p.x) / long, (q.y - p.y) / long];
    const [nx, ny] = [-uy, ux];
    const [c1, c2] = [cut(a.id, ux, uy), cut(b.id, -ux, -uy)];
    if (c1 + c2 > long * 0.95) return;
    const from = { x: p.x + ux * c1, y: p.y + uy * c1 };
    const to = { x: q.x - ux * c2, y: q.y - uy * c2 };
    const aside = ({ x, y }: Point, by: number, along = 0) => ({
      x: x + nx * by + ux * along,
      y: y + ny * by + uy * along,
    });
    const both = (by: number, start = 0, end = 0) =>
      stroke([aside(from, by, start), aside(to, by, -end)]);
    if (bond.wedge === "up") {
      const half = (sizes.wedge * px) / 2;
      fill([
        aside(from, line / 2),
        aside(to, half),
        aside(to, -half),
        aside(from, -line / 2),
      ]);
      return;
    }
    if (bond.wedge === "down") {
      const room = Math.hypot(to.x - from.x, to.y - from.y);
      const count = Math.max(4, Math.round(room / (sizes.stripes * px)));
      for (let n = 0; n <= count; n++) {
        const middle = between(from, to, n / count);
        const half = line / 2 + ((sizes.wedge * px - line) / 2) * (n / count);
        marks.push({
          is: "line",
          points: [aside(middle, half), aside(middle, -half)],
          color: inks.ink,
          width: line,
        });
        reach(middle.x, middle.y, half);
      }
      return;
    }
    const gap = sizes.double * px;
    if (bond.order === 3) {
      both(0);
      both(gap);
      both(-gap);
    } else if (bond.order === 2) {
      const inside = insideOf(bond, graph, rings);
      if (!inside) {
        both(gap / 2);
        both(-gap / 2);
        return;
      }
      const target = at(inside);
      const by = (target.x - p.x) * nx + (target.y - p.y) * ny > 0 ? gap : -gap;
      both(0);
      // The second line is shorter, except where it runs up to letters.
      const short = gap * 0.75;
      both(
        by,
        labels.get(a.id) || graph.around(a.id).length < 2 ? 0 : short,
        labels.get(b.id) || graph.around(b.id).length < 2 ? 0 : short,
      );
    } else both(0);
  };
  drawing.bonds.forEach(bondMarks);

  const taken = new Map<string, number[]>();
  for (const atom of drawing.atoms) {
    const { id, el } = atom;
    const label = labels.get(id) ?? null;
    const place = at(atom);
    const angles = takenAt(graph, id, label);
    taken.set(id, angles);
    reach(place.x, place.y, line);
    if (label) {
      const color = (look.colors && inks.atoms[el]) || inks.ink;
      const base = place.y + size * MIDDLE;
      const half = wide(label.main, size) / 2;
      const end = write(
        [{ text: label.main }, ...label.after],
        place.x - half,
        base,
        color,
      );
      if (label.before.length)
        write(label.before, place.x - half - widthOf(label.before, size), base, color);
      if (label.above)
        write(label.above, place.x - wide("H", size) / 2, base - size * 0.88, color);
      if (label.below)
        write(label.below, place.x - wide("H", size) / 2, base + size * 0.88, color);
      if (label.charge) {
        const x = chargeLeft(graph, id, label)
          ? place.x - half - line - wide(label.charge, size * 0.8)
          : end + line;
        // Higher where a lone pair stands below it.
        const up = showsPairs(atom, look) && pairsOf(graph, id) > 2 ? 0.56 : 0.42;
        write([{ text: label.charge }], x, base - size * up, color, size * 0.8);
      }
    }
    if (showsPairs(atom, look)) {
      const color = (look.colors && inks.atoms[el]) || inks.ink;
      const pairs = pairAngles(angles, pairsOf(graph, id));
      for (const angle of pairs) {
        const spot = pairAt(place, angle, label ? size * 0.68 : size * 0.4);
        const dot = Math.max(line * 0.95, size * 0.075);
        for (const way of [-1, 1]) {
          const one = {
            x: spot.x - Math.sin(angle) * way * size * 0.15,
            y: spot.y + Math.cos(angle) * way * size * 0.15,
          };
          marks.push({ is: "dot", at: one, color, size: dot, cover: 1 });
          reach(one.x, one.y, dot);
        }
      }
      angles.push(...pairs);
    }
  }
  if (look.stereo && handed)
    for (const atom of drawing.atoms) {
      const text = handed.get(atom.id);
      if (!text) continue;
      const [angle] = freeAngles(taken.get(atom.id)!, 1);
      const place = at(atom);
      const far = unit * (labels.get(atom.id) ? 0.7 : 0.42);
      const own = size * 0.68;
      const x = place.x + Math.cos(angle) * far;
      const y = place.y + Math.sin(angle) * far + own * MIDDLE;
      write([{ text }], x - wide(text, own) / 2, y, inks.quiet, own);
    }

  const head = (
    tip: Point,
    angle: number,
    color: string,
    own: number,
    half?: 1 | -1,
  ) => {
    const back = (turn: number, by: number) => ({
      x: tip.x - Math.cos(angle + turn) * by,
      y: tip.y - Math.sin(angle + turn) * by,
    });
    const ring = [tip, back(0.36, own), back(0, own * 0.72), back(-0.36, own)];
    fill(half ? ring.filter((_, n) => n !== (half > 0 ? 3 : 1)) : ring, color);
  };
  for (const arrow of drawing.arrows) {
    const [from, to] = [at(arrow.from), at(arrow.to)];
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const own = size * 0.8;
    const width = line * 1.2;
    const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
    const move = ({ x, y }: Point, along: number, aside: number) => ({
      x: x + ux * along - uy * aside,
      y: y + uy * along + ux * aside,
    });
    if (arrow.kind === "both") {
      const gap = size * 0.2;
      stroke([move(from, 0, -gap), move(to, -own * 0.5, -gap)], inks.ink, width);
      head(move(to, 0, -gap), angle, inks.ink, own, 1);
      stroke([move(to, 0, gap), move(from, own * 0.5, gap)], inks.ink, width);
      head(move(from, 0, gap), angle + Math.PI, inks.ink, own, 1);
    } else {
      const start = arrow.kind === "resonance" ? move(from, own * 0.6, 0) : from;
      stroke([start, move(to, -own * 0.6, 0)], inks.ink, width);
      head(to, angle, inks.ink, own);
      if (arrow.kind === "resonance") head(from, angle + Math.PI, inks.ink, own);
    }
    const middle = between(from, to);
    const lines = (text: string) => text.split("\n").filter(Boolean).map(wordRuns);
    const small = size * 0.86;
    const room = size * (arrow.kind === "both" ? 0.75 : 0.5);
    const above = lines(arrow.above);
    above.forEach((runs, n) =>
      write(
        runs,
        middle.x - widthOf(runs, small) / 2,
        middle.y - room - (above.length - 1 - n) * small * 1.25,
        inks.ink,
        small,
      ),
    );
    lines(arrow.below).forEach((runs, n) =>
      write(
        runs,
        middle.x - widthOf(runs, small) / 2,
        middle.y + room + small * (0.76 + n * 1.25),
        inks.ink,
        small,
      ),
    );
  }
  for (const note of drawing.notes) {
    const place = at(note);
    const plus = note.text === "+";
    const own = plus ? size * 1.3 : size;
    note.text.split("\n").forEach((text, n) => {
      const runs = plus ? [{ text }] : wordRuns(text);
      write(
        runs,
        place.x - widthOf(runs, own) / 2,
        place.y + own * MIDDLE + n * own * 1.25,
        inks.ink,
        own,
      );
    });
  }
  const molecules = moleculesOf(drawing);
  const lowest = names ? lowestOf(molecules) : [];
  for (const [index, molecule] of molecules.entries()) {
    const { part, box, atoms } = molecule;
    const label = atoms.length === 1 ? labels.get(atoms[0].id) : null;
    // The H₂ of water stands beside the atom, so its middle is not the middle of the letters.
    const aside = label
      ? (widthOf(label.after, size) - widthOf(label.before, size)) / 2
      : 0;
    const middle = (box.x + box.width / 2) * unit + aside;
    if (names && part.name) {
      const own = size * 0.86;
      const y = lowest[index] * unit + size * 2;
      part.name
        .split("\n")
        .forEach((text, n) =>
          write(
            [{ text }],
            middle - wide(text, own) / 2,
            y + n * own * 1.25,
            inks.quiet,
            own,
          ),
        );
    }
    if (part.count > 1) {
      const x = box.x * unit - size * 0.4 - labelRoom(molecule, labels, size);
      const y = (box.y + box.height / 2) * unit + size * MIDDLE;
      const text = String(part.count);
      write([{ text }], x - wide(text, size), y, inks.ink);
    }
  }
  for (const curve of drawing.curves) {
    const way = curveWay(drawing, curve, unit);
    if (!way) continue;
    const own = size * 0.72;
    const angle = Math.atan2(way[3].y - way[2].y, way[3].x - way[2].x);
    const tip = way[3];
    const back = {
      x: tip.x - Math.cos(angle) * own * 0.6,
      y: tip.y - Math.sin(angle) * own * 0.6,
    };
    stroke(alongCurve([way[0], way[1], way[2], back]), inks.curve, line * 1.5);
    head(tip, angle, inks.curve, own);
  }
  if (left > right) [left, top, right, bottom] = [0, 0, 0, 0];
  return {
    marks,
    box: { x: left, y: top, width: right - left, height: bottom - top },
    unit,
  };
}

const pairAt = ({ x, y }: Point, angle: number, far: number): Point => ({
  x: x + Math.cos(angle) * far,
  y: y + Math.sin(angle) * far,
});

/** How far letters stick out at the left of a molecule. */
function labelRoom(
  { atoms, box }: Net & { box: Box },
  labels: ReadonlyMap<string, Label | null>,
  size: number,
): number {
  return Math.max(
    0,
    ...atoms
      .filter(({ x }) => x < box.x + 0.4)
      .map(({ id }) => {
        const label = labels.get(id);
        return label ? wide(label.main, size) / 2 + widthOf(label.before, size) : 0;
      }),
  );
}

/** For each molecule the bottom of the lowest one in its row, so that names stand in one line. */
function lowestOf(molecules: readonly { box: Box }[]): number[] {
  const middle = ({ box }: { box: Box }) => box.y + box.height / 2;
  return molecules.map((one) =>
    Math.max(
      ...molecules
        .filter((other) => Math.abs(middle(other) - middle(one)) < 0.7)
        .map(({ box }) => box.y + box.height),
    ),
  );
}

/** The side of a double bond where its second line goes; null to put one on each side. */
export function insideOf(bond: Bond, graph: Graph, rings: string[][]): Point | null {
  const double = (ring: string[]) =>
    ring.filter((id, n) => {
      const next = ring[(n + 1) % ring.length];
      return graph
        .around(id)
        .some(({ atom, bond: own }) => atom.id === next && own.order === 2);
    }).length + (ring.length === 6 ? 0.5 : 0);
  const [best] = rings
    .filter((ring) => ring.includes(bond.a) && ring.includes(bond.b))
    .sort((one, other) => double(other) - double(one));
  const around = (ids: readonly string[]) => {
    const points = ids.map((id) => graph.atoms.get(id)!);
    return {
      x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
      y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
    };
  };
  if (best) return around(best);
  const others = (from: string, to: string) =>
    graph.around(from).flatMap(({ atom }) => (atom.id === to ? [] : [atom.id]));
  const [one, other] = [others(bond.a, bond.b), others(bond.b, bond.a)];
  if (!one.length || !other.length) return null;
  // Two groups at both ends, on both sides: in the middle, unless one side has more.
  const near = [...one, ...other];
  const middle = around(near);
  const [a, b] = [graph.atoms.get(bond.a)!, graph.atoms.get(bond.b)!];
  const off = (middle.x - a.x) * -(b.y - a.y) + (middle.y - a.y) * (b.x - a.x);
  return Math.abs(off) < 0.05 && near.length > 2 ? null : middle;
}

/** The middle of an atom or a bond, in bonds. */
export function placeAt(net: Net, place: Place): Point | null {
  if ("atom" in place) return graphOf(net).atoms.get(place.atom) ?? null;
  const bond = net.bonds.find(({ id }) => id === place.bond);
  if (!bond) return null;
  const { atoms } = graphOf(net);
  return between(atoms.get(bond.a)!, atoms.get(bond.b)!);
}

/** A curved arrow as four points: where it starts and ends, and two it bends to. */
export function curveWay(
  drawing: Net,
  { from, to, bend }: Curve,
  unit: number,
): [Point, Point, Point, Point] | null {
  const [a, b] = [placeAt(drawing, from), placeAt(drawing, to)];
  if (!a || !b) return null;
  const long = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y));
  const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
  const [nx, ny] = [uy, -ux];
  const lean = (point: Point, along: number): Point => ({
    x: point.x + ux * along * long + nx * bend * 1.33,
    y: point.y + uy * along * long + ny * bend * 1.33,
  });
  const [c, d] = [lean(a, 0.15), lean(b, -0.15)];
  /** Starts and ends beside letters and bonds, not on them. */
  const clear = (point: Point, towards: Point, by: number): Point => {
    const far = Math.max(0.01, Math.hypot(towards.x - point.x, towards.y - point.y));
    return {
      x: point.x + ((towards.x - point.x) / far) * by,
      y: point.y + ((towards.y - point.y) / far) * by,
    };
  };
  /** A carbon in a chain has no letters to stay clear of. */
  const bare = (id: string) =>
    drawing.atoms.some((atom) => atom.id === id && atom.el === "C" && !atom.charge) &&
    drawing.bonds.some(({ a, b }) => a === id || b === id);
  const room = (place: Place) =>
    "atom" in place ? (bare(place.atom) ? 0.2 : 0.46) : 0.13;
  const way = [clear(a, c, room(from)), c, d, clear(b, d, room(to))];
  return way.map(({ x, y }) => ({ x: x * unit, y: y * unit })) as [
    Point,
    Point,
    Point,
    Point,
  ];
}

/**
 * How far a new curved arrow bends. A short way needs more of a bow, and one that goes left bends
 * the other way: over the top.
 */
export function bendFor(net: Net, places: Pick<Curve, "from" | "to">): number {
  const [a, , , b] = curveWay(net, { id: "", ...places, bend: 1 }, 1)!;
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  return Math.max(0.55, Math.min(1.4, long * 0.4)) * (b.x < a.x - 0.05 ? -1 : 1);
}

export function alongCurve([a, b, c, d]: readonly Point[], steps = 24): Point[] {
  return Array.from({ length: steps + 1 }, (_, n) => {
    const t = n / steps;
    const s = 1 - t;
    const mix = (key: "x" | "y") =>
      s ** 3 * a[key] +
      3 * s * s * t * b[key] +
      3 * s * t * t * c[key] +
      t ** 3 * d[key];
    return { x: mix("x"), y: mix("y") };
  });
}

/** The place that a note takes, in bonds. */
export function noteBox({ x, y, text }: Note, style: StyleName): Box {
  const { bond, letters } = SIZES[style];
  const lines = text.split("\n");
  const size = letters / bond;
  const width = Math.max(
    ...lines.map((line) => widthOf(wordRuns(line), size)),
    size * 0.6,
  );
  return {
    x: x - width / 2,
    y: y - size * 0.6,
    width,
    height: size * (1.2 + (lines.length - 1) * 1.25),
  };
}
