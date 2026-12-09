import { describe, expect, it } from "vitest";
import { linesText, systemWords, type SystemRead } from "./ocr";

const read: SystemRead = {
  reader: "apple-vision",
  lines: [
    [
      { text: "Reading", x: 0.1, y: 0.1, width: 0.3, height: 0.05 },
      { text: "log", x: 0.45, y: 0.1, width: 0.15, height: 0.05 },
    ],
    [{ text: "paper", x: 0.1, y: 0.3, width: 0.2, height: 0.05 }],
  ],
};

describe("the system's reader", () => {
  it("places its words on the page, on their baselines", () => {
    // A page of 600 by 800 points drawn at twice its size: the PDF's y runs up.
    const viewport = {
      convertToPdfPoint: (x: number, y: number) => [x / 2, 800 - y / 2],
    };
    const words = systemWords(read, {
      canvas: { width: 1200, height: 1600 },
      viewport: viewport as never,
      scale: 2,
    });
    expect(words).toHaveLength(3);
    expect(words[0]).toMatchObject({ text: "Reading", line: 1, angle: 0 });
    expect(words[0]!.x).toBeCloseTo(60);
    expect(words[0]!.y).toBeCloseTo(800 - 0.15 * 800);
    expect(words[0]!.width).toBeCloseTo(180);
    expect(words[0]!.size).toBeCloseTo(40);
    expect(words[2]).toMatchObject({ text: "paper", line: 2 });
  });

  it("gives its text a line each", () => {
    expect(linesText(read)).toBe("Reading log\npaper");
  });
});
