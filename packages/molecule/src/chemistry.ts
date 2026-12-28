// What we ask of OpenChemLib: reading SMILES and Molfiles, places for atoms, R and S, and whether
// two molecules are the same. It is large, so an app loads this file on its own.

import { CanonizerUtil, Molecule as Engine } from "openchemlib";
import { COMMON } from "./common.js";
import { elementOf } from "./elements.js";
import type { Handed } from "./draw.js";
import { graphOf, moleculesOf, type Net } from "./graph.js";
import { expanded, isAnything } from "./groups.js";
import { toMolfile } from "./molfile.js";
import { withRoom } from "./room.js";
import {
  LIMITS,
  newAtom,
  newBond,
  newDrawing,
  type Atom,
  type Bond,
  type Drawing,
  type Order,
} from "./model.js";

/**
 * One that the engine takes: groups written out, and R as an atom of its own. The engine moves
 * hydrogens behind the other atoms as soon as it is asked something. They go in last, so the
 * number of an atom stays its place in `atoms`.
 */
function engineOf(net: Net): { engine: Engine; atoms: Atom[] } {
  const { atoms, bonds } = expanded(net);
  const els = new Map(atoms.map(({ id, el }) => [id, el]));
  const last = new Set(
    bonds.flatMap(({ a, b }) =>
      els.get(a) === "H" ? [a] : els.get(b) === "H" ? [b] : [],
    ),
  );
  const own = {
    atoms: [
      ...atoms.filter(({ id }) => !last.has(id)),
      ...atoms.filter(({ id }) => last.has(id)),
    ],
    bonds,
  };
  const engine = Engine.fromMolfile(toMolfile(own));
  return { engine, atoms: own.atoms };
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** A molecule of the engine as ours, with bonds of length 1 and its middle at 0, 0. */
function netOf(engine: Engine): Net | null {
  const count = engine.getAllAtoms();
  const bondCount = engine.getAllBonds();
  if (!count || count > LIMITS.atoms || bondCount > LIMITS.bonds) return null;
  engine.ensureHelperArrays(Engine.cHelperParities);
  const [xs, ys] = [0, 1].map((n) =>
    Array.from({ length: count }, (_, atom) =>
      n ? engine.getAtomY(atom) : engine.getAtomX(atom),
    ),
  );
  let long = 0;
  for (let bond = 0; bond < bondCount; bond++) {
    const [a, b] = [engine.getBondAtom(0, bond), engine.getBondAtom(1, bond)];
    long += Math.hypot(xs[a] - xs[b], ys[a] - ys[b]) / bondCount;
  }
  const middle = (all: number[]) => (Math.min(...all) + Math.max(...all)) / 2;
  const [x, y] = [middle(xs), middle(ys)];
  const unit = long || 1;
  const atoms: Atom[] = [];
  for (let atom = 0; atom < count; atom++) {
    const label = engine.getAtomLabel(atom);
    const el = elementOf(label) ? label : isAnything(label) ? label : "R";
    atoms.push(
      newAtom(
        el,
        { x: round((xs[atom] - x) / unit), y: round((ys[atom] - y) / unit) },
        engine.getAtomCharge(atom),
      ),
    );
  }
  const bonds: Bond[] = [];
  for (let bond = 0; bond < bondCount; bond++) {
    const type = engine.getBondType(bond);
    const order = Math.min(3, Math.max(1, engine.getBondOrder(bond))) as Order;
    const wedge =
      type === Engine.cBondTypeUp
        ? "up"
        : type === Engine.cBondTypeDown
          ? "down"
          : null;
    bonds.push({
      ...newBond(
        atoms[engine.getBondAtom(0, bond)].id,
        atoms[engine.getBondAtom(1, bond)].id,
        order,
      ),
      ...(wedge ? { wedge } : {}),
    });
  }
  return { atoms, bonds };
}

/**
 * The engine puts a new molecule down in any direction. This turns it the way people draw one: lying
 * down, with its bonds at 30 degrees and upright, and a straight one in one line.
 */
function level(net: Net): Net {
  const { atoms, bonds } = net;
  if (atoms.length < 2 || moleculesOf(newDrawing("", net)).length > 1) return net;
  const by = (angle: number) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return atoms.map((atom) => ({
      ...atom,
      x: round(atom.x * cos - atom.y * sin),
      y: round(atom.x * sin + atom.y * cos),
    }));
  };
  const size = (all: Atom[], key: "x" | "y") => {
    const own = all.map((atom) => atom[key]);
    return Math.max(...own) - Math.min(...own);
  };
  const [first] = atoms;
  const last = atoms.reduce((most, atom) =>
    Math.hypot(atom.x - first.x, atom.y - first.y) >
    Math.hypot(most.x - first.x, most.y - first.y)
      ? atom
      : most,
  );
  const line = by(-Math.atan2(last.y - first.y, last.x - first.x));
  if (size(line, "y") < 0.1) return { atoms: line, bonds };
  const step = Math.PI / 6;
  const [best] = [0, 1, -1, 2, -2, 3]
    .map((n) => {
      const turned = by(n * step);
      const at = new Map(turned.map((atom) => [atom.id, atom]));
      const usual = bonds.filter(({ a, b }) => {
        const [from, to] = [at.get(a)!, at.get(b)!];
        const angle = Math.atan2(to.y - from.y, to.x - from.x) / step;
        const steps = Math.round(angle);
        return Math.abs(steps % 2) === 1 && Math.abs(angle - steps) < 0.1;
      });
      // The O of C=O stands on top.
      const up = bonds.some(({ a, b, order }) => {
        const [from, to] = [at.get(a)!, at.get(b)!];
        const [low, high] = from.y > to.y ? [from, to] : [to, from];
        return (
          order === 2 &&
          high.el === "O" &&
          low.y - high.y > 0.99 &&
          bonds.filter((one) => one.a === high.id || one.b === high.id).length === 1
        );
      });
      const [width, height] = [size(turned, "x"), size(turned, "y")];
      const lies = (width - height) / Math.max(width, height);
      return {
        atoms: turned,
        score:
          (3 * usual.length) / bonds.length + lies + (up ? 0.3 : 0) + (n ? 0 : 0.2),
      };
    })
    .sort((a, b) => b.score - a.score);
  return { atoms: best.atoms, bonds };
}

