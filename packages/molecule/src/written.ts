// Molecules and mechanisms from text, as code or a model writes them.

import { readNumbered, readSmiles, tidied } from "./chemistry.js";
import { bendFor } from "./draw.js";
import { reactionRow } from "./edit.js";
import { moleculesOf, type Net } from "./graph.js";
import { followed } from "./mechanism.js";
import { newDrawing, newId, type Curve, type Drawing, type Place } from "./model.js";

/** SMILES with a dot between molecules, each laid out on its own. */
export function netsOf(smiles: string): Net[] | null {
  const nets = smiles.trim() ? smiles.trim().split(".").map(readSmiles) : [];
  return nets.includes(null) ? null : (nets as Net[]);
}

export interface Conditions {
  above?: string;
  below?: string;
}

/** A reaction from SMILES. Without a product, a question mark stands after the arrow. */
export function reactionOf(
  before: string,
  after: string,
  conditions: Conditions = {},
): Drawing | null {
  const [left, right] = [netsOf(before), netsOf(after)];
  if (!left?.length || !right) return null;
  const drawing = newDrawing("", reactionRow(left, right, conditions));
  if (right.length) return drawing;
  const [{ to }] = drawing.arrows;
  return {
    ...drawing,
    notes: [...drawing.notes, { id: newId(), x: to.x + 1, y: 0, text: "?" }],
  };
}

/** A curved arrow by the numbers of its atoms: from "1" or the bond "2-3" to "2" or "2-3". */
export interface WrittenCurve {
  from: string;
  to: string;
}

/**
 * A step of a mechanism from SMILES with a number at each atom that takes part. What comes out of
 * it is what the curved arrows give, so it always fits them. Null when an arrow can't be followed.
 */
export function mechanismFrom(
  before: string,
  curves: readonly WrittenCurve[],
  conditions: Conditions = {},
): Drawing | null {
  const parts = before.trim().split(".").map(readNumbered);
  if (!before.trim() || parts.includes(null) || !curves.length) return null;
  const all = parts.filter((part) => part !== null);
  const numbered = new Map(all.flatMap((part) => [...part.numbered]));
  const bonds = all.flatMap(({ net }) => net.bonds);
  const place = (text: string): Place | null => {
    const [a, b] = text.split("-").map((one) => numbered.get(Number(one)));
    if (!a) return null;
    if (!text.includes("-")) return { atom: a };
    const bond = bonds.find(
      (one) => (one.a === a && one.b === b) || (one.a === b && one.b === a),
    );
    return bond ? { bond: bond.id } : null;
  };
  const own: Curve[] = [];
  for (const { from, to } of curves) {
    const [start, end] = [place(from), place(to)];
    if (!start || !end) return null;
    own.push({ id: newId(), from: start, to: end, bend: 1 });
  }
  const left = reactionRow(
    all.map(({ net }) => net),
    [],
  );
  const { net, problems } = followed(left, own);
  if (problems.length) return null;
  const after = moleculesOf(newDrawing("", net)).map((molecule) =>
    renamed(tidied(molecule)),
  );
  return newDrawing("", {
    ...reactionRow(
      all.map((part) => part.net),
      after,
      conditions,
    ),
    curves: own.map((curve) => ({ ...curve, bend: bendFor(left, curve) })),
  });
}

/** The same with ids of its own. */
function renamed({ atoms, bonds }: Net): Net {
  const ids = new Map(atoms.map(({ id }) => [id, newId()]));
  return {
    atoms: atoms.map((atom) => ({ ...atom, id: ids.get(atom.id)! })),
    bonds: bonds.map((bond) => ({
      ...bond,
      id: newId(),
      a: ids.get(bond.a)!,
      b: ids.get(bond.b)!,
    })),
  };
}
