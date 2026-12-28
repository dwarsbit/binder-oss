// What Molecule says about a drawing.

import {
  balanceOf,
  chargeText,
  countsOf,
  formulaText,
  graphOf,
  moleculesOf,
  chargeOf,
  type Atom,
  type Balance,
  type Drawing,
  type Fix,
  type Mistake,
  type Molecule,
  type Step,
} from "@scholarkit/molecule";
import type { Mechanism, Problem } from "@scholarkit/molecule/mechanism";
import { t, tn } from "@scholarkit/i18n";

/** The elements that people make mistakes with, in a sentence. Others go by their symbol. */
const names = (): Record<string, string> => ({
  H: t("hydrogen"),
  B: t("boron"),
  C: t("carbon"),
  N: t("nitrogen"),
  O: t("oxygen"),
  F: t("fluorine"),
  Si: t("silicon"),
  P: t("phosphorus"),
  S: t("sulfur"),
  Cl: t("chlorine"),
  Br: t("bromine"),
  I: t("iodine"),
});
export const elementName = (el: string): string => names()[el] ?? el;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const mistakeText = ({ el, has }: Mistake): string =>
  tn(has, "This {element} has {count} bond.", "This {element} has {count} bonds.", {
    element: elementName(el),
  });
export const mistakeWhy = ({ el, most }: Mistake): string =>
  most
    ? t("{element} can have {count}.", {
        element: capital(elementName(el)),
        count: most,
      })
    : t("{element} has no room for a bond.", { element: capital(elementName(el)) });
export const mistakeShort = ({ el, has }: Mistake): string =>
  tn(has, "One {element} has {count} bond.", "One {element} has {count} bonds.", {
    element: elementName(el),
  });

export function fixText(fix: Fix): string {
  if (fix.is === "charge")
    return t("Give it the charge {charge}", { charge: chargeText(fix.charge) });
  if (fix.is === "remove") return t("Remove the last bond");
  return fix.order === 1 ? t("Make it a single bond") : t("Make it a double bond");
}

export const formulaFor = (molecule: Molecule): string | null => {
  const counts = countsOf(molecule);
  return counts && formulaText(counts, chargeOf(molecule));
};
/** What to call a molecule in a sentence. */
export const nameFor = (molecule: Molecule): string =>
  molecule.part.name.replaceAll("\n", " ") || (formulaFor(molecule) ?? t("a molecule"));

const listOf = (words: readonly string[]): string =>
  words.length > 1
    ? t("{list} and {last}", {
        list: words.slice(0, -1).join(", "),
        last: words.at(-1)!,
      })
    : (words[0] ?? "");

const countList = (counts: ReadonlyArray<{ el: string; count: number }>) =>
  listOf(counts.map(({ el, count }) => `${count} ${el}`));

export interface Said {
  good: boolean | null;
  text: string;
  /** The numbers in front that make the reaction add up. */
  numbers?: number[];
}

export function balanceSaid(balance: Balance): Said[] {
  if (balance.is === "unknown")
    return [
      {
        good: null,
        text:
          balance.why === "side"
            ? t("Draw a molecule on both sides of the arrow to see if they add up.")
            : t("A part such as R can be anything, so this can’t be counted."),
      },
    ];
  if (balance.is === "balanced") {
    const said: Said[] = [
      {
        good: true,
        text: t("The reaction is balanced: {counts} on both sides.", {
          counts: countList(balance.counts),
        }),
      },
    ];
    if (balance.charge)
      said.push({
        good: true,
        text: t("The charge is {charge} on both sides.", {
          charge: signed(balance.charge),
        }),
      });
    return said;
  }
  const { before, after, charges, missing, numbers } = balance;
  const of = (side: typeof before, el: string) =>
    side.find((one) => one.el === el)?.count ?? 0;
  const off = [...new Set([...before, ...after].map(({ el }) => el))].filter(
    (el) => of(before, el) !== of(after, el),
  );
  const said: Said[] = [];
  if (off.length)
    said.push({
      good: false,
      text: t(
        "The reaction isn’t balanced: {before} before the arrow, {after} after it.",
        {
          before: listOf(off.map((el) => `${of(before, el)} ${el}`)),
          after: listOf(off.map((el) => `${of(after, el)} ${el}`)),
        },
      ),
      ...(numbers ? { numbers } : {}),
    });
  else
    said.push({
      good: false,
      text: t("The charge is {before} before the arrow and {after} after it.", {
        before: signed(charges[0]),
        after: signed(charges[1]),
      }),
    });
  if (missing)
    said.push({
      good: null,
      text:
        missing.side === "after"
          ? t("With {formula} after the arrow it adds up.", {
              formula: small(missing.formula),
            })
          : t("With {formula} before the arrow it adds up.", {
              formula: small(missing.formula),
            }),
    });
  return said;
}
const signed = (charge: number) =>
  charge > 0 ? `+${charge}` : charge < 0 ? `−${-charge}` : "0";
