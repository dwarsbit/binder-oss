import { describe, expect, it } from "vitest";
import {
  coordinatesText,
  fitView,
  pathOf,
  pixelOf,
  project,
  type MapLine,
} from "./map";
import { locationText, readLocation, readEntityFile, writeEntityFile } from "./people";

describe("places on the map", () => {
  it("reads and writes locations as maps write them", () => {
    expect(readLocation("52.16011, 4.49701")).toEqual({ lat: 52.16011, lon: 4.49701 });
    expect(readLocation(" -33.9 18.42 ")).toEqual({ lat: -33.9, lon: 18.42 });
    expect(readLocation("52.1; -4.5")).toEqual({ lat: 52.1, lon: -4.5 });
    expect(readLocation("95, 4")).toBeNull();
    expect(readLocation("Leiden")).toBeNull();
    expect(locationText({ lat: 52.160114, lon: 4.4970097 })).toBe("52.16011, 4.49701");
    expect(coordinatesText({ lat: 52.16, lon: -4.5 })).toBe("52.16° N, 4.50° W");
  });

  it("keeps a place's location and where it was found", () => {
    const file = writeEntityFile("place", undefined, {
      about: "City in Holland",
      location: { lat: 52.16011, lon: 4.49701 },
      ref: "Q43631",
    });
    expect(file).toContain("location: 52.16011, 4.49701");
    expect(file).toContain("wikidata: Q43631");
    const read = readEntityFile("place", "places/Leiden.md", file);
    expect(read.location).toEqual({ lat: 52.16011, lon: 4.49701 });
    expect(read.ref).toBe("Q43631");
    const whg = writeEntityFile("place", file, { ref: "whg:6370000" });
    expect(whg).toMatch(/whg: "?6370000"?/);
    expect(readEntityFile("place", "places/Leiden.md", whg).ref).toBe("whg:6370000");
    expect(whg).not.toContain("wikidata:");
    expect(readEntityFile("place", "places/Leiden.md", whg).location).toEqual({
      lat: 52.16011,
      lon: 4.49701,
    });
    const off = writeEntityFile("place", whg, { location: null, ref: "" });
    expect(off).not.toContain("location:");
    expect(off).not.toContain("whg:");
    expect(off).toContain("about: City in Holland");
    // People have no location.
    expect(
      writeEntityFile("person", undefined, { location: { lat: 1, lon: 2 } }),
    ).not.toContain("location");
  });

  it("projects, fits and draws", () => {
    expect(project({ lat: 0, lon: 10 })[0]).toBe(10);
    expect(project({ lat: 0, lon: 10 })[1]).toBeCloseTo(0, 9);
    expect(project({ lat: 60, lon: 0 })[1]).toBeCloseTo(75.46, 2);
    const view = fitView(
      [
        { lat: 52.16, lon: 4.49 },
        { lat: 51.22, lon: 4.4 },
      ],
      1,
    );
    const [x, y] = pixelOf({ lat: 52.16, lon: 4.49 }, view, 600, 600);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(600);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(300);
    const square = (x0: number, y0: number, size: number): MapLine => ({
      points: Float64Array.from([
        x0,
        y0,
        x0 + size,
        y0,
        x0 + size,
        y0 + size,
        x0,
        y0 + size,
      ]),
      x0,
      y0,
      x1: x0 + size,
      y1: y0 + size,
    });
    const d = pathOf([square(4, 60, 1), square(100, 0, 1)], view, 600, 600, true);
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.endsWith("Z")).toBe(true);
  });
});
