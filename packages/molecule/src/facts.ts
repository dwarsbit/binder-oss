// The formula and the masses of a molecule.

import { elementOf, hydrogensOf } from "./elements.js";
import { graphOf, type Net } from "./graph.js";
import { expanded, isAnything } from "./groups.js";

export interface Count {
  el: string;
  count: number;
}
export interface Facts {
  /** Carbon first, then hydrogen, then the rest by name (the order of Hill). */
  counts: Count[];
  charge: number;
  /** In grams per mole. */
  mass: number;
  /** Of the molecule with the most common isotopes, for mass spectrometry. */
  exact: number;
  /** The part of its weight that each element has. */
  shares: Array<{ el: string; share: number }>;
}

/** The weight of an electron, in the same unit as `exact`. */
const ELECTRON = 0.000548579909;

/** How many atoms of each element there are, with the hydrogens that aren't drawn. */
export function countsOf(net: Net): Count[] | null {
  if (!net.atoms.length || net.atoms.some(({ el }) => isAnything(el))) return null;
  const own = expanded(net);
  const graph = graphOf(own);
  const counts = new Map<string, number>();
  const add = (el: string, by: number) => counts.set(el, (counts.get(el) ?? 0) + by);
  for (const { id, el, charge } of own.atoms) {
    add(el, 1);
    const hydrogens = hydrogensOf(el, graph.bondsOf(id), charge);
    if (hydrogens) add("H", hydrogens);
  }
  return sorted(counts);
}

export function sorted(counts: ReadonlyMap<string, number>): Count[] {
  const carbon = counts.has("C");
  const rank = (el: string) =>
    carbon && el === "C" ? 0 : carbon && el === "H" ? 1 : 2;
  return [...counts]
    .filter(([, count]) => count)
    .map(([el, count]) => ({ el, count }))
    .sort((a, b) => rank(a.el) - rank(b.el) || (a.el < b.el ? -1 : 1));
}

export const chargeOf = (net: Net): number =>
  expanded(net).atoms.reduce((sum, { charge }) => sum + charge, 0);

/** Null when it has a part that can be anything, such as R. */
export function factsOf(net: Net): Facts | null {
  const counts = countsOf(net);
  if (!counts) return null;
  const charge = chargeOf(net);
  const sum = (key: "weight" | "exact") =>
    counts.reduce((all, { el, count }) => all + elementOf(el)![key] * count, 0);
  const mass = sum("weight");
  return {
    counts,
    charge,
    mass,
    exact: sum("exact") - charge * ELECTRON,
    shares: counts.map(({ el, count }) => ({
      el,
      share: (elementOf(el)!.weight * count) / mass,
    })),
  };
}

/** A piece of a formula: how it stands beside the line. */
export interface Run {
  text: string;
  is?: "sub" | "sup";
}

export const chargeText = (charge: number): string =>
  charge
    ? `${Math.abs(charge) > 1 ? Math.abs(charge) : ""}${charge > 0 ? "+" : "−"}`
    : "";

export function formulaRuns(counts: readonly Count[], charge = 0): Run[] {
  const runs: Run[] = [];
  for (const { el, count } of counts) {
    runs.push({ text: el });
    if (count > 1) runs.push({ text: String(count), is: "sub" });
  }
  if (charge) runs.push({ text: chargeText(charge), is: "sup" });
  return runs;
}

/** C9H8O4, or C2H3O2−. */
export const formulaOf = (counts: readonly Count[], charge = 0): string =>
  formulaRuns(counts, charge)
    .map(({ text }) => text)
    .join("");

const SUBS = "₀₁₂₃₄₅₆₇₈₉";
/** The same with small digits, as plain text. */
export const formulaText = (counts: readonly Count[], charge = 0): string =>
  formulaRuns(counts, charge)
    .map(({ text, is }) =>
      is === "sub"
        ? text.replace(/\d/g, (digit) => SUBS[Number(digit)])
        : is === "sup"
          ? text.replace(/[\d+−]/g, (one) =>
              one === "+" ? "⁺" : one === "−" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(one)],
            )
          : text,
    )
    .join("");

/**
 * A line such as "H2SO4, 80 °C" with its formulas set: digits behind a letter go down, and a
 * charge at the end of a formula goes up.
 */
export function wordRuns(text: string): Run[] {
  const runs: Run[] = [];
  const add = (part: string, is?: Run["is"]) => {
    if (!part) return;
    const last = runs.at(-1);
    if (last && last.is === is) last.text += part;
    else runs.push(is ? { text: part, is } : { text: part });
  };
  for (const word of text.split(/(\s+|[,;/])/)) {
    // Letters and digits that are all elements: "NaOH" and "H2O", not "Heat" or "pH7".
    const bare = word.replace(/^\d+(?=[A-Z(])/, "");
    const formula = /^(?:\(?(?:[A-Z][a-z]?)\d*\)?\d*)+(?:\^?\d?[+−-])?$/.test(bare)
      ? [...bare.matchAll(/[A-Z][a-z]?/g)].every(
          ([el]) => elementOf(el) || /^(Me|Et|Ph|Ac|Bu|Pr|Ar|Ts|Bn|R|X)$/.test(el),
        )
      : false;
    if (!formula) {
      add(word);
      continue;
    }
    add(word.slice(0, word.length - bare.length));
    const [, body, charge = ""] = /^(.*?)(\^?\d?[+−-])?$/.exec(
      /\d[+−-]$/.test(bare) && !bare.includes("^")
        ? bare.replace(/([+−-])$/, "^$1")
        : bare,
    )!;
    for (const [part] of body.matchAll(/\d+|\D+/g))
      add(part, /\d/.test(part) ? "sub" : undefined);
    add(charge.replace("^", "").replace("-", "−"), "sup");
  }
  return runs;
}
