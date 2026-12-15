// Writes src/lib/earth.json, the map Binder draws places on, from Natural Earth's 1:10m land,
// lakes and rivers (public domain, https://www.naturalearthdata.com). Run it again only to change
// the map:
//
//   node scripts/natural-earth.mjs <ne_10m_land.geojson> <ne_10m_lakes.geojson> \
//     <ne_10m_rivers_lake_centerlines.geojson>
//
// The GeoJSON files are in https://github.com/nvkelso/natural-earth-vector (geojson/). Lines are
// simplified to about 800 m and written as whole thousandths of a degree, each point as its
// difference from the one before.

/* global process */

import { readFileSync, writeFileSync } from "node:fs";

const TOLERANCE = 0.008;
const SCALE = 1000;
const [landFile, lakesFile, riversFile] = process.argv.slice(2);
if (!riversFile) {
  console.error("Give the land, lakes and rivers GeoJSON files.");
  process.exit(1);
}

/** Douglas–Peucker, keeping the ends. */
function simplify(points) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy) || 1e-12;
    let far = -1;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      const distance =
        dx === 0 && dy === 0
          ? Math.hypot(px - ax, py - ay)
          : Math.abs(dy * px - dx * py + bx * ay - by * ax) / length;
      if (distance > far) {
        far = distance;
        index = i;
      }
    }
    if (far > TOLERANCE) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** A line as whole thousandths of a degree, each after the first as a difference. */
function encode(points, closed) {
  if (closed) {
    // Islands smaller than about 3 km across don't show.
    const lons = points.map((p) => p[0]);
    const lats = points.map((p) => p[1]);
    const size = Math.max(
      Math.max(...lons) - Math.min(...lons),
      Math.max(...lats) - Math.min(...lats),
    );
    if (size < 0.03) return null;
  }
  const out = [];
  let x = 0;
  let y = 0;
  for (const [lon, lat] of simplify(points)) {
    const nx = Math.round(lon * SCALE);
    const ny = Math.round(lat * SCALE);
    if (out.length && nx === x && ny === y) continue;
    out.push(nx - x, ny - y);
    x = nx;
    y = ny;
  }
  return out.length >= (closed ? 8 : 4) ? out : null;
}

function lines(file, { closed, keep = () => true }) {
  const out = [];
  for (const feature of JSON.parse(readFileSync(file, "utf8")).features) {
    if (!feature.geometry || !keep(feature.properties ?? {})) continue;
    const { type, coordinates } = feature.geometry;
    const parts =
      type === "Polygon"
        ? coordinates
        : type === "MultiPolygon"
          ? coordinates.flat()
          : type === "LineString"
            ? [coordinates]
            : type === "MultiLineString"
              ? coordinates
              : [];
    for (const part of parts) {
      const encoded = encode(part, closed);
      if (encoded) out.push(encoded);
    }
  }
  return out;
}

const earth = {
  source: "Natural Earth 1:10m, public domain",
  scale: SCALE,
  land: lines(landFile, { closed: true }),
  lakes: lines(lakesFile, { closed: true, keep: (p) => (p.scalerank ?? 0) <= 6 }),
  rivers: lines(riversFile, { closed: false, keep: (p) => (p.scalerank ?? 0) <= 7 }),
};
const out = new URL("../src/lib/earth.json", import.meta.url);
writeFileSync(out, JSON.stringify(earth));
const points = (list) => list.reduce((sum, line) => sum + line.length / 2, 0);
console.log(
  `land ${earth.land.length} (${points(earth.land)} points), lakes ${earth.lakes.length}, rivers ${earth.rivers.length}; ${(JSON.stringify(earth).length / 1024) | 0} KB`,
);
