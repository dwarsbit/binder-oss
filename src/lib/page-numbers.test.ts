import { describe, expect, it } from "vitest";
import type { PageText } from "@scholarkit/passages/margins";
import { inkBeside } from "./margin-ink";
import {
  placesIn,
  placesOn,
  readNumbersCache,
  withFile,
  wordsAround,
} from "./page-numbers";

describe("where a quote is", () => {
  const page: PageText = {
    page: 4,
    width: 400,
    height: 600,
    pieces: [
      { text: "human beings living in an", x: 60, y: 60, width: 280, height: 10 },
      { text: "514b", x: 360, y: 60, width: 20, height: 8 },
      {
        text: "underground den, which has a “mouth”",
        x: 60,
        y: 90,
        width: 280,
        height: 10,
      },
      { text: "open towards the light", x: 60, y: 120, width: 200, height: 10 },
    ],
  };

  it("goes from its first line to its last", () => {
    expect(placesOn(page, 'which has a "mouth" open towards')).toEqual([
      { page: 4, at: 0.15 },
      { page: 4, at: 0.2 },
    ]);
    expect(placesOn(page, "Another text")).toBeNull();
  });

  it("goes to the end of the page for a quote that goes on over it", () => {
    const quote =
      "underground den, which has a mouth open towards the light and reaching all along the den";
    expect(placesOn({ ...page, pieces: page.pieces.slice(2) }, quote)).toBeNull();
    const plain = quote.replace("a mouth", "a “mouth”");
    expect(placesOn({ ...page, pieces: page.pieces.slice(2) }, plain)).toEqual([
      { page: 4, at: 0.15 },
      { page: 4, at: 0.2 },
    ]);
  });

  it("is a share of running text", () => {
    expect(placesIn("[514a] Behold!  Human beings", 1, "human beings")).toEqual([
      { page: 1, at: 15 / 27 },
      { page: 1, at: 26 / 27 },
    ]);
  });

  it("shows the words around a number in brackets", () => {
    const text = "They are strange prisoners. [515b] And of the objects";
    expect(wordsAround(text, { page: 1, at: 28 / text.length })).toEqual({
      before: " are strange prisoners. ",
      number: "[515b]",
      after: " And of the objects",
    });
  });
});

describe("the cache of scans", () => {
  it("keeps a file with its size, and drops files that are gone", () => {
    const found = [{ page: 1, at: 0.1, text: "514a" }];
    const one = withFile(
      readNumbersCache(null),
      "a.pdf",
      10,
      found,
      new Set(["a.pdf"]),
    );
    const two = withFile(one, "b.pdf", 20, [], new Set(["b.pdf"]));
    const read = readNumbersCache(
      new TextEncoder().encode(JSON.stringify(two)).buffer as ArrayBuffer,
    );
    expect(read.files).toEqual({ "b.pdf": { size: 20, found: [] } });
    expect(
      readNumbersCache(new TextEncoder().encode("{").buffer as ArrayBuffer).files,
    ).toEqual({});
  });
});

describe("the ink beside a scan's text", () => {
  /** A page at 200 dots per inch, with these boxes black on gray paper. */
  function scan(
    boxes: Array<[x: number, y: number, w: number, h: number]>,
    width = 1200,
  ) {
    const height = 1800;
    const data = new Uint8ClampedArray(width * height * 4).fill(225);
    for (const [x, y, w, h] of boxes)
      for (let row = y; row < y + h; row++)
        data.fill(20, (row * width + x) * 4, (row * width + x + w) * 4);
    return { data, width, height };
  }
  /** Lines of words from `x`, 800 wide. */
  const lines = (x: number) =>
    Array.from({ length: 30 }, (_, line) =>
      Array.from(
        { length: 16 },
        (_, word) =>
          [x + word * 50, 200 + line * 45, 40, 18] as [number, number, number, number],
      ),
    ).flat();

  it("finds what stands at either side", () => {
    const ink = inkBeside(
      scan([...lines(200), [100, 245, 50, 18], [1030, 650, 14, 18]]),
    );
    expect(ink).toHaveLength(2);
    expect(ink[0].left).toBeGreaterThan(95);
    expect(ink[0].right).toBeLessThan(155);
    expect(ink[1]).toMatchObject({ column: 0 });
    expect(ink[1].left).toBeGreaterThan(1020);
  });

  it("leaves the scan's dark edge out", () => {
    const ink = inkBeside(scan([...lines(200), [0, 0, 30, 1800], [100, 245, 50, 18]]));
    expect(ink.filter((i) => i.left > 60)).toHaveLength(1);
  });

  it("knows two pages at once", () => {
    const ink = inkBeside(
      scan([...lines(200), ...lines(1500), [2400, 245, 50, 18]], 2600),
    );
    expect(ink).toHaveLength(1);
    expect(ink[0].column).toBe(1);
  });
});
