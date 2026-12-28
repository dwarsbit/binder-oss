// Changes to a drawing. Each gives a new one, and leaves out what no longer has a place.

import { drawn, freeAngles } from "./draw.js";
import { boxAround, graphOf, moleculesOf, type Net } from "./graph.js";
import {
  newAtom,
  newBond,
  newDrawing,
  newId,
  type Atom,
  type Bond,
  type Box,
  type Drawing,
  type Measured,
  type Order,
  type Part,
  type Place,
  type Point,
} from "./model.js";

/** Atoms nearer than this are the same place. */
export const SAME = 0.25;
/** Without -0, which files don't keep. */
const round = (value: number) => Math.round(value * 1000) / 1000 + 0;
const at = ({ x, y }: Point): Point => ({ x: round(x), y: round(y) });
export const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const ahead = ({ x, y }: Point, angle: number, by = 1): Point =>
  at({ x: x + Math.cos(angle) * by, y: y + Math.sin(angle) * by });

export const atomNear = (
  { atoms }: Net,
  point: Point,
  within = SAME,
  not?: ReadonlySet<string>,
): Atom | null =>
  atoms
    .filter((atom) => !not?.has(atom.id) && far(atom, point) < within)
    .sort((a, b) => far(a, point) - far(b, point))[0] ?? null;

const STEP = Math.PI / 6;

/** Where the next bond of an atom goes: a zigzag at the end of a chain, else the open side. */
export function nextAngle(net: Net, id: string, order: Order = 1): number {
  const graph = graphOf(net);
  const atom = graph.atoms.get(id)!;
  const near = graph.around(id);
  const angles = near.map(({ atom: other }) =>
    Math.atan2(other.y - atom.y, other.x - atom.x),
  );
  if (!angles.length) return -STEP;
  if (angles.length > 1) return freeAngles(angles, 1)[0];
  const [back] = angles;
  // A triple bond, or two double ones, lie in one line.
  const [{ bond, atom: last }] = near;
  if (bond.order === 3 || order === 3 || (bond.order === 2 && order === 2))
    return back + Math.PI;
  const options = [back + 4 * STEP, back - 4 * STEP];
  // Away from what the atom before it has: that makes the zigzag.
  const others = graph.around(last.id).filter(({ atom: one }) => one.id !== id);
  const room = (angle: number) => {
    const end = ahead(atom, angle);
    return Math.min(9, ...others.map(({ atom: one }) => far(one, end)));
  };
  const [one, other] = options.map(room);
  if (Math.abs(one - other) > 0.1) return one > other ? options[0] : options[1];
  // Both are as good: the one nearer to flat.
  return Math.abs(Math.sin(options[0])) <= Math.abs(Math.sin(options[1]))
    ? options[0]
    : options[1];
}

/** Two atoms at one place become one, and two bonds between the same atoms too. */
export function merged<T extends Drawing>(drawing: T, moved: ReadonlySet<string>): T {
  const into = new Map<string, string>();
  for (const atom of drawing.atoms) {
    if (!moved.has(atom.id)) continue;
    const other = atomNear(drawing, atom, SAME, moved);
    if (other) into.set(atom.id, other.id);
  }
  if (!into.size) return drawing;
  const to = (id: string) => into.get(id) ?? id;
  const bonds = new Map<string, Bond>();
  for (const bond of drawing.bonds) {
    const own = { ...bond, a: to(bond.a), b: to(bond.b) };
    const key = [own.a, own.b].sort().join();
    if (own.a !== own.b && !bonds.has(key)) bonds.set(key, own);
  }
  return kept(
    {
      ...drawing,
      // The element that was dropped counts, unless it is a plain corner.
      atoms: drawing.atoms.flatMap((atom) => {
        if (into.has(atom.id)) return [];
        const dropped = drawing.atoms.find(({ id }) => into.get(id) === atom.id);
        return dropped && dropped.el !== "C"
          ? [{ ...atom, el: dropped.el, charge: dropped.charge }]
          : [atom];
      }),
      bonds: [...bonds.values()],
      parts: drawing.parts.map((part) => ({ ...part, atom: to(part.atom) })),
      curves: drawing.curves.map((curve) => ({
        ...curve,
        from: "atom" in curve.from ? { atom: to(curve.from.atom) } : curve.from,
        to: "atom" in curve.to ? { atom: to(curve.to.atom) } : curve.to,
      })),
    },
    drawing,
  );
}

