// Short names that chemists write for a group of atoms, such as OMe and CO₂H. Each stands for real
// atoms, so that formulas, masses and files are of the whole molecule.

import { elementOf, hydrogensOf } from "./elements.js";
import { boxAround, graphOf, type Net } from "./graph.js";
import {
  newAtom,
  newBond,
  type Atom,
  type Bond,
  type Order,
  type Point,
} from "./model.js";

interface Group {
  /** As it is written when its bond comes from the left, and from the right. */
  right: string;
  left: string;
  /** Its atoms as SMILES. The first one has the bond. */
  smiles: string;
}

const PHENYL = "C1=CC=CC=C1";
const group = (right: string, left: string, smiles: string): Group => ({
  right,
  left,
  smiles,
});

export const GROUPS: ReadonlyMap<string, Group> = new Map(
  [
    group("Me", "Me", "C"),
    group("Et", "Et", "CC"),
    group("Pr", "Pr", "CCC"),
    group("iPr", "iPr", "C(C)C"),
    group("Bu", "Bu", "CCCC"),
    group("tBu", "tBu", "C(C)(C)C"),
    group("Ph", "Ph", PHENYL),
    group("Bn", "Bn", `C${PHENYL}`),
    group("Ac", "Ac", "C(=O)C"),
    group("Bz", "Bz", `C(=O)${PHENYL}`),
    group("Boc", "Boc", "C(=O)OC(C)(C)C"),
    group("Ms", "Ms", "S(=O)(=O)C"),
    group("Ts", "Ts", "S(=O)(=O)C1=CC=C(C)C=C1"),
    group("OMe", "MeO", "OC"),
    group("OEt", "EtO", "OCC"),
    group("OAc", "AcO", "OC(=O)C"),
    group("OBn", "BnO", `OC${PHENYL}`),
    group("OTs", "TsO", "OS(=O)(=O)C1=CC=C(C)C=C1"),
    group("OMs", "MsO", "OS(=O)(=O)C"),
    group("CHO", "OHC", "C=O"),
    group("CO2H", "HO2C", "C(=O)O"),
    group("CO2Me", "MeO2C", "C(=O)OC"),
    group("CO2Et", "EtO2C", "C(=O)OCC"),
    group("CN", "NC", "C#N"),
    group("CF3", "F3C", "C(F)(F)F"),
    group("NO2", "O2N", "[N+](=O)[O-]"),
    group("NMe2", "Me2N", "N(C)C"),
    group("NHAc", "AcHN", "NC(=O)C"),
    group("NHBoc", "BocHN", "NC(=O)OC(C)(C)C"),
    group("SO3H", "HO3S", "S(=O)(=O)O"),
  ].map((own) => [own.right, own]),
);

