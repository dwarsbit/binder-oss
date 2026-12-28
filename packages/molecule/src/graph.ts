// Which atoms belong together: neighbors, molecules and rings.

import type { Atom, Bond, Box, Drawing, Part, Point } from "./model.js";

export interface Neighbor {
  atom: Atom;
  bond: Bond;
}
export interface Graph {
  atoms: ReadonlyMap<string, Atom>;
  /** The bonds of each atom with what is at their other end. */
  around: (atom: string) => readonly Neighbor[];
  /** All bonds of an atom together, a double one counted twice. */
  bondsOf: (atom: string) => number;
}

/** Atoms with the bonds between them; a drawing is one. */
export type Net = Pick<Drawing, "atoms" | "bonds">;

const graphs = new WeakMap<readonly Atom[], [readonly Bond[], Graph]>();

export function graphOf({ atoms, bonds }: Net): Graph {
  const known = graphs.get(atoms);
  if (known?.[0] === bonds) return known[1];
  const byId = new Map(atoms.map((atom) => [atom.id, atom]));
  const around = new Map<string, Neighbor[]>(atoms.map(({ id }) => [id, []]));
  for (const bond of bonds) {
    const [a, b] = [byId.get(bond.a), byId.get(bond.b)];
    if (!a || !b) continue;
    around.get(a.id)!.push({ atom: b, bond });
    around.get(b.id)!.push({ atom: a, bond });
  }
  const none: Neighbor[] = [];
  const graph: Graph = {
    atoms: byId,
    around: (atom) => around.get(atom) ?? none,
    bondsOf: (atom) =>
      (around.get(atom) ?? none).reduce((sum, { bond }) => sum + bond.order, 0),
  };
  graphs.set(atoms, [bonds, graph]);
  return graph;
}

/** One molecule: atoms that hang together. */
export interface Molecule extends Net {
  /** The box around the middles of its atoms. */
  box: Box;
  part: Part;
}

const NO_PART = { name: "", count: 1, measured: {} };

const molecules = new WeakMap<Drawing, Molecule[]>();

/** The molecules of a drawing, in the order of their first atoms. */
export function moleculesOf(drawing: Drawing): Molecule[] {
  const known = molecules.get(drawing);
  if (known) return known;
  const graph = graphOf(drawing);
  const seen = new Map<string, number>();
  const found: Atom[][] = [];
  for (const first of drawing.atoms) {
    if (seen.has(first.id)) continue;
    const own: Atom[] = [];
    const next = [first];
    seen.set(first.id, found.length);
    for (let atom = next.pop(); atom; atom = next.pop()) {
      own.push(atom);
      for (const { atom: other } of graph.around(atom.id))
        if (!seen.has(other.id)) {
          seen.set(other.id, found.length);
          next.push(other);
        }
    }
    found.push(own);
  }
  const bonds: Bond[][] = found.map(() => []);
  for (const bond of drawing.bonds) bonds[seen.get(bond.a) ?? -1]?.push(bond);
  const all = found.map((atoms, n) => ({
    atoms,
    bonds: bonds[n],
    box: boxAround(atoms)!,
    part: drawing.parts.find(({ atom }) => seen.get(atom) === n) ?? {
      atom: atoms[0].id,
      ...NO_PART,
    },
  }));
  molecules.set(drawing, all);
  return all;
}

export function boxAround(points: readonly Point[]): Box | null {
  if (!points.length) return null;
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The largest ring we look for: past this one, atoms are drawn as a chain. */
const MOST_IN_RING = 12;
const rings = new WeakMap<Graph, string[][]>();

/** The smallest ring through each bond, as the atoms along it. */
export function ringsOf(net: Net): string[][] {
  const graph = graphOf(net);
  const known = rings.get(graph);
  if (known) return known;
  const found = new Map<string, string[]>();
  for (const { id, a, b } of net.bonds) {
    // From one end to the other, without this bond.
    const from = new Map<string, string | null>([[a, null]]);
    let edge = [a];
    for (let size = 2; edge.length && size <= MOST_IN_RING && !from.has(b); size++) {
      const next: string[] = [];
      for (const at of edge)
        for (const { atom, bond } of graph.around(at))
          if (bond.id !== id && !from.has(atom.id)) {
            from.set(atom.id, at);
            next.push(atom.id);
          }
      edge = next;
    }
    if (!from.has(b)) continue;
    const ring: string[] = [];
    for (let at: string | null = b; at !== null; at = from.get(at) ?? null)
      ring.push(at);
    found.set([...ring].sort().join(), ring);
  }
  const all = [...found.values()];
  rings.set(graph, all);
  return all;
}
