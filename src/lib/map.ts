import earthUrl from "./earth.json?url";
import type { Location } from "./people";

/**
 * The map places are drawn on: Natural Earth's land, lakes and rivers
 * (public domain), bundled with Binder by scripts/natural-earth.mjs, so
 * showing a map asks no one. Drawn in the Web Mercator projection, in
 * degrees of longitude.
 */

interface EarthFile {
  scale: number;
  land: number[][];
  lakes: number[][];
  rivers: number[][];
}

/** A line of the map: its points projected, and the box around them. */
export interface MapLine {
  points: Float64Array;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Earth {
  land: MapLine[];
  lakes: MapLine[];
  rivers: MapLine[];
}

const RADIANS = Math.PI / 180;
/** Web Mercator stops here, as web maps do. */
const MAX_LAT = 85;

/** A point projected: x is the longitude, y grows northwards, both in degrees at the equator. */
export function project({ lat, lon }: Location): [x: number, y: number] {
  const phi = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RADIANS;
  return [lon, Math.log(Math.tan(Math.PI / 4 + phi / 2)) / RADIANS];
}

function decode(encoded: number[], scale: number): MapLine {
  const points = new Float64Array(encoded.length);
  let lon = 0;
  let lat = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < encoded.length; i += 2) {
    lon += encoded[i]!;
    lat += encoded[i + 1]!;
    const [x, y] = project({ lat: lat / scale, lon: lon / scale });
    points[i] = x;
    points[i + 1] = y;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { points, x0, y0, x1, y1 };
}

let loading: Promise<Earth> | null = null;

/** The map, loaded the first time it is shown. */
export function loadEarth(): Promise<Earth> {
  loading ??= fetch(earthUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`The map didn't load (${response.status}).`);
      return response.json() as Promise<EarthFile>;
    })
    .then((file) => {
      const lines = (list: number[][]) => list.map((line) => decode(line, file.scale));
      return {
        land: lines(file.land),
        lakes: lines(file.lakes),
        rivers: lines(file.rivers),
      };
    });
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

/** What the map shows: its centre, projected, and how many degrees across. */
export interface MapView {
  x: number;
  y: number;
  span: number;
}

/** Narrowest and widest a map gets, in degrees across. */
export const MIN_SPAN = 0.08;
export const MAX_SPAN = 360;

export const clampSpan = (span: number) => Math.max(MIN_SPAN, Math.min(MAX_SPAN, span));

/** A view of every location, with room around them; Europe when there are none. */
export function fitView(locations: Location[], aspect: number): MapView {
  if (!locations.length) return { x: 10, y: 55, span: 40 };
  const points = locations.map(project);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const least = locations.length === 1 ? 3 : 0.4;
  const span = clampSpan(Math.max(x1 - x0, (y1 - y0) * aspect, least) * 1.35);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, span };
}

/** An SVG path of the lines that cross the view, in pixels of a map this wide and high. */
export function pathOf(
  lines: MapLine[],
  view: MapView,
  width: number,
  height: number,
  closed: boolean,
): string {
  const k = width / view.span;
  const halfX = view.span / 2;
  const halfY = height / k / 2;
  const left = view.x - halfX;
  const top = view.y + halfY;
  const parts: string[] = [];
  // Points closer than half a pixel are drawn as one.
  const step = 0.5 / k;
  for (const line of lines) {
    if (
      line.x1 < left ||
      line.x0 > view.x + halfX ||
      line.y1 < view.y - halfY ||
      line.y0 > top
    )
      continue;
    if (closed && line.x1 - line.x0 < step * 2 && line.y1 - line.y0 < step * 2)
      continue;
    const p = line.points;
    let d = "";
    let lastX = NaN;
    let lastY = NaN;
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i]!;
      const y = p[i + 1]!;
      if (
        i > 0 &&
        i < p.length - 2 &&
        Math.abs(x - lastX) < step &&
        Math.abs(y - lastY) < step
      )
        continue;
      d += `${i ? "L" : "M"}${((x - left) * k).toFixed(1)},${((top - y) * k).toFixed(1)}`;
      lastX = x;
      lastY = y;
    }
    parts.push(closed ? `${d}Z` : d);
  }
  return parts.join("");
}

/** Where a location is on a map this wide and high. */
export function pixelOf(
  location: Location,
  view: MapView,
  width: number,
  height: number,
): [x: number, y: number] {
  const k = width / view.span;
  const [x, y] = project(location);
  return [(x - view.x) * k + width / 2, (view.y - y) * k + height / 2];
}

/** "52.16° N, 4.50° E". */
export const coordinatesText = ({ lat, lon }: Location) =>
  `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(2)}° ${
    lon < 0 ? "W" : "E"
  }`;
