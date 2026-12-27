// Follows a function through a plot: in pieces, so that no line runs over a gap, a jump or a pole.

import type { Point } from "./picture.js";

/** How many places along the axis are looked at. */
export const SAMPLES = 480;

/** The stretches of a curve between its gaps. */
export function traced(
  f: (x: number) => number,
  [from, to]: [number, number],
  [low, high]: [number, number],
): Point[][] {
  const size = high - low;
  const pieces: Point[][] = [];
  let piece: Point[] = [];
  const end = () => {
    if (piece.length > 1) pieces.push(piece);
    piece = [];
  };
  /** Further out than this is only drawn to leave the picture in the right direction. */
  const clip = (y: number) => Math.min(high + size * 2, Math.max(low - size * 2, y));
  const add = (x: number, y: number) => piece.push({ x, y: clip(y) });
  let last = { x: from, y: f(from) };
  if (Number.isFinite(last.y)) add(last.x, last.y);
  for (let n = 1; n <= SAMPLES; n++) {
    const x = from + ((to - from) * n) / SAMPLES;
    const next = { x, y: f(x) };
    const [here, there] = [Number.isFinite(last.y), Number.isFinite(next.y)];
    if (here !== there) {
      // √x starts at 0 and not at the first place someone happened to look.
      const edge = edgeOf(f, here ? last.x : next.x, here ? next.x : last.x);
      if (here) {
        add(edge, f(edge));
        end();
      } else {
        end();
        add(edge, f(edge));
        add(next.x, next.y);
      }
    } else if (here) {
      if (Math.abs(next.y - last.y) > size / 200 && jumps(f, last, next)) {
        const [a, b] = closest(f, last, next);
        add(a.x, a.y);
        end();
        add(b.x, b.y);
      }
      add(next.x, next.y);
    }
    last = next;
  }
  end();
  // Whatever stays outside the picture needs no line.
  return pieces.filter(
    (one) =>
      one.some(({ y }) => y >= low && y <= high) ||
      one.some(({ y }, n) => n > 0 && y > high !== one[n - 1].y > high),
  );
}

/** The stretches of a path that stay near the picture. */
export function near(
  path: Point[],
  [left, right]: [number, number],
  [low, high]: [number, number],
): Point[][] {
  const [wide, tall] = [right - left, high - low];
  const isNear = ({ x, y }: Point) =>
    x > left - wide && x < right + wide && y > low - tall && y < high + tall;
  const pieces: Point[][] = [[]];
  for (const point of path)
    if (isNear(point)) pieces.at(-1)!.push(point);
    else if (pieces.at(-1)!.length) pieces.push([]);
  return pieces.filter((one) => one.length > 1);
}

/** The last place where f has a value, going from one that has to one that hasn't. */
function edgeOf(f: (x: number) => number, inside: number, outside: number): number {
  let [a, b] = [inside, outside];
  for (let n = 0; n < 40; n++) {
    const middle = (a + b) / 2;
    if (Number.isFinite(f(middle))) a = middle;
    else b = middle;
  }
  return a;
}

/** Whether a steep piece stays as steep however close you look: a jump, or a pole. */
function jumps(f: (x: number) => number, a: Point, b: Point): boolean {
  const [left, right] = closest(f, a, b);
  return !(Math.abs(right.y - left.y) < Math.abs(b.y - a.y) * 0.5);
}

function closest(f: (x: number) => number, a: Point, b: Point): [Point, Point] {
  let [left, right] = [a, b];
  for (let n = 0; n < 30; n++) {
    const x = (left.x + right.x) / 2;
    const y = f(x);
    if (!Number.isFinite(y)) return [left, { x: right.x, y: right.y }];
    const middle = { x, y };
    if (Math.abs(y - left.y) > Math.abs(right.y - y)) right = middle;
    else left = middle;
  }
  return [left, right];
}
