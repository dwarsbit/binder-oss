import {
  moleculesOf,
  newDrawing,
  type Drawing,
  type Point,
} from "@scholarkit/molecule";
import { toSmiles } from "@scholarkit/molecule/chemistry";
import { expect, it } from "vitest";
import { fromSmiles } from "./files";
import { pressed, type Tool } from "./gestures";

const NO_KEYS = { shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
const hand = (drawing: Drawing, tool: Tool, el = "C") => ({
  drawing,
  selected: new Set<string>(),
  tool,
  el,
  corners: 5,
  wide: 0.2,
});
const drag = (drawing: Drawing, tool: Tool, from: Point, to: Point, el?: string) => {
  const own = pressed(hand(drawing, tool, el), from, NO_KEYS);
  own.move(to, NO_KEYS);
  return own.done(to, true, NO_KEYS).drawing;
};
const click = (drawing: Drawing, tool: Tool, at: Point, el?: string) =>
  pressed(hand(drawing, tool, el), at, NO_KEYS).done(at, false, NO_KEYS).drawing;
const smiles = (drawing: Drawing) => toSmiles(drawing);

it("draws a molecule click by click", () => {
  let own = click(newDrawing(), "one", { x: 0, y: 0 });
  expect(smiles(own)).toBe("CC");
  own = click(own, "one", own.atoms[1]);
  expect(smiles(own)).toBe("CCC");
  // An element at the end, and a double bond in place of the first one.
  own = click(own, "atom", own.atoms[2], "O");
  expect(smiles(own)).toBe("CCO");
  const [a, b] = own.atoms;
  own = click(own, "two", { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  expect(smiles(own)).toBe("C=CO");
});

it("draws a chain as long as the drag, and closes a ring on an atom", () => {
  const chain = drag(newDrawing(), "chain", { x: 0, y: 0 }, { x: 4.4, y: 0 });
  expect(smiles(chain)).toBe("CCCCCC");
  const ring = click(newDrawing(), "ring", { x: 0, y: 0 });
  expect(smiles(ring)).toBe("C1CCCC1");
  const more = click(ring, "benzene", ring.atoms[0]);
  expect(more.atoms).toHaveLength(11);
});

it("moves the whole molecule, and joins atoms that land on each other", () => {
  let own = click(newDrawing(), "one", { x: 0, y: 0 });
  own = click(own, "one", { x: 5, y: 0 });
  expect(moleculesOf(own)).toHaveLength(2);
  const joined = drag(own, "select", own.atoms[2], own.atoms[1]);
  expect(moleculesOf(joined)).toHaveLength(1);
  expect(smiles(joined)).toBe("CCC");
});

it("draws a curved arrow from a bond to an atom, and bends it", () => {
  const own = fromSmiles("CBr")!;
  const [c, br] = own.atoms;
  const middle = { x: (c.x + br.x) / 2, y: (c.y + br.y) / 2 };
  const { curves } = drag(own, "curve", middle, br);
  expect(curves).toHaveLength(1);
  expect(curves[0].from).toEqual({ bond: own.bonds[0].id });
  expect(curves[0].to).toEqual({ atom: br.id });
});

it("takes the bond for a curved arrow beside an atom that has no lone pair", () => {
  const own = fromSmiles("CBr")!;
  const [c, br] = own.atoms;
  const beside = (from: typeof c, to: typeof c) => ({
    x: from.x + (to.x - from.x) * 0.25,
    y: from.y + (to.y - from.y) * 0.25,
  });
  expect(drag(own, "curve", beside(c, br), br).curves[0].from).toEqual({
    bond: own.bonds[0].id,
  });
  expect(drag(own, "curve", beside(br, c), c).curves[0].from).toEqual({ atom: br.id });
});

it("erases, charges and counts no further than an atom can", () => {
  const own = fromSmiles("CO")!;
  const o = own.atoms.find(({ el }) => el === "O")!;
  expect(smiles(click(own, "minus", o))).toBe("C[O-]");
  expect(click(own, "erase", o).atoms).toHaveLength(1);
  expect(click(own, "erase", { x: 9, y: 9 })).toBe(own);
});
