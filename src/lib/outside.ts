import type { BinderSource } from "@scholarkit/contracts";
import {
  zoteroReference,
  zoteroTranslators,
  type ZoteroItem,
  type ZoteroLibrary,
} from "@scholarkit/editor/references/zotero";
import { t } from "@scholarkit/i18n";
import { readItem, sortItems, zoteroLink, type Item, type Kind } from "./binder";
import { looksHere, type From } from "./from";
import { itemOfReference } from "./items";
import { inList, type SavedList } from "./lists";
import { sourceKeys } from "./same-source";
import { languageCode } from "./text-language";

/**
 * Lists that look outside their binder: the sources of your other binders and of Zotero as items,
 * and which of them a list shows. Nothing is copied until you add a source.
 */

/** Where a source outside this binder is, in place of a path in the binder. */
export type Place =
  | { kind: "binder"; id: string; path: string }
  | { kind: "zotero"; library: string; key: string };

const BINDER = "elsewhere:binder/";
const ZOTERO = "elsewhere:zotero/";

const writePlace = (place: Place) =>
  place.kind === "binder"
    ? `${BINDER}${place.id}/${place.path}`
    : `${ZOTERO}${place.key}/${place.library}`;

/** The place an item's path names; null for a path in this binder. */
export function readPlace(path: string): Place | null {
  const cut = (text: string): [string, string] => {
    const at = text.indexOf("/");
    return [text.slice(0, at), text.slice(at + 1)];
  };
  if (path.startsWith(BINDER)) {
    const [id, rest] = cut(path.slice(BINDER.length));
    return { kind: "binder", id, path: rest };
  }
  if (path.startsWith(ZOTERO)) {
    const [key, library] = cut(path.slice(ZOTERO.length));
    return { kind: "zotero", key, library };
  }
  return null;
}

/** A source of another binder as an item, for a list's rows and filters. */
export const itemOfBinderSource = (binder: string, source: BinderSource): Item => ({
  ...readItem(source.path, ""),
  path: writePlace({ kind: "binder", id: binder, path: source.path }),
  title: source.title,
  kind: source.kind as Kind,
  status: source.status,
  authors: source.authors,
  year: source.year,
  publishedIn: source.publishedIn,
  doi: source.doi,
  isbn: source.isbn,
  arxiv: source.arxiv,
  pmid: source.pmid,
  url: source.url,
  tags: source.tags,
  topics: source.topics,
  added: source.added,
  file: source.file || null,
  linked: source.linked,
});

/** A work in Zotero as an item. It has no status or topics, and Binder can't tell if it has a file. */
export function itemOfZotero(library: ZoteroLibrary, work: ZoteroItem): Item {
  const entry = itemOfReference(zoteroReference(work, library.id, []));
  return {
    ...readItem("", ""),
    path: writePlace({ kind: "zotero", library: library.id, key: work.key }),
    title: entry.title,
    kind: entry.kind,
    authors: entry.authors ?? [],
    translators: zoteroTranslators(work),
    language: languageCode(work.language ?? ""),
    year: entry.year ?? "",
    publishedIn: entry.publishedIn ?? "",
    volume: entry.volume ?? "",
    issue: entry.issue ?? "",
    pages: entry.pages ?? "",
    publisher: entry.publisher ?? "",
    doi: entry.doi ?? "",
    // A book often has its hardcover's and its paperback's.
    isbn: (work.ISBN ?? "").trim().split(/\s+/)[0],
    url: entry.url ?? "",
    tags: (work.tags ?? []).map((tag) => tag.tag).filter(Boolean),
    added: (work.dateAdded ?? "").slice(0, 10),
    zotero: zoteroLink(library.id, work.key),
  };
}

/** What one place outside the binder holds. */
export interface Held {
  from: From;
  /** What to call it: the binder's name, or "Zotero". */
  name: string;
  items: Item[];
}

const keysKept = new WeakMap<Item, string[]>();

/** What an item is known by, here and elsewhere. */
export function keysOf(item: Item): string[] {
  const before = keysKept.get(item);
  if (before) return before;
  const keys = [
    ...sourceKeys(item),
    ...(item.linked ? [`linked:${item.linked}`] : []),
    ...(item.zotero ? [`zotero:${item.zotero.trim()}`] : []),
  ];
  keysKept.set(item, keys);
  return keys;
}

export interface Looked {
  /** This binder's items and the others in the list, the newest first. */
  items: Item[];
  /** How many of them are in this binder. */
  here: number;
  /** Where an item that isn't in this binder is, by its path: the names of the places. */
  where: Map<string, string[]>;
}

/** Whether an item outside the binder is in a list. Binder can't tell which works in Zotero have a file. */
const isIn = (item: Item, list: SavedList, from: From) =>
  inList(item, list) && !(from.kind === "zotero" && list.filters.hasFile !== undefined);

/**
 * What a list shows that looks outside its binder. A source is judged where it is. One that is in
 * several places shows once: from this binder when the list looks here, else from the first place
 * that has it. A source in this binder is found by its tags and topics in the other places too.
 */
export function lookOutside(list: SavedList, own: Item[], held: Held[]): Looked {
  const here = looksHere(list.from);
  const mine = new Map<string, Item>();
  if (here) for (const item of own) for (const key of keysOf(item)) mine.set(key, item);

  const tagged = new Map<Item, { tags: string[]; topics: string[] }>();
  const found: Item[] = [];
  const first = new Map<string, Item>();
  const where = new Map<string, string[]>();
  for (const { from, name, items } of held) {
    for (const item of items) {
      const keys = keysOf(item);
      const twin = keys.map((key) => mine.get(key)).find(Boolean);
      if (twin) {
        if (!item.tags.length && !item.topics.length) continue;
        const more = tagged.get(twin) ?? { tags: [], topics: [] };
        more.tags.push(...item.tags);
        more.topics.push(...item.topics);
        tagged.set(twin, more);
        continue;
      }
      if (!isIn(item, list, from)) continue;
      const known = keys.map((key) => first.get(key)).find(Boolean);
      if (known) {
        const names = where.get(known.path)!;
        if (!names.includes(name)) names.push(name);
        for (const key of keys) first.set(key, known);
        continue;
      }
      for (const key of keys) first.set(key, item);
      found.push(item);
      where.set(item.path, [name]);
    }
  }
  const kept = here
    ? own.filter((item) => {
        const more = tagged.get(item);
        return inList(
          more
            ? {
                ...item,
                tags: [...item.tags, ...more.tags],
                topics: [...item.topics, ...more.topics],
              }
            : item,
          list,
        );
      })
    : [];
  return { items: sortItems([...kept, ...found]), here: kept.length, where };
}

/** What a list's From chip says: "This binder", "Seminar", "This binder and 3 more". */
export function fromLabel(from: From[] | undefined, nameOf: (from: From) => string) {
  const places = from ?? [{ kind: "here" as const }];
  const known = places.filter((place) => place.kind !== "other");
  const [head] = known;
  if (!head) return "";
  return known.length === 1
    ? nameOf(head)
    : t("{place} and {count} more", { place: nameOf(head), count: known.length - 1 });
}
