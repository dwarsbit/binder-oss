import {
  EXPORT_FORMATS,
  writeReferences,
  type ExportFormat,
  type ExportReference,
} from "@scholarkit/editor/references/export";
import {
  emptyReference,
  suggestKey,
  type ReferenceType,
} from "@scholarkit/editor/references/reference";
import { referenceEntry } from "@scholarkit/editor/references/apa";
import { isOwnWriting, type Item, type Kind } from "./binder";
import { t } from "@scholarkit/i18n";

/**
 * Exporting a binder's sources as references for other tools. What a
 * file looks like is up to the editor package's writers; this says
 * which items go in and how an item reads as a reference.
 */

const TYPES: Record<Kind, ReferenceType> = {
  article: "article",
  book: "book",
  chapter: "chapter",
  webpage: "webpage",
  lecture: "other",
  slides: "other",
  interview: "other",
  file: "other",
  note: "other",
  thought: "other",
};

/**
 * Whether an item goes in an export: every source, not your own notes and thoughts, and not an
 * interview, which is your own data rather than a work to cite.
 */
export const isExportable = (item: Item) =>
  !isOwnWriting(item.kind) && item.kind !== "interview";

/** The items as references, each with its own citation key, like `okafor2021`. */
export function exportReferences(items: Item[]): ExportReference[] {
  const taken = new Set<string>();
  return items.filter(isExportable).map((item) => {
    const ref: ExportReference = {
      ...emptyReference(""),
      type: TYPES[item.kind],
      author: item.authors,
      title: item.title,
      year: item.year,
      container: item.publishedIn,
      publisher: item.publisher,
      volume: item.volume,
      issue: item.issue,
      pages: item.pages,
      doi: item.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, ""),
      url: item.url,
      isbn: item.isbn,
      arxiv: item.arxiv,
      pmid: item.pmid,
      keywords: item.tags,
    };
    ref.key = suggestKey(ref, taken);
    taken.add(ref.key);
    return ref;
  });
}

/** The items' references as a file. */
export const exportText = (format: ExportFormat, items: Item[]) =>
  writeReferences(format, exportReferences(items));

/** A file name for an export: the binder's or the list's name with the format's extension. */
export function exportFileName(name: string, format: ExportFormat): string {
  const base =
    name
      .replace(/[\\/:*?"<>|\p{Cc}]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\.+/, "")
      .slice(0, 80) || t("References");
  const extension =
    EXPORT_FORMATS.find((entry) => entry.id === format)?.extension ?? "txt";
  return `${base}.${extension}`;
}

/** An item's entry in an APA reference list, as plain text and as HTML with its italics. */
export function citationOf(item: Item): { text: string; html: string } | null {
  const [ref] = exportReferences([item]);
  if (!ref) return null;
  const runs = referenceEntry(ref);
  const escape = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return {
    text: runs.map((run) => run.text).join(""),
    html: runs
      .map((run) => (run.italic ? `<i>${escape(run.text)}</i>` : escape(run.text)))
      .join(""),
  };
}

/** Copies an item's reference, with its italics where the place pasted into keeps them. */
export async function copyCitation(item: Item): Promise<void> {
  const citation = citationOf(item);
  if (!citation) return;
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([citation.text], { type: "text/plain" }),
          "text/html": new Blob([citation.html], { type: "text/html" }),
        }),
      ]);
      return;
    } catch {
      // Some browsers take plain text only.
    }
  }
  await navigator.clipboard.writeText(citation.text);
}
