/** What pdf.js decodes a scan's pictures with: JPEG 2000 and JBIG2. Loaded when a page has one. */
const DECODERS: Record<string, () => Promise<{ default: string }>> = {
  "openjpeg.wasm": () => import("pdfjs-dist/wasm/openjpeg.wasm?url"),
  "jbig2.wasm": () => import("pdfjs-dist/wasm/jbig2.wasm?url"),
};

/**
 * Gives pdf.js its decoders, as `BinaryDataFactory` of `getDocument`. Without them a scan with
 * such pictures, as those of the Internet Archive and Google Books, shows blank pages.
 */
export class PdfData {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const decoder = await DECODERS[filename]?.();
    const answer = decoder && (await fetch(decoder.default));
    if (!answer?.ok) throw new Error(`Unable to load ${filename}`);
    return new Uint8Array(await answer.arrayBuffer());
  }
}
