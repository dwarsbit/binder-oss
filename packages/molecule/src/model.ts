// A drawing of molecules, arrows and what belongs to them. This is what is kept in a browser, a
// file and a link. One bond is one unit long, and y goes down.

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  width: number;
  height: number;
}

export interface Atom extends Point {
  id: string;
  /** An element such as C, or a group of atoms such as OMe (groups.ts). */
  el: string;
  charge: number;
  /** Shows its lone pairs. */
  pairs?: boolean;
}

export const ORDERS = [1, 2, 3] as const;
export type Order = (typeof ORDERS)[number];
export interface Bond {
  id: string;
  /** A wedge starts here with its narrow end. */
  a: string;
  b: string;
  order: Order;
  /** Towards the reader, or away. */
  wedge?: "up" | "down";
}

/** One way, both ways at once (an equilibrium), or two ways to draw one molecule. */
export const ARROW_KINDS = ["one", "both", "resonance"] as const;
export type ArrowKind = (typeof ARROW_KINDS)[number];
/** The arrow of a reaction. */
export interface Arrow {
  id: string;
  from: Point;
  to: Point;
  kind: ArrowKind;
  above: string;
  below: string;
}

/** A plus between molecules, or a few words. */
export interface Note extends Point {
  id: string;
  text: string;
}

/** Where a pair of electrons comes from or goes to: an atom, or a bond. */
export type Place = { atom: string } | { bond: string };
/** A curved arrow: a pair of electrons that moves. */
export interface Curve {
  id: string;
  from: Place;
  to: Place;
  /** How far it bends, in bonds; to the left of its way when it is positive. */
  bend: number;
}

/** What someone measured of a substance. The rest follows from these (amounts.ts). */
export interface Measured {
  /** In grams. */
  mass?: number;
  /** In milliliters. */
  volume?: number;
  /** In grams per milliliter. */
  density?: number;
  /** In millimoles. */
  moles?: number;
}
export const MEASURES = ["mass", "volume", "density", "moles"] as const;

/** What belongs to a whole molecule. It is held by one of its atoms. */
export interface Part {
  atom: string;
  name: string;
  /** How many of it take part in the reaction: the number in front of it. */
  count: number;
  measured: Measured;
}

export const STYLES = ["acs", "slide"] as const;
export type StyleName = (typeof STYLES)[number];
export interface Look {
  style: StyleName;
  /** O red, N blue and so on. */
  colors: boolean;
  /** R and S beside the stereocenters. */
  stereo: boolean;
  /** CH₃ in letters at the ends. */
  ends: boolean;
  /** All lone pairs. */
  pairs: boolean;
  /** The names under the molecules. */
  names: boolean;
}

export interface Drawing {
  id: string;
  name: string;
  atoms: Atom[];
  bonds: Bond[];
  arrows: Arrow[];
  notes: Note[];
  curves: Curve[];
  parts: Part[];
  look: Look;
}

export const LIMITS = { atoms: 600, bonds: 700, others: 60, letters: 200, charge: 4 };

export const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) =>
    (byte % 36).toString(36),
  ).join("");

export const NO_LOOK: Look = {
  style: "acs",
  colors: false,
  stereo: true,
  ends: false,
  pairs: false,
  names: true,
};

export const newDrawing = (name = "", own: Partial<Drawing> = {}): Drawing => ({
  id: newId(),
  name,
  atoms: [],
  bonds: [],
  arrows: [],
  notes: [],
  curves: [],
  parts: [],
  look: NO_LOOK,
  ...own,
});

export const newAtom = (el: string, { x, y }: Point, charge = 0): Atom => ({
  id: newId(),
  el,
  x,
  y,
  charge,
});
export const newBond = (a: string, b: string, order: Order = 1): Bond => ({
  id: newId(),
  a,
  b,
  order,
});

export const isEmpty = ({ atoms, arrows, notes }: Drawing): boolean =>
  !atoms.length && !arrows.length && !notes.length;

/** A plus is drawn as a sign, without a box around its words. */
export const isPlus = ({ text }: Pick<Note, "text">): boolean => text === "+";
