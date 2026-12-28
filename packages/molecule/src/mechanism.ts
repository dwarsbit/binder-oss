// Follows the curved arrows of a mechanism: each moves a pair of electrons, and together they have
// to make the molecules after the reaction's arrow.

import { identityOf, ranksOf, stereoOf } from "./chemistry.js";
import { hydrogensOf, mostBonds } from "./elements.js";
import { graphOf, moleculesOf, type Molecule, type Net } from "./graph.js";
import { expanded } from "./groups.js";
import {
  newBond,
  type Atom,
  type Bond,
  type Curve,
  type Drawing,
  type Order,
  type Place,
} from "./model.js";
import { pairsOf } from "./draw.js";
import type { Step } from "./reaction.js";

/** What one curved arrow does, for a sentence about it. */
export type Move =
  | { is: "forms"; a: Atom; b: Atom; order: number }
  | { is: "breaks"; a: Atom; b: Atom; order: number; to: Atom };

export type Problem =
  /** It starts at an atom without a lone pair. */
  | { is: "no-pair"; curve: string; atom: Atom }
  /** It goes to a place that it can't reach. */
  | { is: "nowhere"; curve: string }
  /** An atom ends with more bonds than it can have. */
  | { is: "too-many"; atom: Atom; has: number; most: number };

export interface Followed {
  net: Net;
  moves: Move[];
  problems: Problem[];
}

/** The curves whose both ends are in these molecules. */
export function curvesIn({ curves }: Pick<Drawing, "curves">, net: Net): Curve[] {
  const [atoms, bonds] = [net.atoms, net.bonds].map(
    (all) => new Set(all.map(({ id }) => id)),
  );
  const has = (place: Place) =>
    "atom" in place ? atoms.has(place.atom) : bonds.has(place.bond);
  return curves.filter(({ from, to }) => has(from) && has(to));
}

/**
 * Every way to read the arrows, the likeliest first. An arrow from a double bond to another atom
 * doesn't say which end of the bond gets that atom: usually the nearer one, unless that has no room.
 */
export function waysToFollow(net: Net, curves: readonly Curve[]): Followed[] {
  const bonds = new Map(net.bonds.map((bond) => [bond.id, bond]));
  const loose = curves
    .filter(({ from, to }) => {
      const bond = "bond" in from ? bonds.get(from.bond) : undefined;
      return bond && "atom" in to && to.atom !== bond.a && to.atom !== bond.b;
    })
    .slice(0, 3);
  const all = Array.from({ length: 2 ** loose.length }, (_, way) =>
    follow(net, curves, new Set(loose.filter((_, n) => way & (1 << n)))),
  );
  return [
    ...all.filter(({ problems }) => !problems.length),
    ...all.filter(({ problems }) => problems.length),
  ];
}

/** Moves the electrons as the arrows say. */
export const followed = (net: Net, curves: readonly Curve[]): Followed =>
  waysToFollow(net, curves)[0];

/** The curves in `others` go from the end of their bond that is further away. */
function follow(
  net: Net,
  curves: readonly Curve[],
  others: ReadonlySet<Curve>,
): Followed {
  const was = graphOf(net);
  const atoms = new Map(net.atoms.map((atom) => [atom.id, { ...atom }]));
  const bonds = new Map<string, Omit<Bond, "order"> & { order: number }>(
    net.bonds.map((bond) => [bond.id, { ...bond }]),
  );
  const moves: Move[] = [];
  const problems: Problem[] = [];
  const atomOf = (id: string) => was.atoms.get(id)!;
  const between = (a: string, b: string) =>
    [...bonds.values()].find(
      (bond) => (bond.a === a && bond.b === b) || (bond.a === b && bond.b === a),
    );
  const form = (a: string, b: string) => {
    const bond = between(a, b);
    if (bond) bond.order++;
    else {
      const own = newBond(a, b);
      bonds.set(own.id, own);
    }
    moves.push({ is: "forms", a: atomOf(a), b: atomOf(b), order: bond?.order ?? 1 });
  };
  const charge = (id: string, by: number) => {
    atoms.get(id)!.charge += by;
  };
  for (const curve of curves) {
    const { from, to } = curve;
    if ("atom" in from) {
      const start = from.atom;
      let end: string | null = null;
      if ("atom" in to) end = to.atom === start ? null : to.atom;
      else {
        // A lone pair that becomes the second line of a bond beside it.
        const bond = bonds.get(to.bond);
        if (bond?.a === start) end = bond.b;
        else if (bond?.b === start) end = bond.a;
      }
      if (!end) {
        problems.push({ is: "nowhere", curve: curve.id });
        continue;
      }
      if (!pairsOf(was, start)) {
        problems.push({ is: "no-pair", curve: curve.id, atom: atomOf(start) });
        continue;
      }
      form(start, end);
      charge(start, 1);
      charge(end, -1);
      continue;
    }
    const bond = bonds.get(from.bond);
    if (!bond || bond.order < 1) {
      problems.push({ is: "nowhere", curve: curve.id });
      continue;
    }
    const { a, b } = bond;
    const break_ = (taker: string) => {
      bond.order--;
      moves.push({
        is: "breaks",
        a: atomOf(a),
        b: atomOf(b),
        order: bond.order,
        to: atomOf(taker),
      });
    };
    if ("atom" in to) {
      if (to.atom === a || to.atom === b) {
        break_(to.atom);
        charge(to.atom, -1);
        charge(to.atom === a ? b : a, 1);
        continue;
      }
      const target = atomOf(to.atom);
      const far = (id: string) =>
        Math.hypot(atomOf(id).x - target.x, atomOf(id).y - target.y);
      const [end, other] = far(a) <= far(b) !== others.has(curve) ? [a, b] : [b, a];
      break_(end);
      form(end, to.atom);
      charge(other, 1);
      charge(to.atom, -1);
      continue;
    }
    const next = bonds.get(to.bond);
    const shared = next && [a, b].find((id) => id === next.a || id === next.b);
    if (!next || next === bond || !shared) {
      problems.push({ is: "nowhere", curve: curve.id });
      continue;
    }
    const end = next.a === shared ? next.b : next.a;
    break_(shared);
    form(shared, end);
    charge(shared === a ? b : a, 1);
    charge(end, -1);
  }
  const left = [...bonds.values()].filter(({ order }) => order > 0) as Bond[];
  const result: Net = {
    atoms: [...atoms.values()],
    bonds: left.map((bond) => ({ ...bond, order: Math.min(3, bond.order) as Order })),
  };
  // Hydrogens don't move unless they are drawn.
  const now = graphOf(result);
  for (const { id, el, charge: own } of result.atoms) {
    const before = hydrogensOf(el, was.bondsOf(id), atomOf(id).charge);
    const most = mostBonds(el, own);
    const has = now.bondsOf(id) + before;
    if (most === null || has <= most) continue;
    // Said with the charge it had: carbon takes four, whatever the arrows make of it.
    const usual = mostBonds(el, atomOf(id).charge) ?? most;
    problems.push({
      is: "too-many",
      atom: atomOf(id),
      has,
      most: usual < has ? usual : most,
    });
  }
  return { net: result, moves, problems };
}

