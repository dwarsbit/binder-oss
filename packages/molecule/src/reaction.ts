// Which molecules react, what they become, and whether that adds up.

import { chargeOf, countsOf, sorted, type Count } from "./facts.js";
import { moleculesOf, type Molecule } from "./graph.js";
import { isAnything } from "./groups.js";
import type { Arrow, Drawing } from "./model.js";

export interface Step {
  arrow: Arrow;
  before: Molecule[];
  after: Molecule[];
  /** Drawn over or under the arrow, such as a catalyst. These don't count. */
  beside: Molecule[];
}

/** How far a molecule may be from the line of an arrow to belong to it. */
const NEAR = 2.2;

/** The steps of a reaction, in reading order: rows from the top, each from left to right. */
export function stepsOf(drawing: Drawing): Step[] {
  const arrows = drawing.arrows
    .filter(({ kind }) => kind !== "resonance")
    .map((arrow) => {
      const long = Math.max(
        0.01,
        Math.hypot(arrow.to.x - arrow.from.x, arrow.to.y - arrow.from.y),
      );
      return {
        arrow,
        long,
        ux: (arrow.to.x - arrow.from.x) / long,
        uy: (arrow.to.y - arrow.from.y) / long,
      };
    });
  if (!arrows.length) return [];
  const steps = arrows.map(({ arrow }): Step => ({
    arrow,
    before: [],
    after: [],
    beside: [],
  }));
  for (const molecule of moleculesOf(drawing)) {
    const { box } = molecule;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    let best: { step: number; along: number; far: number } | null = null;
    arrows.forEach(({ arrow, ux, uy, long }, step) => {
      const [dx, dy] = [x - arrow.from.x, y - arrow.from.y];
      const along = dx * ux + dy * uy;
      // The room it takes across the arrow counts as being on it.
      const half = (Math.abs(ux) * box.height + Math.abs(uy) * box.width) / 2;
      const across = Math.max(0, Math.abs(dy * ux - dx * uy) - half - NEAR);
      const past = Math.max(0, -along, along - long);
      const far = past + across * 4;
      if (!best || far < best.far) best = { step, along, far };
    });
    const { step, along } = best!;
    const { long } = arrows[step];
    const side =
      along < long * 0.15 ? "before" : along > long * 0.85 ? "after" : "beside";
    steps[step][side].push(molecule);
  }
  // Between two arrows a molecule comes out of one and goes into the next.
  const order = steps
    .map((step, n) => ({ step, n }))
    .sort(({ step: one }, { step: other }) => {
      const down = one.arrow.from.y - other.arrow.from.y;
      return Math.abs(down) > 2 ? down : one.arrow.from.x - other.arrow.from.x;
    })
    .map(({ step }) => step);
  order.slice(1).forEach((step, n) => {
    const last = order[n];
    if (!step.before.length) step.before = last.after;
    else if (!last.after.length) last.after = step.before;
  });
  return order;
}

/** The atoms on one side, with the number in front of each molecule. */
export function sideCounts(molecules: readonly Molecule[]): Count[] | null {
  const counts = new Map<string, number>();
  for (const molecule of molecules) {
    const own = countsOf(molecule);
    if (!own) return null;
    for (const { el, count } of own)
      counts.set(el, (counts.get(el) ?? 0) + count * molecule.part.count);
  }
  return sorted(counts);
}
const sideCharge = (molecules: readonly Molecule[]) =>
  molecules.reduce((sum, one) => sum + chargeOf(one) * one.part.count, 0);

export type Balance =
  /** Something is missing at one side, or a part can be anything. */
  | { is: "unknown"; why: "side" | "anything" }
  | { is: "balanced"; counts: Count[]; charge: number }
  | {
      is: "off";
      before: Count[];
      after: Count[];
      charges: [number, number];
      /** The numbers in front that make it add up, in the order of `before` and `after`. */
      numbers: number[] | null;
      /** One small molecule that would make it add up, and the side where it is missing. */
      missing: { formula: string; side: "before" | "after" } | null;
    };

export function balanceOf({ before, after }: Pick<Step, "before" | "after">): Balance {
  if (!before.length || !after.length) return { is: "unknown", why: "side" };
  const [left, right] = [sideCounts(before), sideCounts(after)];
  if (!left || !right) return { is: "unknown", why: "anything" };
  const charges: [number, number] = [sideCharge(before), sideCharge(after)];
  const elements = [...new Set([...left, ...right].map(({ el }) => el))];
  const of = (side: Count[], el: string) =>
    side.find((one) => one.el === el)?.count ?? 0;
  const off = elements.map((el) => ({ el, count: of(left, el) - of(right, el) }));
  if (off.every(({ count }) => !count) && charges[0] === charges[1])
    return { is: "balanced", counts: left, charge: charges[0] };
  return {
    is: "off",
    before: left,
    after: right,
    charges,
    numbers: numbersFor(before, after),
    missing: missingFrom(off, charges[0] - charges[1]),
  };
}

