import { useRef } from "react";
import type { Project } from "@scholarkit/editor/lib/paths";
import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import { t } from "@scholarkit/i18n";
import {
  BINDER_FILE,
  PASSAGES_FORMAT,
  writeBinderFormat,
  type Item,
} from "@/lib/binder";
import {
  highlightsPathOf,
  newHighlightId,
  readHighlights,
  unitOf,
  writeHighlights,
  type Highlight,
} from "@/lib/highlights";
import { citedPlace, numberingOf, printedScheme } from "@/lib/numbering";
import { highlightsOf } from "@/lib/phone";
import { isTranscriptPath } from "@/lib/transcript";
import { Reader } from "../Reader";

/**
 * An item's file on the phone (mock 2): the source fills the screen, and a selection becomes a
 * highlight in its category, or goes to the item's notes as a quote.
 */
export function PhoneReader({
  project,
  item,
  file,
  readOnly,
  readBytes,
  write,
  at,
  passage,
  page,
  onPlace,
  onBack,
}: {
  project: Project;
  item: Item;
  /** The file, as a path in the binder. */
  file: string;
  readOnly?: boolean;
  readBytes: (path: string) => Promise<ArrayBuffer | null>;
  write: (path: string, source: string) => void;
  /** Opens at this highlight. */
  at?: Highlight | null;
  /** Or at a passage, such as a quote the assistant checked. */
  passage?: { page: number | null; text: string } | null;
  /** Or at the page it was last read at. */
  page?: number | null;
  /** The page on screen, to go on from later. */
  onPlace?: (page: number) => void;
  onBack: () => void;
}) {
  // The reader starts at the first page before it goes to another: that one isn't a place yet.
  const placed = useRef(page == null);
  const unit = unitOf(file);
  const highlights = highlightsOf(project, item);

  const change = (next: (list: Highlight[]) => Highlight[]) => {
    const path = highlightsPathOf(item.path);
    const before = project.pages[path];
    const list = next(readHighlights(before).highlights);
    if (list.some((h) => h.ref)) {
      const binder = project.pages[BINDER_FILE];
      const marked = writeBinderFormat(binder, PASSAGES_FORMAT);
      if (marked !== binder) write(BINDER_FILE, marked);
    }
    write(path, writeHighlights(item.path, list, before, unit));
  };
  // A transcript's places are times in the interview, whatever numbers the item has.
  const numbering = isTranscriptPath(file) ? null : numberingOf(item);

  /** "Okafor 2021, p. 4": where a quote comes from. */
  const label = (highlight: Highlight) => citedPlace(item, highlight);

  /** Puts a passage at the end of the item's notes, as a quote with where it is from. */
  const addQuote = (highlight: Highlight) => {
    const source = project.pages[item.path];
    if (source === undefined) return;
    const page = readPage(source);
    const quote = `> “${highlight.text}” (${label(highlight)})\n`;
    const markdown = page.markdown.trim()
      ? `${page.markdown.replace(/\n*$/, "\n\n")}${quote}`
      : quote;
    write(item.path, writePage({ ...page, markdown }));
  };

  return (
    <Reader
      phone
      title={item.title}
      file={file}
      readBytes={readBytes}
      highlights={highlights}
      proposed={[]}
      onKeepProposed={() => {}}
      onDismissProposed={() => {}}
      onAddHighlight={(added) =>
        change((list) => [
          ...list,
          { ...added, id: newHighlightId(list.map((h) => h.id)) },
        ])
      }
      onChangeHighlight={(id, category) =>
        change((list) => list.map((h) => (h.id === id ? { ...h, category } : h)))
      }
      onRemoveHighlight={(id) => change((list) => list.filter((h) => h.id !== id))}
      topics={[]}
      // The numbers are checked on a computer; here they give new highlights their passage.
      numbering={
        numbering
          ? {
              numbering,
              scheme: item.numbers.length ? printedScheme(item) : null,
              numbers: item.numbers,
              editions: [],
              ...(readOnly
                ? {}
                : {
                    onPassages: (passages) =>
                      change((list) =>
                        list.map((h) =>
                          passages[h.id] && !h.ref ? { ...h, ref: passages[h.id] } : h,
                        ),
                      ),
                  }),
            }
          : undefined
      }
      quoteOf={(highlight) => ({
        html: `<blockquote><p>“${highlight.text}” ${label(highlight)}</p></blockquote>`,
        text: `> “${highlight.text}” (${label(highlight)})`,
      })}
      onAddToNotes={(highlight) => addQuote(highlight)}
      onQuote={(selection) => addQuote({ id: "", category: "quote", ...selection })}
      target={
        at
          ? { page: at.page, highlight: at.id, find: null, passage: null, nonce: 1 }
          : passage
            ? {
                page: passage.page,
                highlight: null,
                find: null,
                passage: passage.text,
                nonce: 1,
              }
            : page != null
              ? { page, highlight: null, find: null, passage: null, nonce: 1 }
              : null
      }
      onPlace={(now) => {
        if (now > 1) placed.current = true;
        if (placed.current) onPlace?.(now);
      }}
      onBack={onBack}
      backLabel={t("Back")}
      notes={null}
      readOnly={readOnly}
    />
  );
}
