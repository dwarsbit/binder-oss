import type { DebateLink, Work } from "./debate";

/**
 * The debate as lanes: a row an author, a column a year with works in it,
 * and a line from each work to the ones it answers. Everything here is in
 * pixels from the top left of the map.
 */

export interface Lane {
  name: string;
  top: number;
  height: number;
  /** The works in the lane. */
  works: number;
}

export interface Column {
  /** Null for works without a date, in the last column. */
  year: number | null;
  /** Its middle. */
  x: number;
  /** Where the years skipped before it are marked; null when none are. */
  gap: number | null;
}

export interface PlacedWork {
  work: Work;
  left: number;
  top: number;
}

export interface PlacedLink {
  link: DebateLink;
  path: string;
  /** The middle of its label. */
  x: number;
  y: number;
}

export interface LaneMap {
  width: number;
  height: number;
  boxWidth: number;
  lanes: Lane[];
  columns: Column[];
  works: PlacedWork[];
  links: PlacedLink[];
}

export const BOX_HEIGHT = 40;
const LEFT = 92;
const TOP = 28;
const RIGHT = 8;
const BOX_GAP = 8;
const LANE = 76;
const BOX = { least: 88, most: 140 };
/** Room between two columns, for the lines. */
const BETWEEN = 40;
const FOLD = 18;
/** Points along a line its label can be at, the best first. */
const STOPS = [0.36, 0.5, 0.26, 0.62, 0.72, 0.18, 0.8];

type Point = [number, number];

const onCurve = (p: number, [a, b, c, d]: [Point, Point, Point, Point]): Point =>
  [0, 1].map(
    (i) =>
      (1 - p) ** 3 * a[i] +
      3 * (1 - p) ** 2 * p * b[i] +
      3 * (1 - p) * p * p * c[i] +
      p ** 3 * d[i],
  ) as Point;

const round = (n: number) => Math.round(n * 10) / 10;

/** Places the works that take part and their lines, at least `room` wide. */
export function laneMap(links: DebateLink[], works: Work[], room: number): LaneMap {
  const names: string[] = [];
  for (const work of works)
    if (!names.includes(work.authors[0])) names.push(work.authors[0]);
  const years = [...new Set(works.map((work) => work.year))].sort(
    (a, b) => (a ?? Infinity) - (b ?? Infinity),
  );
  const skips = years.map(
    (year, i) => i > 0 && year !== null && year - (years[i - 1] ?? year) > 1,
  );
  const folds = skips.filter(Boolean).length * FOLD;
  const step = Math.max(
    BOX.least + BETWEEN,
    (room - LEFT - RIGHT - folds) / Math.max(1, years.length),
  );
  const boxWidth = Math.min(BOX.most, step - BETWEEN);
  let x = LEFT;
  const columns = years.map((year, i): Column => {
    const gap = skips[i] ? x + FOLD / 2 : null;
    if (skips[i]) x += FOLD;
    x += step;
    return { year, x: x - step / 2, gap };
  });

  const cells = new Map<string, Work[]>();
  const cellOf = (work: Work) => `${work.authors[0]}\n${work.year}`;
  for (const work of works)
    cells.set(cellOf(work), [...(cells.get(cellOf(work)) ?? []), work]);
  let top = TOP;
  const lanes = names.map((name): Lane => {
    const most = Math.max(
      ...years.map((year) => cells.get(`${name}\n${year}`)?.length ?? 0),
    );
    const height = Math.max(LANE, most * (BOX_HEIGHT + BOX_GAP) - BOX_GAP + 28);
    const lane = {
      name,
      top,
      height,
      works: works.filter((work) => work.authors[0] === name).length,
    };
    top += height;
    return lane;
  });
  const placed = new Map<string, PlacedWork & { x: number; y: number }>();
  for (const work of works) {
    const lane = lanes.find((entry) => entry.name === work.authors[0])!;
    const column = columns.find((entry) => entry.year === work.year)!;
    const cell = cells.get(cellOf(work))!;
    const all = cell.length * (BOX_HEIGHT + BOX_GAP) - BOX_GAP;
    const y =
      lane.top +
      (lane.height - all) / 2 +
      cell.indexOf(work) * (BOX_HEIGHT + BOX_GAP) +
      BOX_HEIGHT / 2;
    placed.set(work.path, {
      work,
      left: column.x - boxWidth / 2,
      top: y - BOX_HEIGHT / 2,
      x: column.x,
      y,
    });
  }

  // Lines at one side of a work spread out, in the order of what they lead to.
  const known = links.filter(
    (link) => placed.has(link.from.path) && placed.has(link.to.path),
  );
  const at = (path: string) => placed.get(path)!;
  const spread = (end: "from" | "to", most: number, room: number) => {
    const other = end === "from" ? "to" : "from";
    const offsets = new Map<string, number>();
    const byWork = new Map<string, DebateLink[]>();
    for (const link of known)
      byWork.set(link[end].path, [...(byWork.get(link[end].path) ?? []), link]);
    for (const list of byWork.values()) {
      list.sort(
        (a, b) =>
          at(a[other].path).y - at(b[other].path).y ||
          at(a[other].path).x - at(b[other].path).x,
      );
      list.forEach((link, i) =>
        offsets.set(
          link.key,
          (i - (list.length - 1) / 2) * Math.min(most, room / list.length),
        ),
      );
    }
    return offsets;
  };
  const out = spread("from", 9, 30);
  const into = spread("to", 8, 34);
  const half = boxWidth / 2;
  const labels: Point[] = [];
  const isFree = ([px, py]: Point) =>
    !labels.some(([lx, ly]) => Math.abs(lx - px) < 25 && Math.abs(ly - py) < 18) &&
    ![...placed.values()].some(
      (box) =>
        Math.abs(box.x - px) < half + 10 && Math.abs(box.y - py) < BOX_HEIGHT / 2 + 8,
    );
  const drawn = known.map((link): PlacedLink => {
    const from = at(link.from.path);
    const to = at(link.to.path);
    const y1 = from.y + out.get(link.key)!;
    const y2 = to.y + into.get(link.key)!;
    let curve: [Point, Point, Point, Point];
    if (from.x === to.x) {
      // In one year the line goes round, at the left.
      const side = from.x - half;
      const bow = side - Math.min(BETWEEN - 8, 34);
      curve = [
        [side, y1],
        [bow, y1],
        [bow, y2],
        [side - 2, y2],
      ];
    } else {
      const way = from.x > to.x ? -1 : 1;
      const x1 = from.x + way * half;
      const x2 = to.x - way * (half + 2);
      const bend = Math.max(24, Math.abs(x1 - x2) / 2);
      curve = [
        [x1, y1],
        [x1 + way * bend, y1],
        [x2 - way * bend, y2],
        [x2, y2],
      ];
    }
    const spots = STOPS.map((p) => onCurve(p, curve));
    const spot = spots.find(isFree) ?? spots[0];
    labels.push(spot);
    const [a, b, c, d] = curve.map((point) => point.map(round).join(" "));
    return {
      link,
      path: `M${a} C${b} ${c} ${d}`,
      x: round(spot[0]),
      y: round(spot[1]),
    };
  });

  return {
    width: Math.max(room, x + RIGHT),
    height: top,
    boxWidth,
    lanes,
    columns,
    works: [...placed.values()].map(({ work, left, top: y }) => ({
      work,
      left,
      top: y,
    })),
    links: drawn,
  };
}
