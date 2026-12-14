import { afterEach, describe, expect, it, vi } from "vitest";
import { isPdfBytes, pdfForClip } from "./pdf";

const PDF = new TextEncoder().encode("%PDF-1.7\n%%EOF\n");

afterEach(() => vi.unstubAllGlobals());

describe("a paper's PDF", () => {
  it("knows a PDF by its first bytes", () => {
    expect(isPdfBytes(PDF)).toBe(true);
    expect(isPdfBytes(new TextEncoder().encode("<html>"))).toBe(false);
  });

  it("uploads a PDF it can fetch, and names it by its hash", async () => {
    vi.stubGlobal("fetch", async () => new Response(PDF, { status: 200 }));
    const uploads: string[] = [];
    const pdf = await pdfForClip("https://journal.test/a.pdf", async (hash) => {
      uploads.push(hash);
    });
    expect(pdf).toEqual({ hash: uploads[0], size: PDF.length });
    expect(uploads[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it("leaves a link it can't fetch, or that isn't a PDF, to the server", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html></html>", { status: 200 }));
    const upload = vi.fn();
    expect(await pdfForClip("https://journal.test/landing", upload)).toEqual({
      url: "https://journal.test/landing",
    });
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await pdfForClip("https://journal.test/a.pdf", upload)).toEqual({
      url: "https://journal.test/a.pdf",
    });
    expect(upload).not.toHaveBeenCalled();
  });
});
