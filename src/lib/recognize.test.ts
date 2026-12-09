import { writeExtract } from "@scholarkit/search/extract";
import { describe, expect, it } from "vitest";
import { looksScanned, recognizeTodo } from "./recognize";

const words = "Students who read on paper recalled more of the argument.";
const extract = (sha256: string) =>
  writeExtract({
    of: "Board.jpg",
    sha256,
    readBy: "tesseract eng",
    date: "2026-12-09",
    text: "",
  });

describe("recognizing in the background", () => {
  it("takes a PDF for a scan when half its pages or more have no text", () => {
    expect(looksScanned(["", "", words])).toBe(true);
    expect(looksScanned([words, "", words])).toBe(false);
    expect(looksScanned([])).toBe(false);
  });

  it("lists the scans and the pictures without text for their bytes", () => {
    const files = [
      "items/Scan.pdf",
      "items/Paper.pdf",
      "items/Board.jpg",
      "items/Read.png",
      "items/Changed.png",
      "items/Phone.heic",
    ];
    const text = {
      "items/Scan.pdf": { hash: "s", pages: ["", ""] },
      "items/Paper.pdf": { hash: "p", pages: [words] },
    };
    const pages = {
      "items/Read.png.scholarkit-text.md": extract("r"),
      "items/Changed.png.scholarkit-text.md": extract("old"),
    };
    const hashes = {
      "items/Scan.pdf": "s",
      "items/Paper.pdf": "p",
      "items/Board.jpg": "b",
      "items/Read.png": "r",
      "items/Changed.png": "new",
      "items/Phone.heic": "h",
    };
    expect(recognizeTodo(files, text, pages, hashes, new Set())).toEqual([
      { kind: "picture", path: "items/Board.jpg", hash: "b" },
      { kind: "picture", path: "items/Changed.png", hash: "new" },
      { kind: "scan", path: "items/Scan.pdf", hash: "s" },
    ]);
    // Tried once, a file waits until its bytes change.
    expect(
      recognizeTodo(
        files,
        text,
        pages,
        hashes,
        new Set(["items/Board.jpg b", "items/Scan.pdf s"]),
      ),
    ).toEqual([{ kind: "picture", path: "items/Changed.png", hash: "new" }]);
  });

  it("takes a picture with a text file for read when there are no checksums", () => {
    expect(
      recognizeTodo(
        ["items/Read.png", "items/Board.jpg"],
        null,
        { "items/Read.png.scholarkit-text.md": extract("r") },
        null,
        new Set(),
      ),
    ).toEqual([{ kind: "picture", path: "items/Board.jpg", hash: "" }]);
  });
});
