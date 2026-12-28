// The table of amounts: from what someone weighed to moles, equivalents and the yield.

import { factsOf } from "./facts.js";
import type { Molecule } from "./graph.js";
import type { Measured } from "./model.js";
import type { Step } from "./reaction.js";

export interface Amount {
  molecule: Molecule;
  side: "before" | "after";
  /** In grams per mole; null for a molecule with a part that can be anything. */
  molar: number | null;
  mass: number | null;
  volume: number | null;
  density: number | null;
  /** In millimoles. */
  moles: number | null;
  /** Against what runs out first. */
  equivalents: number | null;
  /** The most of a product that can form, in grams. */
  most: number | null;
  /** The part of that which was found. */
  yield: number | null;
}
export interface Amounts {
  rows: Amount[];
  /** What runs out first. Known once two substances have an amount, or there is only one. */
  limiting: Molecule | null;
}

const given = (value: number | undefined): number | null =>
  value !== undefined && Number.isFinite(value) && value >= 0 ? value : null;

/** Fills in what follows from what was measured. */
export function filledIn(measured: Measured, molar: number | null) {
  let mass = given(measured.mass);
  let volume = given(measured.volume);
  const density = given(measured.density);
  let moles = given(measured.moles);
  if (mass === null && volume !== null && density) mass = volume * density;
  if (mass === null && moles !== null && molar) mass = (moles * molar) / 1000;
  if (moles === null && mass !== null && molar) moles = (mass / molar) * 1000;
  if (volume === null && mass !== null && density) volume = mass / density;
  return { mass, volume, density, moles };
}

export function amountsOf({ before, after }: Pick<Step, "before" | "after">): Amounts {
  const row =
    (side: Amount["side"]) =>
    (molecule: Molecule): Amount => {
      const molar = factsOf(molecule)?.mass ?? null;
      return {
        molecule,
        side,
        molar,
        ...filledIn(molecule.part.measured, molar),
        equivalents: null,
        most: null,
        yield: null,
      };
    };
  const [left, right] = [before.map(row("before")), after.map(row("after"))];
  /** How often the reaction can run with it. */
  const runs = ({ moles, molecule }: Amount) => moles! / molecule.part.count;
  const known = left.filter(({ moles }) => moles !== null);
  const [first] = [...known].sort((a, b) => runs(a) - runs(b));
  const enough = known.length > 1 || left.length === 1;
  if (first && first.moles) {
    for (const one of known) one.equivalents = one.moles! / first.moles;
    for (const one of right) {
      if (one.molar === null) continue;
      one.most = (runs(first) * one.molecule.part.count * one.molar) / 1000;
      if (one.mass !== null && one.most) one.yield = one.mass / one.most;
    }
  }
  return { rows: [...left, ...right], limiting: (enough && first?.molecule) || null };
}
