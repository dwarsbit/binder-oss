import type {
  FoundSource,
  SourceCollection,
  SourceDetails,
  SourceRights,
  SourceType,
} from "@scholarkit/contracts";
import { currentLanguage, t } from "@scholarkit/i18n";
import type { NewItem } from "./binder";
import { dateText, parseDate } from "./dates";

/** Sources from open collections: how Binder names them, and the item one becomes. */

/** The collections by name, as `collection` holds them: names, the same in every language. */
export const COLLECTIONS: Record<SourceCollection, string> = {
  "internet-archive": "Internet Archive",
  europeana: "Europeana",
};

/** What `rights` holds for each statement; the interface shows it in its own language. */
const RIGHTS: Record<SourceRights, string> = {
  "public-domain": "Public domain",
  cc0: "CC0",
  "cc-by": "CC BY",
  "cc-by-sa": "CC BY-SA",
  "cc-by-nd": "CC BY-ND",
  "cc-nc": "CC BY-NC",
  "in-copyright": "In copyright",
  restricted: "Restricted",
  unstated: "Not stated",
};

export const rightsText = (rights: SourceRights): string =>
  ({
    "public-domain": t("Public domain"),
    cc0: RIGHTS.cc0,
    "cc-by": RIGHTS["cc-by"],
    "cc-by-sa": RIGHTS["cc-by-sa"],
    "cc-by-nd": RIGHTS["cc-by-nd"],
    "cc-nc": t("Not for commercial use"),
    "in-copyright": t("In copyright"),
    restricted: t("Use is restricted"),
    unstated: t("Rights not stated"),
  })[rights];

/** The statement an item's `rights` names; null for words of someone's own. */
export function rightsOf(property: string): SourceRights | null {
  const lower = property.trim().toLowerCase();
  const found = Object.entries(RIGHTS).find(([, name]) => name.toLowerCase() === lower);
  return (found?.[0] as SourceRights | undefined) ?? null;
}

const OPEN = new Set<SourceRights>([
  "public-domain",
  "cc0",
  "cc-by",
  "cc-by-sa",
  "cc-by-nd",
]);
/** Whether anyone may keep a copy. The server decides on the scan; this only colors the words. */
export const isOpenRights = (rights: SourceRights | null) =>
  rights !== null && OPEN.has(rights);

export const typeText = (type: SourceType): string =>
  ({
    book: t("Books"),
    newspaper: t("Newspapers"),
    letter: t("Letters and manuscripts"),
    picture: t("Pictures"),
  })[type];

/** A language's name in the interface's language. */
export function languageText(code: string): string {
  try {
    const name = new Intl.DisplayNames([currentLanguage()], { type: "language" }).of(
      code,
    );
    return name ? name[0].toUpperCase() + name.slice(1) : code;
  } catch {
    return code;
  }
}

/** When it was printed or written, in words: "24 July 1852", "1780–1849". */
export function sourceDate(source: Pick<FoundSource, "dated" | "year">): string {
  const date = parseDate(source.dated);
  return date ? dateText(date) : source.year;
}

/** The server's id of a source, from its page at the collection; null for other addresses. */
export function sourceIdOf(url: string): string | null {
  const archive = /^https?:\/\/(?:www\.)?archive\.org\/details\/([^/?#]+)/i.exec(url);
  if (archive) return `ia:${decodeURIComponent(archive[1])}`;
  const europeana =
    /^https?:\/\/(?:www\.)?europeana\.eu\/(?:[a-z]{2}\/)?item(\/[^/?#]+\/[^/?#]+)/i.exec(
      url,
    );
  return europeana ? `europeana:${europeana[1]}` : null;
}

/** The new item of a source. Its scan, if it brings one, is saved next to it afterwards. */
export const itemOfSource = (source: SourceDetails): NewItem => ({
  title: source.title || t("Untitled"),
  kind: source.type === "book" ? "book" : "file",
  authors: source.authors,
  year: source.year,
  publisher: source.publisher,
  volume: source.volume,
  url: source.url,
  heldBy: source.heldBy,
  collection: COLLECTIONS[source.collection],
  rights: RIGHTS[source.rights],
  dated: source.dated,
});