/** Takes out what hung on something that is gone, and keeps the name of what is left. */
function kept<T extends Drawing>(drawing: T, was: Drawing): T {
  const atoms = new Set(drawing.atoms.map(({ id }) => id));
  const bonds = drawing.bonds.filter(({ a, b }) => atoms.has(a) && atoms.has(b));
  const bondIds = new Set(bonds.map(({ id }) => id));
  const has = (place: Place) =>
    "atom" in place ? atoms.has(place.atom) : bondIds.has(place.bond);
  const next = {
    ...drawing,
    bonds,
    curves: drawing.curves.filter(({ from, to }) => has(from) && has(to)),
  };
  const homes = moleculesOf(was);
  const taken = new Set<string>();
  const now = moleculesOf({ ...next, parts: [] });
  const parts = drawing.parts.flatMap((part): Part[] => {
    // Its atom is gone: another one of the same molecule holds it.
    const atom = atoms.has(part.atom)
      ? part.atom
      : homes
          .find(({ atoms: all }) => all.some(({ id }) => id === part.atom))
          ?.atoms.find(({ id }) => atoms.has(id))?.id;
    const home = now.find(({ atoms: all }) => all.some(({ id }) => id === atom));
    if (!atom || !home || taken.has(home.atoms[0].id)) return [];
    taken.add(home.atoms[0].id);
    return [{ ...part, atom }];
  });
  return { ...next, parts };
}

/** A new bond from an atom, or from a place where nothing is yet. */
export function bondFrom(
  drawing: Drawing,
  from: Atom | Point,
  to: Point,
  bond: Pick<Bond, "order" | "wedge"> = { order: 1 },
  el = "C",
): Drawing {
  const start = "id" in from ? from : newAtom("C", at(from));
  const net = "id" in from ? drawing : { ...drawing, atoms: [...drawing.atoms, start] };
  const end = atomNear(net, to, SAME, new Set([start.id])) ?? newAtom(el, at(to));
  const atoms = net.atoms.includes(end) ? net.atoms : [...net.atoms, end];
  const old = net.bonds.find(
    ({ a, b }) => (a === start.id && b === end.id) || (a === end.id && b === start.id),
  );
  const own: Bond = {
    ...(old ?? newBond(start.id, end.id)),
    ...bond,
    a: start.id,
    b: end.id,
  };
  if (!bond.wedge) delete own.wedge;
  return {
    ...drawing,
    atoms,
    bonds: old
      ? net.bonds.map((one) => (one === old ? own : one))
      : [...net.bonds, own],
  };
}

/** What a click on a bond makes of it with one of the bond tools. */
export function clickedBond(
  drawing: Drawing,
  id: string,
  tool: Pick<Bond, "order" | "wedge">,
): Drawing {
  return {
    ...drawing,
    bonds: drawing.bonds.map((bond) => {
      if (bond.id !== id) return bond;
      const { wedge, ...plain } = bond;
      if (tool.wedge)
        // The same wedge again turns it around.
        return wedge === tool.wedge
          ? { ...bond, a: bond.b, b: bond.a }
          : { ...plain, order: 1, wedge: tool.wedge };
      if (tool.order > 1)
        return { ...plain, order: plain.order === tool.order ? 1 : tool.order };
      // The plain bond goes on: single, double, triple, single.
      return { ...plain, order: wedge ? 1 : (((plain.order % 3) + 1) as Order) };
    }),
  };
}

