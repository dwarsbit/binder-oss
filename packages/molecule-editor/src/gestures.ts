// What a press, a drag and a click do with each tool. Places are in the drawing, in bonds. Nothing
// here knows of the page: a drag gives the drawing to show, and what it leaves behind.

import {
  bendFor,
  ahead,
  alongCurve,
  allIds,
  atomNear,
  bondFrom,
  clickedBond,
  curveWay,
  far,
  graphOf,
  LIMITS,
  merged,
  moleculesOf,
  moved,
  newAtom,
  newId,
  nextAngle,
  noteBox,
  pairsOf,
  turned,
  withAtom,
  without,
  withRing,
  type Bond,
  type Box,
  type Drawing,
  type Ids,
  type Place,
  type Point,
} from "@scholarkit/molecule";

export type Tool =
  | "select"
  | "one"
  | "two"
  | "three"
  | "up"
  | "down"
  | "chain"
  | "benzene"
  | "ring"
  | "atom"
  | "plus"
  | "minus"
  | "pairs"
  | "curve"
  | "arrow"
  | "text"
  | "erase";

/** What the bond tools draw. */
export const BONDS: Partial<Record<Tool, Pick<Bond, "order" | "wedge">>> = {
  one: { order: 1 },
  two: { order: 2 },
  three: { order: 3 },
  up: { order: 1, wedge: "up" },
  down: { order: 1, wedge: "down" },
  atom: { order: 1 },
};

export interface Under {
  is: "atom" | "bond" | "arrow" | "note" | "curve";
  id: string;
}

