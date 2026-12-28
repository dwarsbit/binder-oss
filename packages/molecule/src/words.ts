// What is in a drawing, for people who can't see it. Names and formulas are the same in every
// language, so this needs no words of its own.

import { chargeOf, countsOf, formulaOf } from "./facts.js";
import { moleculesOf, type Molecule } from "./graph.js";
import type { Drawing } from "./model.js";
import { stepsOf } from "./reaction.js";

/** A molecule in one word: "2 aspirin (C9H8O4)". */
export function wordOf(molecule: Molecule): string {
  const { name, count } = molecule.part;
  const counts = countsOf(molecule);
  const formula = counts && formulaOf(counts, chargeOf(molecule));
  const own = name.replaceAll("\n", " ").trim();
  // Without a formula, the letters that stand for anything say more than nothing.
  const word =
    own && formula ? `${own} (${formula})` : own || formula || lettersOf(molecule);
  return count > 1 ? `${count} ${word}` : word;
}
const lettersOf = ({ atoms }: Molecule) =>
  [...new Set(atoms.map(({ el }) => el))].join(" ");

export function altOf(drawing: Drawing): string {
  const side = (molecules: readonly Molecule[]) => molecules.map(wordOf).join(" + ");
  const steps = stepsOf(drawing);
  const text = steps.length
    ? steps
        .map(({ arrow, before, after }) => {
          const over = [arrow.above, arrow.below]
            .flatMap((words) => words.split("\n"))
            .filter(Boolean)
            .join(", ");
          const sign = arrow.kind === "both" ? "⇌" : "→";
          return `${side(before)} ${sign}${over ? ` (${over})` : ""} ${side(after)}`.trim();
        })
        .join("; ")
    : moleculesOf(drawing).map(wordOf).join(", ");
  const { name } = drawing;
  if (!text) return name;
  return name && !text.startsWith(name) ? `${name}: ${text}` : text;
}
