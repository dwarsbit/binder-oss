import { describe, expect, it } from "vitest";
import {
  extractPathOf,
  fileOfExtract,
  isExtractPath,
  isPicturePath,
  readExtract,
  writeExtract,
  type Extract,
} from "./extract.js";

const extract: Extract = {
  of: "Whiteboard after seminar 3.jpg",
  sha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  readBy: "tesseract nld+eng",
  date: "2026-12-09",
  text: "Reading log: week 1–8\npaper vs laptop",
};

describe("extracts", () => {
  it("are named after the whole name of their picture", () => {
    const path = extractPathOf("items/Whiteboard.jpg");
    expect(path).toBe("items/Whiteboard.jpg.scholarkit-text.md");
    expect(isExtractPath(path)).toBe(true);
    expect(isExtractPath("items/Whiteboard.md")).toBe(false);
    expect(fileOfExtract(path)).toBe("items/Whiteboard.jpg");
  });

  it("read back what they wrote", () => {
    const source = writeExtract(extract);
    expect(source).toBe(
      [
        "---",
        "kind: scholarkit-text",
        'of: "Whiteboard after seminar 3.jpg"',
        `sha256: ${extract.sha256}`,
        "read-by: tesseract nld+eng",
        "date: 2026-12-09",
        "---",
        "",
        "Reading log: week 1–8",
        "paper vs laptop",
        "",
      ].join("\n"),
    );
    expect(readExtract(source)).toEqual(extract);
  });

  it("keep a picture without text", () => {
    const empty = { ...extract, text: "" };
    expect(readExtract(writeExtract(empty))).toEqual(empty);
  });

  it("aren't other pages", () => {
    expect(readExtract("---\nkind: article\n---\n\nNotes")).toBeNull();
    expect(readExtract("Just notes")).toBeNull();
  });

  it("know pictures by their extension", () => {
    expect(isPicturePath("items/Photo.JPG")).toBe(true);
    expect(isPicturePath("items/scan.heic")).toBe(true);
    expect(isPicturePath("items/paper.pdf")).toBe(false);
    expect(isPicturePath("items/.png")).toBe(false);
  });
});
