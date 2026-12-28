// Compares a molecule that someone drew with the one that is right, and says what differs.

import { identityOf, ranksOf, stereoOf, type Identity } from "./chemistry.js";
import { mistakesOf } from "./check.js";
import { chargeOf, countsOf } from "./facts.js";
import { graphOf, moleculesOf, type Molecule, type Net } from "./graph.js";
import { expanded } from "./groups.js";
import type { Drawing } from "./model.js";

export type Difference =
  /** An atom has more bonds than it can have. */
  | { what: "room"; el: string; has: number; most: number }
  /** The elements that are too many and too few, hydrogen apart. */
  | { what: "atoms"; right: boolean; more: string; fewer: string }
  /** The same atoms, but more or fewer hydrogens. */
  | { what: "hydrogens"; more: number; fewer: number }
  | { what: "charge"; given: number; needs: number }
  /** The same atoms, joined in another way or in the right one. */
  | { what: "joined"; right: boolean }
  | { what: "double"; right: boolean; given: string; needs: string }
  /** R or S of an atom beside `near`; `given` is empty when it has no wedge. */
  | {
      what: "center";
      right: boolean;
      el: string;
      near: string;
      given: string;
      needs: string;
    }
  /** It differs in its wedges, where there is no R or S to name. */
  | { what: "wedges" }
  | { what: "extra"; count: number }
  | { what: "missing"; count: number };

export interface Comparison {
  verdict: "right" | "partly" | "wrong";
  differences: Difference[];
  /** The atoms of the student's to look at again. */
  atoms: string[];
}

const listed = (counts: ReadonlyMap<string, number>) =>
  [...counts].map(([el, count]) => (count > 1 ? `${count} ${el}` : el)).join(", ");

function offBy(own: Net, key: Net) {
  const [mine, right] = [own, key].map(
    (net) => new Map((countsOf(net) ?? []).map(({ el, count }) => [el, count])),
  );
  const more = new Map<string, number>();
  const fewer = new Map<string, number>();
  for (const el of new Set([...mine.keys(), ...right.keys()])) {
    const by = (mine.get(el) ?? 0) - (right.get(el) ?? 0);
    if (by > 0) more.set(el, by);
    else if (by < 0) fewer.set(el, -by);
  }
  return { more, fewer };
}
const distance = (own: Net, key: Net) => {
  const { more, fewer } = offBy(own, key);
  return [...more.values(), ...fewer.values()].reduce((sum, by) => sum + by, 0);
};

/** The element beside an atom that says best which one it is. */
export function besideOf(net: Net, id: string): string {
  const near = graphOf(net)
    .around(id)
    .map(({ atom }) => atom.el)
    .filter((el) => el !== "C" && el !== "H");
  return near[0] ?? "";
}

interface Named {
  molecule: Molecule;
  is: Identity;
}

/** What differs in the sides of two molecules that are joined alike. */
function sidesOf(
  own: Named,
  key: Named,
): { differences: Difference[]; atoms: string[] } {
  // Both with their groups written out, as the numbers of the engine are.
  const [mine, right] = [expanded(own.molecule), expanded(key.molecule)];
  const [now, needs] = [stereoOf(mine), stereoOf(right)];
  const ranks = ranksOf(mine);
  const byRank = new Map([...ranks].map(([id, rank]) => [rank, id]));
  const keyRanks = ranksOf(right);
  const at = (id: string) => byRank.get(keyRanks.get(id)!)!;
  const differences: Difference[] = [];
  const atoms: string[] = [];
  for (const [id, side] of needs.centers) {
    if (side === "?") continue;
    const own = at(id);
    const given = now.centers.get(own) ?? "?";
    differences.push({
      what: "center",
      right: given === side,
      el: graphOf(mine).atoms.get(own)!.el,
      near: besideOf(mine, own),
      given: given === "?" ? "" : given,
      needs: side,
    });
    if (given !== side) atoms.push(own);
  }
  const ends = (net: Net, doubles: ReadonlyMap<string, string>) =>
    net.bonds.flatMap(({ id, a, b }) => (doubles.has(id) ? [{ id, a, b }] : []));
  for (const { id, a, b } of ends(right, needs.doubles)) {
    const [from, to] = [at(a), at(b)];
    const bond = mine.bonds.find(
      (one) => (one.a === from && one.b === to) || (one.a === to && one.b === from),
    );
    const given = (bond && now.doubles.get(bond.id)) ?? "";
    const side = needs.doubles.get(id)!;
    differences.push({ what: "double", right: given === side, given, needs: side });
    if (given !== side) atoms.push(from, to);
  }
  const open = [...needs.centers.values()].includes("?");
  if (!atoms.length && !open && own.is.exact !== key.is.exact)
    differences.push({ what: "wedges" });
  return { differences, atoms };
}

