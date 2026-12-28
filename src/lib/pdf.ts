import type * as PdfJs from "pdfjs-dist";
import {
  joinLigatures,
  LIGATURE_PAGES,
  splitsLigatures,
} from "@scholarkit/search/ligatures";
import { doisIn } from "./doi";
import { PdfData } from "./pdf-data";

/** pdf.js, loaded the first time a PDF is read, with its worker. As Polemic reads PDFs. */
let loading: Promise<typeof PdfJs> | null = null;
export function pdfjs(): Promise<typeof PdfJs> {
  loading ??= Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  });
  return loading;
}

export type PdfDocument = PdfJs.PDFDocumentProxy;

/** Opens a PDF from its bytes. pdf.js takes the bytes over, so it gets a copy. */
export async function openPdf(bytes: ArrayBuffer): Promise<PdfDocument> {
  const lib = await pdfjs();
  return lib.getDocument({
    data: new Uint8Array(bytes.slice(0)),
    BinaryDataFactory: PdfData,
  }).promise;
}

type Content = Awaited<ReturnType<PdfJs.PDFPageProxy["getTextContent"]>>;
type Piece = Extract<Content["items"][number], { str: string }>;

const textOf = (content: Content) =>
  content.items
    .filter((item): item is Piece => "str" in item)
    .map((item) => item.str + (item.hasEOL ? "\n" : ""))
    .join("");

/** Whether a PDF puts a space after each fi and fl, by document: worked out once. */
const split = new WeakMap<PdfDocument, Promise<boolean>>();

async function findSplit(doc: PdfDocument): Promise<boolean> {
  const pages: string[] = [];
  const most = Math.min(doc.numPages, LIGATURE_PAGES);
  for (let n = 1; n <= most; n++) {
    pages.push(textOf(await (await doc.getPage(n)).getTextContent()));
    const known = splitsLigatures(pages, n === most);
    if (known !== null) return known;
  }
  return false;
}

/** A page's text as pdf.js gives it, with words made whole that the PDF splits after fi and fl. */
export async function pageContent(doc: PdfDocument, page: number): Promise<Content> {
  let splits = split.get(doc);
  if (!splits) split.set(doc, (splits = findSplit(doc)));
  const content = await (await doc.getPage(page)).getTextContent();
  if (!(await splits)) return content;
  // What marks a structure has no text: it stands between the pieces, and stays there.
  const joined = joinLigatures(
    content.items.map((item) => ("str" in item ? item : { ...item, str: "" })),
  );
  return {
    ...content,
    items: content.items.map((item, n) =>
      "str" in item ? { ...item, str: joined[n]!.str } : item,
    ),
  };
}

/** The text of one page, with a line break where a line ends. */
export async function pageText(doc: PdfDocument, page: number): Promise<string> {
  return textOf(await pageContent(doc, page));
}

/** The text of every page. */
export async function pdfPages(bytes: ArrayBuffer): Promise<string[]> {
  const doc = await openPdf(bytes);
  try {
    const pages: string[] = [];
    for (let page = 1; page <= doc.numPages; page++)
      pages.push(await pageText(doc, page));
    return pages;
  } finally {
    void doc.loadingTask.destroy();
  }
}

/** Titles that programs leave in a PDF: a file's name, or what they call a new file. */
const NO_TITLE =
  /^(?:microsoft (?:word|powerpoint)|untitled|document\d*$|slide \d|powerpoint)|\.(?:docx?|pptx?|tex|dvi|indd|pdf|qxd|rtf|odt|p65|fm)\b/i;

/**
 * The title and authors a PDF gives for itself in its metadata. Programs leave file names and
 * the names of computers there too: only what reads as a title and as people's names is kept.
 */
export function aboutPdf(info: { Title?: unknown; Author?: unknown }): {
  title: string;
  authors: string[];
} {
  const clean = (value: unknown) =>
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  const title = clean(info.Title);
  if (NO_TITLE.test(title) || title.split(" ").length < 2)
    return { title: "", authors: [] };
  const author = clean(info.Author);
  // "Vaswani, Ashish; Shazeer, Noam", "A. Vaswani and N. Shazeer", or a list with commas.
  const parts = author.includes(";")
    ? author.split(";")
    : author.split(/,? (?:and|&) |, (?=[^,]+ [^,]+(?:,|$))/);
  const names = parts.map((name) => name.trim()).filter(Boolean);
  const people = names.every((name) => /\p{Lu}/u.test(name) && /[ ,]/.test(name));
  return { title, authors: people && names.length <= 50 ? names : [] };
}

/** What a PDF says about itself; nothing when it can't be opened. */
export async function pdfAbout(bytes: ArrayBuffer) {
  const doc = await openPdf(bytes);
  try {
    return aboutPdf((await doc.getMetadata()).info);
  } finally {
    void doc.loadingTask.destroy();
  }
}

/**
 * The DOIs a PDF gives for itself: those in its metadata first, then
 * those on its first two pages, where articles print theirs.
 */
export async function pdfDois(bytes: ArrayBuffer): Promise<string[]> {
  const doc = await openPdf(bytes);
  try {
    const { info, metadata } = await doc.getMetadata();
    let text = `${JSON.stringify(info)}\n${String(metadata?.getRaw() ?? "")}\n`;
    for (let page = 1; page <= Math.min(2, doc.numPages); page++)
      text += (await pageText(doc, page)) + "\n";
    return doisIn(text);
  } finally {
    void doc.loadingTask.destroy();
  }
}
