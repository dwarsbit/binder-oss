import { readExtract, writeExtract } from "@scholarkit/search/extract";
import { describe, expect, it, vi } from "vitest";
import { Recognizer, recognizeTodo, type RecognitionState } from "./recognize";

vi.mock("./ocr", async (actual) => ({
  ...(await actual<typeof import("./ocr")>()),
  startWorker: async () => ({ worker: { terminate: async () => {} } }),
  recognizePicture: async () => "Read on this device",
}));

const HASH = "a".repeat(64);
const OTHER = "b".repeat(64);

class Refused extends Error {
  constructor(readonly status: number) {
    super(`refused ${status}`);
  }
}

/** Runs the recognizer over pictures until it has nothing left. */
async function recognize(paths: string[], server: (path: string) => Promise<void>) {
  const saved: Record<string, string> = {};
  const asked: string[] = [];
  const recognizer = new Recognizer({
    readBytes: async () => new Uint8Array([1, 2, 3]).buffer,
    saveScan: async () => {},
    savePicture: async (path, source) => {
      saved[path] = source;
    },
    languages: () => "eng",
    server: async (path) => {
      asked.push(path);
      await server(path);
    },
  });
  const done = new Promise<RecognitionState>((resolve) =>
    recognizer.subscribe(
      (state) => !state.waiting.length && !state.current && resolve(state),
    ),
  );
  recognizer.update(paths.map((path) => ({ kind: "picture", path, hash: HASH })));
  const state = await done;
  recognizer.close();
  return { saved, asked, state };
}

describe("reading on our server", () => {
  it("sends each file to the server, which writes its text", async () => {
    const { saved, asked, state } = await recognize(
      ["items/A.jpg", "items/B.jpg"],
      async () => {},
    );
    expect(asked).toEqual(["items/A.jpg", "items/B.jpg"]);
    expect(saved).toEqual({});
    expect(state.sent).toBe(2);
    expect(state.read).toBe(0);
  });

  it("reads on this device from the first refusal for the plan on", async () => {
    const { saved, asked, state } = await recognize(
      ["items/A.jpg", "items/B.jpg"],
      async () => {
        throw new Refused(402);
      },
    );
    expect(asked).toEqual(["items/A.jpg"]);
    expect(Object.keys(saved)).toEqual([
      "items/A.jpg.scholarkit-text.md",
      "items/B.jpg.scholarkit-text.md",
    ]);
    expect(readExtract(saved["items/A.jpg.scholarkit-text.md"]!)?.text).toBe(
      "Read on this device",
    );
    expect(state.read).toBe(2);
  });

  it("reads a file the server can't on this device, and asks again for the next", async () => {
    const { asked, state } = await recognize(
      ["items/A.jpg", "items/B.jpg"],
      async (path) => {
        if (path === "items/A.jpg") throw new Refused(413);
      },
    );
    expect(asked).toEqual(["items/A.jpg", "items/B.jpg"]);
    expect(state.read).toBe(1);
    expect(state.sent).toBe(1);
  });

  it("leaves a scan the server read for the reader to add its text to", () => {
    const scanText = (sha256: string) =>
      writeExtract({
        of: "Scan.pdf",
        sha256,
        readBy: "mistral-ocr",
        date: "2026-12-09",
        text: "",
        pages: ["The student as reader", ""],
      });
    const todo = recognizeTodo(
      ["items/Read.pdf", "items/Changed.pdf"],
      {
        "items/Read.pdf": { hash: HASH, pages: ["", ""] },
        "items/Changed.pdf": { hash: HASH, pages: ["", ""] },
      },
      {
        "items/Read.pdf.scholarkit-text.md": scanText(HASH),
        "items/Changed.pdf.scholarkit-text.md": scanText(OTHER),
      },
      { "items/Read.pdf": HASH, "items/Changed.pdf": HASH },
      new Set(),
    );
    expect(todo.map((file) => file.path)).toEqual(["items/Changed.pdf"]);
  });
});
