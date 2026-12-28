// Mistakes in a drawing: an atom with more bonds than it can have, and what puts it right.

import { mostBonds } from "./elements.js";
import { graphOf, type Net } from "./graph.js";
import { takes } from "./groups.js";
import type { Order } from "./model.js";

export type Fix =
  | { is: "order"; bond: string; order: Order }
  | { is: "charge"; atom: string; charge: number }
  | { is: "remove"; bond: string };

export interface Mistake {
  atom: string;
  el: string;
  /** How many bonds it has, a double one counted twice. */
  has: number;
  most: number;
  /** What puts it right, the most likely first. */
  fixes: Fix[];
}

export function mistakesOf(net: Net): Mistake[] {
  const graph = graphOf(net);
  return net.atoms.flatMap(({ id, el, charge }) => {
    const has = graph.bondsOf(id);
    const most = takes(el) ?? mostBonds(el, charge);
    if (most === null || has <= most) return [];
    const near = graph.around(id);
    const fixes: Fix[] = [];
    for (const by of [1, -1]) {
      const other = mostBonds(el, charge + by);
      // Only what chemists draw: N⁺ with four bonds, O⁺ with three, B⁻ with four.
      const usual = by > 0 ? "NOPS".includes(el) : el === "B";
      if (usual && !charge && takes(el) === null && other !== null && has <= other)
        fixes.push({ is: "charge", atom: id, charge: charge + by });
    }
    const over = has - most;
    const [multiple] = near
      .filter(({ bond }) => bond.order > over)
      .sort((a, b) => Number(a.atom.el === "C") - Number(b.atom.el === "C"));
    if (multiple) {
      const order = (multiple.bond.order - over) as Order;
      fixes.push({ is: "order", bond: multiple.bond.id, order });
    } else if (!fixes.length) {
      // The bond that was drawn last is the one too many.
      const last = net.bonds.findLast(
        ({ a, b, order }) => (a === id || b === id) && order === over,
      );
      if (last) fixes.push({ is: "remove", bond: last.id });
    }
    return [{ atom: id, el, has, most, fixes }];
  });
}

export function fixed<T extends Net>(net: T, fix: Fix): T {
  if (fix.is === "charge")
    return {
      ...net,
      atoms: net.atoms.map((atom) =>
        atom.id === fix.atom ? { ...atom, charge: fix.charge } : atom,
      ),
    };
  if (fix.is === "remove")
    return { ...net, bonds: net.bonds.filter(({ id }) => id !== fix.bond) };
  return {
    ...net,
    bonds: net.bonds.map(({ wedge, ...bond }) =>
      bond.id === fix.bond
        ? { ...bond, order: fix.order }
        : { ...bond, ...(wedge ? { wedge } : {}) },
    ),
  };
}