/** Any group at all: R, R1 to R9, Ar and X. Such a molecule has no formula. */
export const isAnything = (el: string): boolean => /^(R[1-9']?|Ar|X)$/.test(el);

/** What an atom can be called, spelled as we do; null for anything else. */
export function labelOf(text: string): string | null {
  const own = text.trim();
  if (elementOf(own) || GROUPS.has(own) || isAnything(own)) return own;
  const loose = own.toLowerCase();
  const element = own.charAt(0).toUpperCase() + loose.slice(1);
  if (elementOf(element)) return element;
  // Groups with other habits of writing: COOH, COOMe, and those with a small first letter.
  const usual = loose.replace(/coo/g, "co2");
  for (const [name, { left }] of GROUPS)
    if (name.toLowerCase() === usual || left.toLowerCase() === usual) return name;
  return isAnything(element) ? element : null;
}

/** An atom of a group: what it is, the one before it, and the bond to that. */
interface Piece {
  el: string;
  charge: number;
  before: number;
  order: Order;
}
interface Pieces {
  atoms: Piece[];
  /** Bonds that close a ring. */
  closing: Array<[number, number, Order]>;
}

/** Reads the small part of SMILES that the list above uses. */
function piecesOf(smiles: string): Pieces {
  const atoms: Piece[] = [];
  const closing: Pieces["closing"] = [];
  const branches: number[] = [];
  const open = new Map<string, number>();
  let [at, order]: [number, Order] = [-1, 1];
  for (const [part] of smiles.matchAll(/\[\w+[+-]?\]|[A-Z]|\d|[()=#]/g)) {
    if (part === "(") branches.push(at);
    else if (part === ")") at = branches.pop()!;
    else if (part === "=" || part === "#") order = part === "=" ? 2 : 3;
    else if (/\d/.test(part)) {
      const start = open.get(part);
      if (start === undefined) open.set(part, at);
      else closing.push([start, at, order]);
      order = 1;
    } else {
      const [, el, sign] = /^\[?([A-Z])([+-]?)/.exec(part)!;
      const charge = sign === "+" ? 1 : sign === "-" ? -1 : 0;
      atoms.push({ el, charge, before: at, order });
      at = atoms.length - 1;
      order = 1;
    }
  }
  return { atoms, closing };
}
const pieces = new Map<string, Pieces>();
function piecesFor(el: string): Pieces | null {
  const own = GROUPS.get(el);
  if (!own) return null;
  const known = pieces.get(el) ?? piecesOf(own.smiles);
  pieces.set(el, known);
  return known;
}

/** Atoms and bonds with every group written out. New atoms get their group's id with a number. */
export function expanded(net: Net): Net {
  if (!net.atoms.some(({ el }) => GROUPS.has(el))) return net;
  const graph = graphOf(net);
  const atoms: Atom[] = [];
  const bonds: Bond[] = [...net.bonds];
  const middle = boxAround(net.atoms)!;
  for (const atom of net.atoms) {
    const own = piecesFor(atom.el);
    if (!own) {
      atoms.push(atom);
      continue;
    }
    const [near] = graph.around(atom.id);
    const away = near
      ? Math.atan2(atom.y - near.atom.y, atom.x - near.atom.x)
      : Math.atan2(atom.y - middle.y, atom.x - middle.x);
    const ids = own.atoms.map((_, n) => (n ? `${atom.id}.${n}` : atom.id));
    const places: Array<Point & { angle: number }> = [];
    const used = own.atoms.map(() => 0);
    own.atoms.forEach(({ el, charge, before, order }, n) => {
      if (before < 0) places.push({ x: atom.x, y: atom.y, angle: away });
      else {
        const from = places[before];
        // Fans out ahead, a little shorter so that it stays clear of the rest.
        const turn = [Math.PI / 3, -Math.PI / 3, 0][used[before]++ % 3];
        const angle = from.angle + turn;
        const size = 0.8;
        places.push({
          x: from.x + Math.cos(angle) * size,
          y: from.y + Math.sin(angle) * size,
          angle,
        });
        bonds.push({ ...newBond(ids[before], ids[n], order), id: `${ids[n]}-` });
      }
      atoms.push({
        ...newAtom(el, places[n], n ? charge : charge + atom.charge),
        id: ids[n],
      });
    });
    own.closing.forEach(([a, b, order], n) =>
      bonds.push({ ...newBond(ids[a], ids[b], order), id: `${atom.id}-r${n}` }),
    );
  }
  return { atoms, bonds };
}

/** The most bonds that an atom or a group takes in a drawing; null when we don't judge it. */
export function takes(el: string): number | null {
  const own = piecesFor(el);
  if (!own) return null;
  const [first] = own.atoms;
  const within = [
    ...own.atoms.filter(({ before }) => before === 0).map(({ order }) => order),
    ...own.closing.filter(([a, b]) => a === 0 || b === 0).map(([, , order]) => order),
  ].reduce<number>((sum, order) => sum + order, 0);
  return hydrogensOf(first.el, within, first.charge);
}