/** What often stays out of a drawing. */
const SMALL: ReadonlyArray<[string, Record<string, number>, number]> = [
  ["H2O", { H: 2, O: 1 }, 0],
  ["HCl", { H: 1, Cl: 1 }, 0],
  ["HBr", { H: 1, Br: 1 }, 0],
  ["HI", { H: 1, I: 1 }, 0],
  ["H2", { H: 2 }, 0],
  ["O2", { O: 2 }, 0],
  ["N2", { N: 2 }, 0],
  ["CO2", { C: 1, O: 2 }, 0],
  ["NH3", { N: 1, H: 3 }, 0],
  ["NaCl", { Na: 1, Cl: 1 }, 0],
  ["NaBr", { Na: 1, Br: 1 }, 0],
  ["Cl2", { Cl: 2 }, 0],
  ["Br2", { Br: 2 }, 0],
  ["CH3OH", { C: 1, H: 4, O: 1 }, 0],
  ["C2H5OH", { C: 2, H: 6, O: 1 }, 0],
  ["CH3COOH", { C: 2, H: 4, O: 2 }, 0],
  ["H+", { H: 1 }, 1],
  ["OH−", { O: 1, H: 1 }, -1],
  ["Cl−", { Cl: 1 }, -1],
  ["Br−", { Br: 1 }, -1],
];

function missingFrom(
  off: ReadonlyArray<{ el: string; count: number }>,
  charge: number,
): { formula: string; side: "before" | "after" } | null {
  for (const side of ["after", "before"] as const) {
    const sign = side === "after" ? 1 : -1;
    const need = off.filter(({ count }) => count);
    const found = SMALL.find(
      ([, atoms, own]) =>
        own === charge * sign &&
        need.length === Object.keys(atoms).length &&
        need.every(({ el, count }) => atoms[el] === count * sign),
    );
    if (found) return { formula: found[0], side };
  }
  return null;
}

const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : Math.abs(a));

/** The smallest whole numbers in front of the molecules that make both sides add up. */
export function numbersFor(
  before: readonly Molecule[],
  after: readonly Molecule[],
): number[] | null {
  const all = [...before, ...after];
  if (all.length > 8) return null;
  const counts = all.map(
    (one) => new Map(countsOf(one)!.map(({ el, count }) => [el, count])),
  );
  const elements = [...new Set(counts.flatMap((own) => [...own.keys()]))];
  const sign = (n: number) => (n < before.length ? 1 : -1);
  const rows = [
    ...elements.map((el) => counts.map((own, n) => (own.get(el) ?? 0) * sign(n))),
    all.map((one, n) => chargeOf(one) * sign(n)),
  ];
  // Whole numbers throughout: each step takes one unknown out of the other rows.
  const pivots: number[] = [];
  let top = 0;
  for (let column = 0; column < all.length && top < rows.length; column++) {
    const at = rows.findIndex((row, n) => n >= top && row[column]);
    if (at < 0) continue;
    [rows[top], rows[at]] = [rows[at], rows[top]];
    const pivot = rows[top];
    rows.forEach((row, n) => {
      if (n === top || !row[column]) return;
      const [mine, own] = [pivot[column], row[column]];
      const next = row.map((value, k) => value * mine - pivot[k] * own);
      const shared = next.reduce(divisor, 0) || 1;
      rows[n] = next.map((value) => value / shared);
    });
    pivots.push(column);
    top++;
  }
  // One answer, and its multiples: with more freedom than that, it isn't ours to choose.
  if (pivots.length !== all.length - 1) return null;
  const free = all.findIndex((_, n) => !pivots.includes(n));
  const scale = pivots.reduce(
    (sum, column, n) => (sum * rows[n][column]) / divisor(sum, rows[n][column]),
    1,
  );
  const answer = all.map((_, n) => {
    const row = pivots.indexOf(n);
    return row < 0 ? scale : (-rows[row][free] * scale) / rows[row][n];
  });
  const shared = answer.reduce(divisor, 0) || 1;
  const whole = answer.map((value) => (value / shared) * Math.sign(answer[free]));
  return whole.every((value) => Number.isInteger(value) && value > 0 && value <= 40)
    ? whole
    : null;
}

export const hasAnything = (molecule: Molecule): boolean =>
  molecule.atoms.some(({ el }) => isAnything(el));
