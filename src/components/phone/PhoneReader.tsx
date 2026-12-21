import type { Project } from "@scholarkit/editor/lib/paths";
import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import { t } from "@scholarkit/i18n";
import type { Item } from "@/lib/binder";
import {
  hasPlace,
  highlightsPathOf,
  newHighlightId,
  placeMark,
  readHighlights,
  unitOf,
  writeHighlights,
  type Highlight,
} from "@/lib/highlights";
import { highlightsOf } from "@/lib/phone";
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
  onBack: () => void;
}) {
  const unit = unitOf(file);
  const highlights = highlightsOf(project, item);

  const change = (next: (list: Highlight[]) => Highlight[]) => {
    const path = highlightsPathOf(item.path);
    const before = project.pages[path];
    write(
      path,
      writeHighlights(item.path, next(readHighlights(before).highlights), before, unit),
    );
  };

  /** "Okafor 2021, p. 4": where a quote comes from. */
  const label = (highlight: Highlight) =>
    [
      [item.authors[0]?.split(",")[0].trim() || item.title, item.year]
        .filter(Boolean)
        .join(" "),
      hasPlace(highlight.page, unit) ? placeMark(unit, highlight.page) : "",
    ]
      .filter(Boolean)
      .join(", ");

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
            : null
      }
      onBack={onBack}
      backLabel={t("Back")}
      notes={null}
      readOnly={readOnly}
    />
  );
}
