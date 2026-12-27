// A plan at a size: every line, box, dot and word at its place in pixels. The page, SVG, PDF and
// LaTeX all draw the same marks.

import { roundUp, wideOf, type Face, type Mark, type Point } from "@scholarkit/plots";
import { dateOf, written } from "./cells.js";
import { colorsOf, lettersOn } from "./colors.js";
import type { Style } from "./model.js";
import type { Part, Plan, Side, Slot } from "./plan.js";
import { ENGLISH, type Words } from "./words.js";

/** The colors around the data. On a page these can be CSS variables. */
export interface Paint {
  ink: string;
  quiet: string;
  grid: string;
  paper: string;
  dark: boolean;
}
export const ON_PAPER: Paint = {
  ink: "#1c1917",
  quiet: "#57534e",
  grid: "#e0dfe2",
  paper: "#ffffff",
  dark: false,
};

export interface Space {
  width: number;
  height: number;
  /** The size of the text. */
  size: number;
  face?: Face;
  /** Letters of this page are so much wider than Helvetica's. */
  wider?: number;
}

export interface Tick {
  at: number;
  label: string;
}

/** Something to point at. */
export interface Spot {
  left: number;
  top: number;
  right: number;
  bottom: number;
  part: Part;
}

export interface Drawn {
  width: number;
  height: number;
  size: number;
  face: Face;
  area: { left: number; top: number; right: number; bottom: number };
  marks: Mark[];
  /** Of those, what stands for the data: between the sides. */
  data: Mark[];
  /** What the sides of the area count, from left to right and from the bottom up. */
  scale: { x: [number, number]; y: [number, number] };
  ticks: { x: Named[]; y: Named[] };
  colors: string[];
  spots: Spot[];
  /** Names that had to be cut short. */
  cut: boolean;
}
export interface Named {
  at: number;
  lines: string[];
}

interface Range {
  from: number;
  to: number;
  ticks: Tick[];
}

/** Round numbers along a side, about as many as there is room for. */
function rangeOf(
  side: Extract<Side, { is: "values" }>,
  count: number,
  numbers: Style["numbers"],
  words: Words,
): Range {
  let { from, to } = side;
  if (to <= from) {
    const by = side.kind === "numbers" ? Math.abs(from) * 0.1 || 1 : 1;
    if (!side.fixed.from && !side.zero) from -= by;
    if (!side.fixed.to) to += by;
    if (to <= from) to = from + by;
  }
  if (side.kind === "dates") {
    const room = (to - from) * 0.03;
    const [low, high] = [
      side.fixed.from ? from : from - room,
      side.fixed.to ? to : to + room,
    ];
    return { from: low, to: high, ticks: dateTicks(low, high, count, words.language) };
  }
  let step = roundUp((to - from) / count);
  if (side.kind !== "numbers") step = Math.max(1, step === 2.5 ? 5 : step);
  if (side.kind === "percent")
    step = [10, 20, 25, 50].find((one) => 100 / one <= count) ?? 50;
  if (side.tight) {
    const room = (to - from) * 0.03;
    if (!side.fixed.from) from -= room;
    if (!side.fixed.to) to += room;
  } else {
    if (!side.fixed.from) from = Math.floor(from / step + 1e-9) * step;
    if (!side.fixed.to) to = Math.ceil(to / step - 1e-9) * step;
  }
  const half = /^25/.test(String(step).replace(/[0.]/g, "")) ? 1 : 0;
  const digits = Math.max(0, half - Math.floor(Math.log10(step) + 1e-9));
  const ticks: Tick[] = [];
  for (let n = Math.ceil(from / step - 1e-6); n * step <= to + step * 1e-6; n++) {
    const at = n * step;
    ticks.push({
      at,
      label:
        side.kind === "percent"
          ? `${at}%`
          : written(at, side.kind === "years" ? "1234.5" : numbers, digits),
    });
  }
  return { from, to, ticks };
}