export function withAtom(drawing: Drawing, id: string, own: Partial<Atom>): Drawing {
  return {
    ...drawing,
    atoms: drawing.atoms.map((atom) =>
      atom.id === id ? { ...atom, ...own, id } : atom,
    ),
  };
}

/** The ids of anything in a drawing. */
export type Ids = ReadonlySet<string>;

/** Takes things out. A bond that goes leaves its ends, but not one that hangs on nothing then. */
export function without(drawing: Drawing, ids: Ids): Drawing {
  const graph = graphOf(drawing);
  const cut = drawing.bonds.filter(({ id }) => ids.has(id));
  const alone = new Set(
    cut
      .flatMap(({ a, b }) => [a, b])
      .filter(
        (id) =>
          graph.atoms.get(id)?.el === "C" &&
          graph.around(id).every(({ bond }) => ids.has(bond.id)),
      ),
  );
  const stays = ({ id }: { id: string }) => !ids.has(id) && !alone.has(id);
  return kept(
    {
      ...drawing,
      atoms: drawing.atoms.filter(stays),
      bonds: drawing.bonds.filter(stays),
      arrows: drawing.arrows.filter(stays),
      notes: drawing.notes.filter(stays),
      curves: drawing.curves.filter(stays),
    },
    drawing,
  );
}

const mapped = (
  drawing: Drawing,
  ids: Ids,
  place: (point: Point) => Point,
): Drawing => ({
  ...drawing,
  atoms: drawing.atoms.map((atom) =>
    ids.has(atom.id) ? { ...atom, ...at(place(atom)) } : atom,
  ),
  notes: drawing.notes.map((note) =>
    ids.has(note.id) ? { ...note, ...at(place(note)) } : note,
  ),
  arrows: drawing.arrows.map((arrow) =>
    ids.has(arrow.id)
      ? { ...arrow, from: at(place(arrow.from)), to: at(place(arrow.to)) }
      : arrow,
  ),
});

export const moved = (drawing: Drawing, ids: Ids, by: Point): Drawing =>
  by.x || by.y
    ? mapped(drawing, ids, ({ x, y }) => ({ x: x + by.x, y: y + by.y }))
    : drawing;

export function turned(
  drawing: Drawing,
  ids: Ids,
  angle: number,
  around?: Point,
): Drawing {
  const box = boxOf(drawing, ids);
  if (!box) return drawing;
  const { x, y } = around ?? middleOf(box);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return mapped(drawing, ids, (point) => ({
    x: x + (point.x - x) * cos - (point.y - y) * sin,
    y: y + (point.x - x) * sin + (point.y - y) * cos,
  }));
}

/** The same molecule from behind: wedges turn into hashes, so R stays R. */
export function flipped(drawing: Drawing, ids: Ids, way: "across" | "down"): Drawing {
  const box = boxOf(drawing, ids);
  if (!box) return drawing;
  const { x, y } = middleOf(box);
  const own = mapped(drawing, ids, (point) =>
    way === "across"
      ? { x: 2 * x - point.x, y: point.y }
      : { x: point.x, y: 2 * y - point.y },
  );
  return {
    ...own,
    bonds: own.bonds.map((bond) =>
      bond.wedge && ids.has(bond.a) && ids.has(bond.b)
        ? { ...bond, wedge: bond.wedge === "up" ? "down" : "up" }
        : bond,
    ),
  };
}

export const middleOf = ({ x, y, width, height }: Box): Point => ({
  x: x + width / 2,
  y: y + height / 2,
});

/** The box around some things, by their middles. Without ids, around all. */
export function boxOf(drawing: Drawing, ids?: Ids): Box | null {
  const has = (id: string) => !ids || ids.has(id);
  return boxAround([
    ...drawing.atoms.filter(({ id }) => has(id)),
    ...drawing.notes.filter(({ id }) => has(id)),
    ...drawing.arrows.filter(({ id }) => has(id)).flatMap(({ from, to }) => [from, to]),
  ]);
}