const small = (formula: string) =>
  formula
    .replace(/\d/g, (digit) => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)])
    .replace("+", "⁺")
    .replace("−", "⁻");

export const stepBalance = (step: Step): Said[] => balanceSaid(balanceOf(step));

/* ---------- Mechanisms ---------- */

/** An atom in a sentence: O, or C 2 when there are more of them. */
export function atomWord(drawing: Drawing, { id, el }: Atom): string {
  const home = moleculesOf(drawing).find(({ atoms }) =>
    atoms.some((one) => one.id === id),
  );
  const same = home?.atoms.filter((atom) => atom.el === el) ?? [];
  if (same.length < 2) return el;
  // Next to another element, it is known by that.
  const near = graphOf(drawing)
    .around(id)
    .map(({ atom }) => atom.el)
    .filter((other) => other !== el && other !== "H" && other !== "C");
  return near.length ? t("the {el} next to {other}", { el, other: near[0] }) : el;
}

function problemText(drawing: Drawing, problem: Problem): string {
  if (problem.is === "nowhere")
    return t("A curved arrow has to go to a bond beside it, or to another atom.");
  const atom = atomWord(drawing, problem.atom);
  if (problem.is === "no-pair")
    return t("A curved arrow starts at {atom}, which has no lone pair to give.", {
      atom,
    });
  return tn(
    problem.has,
    "The arrows leave {atom} with {count} bond, and it can have {most}.",
    "The arrows leave {atom} with {count} bonds, and it can have {most}.",
    { atom, most: problem.most },
  );
}

export function mechanismSaid(drawing: Drawing, mechanism: Mechanism): Said[] {
  if (mechanism.is === "none") return [];
  if (mechanism.problems.length)
    return mechanism.problems.map((problem) => ({
      good: false,
      text: problemText(drawing, problem),
    }));
  if (mechanism.is === "right")
    return [{ good: true, text: t("The arrows give the products you drew.") }];
  if (mechanism.is === "wrong") {
    const [first] = mechanism.extra;
    return [
      {
        good: false,
        text: t("The arrows don’t give {name}.", {
          name: listOf(mechanism.wrong.map(nameFor)),
        }),
      },
      ...(first
        ? [
            {
              good: null,
              text: t("They give {formulas}.", {
                formulas: listOf(mechanism.extra.map((one) => formulaFor(one) ?? "")),
              }),
            },
          ]
        : []),
    ];
  }
  return [
    {
      good: null,
      text: t(
        "Draw what forms after the arrow, and Molecule compares it with this mechanism.",
      ),
    },
  ];
}

/** What the curved arrows do, in a few sentences. */
export function whatHappens(drawing: Drawing, mechanism: Mechanism): string {
  if (mechanism.is === "none") return "";
  const word = (atom: Atom) => atomWord(drawing, atom);
  const sentences = mechanism.moves.map((move) => {
    const [a, b] = [word(move.a), word(move.b)];
    if (move.is === "forms")
      return move.order > 1
        ? t("Another bond forms between {a} and {b}.", { a, b })
        : t("A new bond forms between {a} and {b}.", { a, b });
    const to = word(move.to);
    return move.order
      ? t("One of the bonds between {a} and {b} opens, and its electrons go to {to}.", {
          a,
          b,
          to,
        })
      : t("The bond between {a} and {b} breaks, and its electrons go to {to}.", {
          a,
          b,
          to,
        });
  });
  if (mechanism.is === "right")
    for (const { atom, from, to } of mechanism.turned)
      sentences.push(
        t("{atom} turns inside out, from {from} to {to}.", {
          atom: capital(word(atom)),
          from,
          to,
        }),
      );
  return sentences.join(" ");
}

/** Said to a screen reader when the keyboard goes to an atom, a bond or something else. */
export function saidOf(drawing: Drawing, id: string): string {
  const atom = drawing.atoms.find((one) => one.id === id);
  if (atom) {
    const near = graphOf(drawing)
      .around(id)
      .map(({ atom: other, bond }) =>
        bond.order === 1
          ? other.el
          : bond.order === 2
            ? t("{atom} with a double bond", { atom: other.el })
            : t("{atom} with a triple bond", { atom: other.el }),
      );
    const own = `${elementName(atom.el)}${atom.charge ? ` ${signed(atom.charge)}` : ""}`;
    return near.length
      ? t("{atom}, next to {others}", { atom: own, others: listOf(near) })
      : own;
  }
  const arrow = drawing.arrows.find((one) => one.id === id);
  if (arrow)
    return [t("Reaction arrow"), arrow.above, arrow.below].filter(Boolean).join(", ");
  const note = drawing.notes.find((one) => one.id === id);
  if (note) return note.text;
  return drawing.curves.some((one) => one.id === id) ? t("Curved arrow") : t("Bond");
}