/** The starts of years, months or days, whichever fit. */
function dateTicks(from: number, to: number, count: number, language: string): Tick[] {
  const days = to - from;
  const ticks: Tick[] = [];
  const day = 86_400_000;
  const [first, last] = [dateOf(from), dateOf(to)];
  const years = days / 365.25;
  if (years / count > 0.5) {
    const step = Math.max(
      1,
      roundUp(years / count) === 2.5 ? 5 : roundUp(years / count),
    );
    for (
      let year = Math.ceil(first.getUTCFullYear() / step) * step;
      year <= last.getUTCFullYear();
      year += step
    ) {
      const at = Date.UTC(year, 0, 1) / day;
      if (at >= from && at <= to) ticks.push({ at, label: String(year) });
    }
    if (ticks.length > 1) return ticks;
    ticks.length = 0;
  }
  const months = days / 30.44;
  if (months / count > 0.4) {
    const step = [1, 2, 3, 6].find((one) => months / one <= count) ?? 6;
    const name = new Intl.DateTimeFormat(language, {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    for (let n = 0; n < 200; n++) {
      const at = new Date(Date.UTC(first.getUTCFullYear(), n * step, 1));
      if (at.getTime() / day > to) break;
      if (at.getTime() / day >= from)
        ticks.push({ at: at.getTime() / day, label: name.format(at) });
    }
    if (ticks.length > 1) return ticks;
    ticks.length = 0;
  }
  const step = [1, 2, 7, 14, 28].find((one) => days / one <= count) ?? 28;
  const name = new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  for (let at = Math.ceil(from); at <= to; at += step)
    ticks.push({ at, label: name.format(dateOf(at)) });
  return ticks;
}

/** A name on as many lines as it needs, three at most. */
export function wrapped(
  text: string,
  room: number,
  wide: (text: string) => number,
  most = 3,
): { lines: string[]; cut: boolean } {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && wide(`${last} ${word}`) <= room)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  let cut = lines.length > most;
  const kept = lines.slice(0, most).map((line, n) => {
    const over = cut && n === most - 1;
    if (wide(line) <= room && !over) return line;
    let short = line;
    while (short.length > 1 && wide(`${short}…`) > room) short = short.slice(0, -1);
    cut = true;
    return `${short.trimEnd()}…`;
  });
  return { lines: kept, cut };
}

const rect = (a: Point, b: Point): Point[] => [
  { x: a.x, y: a.y },
  { x: b.x, y: a.y },
  { x: b.x, y: b.y },
  { x: a.x, y: b.y },
];

export function layoutOf(
  plan: Plan,
  { palette, numbers }: Pick<Style, "palette" | "numbers">,
  space: Space,
  paint: Paint = ON_PAPER,
  words: Words = ENGLISH,
): Drawn {
  const { width, height, size, face = "sans", wider = 1 } = space;
  const { across, up, sideways } = plan;
  const wide = (text: string) => wideOf(text, face) * size * wider;
  const line = size * 1.3;
  const colors = colorsOf(palette, plan.colors, paint.dark);
  const colorAt = (color: number | null) =>
    color === null ? paint.ink : colors[color % colors.length];
  const text: Mark[] = [];
  const say = (
    at: Point,
    words: string,
    anchor: "start" | "middle" | "end",
    color = paint.quiet,
  ) => text.push({ is: "text", at, text: words, color, anchor });
  let cut = false;

  // ---------- Above: the names of the colors, and what goes up ----------
  const edge = size * 0.3;
  let top = size * 0.5;
  if (plan.legend.length) {
    let x = edge;
    for (const { name, color } of plan.legend) {
      const own = wrapped(name, width * 0.7, wide, 1).lines[0] ?? "";
      const long = size * 1.25 + wide(own);
      if (x > edge && x + long > width - edge) {
        x = edge;
        top += size * 1.65;
      }
      text.push({
        is: "area",
        rings: [rect({ x, y: top }, { x: x + size * 0.85, y: top + size * 0.85 })],
        color: colorAt(color),
        cover: 1,
      });
      say({ x: x + size * 1.25, y: top + size * 0.79 }, own, "start", paint.ink);
      x += long + size * 1.4;
    }
    top += size * 1.9;
  }
  // Sideways, the groups go up and the numbers go across.
  const [upLabel, acrossLabel] = sideways
    ? [across.label, up.label]
    : [up.label, across.label];
  for (const own of wrapped(upLabel, width - edge * 2, wide, 2).lines) {
    say({ x: edge, y: top + size * 0.8 }, own, "start");
    top += line;
  }
  top += size * 0.65;

  // ---------- Around: the room that the names and numbers need ----------
  const under = acrossLabel ? size * 1.75 : 0;
  const [vertical, horizontal] = sideways ? [across, up] : [up, across];
  // Numbers after bars that go to the right.
  const after = sideways
    ? plan.items.reduce(
        (most, item) =>
          item.is === "bar" && item.text && !item.inside
            ? Math.max(most, wide(item.text) + size * 0.5)
            : most,
        0,
      )
    : 0;
  let right = width - size * 0.9;
  let left = size * 3;
  let below = size * 1.9;
  let y: Range | null = null;
  let x: Range | null = null;
  let rows: string[][] = [];
  let names: string[][] = [];
  const notes = (n: number) => (plan.design.counts ? [`n = ${n}`] : []);
  // What is below decides how high the numbers go, and those decide what fits below.
  for (let turn = 0; turn < 2; turn++) {
    const high = height - below - under - top;
    cut = false;
    if (vertical.is === "values") {
      y = rangeOf(
        vertical,
        Math.max(2, Math.round(high / (size * 3.6))),
        numbers,
        words,
      );
      left =
        edge + Math.max(...y.ticks.map(({ label }) => wide(label)), size) + size * 0.7;
    } else {
      const room = width * 0.36;
      rows = vertical.groups.map(({ name, n }) => {
        const own = wrapped(
          name,
          room,
          wide,
          Math.max(
            1,
            Math.floor(high / vertical.groups.length / line) - notes(n).length,
          ),
        );
        cut ||= own.cut;
        return [...own.lines, ...notes(n)];
      });
      left = edge + Math.max(...rows.flat().map(wide), 0) + size * 0.8;
    }
    const long = right - left;
    if (horizontal.is === "values") {
      const guess = rangeOf(horizontal, 5, numbers, words);
      const most = Math.max(...guess.ticks.map(({ label }) => wide(label)), size);
      x = rangeOf(
        horizontal,
        Math.max(2, Math.min(9, Math.floor(long / (most + size * 2.2)))),
        numbers,
        words,
      );
      // Half of the last number sticks out.
      const last = x.ticks.at(-1);
      const out = last
        ? wide(last.label) / 2 - ((x.to - last.at) / (x.to - x.from)) * long
        : 0;
      right = width - Math.max(size * 0.9, out + edge, after);
      below = size * 1.9;
    } else {
      const room = (long / horizontal.groups.length) * 0.94;
      names = horizontal.groups.map(({ name, n }) => {
        const own = wrapped(name, room, wide);
        cut ||= own.cut;
        return [...own.lines, ...notes(n)];
      });
      // Too narrow for any name: every so many of them, such as years.
      if (
        room < size * 1.6 ||
        (cut && horizontal.groups.every(({ name }) => name.length < 6))
      ) {
        const most = Math.max(...horizontal.groups.map(({ name }) => wide(name)));
        const every = Math.ceil(
          (most + size * 0.5) / (long / horizontal.groups.length),
        );
        names = horizontal.groups.map(({ name }, n) => (n % every ? [] : [name]));
        cut = false;
      }
      below = size * 0.85 + line * Math.max(...names.map(({ length }) => length), 1);
    }
  }
  const bottom = Math.max(top + size * 2, height - below - under);
  const area = { left, top, right, bottom };

  // ---------- Places ----------
  const count = across.is === "groups" ? across.groups.length : 1;
  const xRange = x ?? { from: 0, to: count, ticks: [] };
  // Groups go down from the top, as people read.
  const yRange = y ?? { from: count, to: 0, ticks: [] };
  const toX = (at: number) =>
    left + ((at - xRange.from) / (xRange.to - xRange.from)) * (right - left);
  const toY = (at: number) =>
    bottom - ((at - yRange.from) / (yRange.to - yRange.from)) * (bottom - top);
  const value = sideways ? toX : toY;
  const place =
    across.is === "groups" ? (at: number) => (sideways ? toY : toX)(at + 0.5) : toX;
  const at = (along: number, high: number): Point =>
    sideways ? { x: high, y: along } : { x: along, y: high };
  const slotWide = Math.abs(place(1) - place(0));
  const widthOf = ([, of]: Slot) =>
    Math.min((slotWide * 0.8) / of, size * (of === 1 ? 9 : 5));
  const middleOf = (group: number, slot: Slot) =>
    place(group) + (slot[0] - (slot[1] - 1) / 2) * widthOf(slot);
  const barOf = (slot: Slot) => widthOf(slot) * (slot[1] === 1 ? 0.84 : 0.88);

  // ---------- The data ----------
  const data: Mark[] = [];
  const spots: Spot[] = [];
  const clipped =
    up.is === "values" && (up.fixed.from || up.fixed.to) && up.kind === "numbers";
  const area4 = (a: Point, b: Point, color: string, cover = 1): Mark => ({
    is: "area",
    rings: [rect(a, b)],
    color,
    cover,
    clipped,
  });
  const stroke = (points: Point[], color: string, thick: number): Mark => ({
    is: "line",
    points,
    color,
    width: thick,
    clipped,
  });
  const spot = (a: Point, b: Point, part: Part, least = size * 0.8) => {
    const [cx, cy] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const [w, h] = [
      Math.max(least, Math.abs(a.x - b.x)) / 2,
      Math.max(least, Math.abs(a.y - b.y)) / 2,
    ];
    spots.push({ left: cx - w, right: cx + w, top: cy - h, bottom: cy + h, part });
  };
  const thin = size * 0.12;
  const base = value(up.is === "values" ? Math.max(rangeStart(), 0) : 0);
  function rangeStart() {
    const own = sideways ? xRange : yRange;
    return Math.min(own.from, own.to);
  }

  for (const item of plan.items) {
    switch (item.is) {
      case "bar": {
        const [mid, half] = [middleOf(item.at, item.slot), barOf(item.slot) / 2];
        const from = item.from === 0 ? base : value(item.from);
        const to = value(item.to);
        // A thread of paper between bars that lie on each other.
        const gap =
          item.from === 0
            ? 0
            : Math.sign(to - from) * Math.min(size * 0.08, Math.abs(to - from) / 2);
        const [a, b] = [at(mid - half, from + gap), at(mid + half, to)];
        data.push(area4(a, b, colorAt(item.color), item.pale ? 0.3 : 1));
        spot(a, b, item.part);
        if (!item.text) break;
        const long = wide(item.text);
        if (item.inside) {
          const [along, high] = sideways
            ? [Math.abs(b.x - a.x), half * 2]
            : [half * 2, Math.abs(b.y - a.y)];
          if (along > long + size * 0.3 && high > size * 1.25)
            text.push({
              is: "text",
              at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + size * 0.35 },
              text: item.text,
              color: lettersOn(colorAt(item.color)),
              anchor: "middle",
            });
        } else {
          const end = value(item.over ?? item.to);
          const down = item.to < 0;
          if (sideways)
            say(
              { x: end + (down ? -1 : 1) * size * 0.4, y: mid + size * 0.35 },
              item.text,
              down ? "end" : "start",
              paint.ink,
            );
          else if (long < widthOf(item.slot) * 1.15 || item.slot[1] === 1)
            say(
              { x: mid, y: down ? end + size * 1.05 : end - size * 0.4 },
              item.text,
              "middle",
              paint.ink,
            );
        }
        break;
      }
      case "box": {
        const { q1, q3, median, low, high } = item.summary;
        const [mid, half] = [middleOf(item.at, item.slot), barOf(item.slot) / 2];
        const color = colorAt(item.color);
        const [a, b] = [at(mid - half, value(q1)), at(mid + half, value(q3))];
        data.push(
          area4(a, b, color, item.pale ? 0.16 : 0.24),
          stroke([...rect(a, b), a, at(mid + half, value(q1))], color, thin),
          stroke(
            [at(mid - half, value(median)), at(mid + half, value(median))],
            color,
            thin * 1.8,
          ),
          stroke([at(mid, value(q3)), at(mid, value(high))], color, thin),
          stroke([at(mid, value(q1)), at(mid, value(low))], color, thin),
        );
        spot(at(mid - half, value(low)), at(mid + half, value(high)), item.part);
        break;
      }
      case "error": {
        const mid = item.slot ? middleOf(item.at, item.slot) : place(item.at);
        const cap = Math.min(size * 0.4, item.slot ? barOf(item.slot) * 0.3 : size);
        const color = colorAt(item.color);
        const [from, to] = [value(item.from), value(item.to)];
        data.push(stroke([at(mid, from), at(mid, to)], color, thin));
        for (const end of [from, to])
          data.push(stroke([at(mid - cap, end), at(mid + cap, end)], color, thin));
        break;
      }
      case "swarm":
      case "far": {
        const mid = middleOf(item.at, item.slot);
        const many = item.values.length;
        const radius =
          size *
          (item.is === "far" ? 0.22 : many > 800 ? 0.11 : many > 250 ? 0.15 : 0.19);
        const color = colorAt(item.color);
        const places = item.values.map(value);
        const off =
          item.is === "far"
            ? places.map(() => 0)
            : besides(places, radius, barOf(item.slot) / 2);
        places.forEach((high, n) =>
          data.push({
            is: "dot",
            at: at(mid + off[n], high),
            color,
            size: radius,
            cover: item.is === "far" ? 1 : 0.55,
          }),
        );
        break;
      }
      case "bin": {
        const gap = Math.min(size * 0.06, (toX(item.to) - toX(item.from)) * 0.1);
        const low = item.low === 0 ? base : toY(item.low) - size * 0.08;
        const a = { x: toX(item.from) + gap, y: low };
        const b = { x: toX(item.to) - gap, y: Math.min(low, toY(item.high)) };
        data.push(area4(a, b, colorAt(item.color)));
        spot(a, b, item.part);
        break;
      }
      case "dots": {
        const many = plan.used;
        const radius =
          size * (many > 2000 ? 0.13 : many > 500 ? 0.19 : many > 100 ? 0.25 : 0.3);
        for (const one of item.points) {
          const own = { x: toX(one.x), y: toY(one.y) };
          data.push({
            is: "dot",
            at: own,
            color: colorAt(item.color),
            size: radius,
            cover: many > 500 ? 0.45 : 0.62,
          });
          spot(
            own,
            own,
            {
              group: null,
              series: plan.legend[item.color]?.name ?? null,
              color: item.color,
              x: one.x,
              value: one.y,
              rows: [one.row],
              summary: null,
            },
            size * 1.2,
          );
        }
        break;
      }
      case "line": {
        const points = item.points.map((one) => at(place(one.x), value(one.y)));
        if (points.length > 1)
          data.push(stroke(points, colorAt(item.color), size * 0.17));
        item.points.forEach(({ part }, n) => {
          const own = points[n];
          if (item.dots)
            data.push({
              is: "dot",
              at: own,
              color: colorAt(item.color),
              size: size * 0.32,
            });
          if (part) spot(own, own, part, size * 1.4);
        });
        break;
      }
      case "band":
        data.push({
          is: "area",
          rings: [
            [...item.upper, ...item.lower.toReversed()].map((one) =>
              at(place(one.x), value(one.y)),
            ),
          ],
          color: colorAt(item.color),
          cover: 0.15,
          clipped: true,
        });
        break;
    }
  }

  // ---------- The sides ----------
  const marks: Mark[] = [];
  const grid = sideways ? xRange : yRange;
  for (const { at: tick } of grid.ticks)
    marks.push({
      is: "line",
      points: sideways
        ? [
            { x: toX(tick), y: top },
            { x: toX(tick), y: bottom },
          ]
        : [
            { x: left, y: toY(tick) },
            { x: right, y: toY(tick) },
          ],
      color: paint.grid,
      width: size * 0.075,
    });
  const ground: Mark = {
    is: "line",
    points: sideways
      ? [
          { x: base, y: top },
          { x: base, y: bottom },
        ]
      : [
          { x: left, y: base },
          { x: right, y: base },
        ],
    color: paint.quiet,
    width: size * 0.09,
  };
  const ticks: Drawn["ticks"] = { x: [], y: [] };
  for (const { at: tick, label } of yRange.ticks) {
    ticks.y.push({ at: tick, lines: [label] });
    say({ x: left - size * 0.6, y: toY(tick) + size * 0.35 }, label, "end");
  }
  rows.forEach((lines, n) => {
    ticks.y.push({ at: n + 0.5, lines });
    const first = toY(n + 0.5) - ((lines.length - 1) * line) / 2 + size * 0.35;
    lines.forEach((own, row) =>
      say(
        { x: left - size * 0.6, y: first + row * line },
        own,
        "end",
        plan.design.counts && row === lines.length - 1 ? paint.quiet : paint.ink,
      ),
    );
  });
  for (const { at: tick, label } of xRange.ticks) {
    ticks.x.push({ at: tick, lines: [label] });
    say({ x: toX(tick), y: bottom + size * 1.45 }, label, "middle");
  }
  names.forEach((lines, n) => {
    if (lines.length) ticks.x.push({ at: n + 0.5, lines });
    lines.forEach((own, row) =>
      say(
        { x: toX(n + 0.5), y: bottom + size * 1.45 + row * line },
        own,
        "middle",
        plan.design.counts && row === lines.length - 1 ? paint.quiet : paint.ink,
      ),
    );
  });
  if (acrossLabel) {
    const own = wrapped(acrossLabel, right - left, wide, 1).lines[0] ?? "";
    say({ x: (left + right) / 2, y: height - size * 0.5 }, own, "middle");
  }
  // In the corner that the line leaves free.
  const falls = (plan.trends[0]?.trend.slope ?? 0) < 0;
  plan.notes.forEach(({ text: own, color }, n) =>
    text.push({
      is: "text",
      at: {
        x: falls ? right - size * 0.4 : left + size * 0.6,
        y: top + size * 1.2 + n * line,
      },
      text: own,
      color: colorAt(color),
      anchor: falls ? "end" : "start",
      bold: true,
      clear: true,
    }),
  );
  marks.push(...data, ground, ...text);
  return {
    width,
    height,
    size,
    face,
    area,
    marks,
    data,
    scale: { x: [xRange.from, xRange.to], y: [yRange.from, yRange.to] },
    ticks,
    colors,
    spots,
    cut,
  };
}

/** Puts dots beside each other that would lie on each other, as close to the middle as they fit. */
function besides(places: number[], radius: number, room: number): number[] {
  const off = places.map(() => 0);
  const order = places.map((_, n) => n).sort((a, b) => places[a] - places[b]);
  const reach = radius * 1.75;
  const near: Array<{ at: number; off: number }> = [];
  let first = 0;
  let crowded = 0;
  for (const n of order) {
    const at = places[n];
    while (first < near.length && at - near[first].at >= reach) first++;
    let found: number | null = null;
    for (let step = 0; step < 160; step++) {
      const by = Math.ceil(step / 2) * radius * 0.9 * (step % 2 ? 1 : -1);
      if (Math.abs(by) > room - radius) break;
      let free = true;
      for (let m = first; m < near.length && free; m++)
        free = (near[m].off - by) ** 2 + (near[m].at - at) ** 2 >= reach ** 2;
      if (free) {
        found = by;
        break;
      }
    }
    // No place left: spread over the width, the same way each time.
    if (found === null)
      found = (((crowded++ * 0.618034) % 1) - 0.5) * 2 * (room - radius);
    off[n] = found;
    near.push({ at, off: found });
  }
  return off;
}