/** A ring with its atoms around 0, 0, a corner at the top. */
export function ringOf(size: number, aromatic = false): Net {
  const radius = 0.5 / Math.sin(Math.PI / size);
  const atoms = Array.from({ length: size }, (_, n) =>
    newAtom("C", ahead({ x: 0, y: 0 }, (n * 2 * Math.PI) / size - Math.PI / 2, radius)),
  );
  const bonds = atoms.map((atom, n) =>
    newBond(
      atom.id,
      atoms[(n + 1) % size].id,
      aromatic && n % 2 === 0 && n < size - 1 ? 2 : 1,
    ),
  );
  return { atoms, bonds };
}

const turnedNet = (net: Net, angle: number, by: Point): Net => ({
  bonds: net.bonds,
  atoms: net.atoms.map((atom) => ({
    ...atom,
    ...at({
      x: by.x + atom.x * Math.cos(angle) - atom.y * Math.sin(angle),
      y: by.y + atom.x * Math.sin(angle) + atom.y * Math.cos(angle),
    }),
  })),
});

/**
 * Adds a ring: on a bond, which it shares; at an atom, as the next thing in its chain; or in the
 * open. `spot` tells on which side of a bond.
 */
export function withRing(
  drawing: Drawing,
  size: number,
  aromatic: boolean,
  on: { atom: string } | { bond: string } | null,
  spot: Point,
): { drawing: Drawing; added: Ids } {
  const ring = ringOf(size, aromatic);
  const radius = 0.5 / Math.sin(Math.PI / size);
  const graph = graphOf(drawing);
  let placed: Net;
  if (on && "bond" in on) {
    const bond = drawing.bonds.find(({ id }) => id === on.bond)!;
    const [a, b] = [graph.atoms.get(bond.a)!, graph.atoms.get(bond.b)!];
    const long = far(a, b) || 1;
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const normal = { x: -(b.y - a.y) / long, y: (b.x - a.x) / long };
    // Off the bond itself the pointer says the side; on it, the emptier one wins.
    const lean = (spot.x - middle.x) * normal.x + (spot.y - middle.y) * normal.y;
    const crowd = [...graph.around(a.id), ...graph.around(b.id)].reduce(
      (sum, { atom }) =>
        sum + ((atom.x - middle.x) * normal.x + (atom.y - middle.y) * normal.y),
      0,
    );
    const side = Math.abs(crowd) > 0.1 ? (crowd > 0 ? -1 : 1) : lean >= 0 ? 1 : -1;
    const height = Math.sqrt(Math.max(0, radius * radius - 0.25));
    const center = {
      x: middle.x + normal.x * side * height,
      y: middle.y + normal.y * side * height,
    };
    // Its first corner is the bond's first atom; the second one is the corner before or after.
    placed = turnedNet(
      ring,
      Math.atan2(a.y - center.y, a.x - center.x) + Math.PI / 2,
      center,
    );
    const shared = far(placed.atoms[1], b) < SAME ? 0 : size - 1;
    // A bond without a double one near leaves the new ring all three of its own.
    const free =
      bond.order === 1 &&
      [a, b].every(({ id }) => graph.around(id).every((near) => near.bond.order === 1));
    if (aromatic && (shared % 2 === 0) === free)
      placed = { ...placed, bonds: shifted(placed.bonds) };
  } else if (on) {
    const atom = graph.atoms.get(on.atom)!;
    const near = graph.around(atom.id);
    // At the end of a chain the ring takes the last atom; on a branch it gets a bond of its own.
    const branch = near.length > 1;
    const way = near.length
      ? nextAngle(drawing, atom.id, near.length > 1 ? 1 : 3)
      : -Math.PI / 2;
    const corner = branch ? ahead(atom, way) : { x: atom.x, y: atom.y };
    placed = turnedNet(ring, way + 1.5 * Math.PI, ahead(corner, way, radius));
    if (branch)
      return {
        added: idsOf(placed),
        drawing: {
          ...drawing,
          atoms: [...drawing.atoms, ...placed.atoms],
          bonds: [
            ...drawing.bonds,
            newBond(atom.id, placed.atoms[0].id),
            ...placed.bonds,
          ],
        },
      };
  } else placed = turnedNet(ring, 0, spot);
  return joinedTo(drawing, placed);
}

