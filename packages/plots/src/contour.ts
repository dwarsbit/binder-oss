// Where a function of two numbers is 0, such as x² + y² − 4, and the part of the plane where it is
// above 0. It looks at the corners of a fine grid and goes from cell to cell.

import type { Point } from "./picture.js";

type F = (x: number, y: number) => number;
type Range = [from: number, to: number];

/** How often a crossing between two corners is halved. */
const HALVINGS = 18;

interface Grid {
  x: number[];
  y: number[];
  /** Whether it is above 0; null where it has no value. */
  above: (boolean | null)[];
  values: Float64Array;
}

function gridOf(f: F, x: number[], y: number[]): Grid {
  const values = new Float64Array(x.length * y.length);
  const above: (boolean | null)[] = [];
  for (let row = 0; row < y.length; row++)
    for (let column = 0; column < x.length; column++) {
      const value = f(x[column], y[row]);
      values[row * x.length + column] = value;
      above.push(Number.isNaN(value) ? null : value > 0);
    }
  return { x, y, above, values };
}

const spread = ([from, to]: Range, count: number): number[] =>
  Array.from({ length: count + 1 }, (_, n) => from + ((to - from) * n) / count);

/** Goes through the cells, and joins the pieces of line in them. */
function joined(
  { x, y, above }: Grid,
  crossing: (ax: number, ay: number, bx: number, by: number) => Point | null,
  middle: F,
): Point[][] {
  const wide = x.length;
  const places = new Map<number, Point | null>();
  /** The edge right of a corner has an even number, the one below it an odd one. */
  const placeOn = (edge: number): Point | null => {
    let found = places.get(edge);
    if (found === undefined) {
      const corner = edge >> 1;
      const [column, row] = [corner % wide, Math.floor(corner / wide)];
      const down = edge & 1;
      found = crossing(column, row, column + 1 - down, row + down);
      places.set(edge, found);
    }
    return found;
  };
  const next = new Map<number, number[]>();
  const join = (a: number, b: number) => {
    if (!placeOn(a) || !placeOn(b)) return;
    for (const [one, other] of [
      [a, b],
      [b, a],
    ]) {
      const known = next.get(one);
      if (known) known.push(other);
      else next.set(one, [other]);
    }
  };
  for (let row = 0; row + 1 < y.length; row++)
    for (let column = 0; column + 1 < wide; column++) {
      const corner = row * wide + column;
      const a = above[corner];
      const b = above[corner + 1];
      const c = above[corner + wide + 1];
      const d = above[corner + wide];
      if (a === null || b === null || c === null || d === null) continue;
      if (a === b && b === c && c === d) continue;
      const [top, left] = [2 * corner, 2 * corner + 1];
      const [right, bottom] = [2 * (corner + 1) + 1, 2 * (corner + wide)];
      const cut = [
        ...(a !== b ? [top] : []),
        ...(b !== c ? [right] : []),
        ...(c !== d ? [bottom] : []),
        ...(d !== a ? [left] : []),
      ];
      if (cut.length === 2) join(cut[0], cut[1]);
      else {
        // Two lines go through: the middle says which corners belong together.
        const same =
          middle((x[column] + x[column + 1]) / 2, (y[row] + y[row + 1]) / 2) > 0 === a;
        join(top, same ? right : left);
        join(bottom, same ? left : right);
      }
    }
  const lines: Point[][] = [];
  const seen = new Set<number>();
  const follow = (start: number) => {
    const line: Point[] = [];
    let at: number | undefined = start;
    while (at !== undefined) {
      seen.add(at);
      line.push(placeOn(at)!);
      at = next.get(at)!.find((one) => !seen.has(one));
    }
    return line;
  };
  for (const [edge, others] of next)
    if (others.length === 1 && !seen.has(edge)) lines.push(follow(edge));
  for (const edge of next.keys())
    if (!seen.has(edge)) {
      const ring = follow(edge);
      lines.push([...ring, ring[0]]);
    }
  return lines.filter((line) => line.length > 1);
}

