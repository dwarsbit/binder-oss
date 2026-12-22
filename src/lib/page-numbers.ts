import type { PDFPageProxy } from "pdfjs-dist";
import {
  candidatesIn,
  candidatesOn,
  gutterOf,
  type Candidate,
  type PageText,
  type Place,
} from "@scholarkit/passages/margins";
import { inkBeside, type Ink } from "./margin-ink";
import { drawPage, startWorker, type Recognizing } from "./ocr";
import type { PdfDocument } from "./pdf";
import { normalize } from "./text";

/**
 * Finding a work's numbers in an item's file: beside the text of a PDF, and in brackets in
 * the text of a PDF, an EPUB or a kept web page. Everything here is worked out from the
 * file, on this device; what you check of it goes in the item (`numbers`).
 */

/** Where the numbers of scans are kept, which take minutes to read: worked out once. */
export const NUMBERS_CACHE = ".binder/numbers.json";

/** The pieces of text on a page, from its top left; upright pages and turned ones alike. */
export async function piecesOf(doc: PdfDocument, n: number): Promise<PageText> {
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  return {
    page: n,
    width: viewport.width,
    height: viewport.height,
    pieces: content.items.flatMap((item) => {
      if (!("str" in item) || !item.str.trim()) return [];
      const [x, y] = viewport.convertToViewportPoint(
        item.transform[4] as number,
        item.transform[5] as number,
      ) as [number, number];
      const height = Math.hypot(
        item.transform[2] as number,
        item.transform[3] as number,
      );
      return [
        { text: item.str, x, y, width: item.width, height: height || item.height },
      ];
    }),
  };
}

/** Whether a PDF's pages are pictures, also when a scanner put text behind them. */
export async function isScanned(doc: PdfDocument): Promise<boolean> {
  const { OPS } = await import("pdfjs-dist");
  const looked = Math.min(doc.numPages, 5);
  let pictures = 0;
  for (let i = 0; i < looked; i++) {
    const n = 1 + Math.floor(((i + 0.5) * doc.numPages) / looked);
    if (await isPicture(await doc.getPage(n), OPS)) pictures++;
  }
  return pictures * 2 > looked;
}

async function isPicture(
  page: PDFPageProxy,
  OPS: Record<string, number>,
): Promise<boolean> {
  const list = await page.getOperatorList();
  const { width, height } = page.getViewport({ scale: 1 });
  let picture = false;
  list.fnArray.forEach((op, i) => {
    const args = list.argsArray[i] as unknown[] | null;
    if (op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject) {
      const [w, h] =
        typeof args?.[0] === "string"
          ? [Number(args[1]), Number(args[2])]
          : [
              Number((args?.[0] as { width?: number })?.width),
              Number((args?.[0] as { height?: number })?.height),
            ];
      // As fine as a page at 90 dots per inch, or finer.
      if (w * h > width * height * 1.5) picture = true;
    }
    if (op === OPS.paintImageMaskXObject) {
      const mask = args?.[0] as { width?: number; height?: number } | undefined;
      if ((mask?.width ?? 0) * (mask?.height ?? 0) > width * height * 1.5)
        picture = true;
    }
  });
  return picture;
}

/** What may be a number in a PDF, read in the text it has. */
export async function candidatesOfPdf(
  doc: PdfDocument,
  cancelled: () => boolean,
): Promise<Candidate[]> {
  const found: Candidate[] = [];
  for (let n = 1; n <= doc.numPages && !cancelled(); n++)
    found.push(...candidatesOn(await piecesOf(doc, n)));
  return found;
}

/** What may be a number in the pages of a file with running text, such as an EPUB. */
export const candidatesOfTexts = (texts: string[]): Candidate[] =>
  texts.flatMap((text, i) => candidatesIn(normalize(text), i + 1));

/** The words around a place in running text, with the number there apart. */
export function wordsAround(
  text: string,
  place: Place,
): { before: string; number: string; after: string } {
  const all = normalize(text);
  const at = Math.round(place.at * all.length);
  const start = all.indexOf("[", Math.max(0, at - 2));
  const end = all.indexOf("]", start) + 1;
  if (start < 0 || !end || end - start > 24)
    return { before: "", number: "", after: all.slice(at, at + 60) };
  return {
    before: all.slice(Math.max(0, start - 24), start),
    number: all.slice(start, end),
    after: all.slice(end, end + 40),
  };
}

/** How a passage's words are compared: as a highlight is looked for on its page. */
const plain = (text: string) => normalize(text).toLowerCase();

/** Where the first and last word of a quote are in running text; null when it isn't there. */
export function placesIn(
  text: string,
  page: number,
  quote: string,
): [Place, Place] | null {
  const hay = plain(text);
  const needle = plain(quote);
  const at = needle ? hay.indexOf(needle) : -1;
  if (at < 0) return null;
  const share = (n: number) => ({ page, at: n / Math.max(1, hay.length) });
  return [share(at), share(at + needle.length - 1)];
}