/**
 * What someone drew against what is right. Salts and water that they draw beside the product are
 * no mistake. With `sides`, wedges and the sides of double bonds count too.
 */
export function comparedWith(own: Drawing, right: Drawing, sides: boolean): Comparison {
  const mistakes = mistakesOf(own);
  if (mistakes.length)
    return {
      verdict: "wrong",
      differences: mistakes
        .slice(0, 2)
        .map(({ el, has, most }) => ({ what: "room", el, has, most })),
      atoms: mistakes.map(({ atom }) => atom),
    };
  const named = (molecule: Molecule): Named => ({ molecule, is: identityOf(molecule) });
  const drawn = moleculesOf(own).map(named);
  const keys = moleculesOf(right).map(named);
  const take = (which: (one: Named) => boolean): Named | undefined => {
    const at = drawn.findIndex(which);
    return at < 0 ? undefined : drawn.splice(at, 1)[0];
  };
  const pairs = keys.map((key) => ({
    key,
    own: take(({ is }) => is.exact === key.is.exact),
  }));
  for (const pair of pairs) pair.own ??= take(({ is }) => is.flat === pair.key.is.flat);
  const differences: Difference[] = [];
  const atoms: string[] = [];
  let joined = 0;
  let missing = 0;
  for (const pair of pairs.filter((one) => !one.own)) {
    const [nearest] = drawn.toSorted(
      (a, b) =>
        distance(a.molecule, pair.key.molecule) -
        distance(b.molecule, pair.key.molecule),
    );
    if (!nearest) {
      missing++;
      continue;
    }
    take((one) => one === nearest);
    const { more, fewer } = offBy(nearest.molecule, pair.key.molecule);
    const hydrogens = { more: more.get("H") ?? 0, fewer: fewer.get("H") ?? 0 };
    more.delete("H");
    fewer.delete("H");
    const charges = [nearest, pair.key].map(({ molecule }) => chargeOf(molecule));
    if (more.size || fewer.size)
      differences.push({
        what: "atoms",
        right: false,
        more: listed(more),
        fewer: listed(fewer),
      });
    else {
      differences.push({ what: "atoms", right: true, more: "", fewer: "" });
      if (charges[0] !== charges[1])
        differences.push({ what: "charge", given: charges[0], needs: charges[1] });
      else if (hydrogens.more || hydrogens.fewer)
        differences.push({ what: "hydrogens", ...hydrogens });
      else differences.push({ what: "joined", right: false });
    }
  }
  for (const { key, own: mine } of pairs) {
    if (!mine) continue;
    joined++;
    differences.push({ what: "joined", right: true });
    if (!sides) continue;
    const found = sidesOf(mine, key);
    differences.push(...found.differences);
    atoms.push(...found.atoms);
  }
  if (missing) differences.push({ what: "missing", count: missing });
  const extra = drawn.filter(({ molecule }) =>
    molecule.atoms.some(({ el }) => el === "C"),
  ).length;
  if (extra) differences.push({ what: "extra", count: extra });
  const good = differences.every((one) => "right" in one && one.right);
  return {
    verdict: good ? "right" : joined ? "partly" : "wrong",
    differences,
    atoms,
  };
}