/**
 * An atom with four others that are all ends, as in the ion that acetone and hydroxide make, is
 * drawn as a cross. The engine puts two of them so close that their letters touch.
 */
function crossed(net: Net): Net {
  if (net.atoms.length !== 5 || net.bonds.length !== 4) return net;
  const middle = net.atoms.find(({ id }) =>
    net.bonds.every(({ a, b }) => a === id || b === id),
  );
  if (!middle) return net;
  const angle = ({ x, y }: Atom) => Math.atan2(y - middle.y, x - middle.x);
  // In the order they had around it, so wedges keep their meaning.
  const ends = net.atoms
    .filter((atom) => atom !== middle)
    .sort((a, b) => angle(a) - angle(b));
  return {
    ...net,
    atoms: net.atoms.map((atom) => {
      const n = ends.indexOf(atom);
      return n < 0
        ? atom
        : {
            ...atom,
            x: round(middle.x + Math.round(Math.cos((n * Math.PI) / 2))),
            y: round(middle.y + Math.round(Math.sin((n * Math.PI) / 2))),
          };
    }),
  };
}

/** Reads SMILES; null when it isn't any. */
export function readSmiles(text: string): Net | null {
  return readNumbered(text)?.net ?? null;
}

/**
 * Reads SMILES with numbers in it, such as [CH3:1][Br:2]: which atom has which. The engine leaves
 * out a hydrogen, so one with a number goes in as deuterium and comes out as hydrogen again.
 */
export function readNumbered(
  text: string,
): { net: Net; numbered: Map<number, string> } | null {
  const own = text.trim();
  if (!own || own.length > 2000 || /\s/.test(own)) return null;
  // The engine reads CC(=O as if it were whole, but its end is missing.
  if (own.split("(").length !== own.split(")").length) return null;
  try {
    const engine = Engine.fromSmiles(own.replace(/\[H(\+?:\d+\])/g, "[2H$1"));
    const net = netOf(engine);
    if (!net) return null;
    const numbered = new Map<number, string>();
    net.atoms.forEach((atom, n) => {
      const number = engine.getAtomMapNo(n);
      if (!number) return;
      numbered.set(number, atom.id);
      if (engine.getAtomicNo(n) === 1) atom.el = "H";
    });
    return { net: crossed(level(net)), numbered };
  } catch {
    return null;
  }
}