/** Where a quote starts and ends on a page of a PDF: its first and last line. */
export function placesOn(page: PageText, quote: string): [Place, Place] | null {
  // Without any space: a line's end can be one, or in a word.
  let hay = "";
  const from: number[] = [];
  page.pieces.forEach((piece, i) => {
    const text = plain(piece.text).replace(/ /g, "");
    hay += text;
    for (let k = 0; k < text.length; k++) from.push(i);
  });
  const needle = plain(quote).replace(/ /g, "");
  if (!needle) return null;
  let at = hay.indexOf(needle);
  let end = at + needle.length - 1;
  if (at < 0) {
    // A quote that goes on over the page: its start is on this one.
    const start = needle.slice(0, 40);
    at = start.length === 40 ? hay.indexOf(start) : -1;
    if (at < 0) return null;
    end = hay.length - 1;
  }
  const gutter = gutterOf(page);
  const place = (n: number): Place => {
    const piece = page.pieces[from[n]];
    const second = gutter !== null && piece.x + piece.width / 2 > gutter;
    return {
      page: page.page,
      at: (second ? 1 : 0) + Math.min(piece.y / page.height, 0.9999),
    };
  };
  return [place(at), place(end)];
}

/** What a second look at a page's margins is limited to: digits, and the letters used. */
const MARGIN_CHARACTERS = "0123456789abcdefABCDEF:/";

/**
 * A second look at the margins of a scan. The text a scan has often misses what stands
 * alone beside it, so each bit of ink there is enlarged and read by itself.
 */
export async function candidatesInMargins(
  doc: PdfDocument,
  options: {
    signal: AbortSignal;
    onProgress: (progress: Recognizing) => void;
  },
): Promise<Candidate[]> {
  const found: Candidate[] = [];
  const { worker, failed } = await startWorker("eng");
  try {
    const { PSM } = await import("tesseract.js");
    await worker.setParameters({
      tessedit_char_whitelist: MARGIN_CHARACTERS,
      tessedit_pageseg_mode: PSM.SINGLE_WORD,
    });
    for (let n = 1; n <= doc.numPages; n++) {
      if (options.signal.aborted) return found;
      options.onProgress({ done: n - 1, total: doc.numPages });
      const drawn = await drawPage(doc, n, 200);
      const context = drawn?.canvas.getContext("2d");
      if (!drawn || !context) continue;
      const { width, height } = drawn.canvas;
      const picture = context.getImageData(0, 0, width, height);
      for (const ink of inkBeside(picture)) {
        const { data } = await Promise.race([
          worker.recognize(enlarged(drawn.canvas, ink)),
          failed,
        ]);
        const text = data.text.replace(/\s+/g, "");
        const letter = ink.right - ink.left < 0.02 * width;
        if (!text && !letter) continue;
        found.push({
          page: n,
          at: ink.column + ink.bottom / height,
          text,
          ...(letter ? { letter } : {}),
          box: {
            left: ink.left / width,
            top: ink.top / height,
            width: (ink.right - ink.left) / width,
            height: (ink.bottom - ink.top) / height,
          },
        });
      }
      drawn.canvas.width = 0;
    }
    options.onProgress({ done: doc.numPages, total: doc.numPages });
    return found;
  } finally {
    void worker.terminate();
  }
}

/** A bit of a page three times as large, with paper around it, as Tesseract reads best. */
function enlarged(page: HTMLCanvasElement, ink: Ink): HTMLCanvasElement {
  const around = 10;
  const w = ink.right - ink.left + 2 * around;
  const h = ink.bottom - ink.top + 2 * around;
  const canvas = document.createElement("canvas");
  canvas.width = w * 3 + 80;
  canvas.height = h * 3 + 60;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ececec";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(
    page,
    ink.left - around,
    ink.top - around,
    w,
    h,
    40,
    30,
    w * 3,
    h * 3,
  );
  return canvas;
}

/** The scans' candidates as the cache keeps them, by file with its size. */
interface NumbersCache {
  version: 1;
  files: Record<string, { size: number; found: Candidate[] }>;
}

const EMPTY: NumbersCache = { version: 1, files: {} };

export function readNumbersCache(bytes: ArrayBuffer | null): NumbersCache {
  if (!bytes) return EMPTY;
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes)) as Partial<NumbersCache>;
    return value.version === 1 && value.files ? (value as NumbersCache) : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** The cache with a file's candidates, without the files that are gone. */
export const withFile = (
  cache: NumbersCache,
  file: string,
  size: number,
  found: Candidate[],
  files: ReadonlySet<string>,
): NumbersCache => ({
  version: 1,
  files: Object.fromEntries([
    ...Object.entries(cache.files).filter(([path]) => files.has(path)),
    [file, { size, found }],
  ]),
});