export interface Turned {
  atom: Atom;
  from: "R" | "S";
  to: "R" | "S";
}
export type Mechanism =
  | { is: "none" }
  /** The arrows go somewhere, but there is nothing drawn to compare with. */
  | ({ is: "open" } & Followed)
  | ({ is: "right"; turned: Turned[] } & Followed)
  /** `extra` are molecules the arrows give that aren't drawn; `wrong` are drawn, but not given. */
  | ({ is: "wrong"; extra: Molecule[]; wrong: Molecule[] } & Followed);

const joined = (molecules: readonly Molecule[]): Net => ({
  atoms: molecules.flatMap(({ atoms }) => atoms),
  bonds: molecules.flatMap(({ bonds }) => bonds),
});
const split = (net: Net) => moleculesOf({ ...(net as Drawing), parts: [] });

/** Whether the curved arrows of a step lead to what is drawn after it. */
export function mechanismOf(
  drawing: Drawing,
  { before, after, beside }: Step,
): Mechanism {
  const start = expanded(joined([...before, ...beside]));
  const curves = curvesIn(drawing, start);
  if (!curves.length) return { is: "none" };
  const ways = waysToFollow(start, curves);
  if (!after.length || ways[0].problems.length) return { is: "open", ...ways[0] };
  // What is drawn after the arrow tells which end of a double bond was meant.
  const found = ways
    .filter(({ problems }) => !problems.length)
    .map((way) => compared(start, way, after));
  return found.find(({ is }) => is === "right") ?? found[0];
}

function compared(start: Net, own: Followed, after: readonly Molecule[]): Mechanism {
  const given = split(own.net).map((molecule) => ({
    molecule,
    flat: identityOf(molecule).flat,
  }));
  const drawn = after.map((molecule) => ({
    molecule,
    flat: identityOf(molecule).flat,
  }));
  const wrong: Molecule[] = [];
  const turned: Turned[] = [];
  for (const one of drawn) {
    const at = given.findIndex(({ flat }) => flat === one.flat);
    if (at < 0) {
      wrong.push(one.molecule);
      continue;
    }
    const [{ molecule }] = given.splice(at, 1);
    turned.push(...turnedIn(start, molecule, one.molecule));
  }
  // Water and salts that stay out of a drawing are no mistake; what is drawn has to come out.
  if (wrong.length)
    return { is: "wrong", ...own, extra: given.map(({ molecule }) => molecule), wrong };
  return { is: "right", ...own, turned };
}

/** The stereocenters that change between R and S. */
function turnedIn(start: Net, given: Molecule, drawn: Molecule): Turned[] {
  const [was, now] = [stereoOf(start).centers, stereoOf(drawn).centers];
  if (!was.size || !now.size) return [];
  const byRank = new Map([...ranksOf(drawn)].map(([id, rank]) => [rank, id]));
  const ranks = ranksOf(given);
  return given.atoms.flatMap(({ id }) => {
    const from = was.get(id);
    const to = now.get(byRank.get(ranks.get(id)!) ?? "");
    const atom = start.atoms.find((one) => one.id === id)!;
    return from && to && from !== "?" && to !== "?" && from !== to
      ? [{ atom, from, to }]
      : [];
  });
}