/** The bonds of a ring with its double ones each one further. */
function shifted(bonds: Bond[]): Bond[] {
  return bonds.map((bond, n) => ({
    ...bond,
    order: bonds[(n + 1) % bonds.length].order,
  }));
}

const idsOf = ({ atoms }: Net): Ids => new Set(atoms.map(({ id }) => id));

/** Puts atoms in a drawing; those on top of others become the same. */
function joinedTo(drawing: Drawing, net: Net): { drawing: Drawing; added: Ids } {
  // The bonds that were there stay as they are: merging keeps the first of two.
  const next = {
    ...drawing,
    atoms: [...drawing.atoms, ...net.atoms],
    bonds: [...drawing.bonds, ...net.bonds],
  };
  const added = idsOf(net);
  return { drawing: merged(next, added), added };
}

/** A copy with ids of its own. */
export function copied(drawing: Drawing, ids: Ids): Drawing {
  const own = new Map<string, string>();
  const next = (id: string) => {
    const known = own.get(id) ?? newId();
    own.set(id, known);
    return known;
  };
  const atoms = drawing.atoms.filter(({ id }) => ids.has(id));
  const inside = new Set(atoms.map(({ id }) => id));
  const bonds = drawing.bonds.filter(({ a, b }) => inside.has(a) && inside.has(b));
  const bondIds = new Set(bonds.map(({ id }) => id));
  const place = (one: Place): Place =>
    "atom" in one ? { atom: next(one.atom) } : { bond: next(one.bond) };
  const has = (one: Place) =>
    "atom" in one ? inside.has(one.atom) : bondIds.has(one.bond);
  return {
    ...drawing,
    id: newId(),
    atoms: atoms.map((atom) => ({ ...atom, id: next(atom.id) })),
    bonds: bonds.map((bond) => ({
      ...bond,
      id: next(bond.id),
      a: next(bond.a),
      b: next(bond.b),
    })),
    arrows: drawing.arrows
      .filter(({ id }) => ids.has(id))
      .map((arrow) => ({ ...arrow, id: next(arrow.id) })),
    notes: drawing.notes
      .filter(({ id }) => ids.has(id))
      .map((note) => ({ ...note, id: next(note.id) })),
    curves: drawing.curves
      .filter(({ from, to }) => has(from) && has(to))
      .map((curve) => ({
        ...curve,
        id: next(curve.id),
        from: place(curve.from),
        to: place(curve.to),
      })),
    parts: drawing.parts
      .filter(({ atom }) => inside.has(atom))
      .map((part) => ({ ...part, atom: next(part.atom) })),
  };
}

/** Everything of one drawing in another, at a place or in the free room beside what is there. */
export function withDrawing(
  drawing: Drawing,
  other: Pick<Drawing, "atoms" | "bonds"> & Partial<Drawing>,
  spot?: Point,
): { drawing: Drawing; added: Ids } {
  const whole: Drawing = {
    ...drawing,
    arrows: [],
    notes: [],
    curves: [],
    parts: [],
    ...other,
  };
  const all = allIds(whole);
  let own = copied(whole, all);
  const [mine, theirs] = [boxOf(drawing), boxOf(own)];
  if (!theirs) return { drawing, added: new Set() };
  const from = middleOf(theirs);
  const to =
    spot ??
    (mine
      ? { x: mine.x + mine.width + 1.8 + theirs.width / 2, y: mine.y + mine.height / 2 }
      : { x: 0, y: 0 });
  const added = allIds(own);
  own = moved(own, added, { x: to.x - from.x, y: to.y - from.y });
  return {
    added,
    drawing: {
      ...drawing,
      atoms: [...drawing.atoms, ...own.atoms],
      bonds: [...drawing.bonds, ...own.bonds],
      arrows: [...drawing.arrows, ...own.arrows],
      notes: [...drawing.notes, ...own.notes],
      curves: [...drawing.curves, ...own.curves],
      parts: [...drawing.parts, ...own.parts],
    },
  };
}

