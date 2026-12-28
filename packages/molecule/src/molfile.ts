// Molfiles (V2000), which every chemistry program reads.

import type { Net } from "./graph.js";
import { elementOf } from "./elements.js";

/** How long a bond is in these files, as other programs write them. */
const BOND = 1.5;

/** Atoms and bonds as a Molfile. Groups have to be written out first. */
export function toMolfile({ atoms, bonds }: Net, name = ""): string {
  const index = new Map(atoms.map(({ id }, n) => [id, n + 1]));
  const three = (value: number) => String(value).padStart(3);
  const at = (value: number) => (value * BOND || 0).toFixed(4).padStart(10);
  const lines = [
    name.replace(/\s+/g, " ").slice(0, 80),
    "  Scholarkit",
    "",
    `${three(atoms.length)}${three(bonds.length)}  0  0  1  0  0  0  0  0999 V2000`,
    ...atoms.map(
      ({ el, x, y }) =>
        `${at(x)}${at(-y)}${at(0)} ${(elementOf(el) ? el : "R").padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`,
    ),
    ...bonds.map(
      ({ a, b, order, wedge }) =>
        `${three(index.get(a)!)}${three(index.get(b)!)}${three(order)}${three(wedge === "up" ? 1 : wedge === "down" ? 6 : 0)}`,
    ),
  ];
  const charged = atoms.flatMap(({ charge }, n) => (charge ? [[n + 1, charge]] : []));
  for (let n = 0; n < charged.length; n += 8) {
    const row = charged.slice(n, n + 8);
    lines.push(
      `M  CHG${three(row.length)}${row.map(([atom, charge]) => ` ${three(atom)} ${three(charge)}`).join("")}`,
    );
  }
  return [...lines, "M  END", ""].join("\n");
}