/** How far a point is from a line between two others. */
function fromLine(point: Point, a: Point, b: Point): number {
  const long = far(a, b) ** 2;
  const along = long
    ? ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / long
    : 0;
  const t = Math.max(0, Math.min(1, along));
  return far(point, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
}

/** What is under a point. `wide` is how far off a finger or a pointer may be, in bonds. */
export function under(drawing: Drawing, point: Point, wide = 0.2): Under | null {
  const atom = atomNear(drawing, point, Math.max(0.3, Math.min(0.42, wide * 1.6)));
  if (atom) return { is: "atom", id: atom.id };
  const near = Math.max(0.12, Math.min(0.32, wide));
  for (const curve of drawing.curves) {
    const way = curveWay(drawing, curve, 1);
    if (!way) continue;
    const points = alongCurve(way, 16);
    if (points.some((one) => far(one, point) < near))
      return { is: "curve", id: curve.id };
  }
  const { atoms } = graphOf(drawing);
  const [bond] = drawing.bonds
    .map((one) => ({
      id: one.id,
      off: fromLine(point, atoms.get(one.a)!, atoms.get(one.b)!),
    }))
    .filter(({ off }) => off < near)
    .sort((a, b) => a.off - b.off);
  if (bond) return { is: "bond", id: bond.id };
  const note = drawing.notes.find((one) =>
    holds(noteBox(one, drawing.look.style), point, 0.1),
  );
  if (note) return { is: "note", id: note.id };
  const arrow = drawing.arrows.find(({ from, to, above, below }) => {
    const off = fromLine(point, from, to);
    // Its words belong to it.
    const words = point.y < (from.y + to.y) / 2 ? above : below;
    return off < (words ? 0.95 : near + 0.08);
  });
  return arrow ? { is: "arrow", id: arrow.id } : null;
}

const holds = ({ x, y, width, height }: Box, point: Point, by = 0) =>
  point.x > x - by &&
  point.x < x + width + by &&
  point.y > y - by &&
  point.y < y + height + by;

export interface Keys {
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

export interface Shown {
  drawing: Drawing;
  selected?: Ids;
  marquee?: Box;
  /** What letting go lands on. */
  target?: Under | null;
  /** Said beside the pointer, such as how long a chain is. */
  tip?: string;
}
export interface Outcome {
  drawing: Drawing;
  selected?: Ids;
  /** An atom or a note to type at. */
  type?: { id: string } | { at: Point };
}
export interface Drag {
  move: (at: Point, keys: Keys) => Shown;
  /** `went` is false for a click. */
  done: (at: Point, went: boolean, keys: Keys) => Outcome;
}

export interface Hand {
  drawing: Drawing;
  selected: Ids;
  tool: Tool;
  /** The element that new atoms get. */
  el: string;
  /** The corners of the ring tool. */
  corners: number;
  /** How far off a press may be, in bonds. */
  wide: number;
}

const STEP = Math.PI / 12;
const angleOf = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
const free = (keys: Keys) => keys.ctrlKey || keys.metaKey;

/** The way to a point, in steps of 15 degrees or on to where the next bond would go. */
function snappedAngle(from: Point, to: Point, usual: number | null): number {
  const angle = angleOf(from, to);
  if (usual !== null && Math.cos(angle - usual) > Math.cos(STEP * 0.6)) return usual;
  return Math.round(angle / STEP) * STEP;
}

const placeOf = (one: Under | null): Place | null =>
  one?.is === "atom" ? { atom: one.id } : one?.is === "bond" ? { bond: one.id } : null;

export function pressed(hand: Hand, start: Point, keys: Keys): Drag {
  const { drawing, tool, wide } = hand;
  const on = under(drawing, start, wide);
  const still: Shown = { drawing };
  /** A tool that only clicks. */
  const click = (done: () => Outcome): Drag => ({
    move: () => still,
    done: (at, went) => (went && far(at, start) > 0.4 ? { drawing } : done()),
  });
  switch (tool) {
    case "select":
      return selecting(hand, on, start, keys);
    case "one":
    case "two":
    case "three":
    case "up":
    case "down":
    case "atom":
      return bonding(hand, on, start);
    case "chain":
      return chaining(hand, on, start);
    case "benzene":
    case "ring":
      return ringing(hand, on, start);
    case "plus":
    case "minus":
      return click(() => {
        const atom = on?.is === "atom" && drawing.atoms.find(({ id }) => id === on.id);
        if (!atom) return { drawing };
        const charge = atom.charge + (tool === "plus" ? 1 : -1);
        if (Math.abs(charge) > LIMITS.charge) return { drawing };
        return { drawing: withAtom(drawing, atom.id, { charge }) };
      });
    case "pairs":
      return click(() => {
        const atom = on?.is === "atom" && drawing.atoms.find(({ id }) => id === on.id);
        return {
          drawing: atom ? withAtom(drawing, atom.id, { pairs: !atom.pairs }) : drawing,
        };
      });
    case "text":
      return click(() => ({
        drawing,
        type: on?.is === "atom" || on?.is === "note" ? { id: on.id } : { at: start },
      }));
    case "curve":
      // One that is there already bends, as with the pointer.
      return on?.is === "curve"
        ? selecting(hand, on, start, keys)
        : curving(hand, on, start);
    case "arrow":
      return on?.is === "arrow"
        ? selecting(hand, on, start, keys)
        : arrowing(hand, start);
    case "erase":
      return erasing(hand, on);
  }
}

/* ---------- Selecting and moving ---------- */

function selecting(
  { drawing, selected }: Hand,
  on: Under | null,
  start: Point,
  keys: Keys,
): Drag {
  if (!on) {
    const kept = keys.shiftKey ? selected : new Set<string>();
    const box = (at: Point): Box => ({
      x: Math.min(start.x, at.x),
      y: Math.min(start.y, at.y),
      width: Math.abs(at.x - start.x),
      height: Math.abs(at.y - start.y),
    });
    const inside = (at: Point): Ids => {
      const area = box(at);
      const atoms = new Set(
        drawing.atoms.filter((atom) => holds(area, atom)).map(({ id }) => id),
      );
      return new Set([
        ...kept,
        ...atoms,
        ...drawing.bonds
          .filter(({ a, b }) => atoms.has(a) && atoms.has(b))
          .map(({ id }) => id),
        ...drawing.notes.filter((note) => holds(area, note)).map(({ id }) => id),
        ...drawing.arrows
          .filter(({ from, to }) => holds(area, from) && holds(area, to))
          .map(({ id }) => id),
      ]);
    };
    return {
      move: (at) => ({ drawing, selected: inside(at), marquee: box(at) }),
      done: (at, went) => ({ drawing, selected: went ? inside(at) : kept }),
    };
  }
  const curve = on.is === "curve" && drawing.curves.find(({ id }) => id === on.id);
  if (curve) {
    /** A drag bends it: how far the pointer is beside the line between its ends. */
    const bent = (at: Point): Drawing => {
      const [a, , , b] = curveWay(drawing, { ...curve, bend: 0 }, 1)!;
      const long = far(a, b) || 1;
      const off = ((at.x - a.x) * (b.y - a.y) - (at.y - a.y) * (b.x - a.x)) / long;
      const bend = Math.max(-6, Math.min(6, Math.round(off * 20) / 20)) || 0.05;
      return {
        ...drawing,
        curves: drawing.curves.map((one) => (one === curve ? { ...one, bend } : one)),
      };
    };
    const only = new Set([curve.id]);
    return {
      move: (at) => ({ drawing: bent(at), selected: only }),
      done: (at, went) => ({ drawing: went ? bent(at) : drawing, selected: only }),
    };
  }
  const was = selected.has(on.id);
  const chosen: Ids = keys.shiftKey
    ? was
      ? new Set([...selected].filter((id) => id !== on.id))
      : new Set([...selected, on.id])
    : was
      ? selected
      : new Set([on.id]);
  // Without a choice before it, a drag takes the whole molecule along.
  const taken = was || keys.shiftKey ? chosen : wholeOf(drawing, on);
  const ids = movable(drawing, taken);
  const to = (at: Point, now: Keys): Drawing => {
    let by = { x: at.x - start.x, y: at.y - start.y };
    if (now.shiftKey)
      by = Math.abs(by.x) > Math.abs(by.y) ? { ...by, y: 0 } : { ...by, x: 0 };
    return moved(drawing, ids, by);
  };
  const atoms = new Set(
    drawing.atoms.filter(({ id }) => ids.has(id)).map(({ id }) => id),
  );
  return {
    move: (at, now) => ({ drawing: to(at, now), selected: taken }),
    done: (at, went, now) => {
      if (went) return { drawing: merged(to(at, now), atoms), selected: taken };
      // A click on one of several leaves only that one.
      return { drawing, selected: was && !keys.shiftKey ? new Set([on.id]) : chosen };
    },
  };
}

/** The molecule around an atom or bond; a note or an arrow alone. */
export function wholeOf(drawing: Drawing, { is, id }: Under): Ids {
  if (is !== "atom" && is !== "bond") return new Set([id]);
  const home = moleculesOf(drawing).find(({ atoms, bonds }) =>
    (is === "atom" ? atoms : bonds).some((one) => one.id === id),
  );
  return new Set(home && [...home.atoms, ...home.bonds].map((one) => one.id));
}

/** With the ends of its bonds: those move, not the bonds. */
export function movable(drawing: Drawing, ids: Ids): Ids {
  return new Set([
    ...ids,
    ...drawing.bonds.filter(({ id }) => ids.has(id)).flatMap(({ a, b }) => [a, b]),
  ]);
}

/** Turns what is selected around its middle, in steps of 15 degrees. */
export function turning(
  drawing: Drawing,
  selected: Ids,
  middle: Point,
  start: Point,
): Drag {
  const ids = movable(drawing, selected);
  const to = (at: Point, keys: Keys) => {
    const raw = angleOf(middle, at) - angleOf(middle, start);
    const angle = free(keys) ? raw : Math.round(raw / STEP) * STEP;
    return turned(drawing, ids, angle, middle);
  };
  return {
    move: (at, keys) => ({ drawing: to(at, keys), selected }),
    done: (at, went, keys) => ({ drawing: went ? to(at, keys) : drawing, selected }),
  };
}

/* ---------- Drawing ---------- */

function bonding(
  { drawing, tool, el, wide }: Hand,
  on: Under | null,
  start: Point,
): Drag {
  const bond = BONDS[tool]!;
  const atom = on?.is === "atom" ? graphOf(drawing).atoms.get(on.id)! : null;
  const from = atom ?? start;
  const usual = atom ? nextAngle(drawing, atom.id, bond.order) : null;
  const drawTo = (at: Point, keys: Keys): Shown => {
    const other = atomNear(
      drawing,
      at,
      Math.max(0.35, wide),
      new Set(atom ? [atom.id] : []),
    );
    const end =
      other ??
      (free(keys) && far(from, at) > 0.3
        ? at
        : ahead(from, snappedAngle(from, at, usual)));
    return {
      drawing: bondFrom(drawing, from, end, bond, el),
      target: other && { is: "atom", id: other.id },
    };
  };
  return {
    move: (at, keys) => (on?.is === "bond" ? { drawing } : drawTo(at, keys)),
    done: (at, went, keys) => {
      if (on?.is === "bond") {
        if (went) return { drawing };
        return { drawing: clickedBond(drawing, on.id, bond) };
      }
      if (went && far(at, from) > 0.3) return { drawing: drawTo(at, keys).drawing };
      if (tool === "atom") {
        // On an atom it puts the element there. In the open it is a molecule of its own.
        if (atom) return { drawing: withAtom(drawing, atom.id, { el, charge: 0 }) };
        return {
          drawing: { ...drawing, atoms: [...drawing.atoms, newAtom(el, start)] },
        };
      }
      const angle = usual ?? -Math.PI / 6;
      return { drawing: bondFrom(drawing, from, ahead(from, angle), bond, el) };
    },
  };
}

const FLAT = Math.PI / 6;

function chaining({ drawing }: Hand, on: Under | null, start: Point): Drag {
  const atom = on?.is === "atom" ? graphOf(drawing).atoms.get(on.id)! : null;
  const from = atom ?? start;
  /** A zigzag along the way of the drag. */
  const chain = (at: Point, count?: number) => {
    const way = Math.round(angleOf(from, at) / (2 * STEP)) * 2 * STEP;
    const step = Math.cos(FLAT);
    const bonds = Math.min(60, count ?? Math.max(1, Math.round(far(from, at) / step)));
    let next = drawing;
    let last: Point | ReturnType<typeof newAtom> = from;
    // Away from what the atom has, as the next bond of it would go.
    const usual = atom && nextAngle(drawing, atom.id);
    let side = usual !== null && Math.sin(usual - way) > 0.1 ? 1 : -1;
    for (let n = 0; n < bonds; n++) {
      const end = ahead(last, way + side * FLAT);
      next = bondFrom(next, last, end);
      const { a, b } = next.bonds.at(-1)!;
      const atoms = next.atoms.filter(({ id }) => id === a || id === b);
      last = atoms.sort((one, other) => far(one, end) - far(other, end))[0];
      side = -side;
    }
    return { next, bonds };
  };
  return {
    move: (at) => {
      const { next, bonds } = chain(at);
      return { drawing: next, tip: String(bonds + (atom ? 0 : 1)) };
    },
    done: (at, went) => {
      if (went) return { drawing: chain(at).next };
      const angle = atom ? nextAngle(drawing, atom.id) : 0;
      return { drawing: chain(ahead(from, angle), 3).next };
    },
  };
}

function ringing(
  { drawing, tool, corners }: Hand,
  on: Under | null,
  start: Point,
): Drag {
  const place = placeOf(on);
  const ring = (at: Point) =>
    withRing(drawing, tool === "benzene" ? 6 : corners, tool === "benzene", place, at)
      .drawing;
  return {
    move: (at) => ({ drawing: ring(at) }),
    done: (at) => ({ drawing: ring(place ? at : start) }),
  };
}

/** Where electrons come from. An atom without a lone pair has none, so it is the bond beside it. */
function givingAt(drawing: Drawing, on: Under | null, start: Point): Under | null {
  if (on?.is !== "atom" || pairsOf(graphOf(drawing), on.id)) return on;
  const { atoms } = graphOf(drawing);
  const atom = atoms.get(on.id)!;
  if (far(atom, start) < 0.08) return on;
  const [bond] = drawing.bonds
    .filter(({ a, b }) => a === on.id || b === on.id)
    .map(({ id, a, b }) => ({
      id,
      off: fromLine(start, atoms.get(a)!, atoms.get(b)!),
    }))
    .sort((a, b) => a.off - b.off);
  return bond && bond.off < 0.2 ? { is: "bond", id: bond.id } : on;
}

function curving({ drawing, wide }: Hand, at: Under | null, start: Point): Drag {
  const on = givingAt(drawing, at, start);
  const from = placeOf(on);
  const to = (at: Point): { drawing: Drawing; target: Under | null; id?: string } => {
    const target = under({ ...drawing, curves: [], arrows: [], notes: [] }, at, wide);
    const end = placeOf(target);
    if (!from || !end || target!.id === on!.id) return { drawing, target: null };
    const again = drawing.curves.some(
      (curve) =>
        JSON.stringify(curve.from) === JSON.stringify(from) &&
        JSON.stringify(curve.to) === JSON.stringify(end),
    );
    if (again) return { drawing, target };
    const id = newId();
    const curve = { id, from, to: end, bend: bendFor(drawing, { from, to: end }) };
    return {
      drawing: { ...drawing, curves: [...drawing.curves, curve] },
      target,
      id,
    };
  };
  return {
    move: (at) => (from ? to(at) : { drawing }),
    done: (at, went) => {
      const { drawing: next, id } = went && from ? to(at) : { drawing, id: undefined };
      return { drawing: next, ...(id ? { selected: new Set([id]) } : {}) };
    },
  };
}

function arrowing({ drawing }: Hand, start: Point): Drag {
  const id = newId();
  const to = (end: Point): Drawing => ({
    ...drawing,
    arrows: [
      ...drawing.arrows,
      { id, from: start, to: end, kind: "one", above: "", below: "" },
    ],
  });
  const end = (at: Point, keys: Keys) =>
    free(keys)
      ? at
      : ahead(
          start,
          Math.round(angleOf(start, at) / STEP) * STEP,
          Math.max(1.5, far(start, at)),
        );
  return {
    move: (at, keys) => ({ drawing: to(end(at, keys)) }),
    done: (at, went, keys) => ({
      drawing: to(went ? end(at, keys) : { x: start.x + 4, y: start.y }),
      selected: new Set([id]),
    }),
  };
}

function erasing({ drawing, wide }: Hand, on: Under | null): Drag {
  let next = on ? without(drawing, new Set([on.id])) : drawing;
  let last: Point | null = null;
  return {
    move: (at) => {
      // A quick drag skips places: look along the way.
      const steps = last ? Math.min(20, Math.ceil(far(last, at) / 0.15)) : 1;
      for (let n = 1; n <= steps; n++) {
        const point = last
          ? {
              x: last.x + ((at.x - last.x) * n) / steps,
              y: last.y + ((at.y - last.y) * n) / steps,
            }
          : at;
        const found = under(next, point, wide / 2);
        if (found) next = without(next, new Set([found.id]));
      }
      last = at;
      return { drawing: next };
    },
    done: () => ({ drawing: next }),
  };
}

/** What stays selected after a change: only what is still there. */
export function stillThere(drawing: Drawing, selected: Ids): Ids {
  const all = allIds(drawing);
  return [...selected].every((id) => all.has(id))
    ? selected
    : new Set([...selected].filter((id) => all.has(id)));
}