/** The lines where a function is 0. A pole or a jump is no 0, though the sign changes there. */
export function levelLines(
  f: F,
  x: Range,
  y: Range,
  columns: number,
  rows: number,
): Point[][] {
  const grid = gridOf(f, spread(x, columns), spread(y, rows));
  const wide = grid.x.length;
  return joined(
    grid,
    (ax, ay, bx, by) => {
      const [first, last] = [grid.values[ay * wide + ax], grid.values[by * wide + bx]];
      const { place, apart } = halved(
        f,
        { x: grid.x[ax], y: grid.y[ay] },
        { x: grid.x[bx], y: grid.y[by] },
        first > 0,
      );
      return apart <= 0.5 * Math.abs(first - last) ? place : null;
    },
    f,
  );
}

/** Closed lines around where a function is above 0, along the edges of the picture too. */
export function shadeOf(
  f: F,
  x: Range,
  y: Range,
  columns: number,
  rows: number,
): Point[][] {
  const inside: F = (a, b) => {
    const value = f(a, b);
    return Number.isNaN(value) ? -1 : value;
  };
  // A row of places outside, lying on the edge itself, closes every line there.
  const padded = (all: number[]) => [all[0], ...all, all.at(-1)!];
  const grid = gridOf(inside, padded(spread(x, columns)), padded(spread(y, rows)));
  const [wide, high] = [grid.x.length, grid.y.length];
  const isEdge = (column: number, row: number) =>
    column === 0 || row === 0 || column === wide - 1 || row === high - 1;
  for (let row = 0; row < high; row++)
    for (let column = 0; column < wide; column++)
      if (isEdge(column, row)) grid.above[row * wide + column] = false;
  return joined(
    grid,
    (ax, ay, bx, by) => {
      const a = { x: grid.x[ax], y: grid.y[ay] };
      const b = { x: grid.x[bx], y: grid.y[by] };
      return isEdge(ax, ay) || isEdge(bx, by)
        ? a
        : halved(inside, a, b, !!grid.above[ay * wide + ax]).place;
    },
    inside,
  );
}

/** Where the sign changes between two places, and how far apart the values around it still are. */
function halved(
  f: F,
  from: Point,
  to: Point,
  above: boolean,
): { place: Point; apart: number } {
  let [a, b] = [from, to];
  let [atA, atB] = [f(a.x, a.y), f(b.x, b.y)];
  for (let n = 0; n < HALVINGS; n++) {
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const value = f(middle.x, middle.y);
    if (Number.isNaN(value)) return { place: middle, apart: Infinity };
    if (value > 0 === above) [a, atA] = [middle, value];
    else [b, atB] = [middle, value];
  }
  return {
    place: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    apart: Math.abs(atA - atB),
  };
}

/** The same line with fewer points: what lies this close to a straight piece is left out. */
export function simplified(line: Point[], by = 0.06): Point[] {
  if (line.length < 3) return line;
  const kept = new Uint8Array(line.length);
  kept[0] = kept[line.length - 1] = 1;
  const stretches: Array<[number, number]> = [[0, line.length - 1]];
  while (stretches.length) {
    const [from, to] = stretches.pop()!;
    const [a, b] = [line[from], line[to]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = Math.hypot(dx, dy);
    let [furthest, most] = [-1, by];
    for (let n = from + 1; n < to; n++) {
      const { x, y } = line[n];
      const off = long
        ? Math.abs((x - a.x) * dy - (y - a.y) * dx) / long
        : Math.hypot(x - a.x, y - a.y);
      if (off > most) [furthest, most] = [n, off];
    }
    if (furthest < 0) continue;
    kept[furthest] = 1;
    stretches.push([from, furthest], [furthest, to]);
  }
  return line.filter((_, n) => kept[n]);
}