/** Reads a Molfile, V2000 or V3000, with its atoms where they were. */
export function readMolfile(text: string): Net | null {
  try {
    const engine = Engine.fromMolfile(text);
    // Files from databases can have all atoms at one place, or in three dimensions.
    const flat = Array.from({ length: engine.getAllAtoms() }, (_, atom) => [
      engine.getAtomX(atom),
      engine.getAtomY(atom),
    ]);
    const spread = (n: 0 | 1) =>
      Math.max(...flat.map((at) => at[n])) - Math.min(...flat.map((at) => at[n]));
    if (flat.length > 1 && spread(0) + spread(1) < 0.1) engine.inventCoordinates();
    return netOf(engine);
  } catch {
    return null;
  }
}

/**
 * Lays out the molecules that have one of these atoms or bonds, or all of them, and keeps what is
 * beside them at the distance it had.
 */
export function laidOut(
  drawing: Drawing,
  ids: ReadonlySet<string> = new Set(),
): Drawing {
  const atoms = new Map<string, Atom>();
  const bonds = new Map<string, Bond>();
  for (const one of moleculesOf(drawing)) {
    if (ids.size && ![...one.atoms, ...one.bonds].some(({ id }) => ids.has(id)))
      continue;
    const own = tidied(one);
    own.atoms.forEach((atom) => atoms.set(atom.id, atom));
    own.bonds.forEach((bond) => bonds.set(bond.id, bond));
  }
  return withRoom(drawing, {
    ...drawing,
    atoms: drawing.atoms.map((atom) => atoms.get(atom.id) ?? atom),
    bonds: drawing.bonds.map((bond) => bonds.get(bond.id) ?? bond),
  });
}

/** The same molecule with its atoms at tidy places, around the middle where it was. */
export function tidied(net: Net): Net {
  // Groups stay groups: the engine places an atom in their stead.
  const plain = {
    atoms: net.atoms.map((atom) =>
      elementOf(atom.el) ? atom : { ...atom, el: "C", charge: 0 },
    ),
    bonds: net.bonds,
  };
  const { engine, atoms: order } = engineOf(plain);
  engine.inventCoordinates({ keepHydrogens: true });
  const found = netOf(engine);
  if (!found || found.atoms.length !== net.atoms.length) return net;
  const placed = {
    atoms: net.atoms.map(
      ({ id }) => found.atoms[order.findIndex((atom) => atom.id === id)],
    ),
    bonds: found.bonds,
  };
  const box = (atoms: Atom[], key: "x" | "y") => {
    const all = atoms.map((atom) => atom[key]);
    return (Math.min(...all) + Math.max(...all)) / 2;
  };
  const [x, y] = [box(net.atoms, "x"), box(net.atoms, "y")];
  // The engine turns it as it likes: put back the turn it had, and then its middle.
  const turn = turnOf(net.atoms, placed.atoms, x, y);
  const turned = net.atoms.map((atom, n) => {
    const own = placed.atoms[n];
    return {
      ...atom,
      x: own.x * Math.cos(turn) - own.y * Math.sin(turn),
      y: own.x * Math.sin(turn) + own.y * Math.cos(turn),
    };
  });
  const [dx, dy] = [x - box(turned, "x"), y - box(turned, "y")];
  const atoms = turned.map((atom) => ({
    ...atom,
    x: round(atom.x + dx),
    y: round(atom.y + dy),
  }));
  const wedges = placed.bonds.map(({ a, b, wedge }) => ({
    from: net.atoms[placed.atoms.findIndex(({ id }) => id === a)].id,
    to: net.atoms[placed.atoms.findIndex(({ id }) => id === b)].id,
    wedge,
  }));
  return crossed({
    atoms,
    bonds: net.bonds.map(({ wedge: _, ...bond }) => {
      const own = wedges.find(
        ({ from, to }) =>
          (from === bond.a && to === bond.b) || (from === bond.b && to === bond.a),
      );
      return own?.wedge ? { ...bond, a: own.from, b: own.to, wedge: own.wedge } : bond;
    }),
  });
}

/** The turn that brings the second set of atoms nearest to the first, in steps of 30 degrees. */
function turnOf(was: Atom[], now: Atom[], x: number, y: number): number {
  let [cos, sin] = [0, 0];
  was.forEach((atom, n) => {
    const [ax, ay, bx, by] = [atom.x - x, atom.y - y, now[n].x, now[n].y];
    cos += ax * bx + ay * by;
    sin += ay * bx - ax * by;
  });
  const step = Math.PI / 6;
  return Math.round(Math.atan2(sin, cos) / step) * step;
}

