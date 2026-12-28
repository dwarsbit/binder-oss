// Reads a drawing from outside: a file, a link, or what the browser kept. Whoever made it, what
// comes out is a drawing that the rest can trust.

import { labelOf } from "./groups.js";
import {
  ARROW_KINDS,
  LIMITS,
  MEASURES,
  newId,
  NO_LOOK,
  ORDERS,
  STYLES,
  type Atom,
  type Bond,
  type Curve,
  type Drawing,
  type Look,
  type Measured,
  type Place,
  type Point,
} from "./model.js";

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields =>
  value !== null && typeof value === "object" ? (value as Fields) : {};
const text = (value: unknown, most: number): string =>
  typeof value === "string" ? value.slice(0, most) : "";
const one = <T>(value: unknown, from: readonly T[], otherwise: T): T =>
  from.includes(value as T) ? (value as T) : otherwise;
const FAR = 10_000;
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= FAR
    ? value
    : null;
const point = (value: unknown): Point | null => {
  const own = fields(value);
  const [x, y] = [number(own.x), number(own.y)];
  return x === null || y === null ? null : { x, y };
};
/** The things in a list that are what they should be, each with an id of its own. */
function listOf<T extends { id: string }>(
  value: unknown,
  most: number,
  read: (own: Fields, id: string) => T | null,
  taken: Set<string>,
): T[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, most).flatMap((entry) => {
    const own = fields(entry);
    const id = text(own.id, 40);
    if (!id || taken.has(id)) return [];
    const found = read(own, id);
    if (!found) return [];
    taken.add(id);
    return [found];
  });
}

export function readLook(value: unknown): Look {
  const own = fields(value);
  const flag = (key: Exclude<keyof Look, "style">) =>
    typeof own[key] === "boolean" ? own[key] : NO_LOOK[key];
  return {
    style: one(own.style, STYLES, NO_LOOK.style),
    colors: flag("colors"),
    stereo: flag("stereo"),
    ends: flag("ends"),
    pairs: flag("pairs"),
    names: flag("names"),
  };
}

/** A drawing, or null when it isn't one. It gets an id of its own. */
export function readDrawing(value: unknown): Drawing | null {
  const own = fields(value);
  if (!Array.isArray(own.atoms) || !Array.isArray(own.bonds)) return null;
  const taken = new Set<string>();
  const atoms = listOf<Atom>(
    own.atoms,
    LIMITS.atoms,
    (atom, id) => {
      const at = point(atom);
      const el = labelOf(text(atom.el, 10));
      if (!at || !el) return null;
      const charge = Math.round(number(atom.charge) ?? 0);
      return {
        id,
        el,
        ...at,
        charge: Math.max(-LIMITS.charge, Math.min(LIMITS.charge, charge)),
        ...(atom.pairs === true ? { pairs: true } : {}),
      };
    },
    taken,
  );
  const atomIds = new Set(atoms.map(({ id }) => id));
  const joined = new Set<string>();
  const bonds = listOf<Bond>(
    own.bonds,
    LIMITS.bonds,
    (bond, id) => {
      const [a, b] = [text(bond.a, 40), text(bond.b, 40)];
      const key = [a, b].sort().join(" ");
      if (a === b || !atomIds.has(a) || !atomIds.has(b) || joined.has(key)) return null;
      joined.add(key);
      const order = one(bond.order, ORDERS, 1);
      const wedge = order === 1 && (bond.wedge === "up" || bond.wedge === "down");
      return {
        id,
        a,
        b,
        order,
        ...(wedge ? { wedge: bond.wedge as Bond["wedge"] } : {}),
      };
    },
    taken,
  );
  const bondIds = new Set(bonds.map(({ id }) => id));
  const place = (from: unknown): Place | null => {
    const { atom, bond } = fields(from);
    if (typeof atom === "string") return atomIds.has(atom) ? { atom } : null;
    return typeof bond === "string" && bondIds.has(bond) ? { bond } : null;
  };
  const parts: Drawing["parts"] = [];
  for (const entry of Array.isArray(own.parts)
    ? own.parts.slice(0, LIMITS.others)
    : []) {
    const part = fields(entry);
    const atom = text(part.atom, 40);
    if (!atomIds.has(atom) || parts.some((other) => other.atom === atom)) continue;
    const measured: Measured = {};
    for (const key of MEASURES) {
      const amount = number(fields(part.measured)[key]);
      if (amount !== null && amount >= 0) measured[key] = amount;
    }
    parts.push({
      atom,
      name: text(part.name, LIMITS.letters),
      count: Math.max(1, Math.min(99, Math.round(number(part.count) ?? 1))),
      measured,
    });
  }
  return {
    id: newId(),
    name: text(own.name, LIMITS.letters),
    atoms,
    bonds,
    arrows: listOf(
      own.arrows,
      LIMITS.others,
      (arrow, id) => {
        const [from, to] = [point(arrow.from), point(arrow.to)];
        return (
          from &&
          to && {
            id,
            from,
            to,
            kind: one(arrow.kind, ARROW_KINDS, "one"),
            above: text(arrow.above, LIMITS.letters),
            below: text(arrow.below, LIMITS.letters),
          }
        );
      },
      taken,
    ),
    notes: listOf(
      own.notes,
      LIMITS.others,
      (note, id) => {
        const at = point(note);
        const words = text(note.text, LIMITS.letters);
        return at && words ? { id, ...at, text: words } : null;
      },
      taken,
    ),
    curves: listOf<Curve>(
      own.curves,
      LIMITS.others,
      (curve, id) => {
        const [from, to] = [place(curve.from), place(curve.to)];
        if (!from || !to || JSON.stringify(from) === JSON.stringify(to)) return null;
        const bend = number(curve.bend) ?? 1;
        return { id, from, to, bend: Math.max(-6, Math.min(6, bend)) };
      },
      taken,
    ),
    parts,
    look: readLook(own.look),
  };
}

/** A drawing without how it looks and what is measured: for a question, or a model. */
export type SmallDrawing = Pick<
  Drawing,
  "atoms" | "bonds" | "arrows" | "notes" | "curves"
>;
export const smallOf = ({
  atoms,
  bonds,
  arrows,
  notes,
  curves,
}: Drawing): SmallDrawing => ({
  atoms,
  bonds,
  arrows,
  notes,
  curves,
});
/** The whole drawing again, with its ids as they were. */
export const drawingOfSmall = (
  small: SmallDrawing,
  look: Partial<Look> = {},
): Drawing => readDrawing({ ...small, look: { ...NO_LOOK, ...look } })!;
