import { parentOf, type Project } from "@scholarkit/editor/lib/paths";
import { safeHref } from "@scholarkit/editor/lib/safe-href";
import { t } from "@scholarkit/i18n";
import type { Resume } from "@scholarkit/mobile";
import {
  itemsOf,
  kindLabel,
  sortItems,
  statusLabel,
  type Item,
  type Status,
} from "./binder";
import {
  highlightsPathOf,
  placeOfHref,
  readHighlights,
  resolveHref,
  type Highlight,
  type Place,
} from "./highlights";
import { inList, type SavedList } from "./lists";
import { inView } from "./items";
import { inOrder, type ItemOrders } from "./item-order";
import { isReadable } from "./text";
import { isTranscriptPath } from "./transcript";

/** The phone's tabs: the inbox, everything in the binder, and your own notes. */
export type PhoneTab = "inbox" | "library" | "notes";

/**
 * What the Library's chips filter by: everything, a status of the reading list, or a saved list.
 * As a string, for the chips: `all`, `status:reading`, `list:<name>`.
 */
export type LibraryFilter = "all" | `status:${Status}` | `list:${string}`;

/** The statuses the Library's chips offer, in the reading list's order. */
const LIBRARY_STATUSES: Status[] = ["to-read", "reading", "processed", "set-aside"];

/**
 * The items a tab shows, newest first: the Library through its chip. A list or a status with
 * an order of its own shows in that order.
 */
export function itemsInTab(
  items: Item[],
  tab: PhoneTab,
  filter: LibraryFilter = "all",
  lists: SavedList[] = [],
  orders: ItemOrders = new Map(),
): Item[] {
  const sorted = sortItems(items);
  if (tab === "inbox") return sorted.filter((item) => inView(item, { kind: "inbox" }));
  if (tab === "notes") return sorted.filter((item) => inView(item, { kind: "notes" }));
  if (filter === "all") return sorted;
  if (filter.startsWith("status:")) {
    const status = filter.slice("status:".length);
    return inOrder(
      sorted.filter((item) => item.status === status),
      orders.get(filter),
    );
  }
  const list = lists.find((entry) => `list:${entry.name}` === filter);
  if (!list) return [];
  return inOrder(
    sorted.filter((item) => inList(item, list)),
    orders.get(filter),
  );
}

/** The Library's chips: All with its count, the statuses in use, then the saved lists. */
export function libraryChips(
  items: Item[],
  lists: SavedList[],
): Array<{ id: LibraryFilter; label: string }> {
  const used = new Set(items.map((item) => item.status));
  return [
    { id: "all", label: t("All {count}", { count: items.length }) },
    ...LIBRARY_STATUSES.filter((status) => used.has(status)).map((status) => ({
      id: `status:${status}` as const,
      label: statusLabel(status),
    })),
    ...lists.map((list) => ({ id: `list:${list.name}` as const, label: list.name })),
  ];
}

/** The highlights next to an item. */
export const highlightsOf = (project: Project, item: Item): Highlight[] =>
  readHighlights(project.pages[highlightsPathOf(item.path)]).highlights;

/** Whether the phone's reader opens a file: a source Binder reads, or an interview's transcript. */
export const opensOnPhone = (project: Project, file: string): boolean =>
  isTranscriptPath(file)
    ? file in project.pages
    : isReadable(file) && (project.files ?? []).includes(file);

/** Where a link in an item's notes leads: into a source, to another item, or out to the web. */
export type NoteLink =
  | { to: "place"; item: string; place: Place }
  | { to: "item"; item: string }
  | { to: "web"; url: string };

/** What a link in the notes of the item at `from` leads to; null when the phone can't open it. */
export function noteLink(
  project: Project,
  from: string,
  href: string,
): NoteLink | null {
  if (/^https?:/i.test(href.trim())) {
    const url = safeHref(href);
    return url ? { to: "web", url } : null;
  }
  const dir = parentOf(from);
  const place = placeOfHref(dir, href);
  if (place) {
    const owner = opensOnPhone(project, place.file)
      ? itemsOf(project).find((item) => item.file === place.file)
      : undefined;
    return owner ? { to: "place", item: owner.path, place } : null;
  }
  const path = resolveHref(dir, href.replace(/#.*$/, ""));
  return path && itemsOf(project).some((item) => item.path === path)
    ? { to: "item", item: path }
    : null;
}

/** Lower case without accents, so "Ö" finds "o". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Whether an item has every word of the search, in its title, authors, journal, tags, topics,
 * notes or highlights. Runs on the phone, so it works offline.
 */
export function matchesSearch(
  item: Item,
  highlights: Highlight[],
  query: string,
): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold(
    [
      item.title,
      item.authors.join(" "),
      item.publishedIn,
      item.year,
      item.tags.join(" "),
      item.topics.join(" "),
      item.markdown,
      ...highlights.map((highlight) => highlight.text),
    ].join("\n"),
  );
  return words.every((word) => haystack.includes(word));
}

/** The items of a binder that match a search, newest first. */
export function searchItems(project: Project, items: Item[], query: string): Item[] {
  return items.filter((item) =>
    matchesSearch(item, highlightsOf(project, item), query),
  );
}

/** Every item of a binder, as the phone lists them. */
export const phoneItems = (project: Project): Item[] => sortItems(itemsOf(project));

/** The line under a title in a list: "Okafor, Lindqvist · 2021 · Urban Climate". */
export function listByline(
  item: Pick<Item, "authors" | "year" | "publishedIn" | "kind">,
): string {
  const names = item.authors.map((name) => name.split(",")[0].trim()).filter(Boolean);
  const authors =
    names.length > 2 ? t("{first} et al.", { first: names[0] }) : names.join(", ");
  return [authors, item.year, item.publishedIn || kindLabel(item.kind)]
    .filter(Boolean)
    .join(" · ");
}

/** The line under the title on an item's page: every author, the year, where it appeared. */
export function fullByline(item: Item): string {
  const where = [
    item.publishedIn,
    [item.volume, item.issue && `(${item.issue})`].filter(Boolean).join(""),
  ]
    .filter(Boolean)
    .join(" ");
  return [
    item.authors.join("; "),
    item.year,
    [where, item.pages].filter(Boolean).join(", ") || item.publisher,
  ]
    .filter(Boolean)
    .join(" · ");
}

const LAST_READ = "binder.phone.last-read";

/** A source on this phone and the page it was at. */
export interface ReadingPlace {
  path: string;
  page: number;
}

/** Notes the source last read on this phone, for Continue reading on the list of binders. */
export function noteLastRead(
  binder: string,
  place: ReadingPlace,
  title: string,
  now = Date.now(),
): void {
  const last: Resume = {
    project: binder,
    place: JSON.stringify(place),
    title,
    at: now,
  };
  try {
    localStorage.setItem(LAST_READ, JSON.stringify(last));
  } catch {
    // The list has nothing to go on with.
  }
}

/** The source last read on this phone. */
export function lastRead(): Resume | null {
  try {
    const last = JSON.parse(localStorage.getItem(LAST_READ) ?? "null") as Resume | null;
    return typeof last?.title === "string" && readingPlace(last.place) ? last : null;
  } catch {
    return null;
  }
}

/** The source and page `lastRead` gave as its place. */
export function readingPlace(place: string | undefined): ReadingPlace | null {
  try {
    const at = JSON.parse(place ?? "null") as ReadingPlace | null;
    return typeof at?.path === "string" && typeof at.page === "number" ? at : null;
  } catch {
    return null;
  }
}