export const allIds = ({ atoms, bonds, arrows, notes, curves }: Drawing): Ids =>
  new Set(
    [atoms, bonds, arrows, notes, curves].flatMap((all) => all.map(({ id }) => id)),
  );

/** Changes what belongs to the molecule that has this atom. */
export function withPart(drawing: Drawing, atom: string, own: Partial<Part>): Drawing {
  const home = moleculesOf(drawing).find(({ atoms }) =>
    atoms.some(({ id }) => id === atom),
  );
  if (!home) return drawing;
  const next = { ...home.part, ...own, atom: home.part.atom };
  const plain = !next.name && next.count === 1 && !Object.keys(next.measured).length;
  const others = drawing.parts.filter((part) => part !== home.part);
  return { ...drawing, parts: plain ? others : [...others, next] };
}

/** What someone typed in the table of amounts. A mass and an amount say the same: the last counts. */
export function measuredWith(
  measured: Measured,
  key: keyof Measured,
  value: number | null,
): Measured {
  const next = { ...measured };
  delete next[key];
  if (value === null) return next;
  if (key === "moles") {
    delete next.mass;
    delete next.volume;
  }
  if (key === "mass") {
    delete next.moles;
    delete next.volume;
  }
  if (key === "volume") {
    delete next.mass;
    delete next.moles;
  }
  return { ...next, [key]: value };
}

/** A row of molecules with a plus between them and an arrow in the middle, side by side. */
export function reactionRow(
  before: ReadonlyArray<Net & { part?: Partial<Part> }>,
  after: ReadonlyArray<Net & { part?: Partial<Part> }>,
  arrow: {
    kind?: Drawing["arrows"][number]["kind"];
    above?: string;
    below?: string;
  } = {},
): Pick<Drawing, "atoms" | "bonds" | "arrows" | "notes" | "parts"> {
  const own = {
    atoms: [] as Atom[],
    bonds: [] as Bond[],
    arrows: [] as Drawing["arrows"],
    notes: [] as Drawing["notes"],
    parts: [] as Part[],
  };
  let x = 0;
  const add = (side: typeof before) =>
    side.forEach(({ part, ...net }, n) => {
      if (n) {
        own.notes.push({ id: newId(), x: round(x + 0.9), y: 0, text: "+" });
        x += 1.8;
      }
      if (!net.atoms.length) return;
      const whole: Part = {
        name: "",
        count: 1,
        measured: {},
        ...part,
        atom: net.atoms[0].id,
      };
      // With its letters, its name and the number in front.
      const { box, unit } = drawn(newDrawing("", { ...net, parts: [whole] }), {
        names: true,
      });
      const middles = boxAround(net.atoms)!;
      const by = { x: x - box.x / unit, y: -(middles.y + middles.height / 2) };
      own.atoms.push(
        ...net.atoms.map((atom) => ({
          ...atom,
          ...at({ x: atom.x + by.x, y: atom.y + by.y }),
        })),
      );
      own.bonds.push(...net.bonds);
      if (part) own.parts.push(whole);
      x += box.width / unit;
    });
  add(before);
  const words = Math.max(
    ...[arrow.above ?? "", arrow.below ?? ""]
      .flatMap((text) => text.split("\n"))
      .map((line) => line.length),
  );
  const long = Math.max(3, words * 0.34 + 0.8);
  own.arrows.push({
    id: newId(),
    from: at({ x: x + 0.8, y: 0 }),
    to: at({ x: x + 0.8 + long, y: 0 }),
    kind: arrow.kind ?? "one",
    above: arrow.above ?? "",
    below: arrow.below ?? "",
  });
  x += long + 1.6;
  add(after);
  return own;
}