export interface Stereo {
  /** R, S, or ? where a stereocenter has no wedge, by the atom. */
  centers: Map<string, "R" | "S" | "?">;
  /** E or Z, by the bond. */
  doubles: Map<string, "E" | "Z">;
}

const stereos = new WeakMap<readonly Atom[], [readonly Bond[], Stereo]>();

/** What is right-handed and what is left-handed in a drawing. */
export function stereoOf(net: Net): Stereo {
  const known = stereos.get(net.atoms);
  if (known?.[0] === net.bonds) return known[1];
  const own: Stereo = { centers: new Map(), doubles: new Map() };
  const drawing = net as Drawing;
  for (const part of net.atoms.length ? moleculesOf({ ...drawing, parts: [] }) : []) {
    try {
      const { engine, atoms } = engineOf(part);
      engine.ensureHelperArrays(Engine.cHelperCIP);
      const wedged = new Set(part.bonds.flatMap(({ a, wedge }) => (wedge ? [a] : [])));
      atoms.forEach(({ id, el, charge }, atom) => {
        const parity = engine.getAtomCIPParity(atom);
        if (parity === Engine.cAtomCIPParityRorM) own.centers.set(id, "R");
        else if (parity === Engine.cAtomCIPParitySorP) own.centers.set(id, "S");
        // Nitrogen in a corner of two rings can't turn inside out, but nobody marks it.
        else if (
          engine.isAtomStereoCenter(atom) &&
          !wedged.has(id) &&
          (el !== "N" || charge)
        )
          own.centers.set(id, "?");
      });
      const graph = graphOf(part);
      for (let bond = 0; bond < engine.getAllBonds(); bond++) {
        const parity = engine.getBondCIPParity(bond);
        const side =
          parity === Engine.cBondCIPParityEorP
            ? "E"
            : parity === Engine.cBondCIPParityZorM
              ? "Z"
              : null;
        if (!side) continue;
        const [a, b] = [0, 1].map(
          (end) => atoms[engine.getBondAtom(end as 0 | 1, bond)],
        );
        const found = graph.around(a.id).find(({ atom }) => atom.id === b.id)?.bond;
        if (found) own.doubles.set(found.id, side);
      }
    } catch {
      // Too odd for the engine: the drawing has no letters then.
    }
  }
  stereos.set(net.atoms, [net.bonds, own]);
  return own;
}

/** R and S to show in a drawing: a center without a wedge has none. */
export const handedOf = (net: Net): Handed =>
  new Map([...stereoOf(net).centers].filter(([, side]) => side !== "?"));

export interface Identity {
  /** The same for molecules that are the same, mirror images apart. */
  exact: string;
  /** The same when only wedges and the sides of double bonds differ. */
  flat: string;
}

export function identityOf(net: Net): Identity {
  const { engine } = engineOf(net);
  return {
    exact: engine.getIDCode(),
    flat: CanonizerUtil.getIDCode(engine, CanonizerUtil.NOSTEREO),
  };
}

let known: Map<string, string> | undefined;
/** The name of a common molecule, or null. A mirror image is another molecule. */
export function commonNameOf(net: Net): string | null {
  known ??= new Map(
    COMMON.flatMap(({ name, smiles }) => {
      const own = readSmiles(smiles);
      return own ? [[identityOf(own).exact, name]] : [];
    }),
  );
  return known.get(identityOf(net).exact) ?? null;
}

/** A number for each atom that is the same in every drawing of a molecule, without its stereo. */
export function ranksOf(net: Net): Map<string, number> {
  const { engine, atoms } = engineOf(net);
  engine.stripStereoInformation();
  const ranks = engine.getFinalRanks(0);
  return new Map(atoms.map(({ id }, n) => [id, ranks[n]]));
}

/**
 * As SMILES, for other programs. Null when SMILES can't hold it whole, which happens with some
 * double bonds: it is read back to see.
 */
export function toSmiles(net: Net): string | null {
  try {
    const { engine } = engineOf(net);
    const smiles = engine.toIsomericSmiles();
    const again = Engine.fromSmiles(smiles);
    return again.getIDCode() === engine.getIDCode() ? smiles : null;
  } catch {
    return null;
  }
}
