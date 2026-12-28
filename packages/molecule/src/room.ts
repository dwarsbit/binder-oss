// Room for molecules that got another shape: what is beside them in a reaction keeps its distance.

import { drawn, showsNames } from "./draw.js";
import { moved } from "./edit.js";
import { moleculesOf } from "./graph.js";
import { newDrawing, type Box, type Drawing, type Point } from "./model.js";
import { stepsOf } from "./reaction.js";

type Axis = "x" | "y";
/** Where something starts and ends along one axis. */
type Range = readonly [from: number, to: number];
type Ranges = Record<Axis, Range>;

/** Things that move as one. */
interface Block {
  /** Where it was before, and where it is now. */
  was: Ranges;
  now: Ranges;
  /** Has the arrow of a reaction, which stays where it is. */
  arrow: boolean;
  things: ReadonlyArray<{ ids: readonly string[]; by: Point }>;
}

const around = (ranges: readonly Range[]): Range => [
  Math.min(...ranges.map(([from]) => from)),
  Math.max(...ranges.map(([, to]) => to)),
];
const middle = ([from, to]: Range): number => (from + to) / 2;

const joined = (blocks: readonly Block[]): Block => {
  const all = (when: "was" | "now"): Ranges => ({
    x: around(blocks.map((block) => block[when].x)),
    y: around(blocks.map((block) => block[when].y)),
  });
  return {
    was: all("was"),
    now: all("now"),
    arrow: blocks.some(({ arrow }) => arrow),
    things: blocks.flatMap(({ things }) => things),
  };
};

const shifted = (block: Block, axis: Axis, by: number): Block => {
  const [from, to] = block.now[axis];
  return {
    ...block,
    now: { ...block.now, [axis]: [from + by, to + by] },
    things: block.things.map((one) => ({
      ...one,
      by: { ...one.by, [axis]: one.by[axis] + by },
    })),
  };
};

/**
 * Splits blocks where nothing was between them, from left to right or from the top. `loose` also
 * splits blocks that ran a little into each other, such as an arrow with a long text.
 */
function split(blocks: readonly Block[], axis: Axis, loose = false): Block[][] {
  const groups: Block[][] = [];
  let taken: Range = [-Infinity, -Infinity];
  for (const block of [...blocks].sort((a, b) => a.was[axis][0] - b.was[axis][0])) {
    const own = block.was[axis];
    const apart = loose
      ? middle(own) > taken[1] && own[0] > middle(taken)
      : own[0] >= taken[1];
    if (apart || !groups.length) {
      groups.push([block]);
      taken = own;
    } else {
      groups.at(-1)!.push(block);
      taken = around([taken, own]);
    }
  }
  return groups;
}

/** Puts blocks that now have another size as far from each other as they were. */
function inLine(blocks: readonly Block[], axis: Axis): Block {
  let [was, now] = [blocks[0].was[axis][1], blocks[0].now[axis][1]];
  const placed = blocks.map((block, n) => {
    if (!n) return block;
    const next = shifted(
      block,
      axis,
      now + block.was[axis][0] - was - block.now[axis][0],
    );
    was = Math.max(was, block.was[axis][1]);
    now = Math.max(now, next.now[axis][1]);
    return next;
  });
  // The arrow stays where it is, and without one the middle does.
  const fixed = blocks.findIndex(({ arrow }) => arrow);
  const whole = joined(placed);
  const back =
    fixed < 0
      ? middle(whole.was[axis]) - middle(whole.now[axis])
      : blocks[fixed].now[axis][0] - placed[fixed].now[axis][0];
  return shifted(whole, axis, back);
}

/** Rows below each other, in these what is side by side, in that what is below each other, and so on. */
function spaced(blocks: readonly Block[]): Block {
  if (blocks.length === 1) return blocks[0];
  for (const [axis, loose] of [["y"], ["x"], ["x", true]] as Array<[Axis, boolean?]>) {
    const groups = split(blocks, axis, loose);
    if (groups.length > 1) return inLine(groups.map(spaced), axis);
  }
  return joined(blocks);
}

/**
 * Moves things apart, or together, after molecules got another shape at their old place. `was` is
 * the drawing before that, with the same atoms, arrows and notes.
 */
export function withRoom(was: Drawing, now: Drawing): Drawing {
  const names = showsNames(was);
  /** With letters, names and the number in front. */
  const ranges = (own: Partial<Drawing>): Ranges => {
    const { box, unit } = drawn(newDrawing("", { look: was.look, ...own }), { names });
    const { x, y, width, height }: Box = box;
    return {
      x: [x / unit, (x + width) / unit],
      y: [y / unit, (y + height) / unit],
    };
  };
  const block = (
    ids: readonly string[],
    before: Partial<Drawing>,
    after = before,
  ): Block => ({
    was: ranges(before),
    now: ranges(after),
    arrow: Boolean(before.arrows),
    things: [{ ids, by: { x: 0, y: 0 } }],
  });
  const next = moleculesOf(now);
  const molecules = new Map(
    moleculesOf(was).map(({ atoms, bonds, part }, n) => [
      part.atom,
      block(
        atoms.map(({ id }) => id),
        { atoms, bonds, parts: [part] },
        { atoms: next[n].atoms, bonds: next[n].bonds, parts: [part] },
      ),
    ]),
  );
  // What is drawn over an arrow goes where the arrow goes.
  const steps = stepsOf(was);
  const arrows = was.arrows.map((arrow) => {
    const own = [block([arrow.id], { arrows: [arrow] })];
    for (const { part } of steps.find((step) => step.arrow === arrow)?.beside ?? []) {
      own.push(molecules.get(part.atom)!);
      molecules.delete(part.atom);
    }
    return spaced(own);
  });
  const notes = was.notes.map((note) => block([note.id], { notes: [note] }));
  const all = [...arrows, ...molecules.values(), ...notes];
  if (!all.length) return now;
  return spaced(all).things.reduce(
    (drawing, { ids, by }) => moved(drawing, new Set(ids), by),
    now,
  );
}
