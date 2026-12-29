import type { Reference, ReferenceType } from "@scholarkit/editor/references/reference";
import {
  lookupOf,
  type FoundWork,
  type Lookup,
} from "@scholarkit/editor/references/lookup";
import {
  isOwnWriting,
  type Item,
  type Kind,
  type NewItem,
  type Status,
} from "./binder";
import { inList, type SavedList } from "./lists";
import { t } from "@scholarkit/i18n";

/**
 * What the main pane shows: the inbox, the reading list, the notes, a
 * saved list, the items with a tag, a topic's page, all topics side by side, the papers
 * suggested for the binder, or the check of its references.
 */
export type View =
  | { kind: "inbox" }
  | { kind: "reading" }
  | { kind: "notes" }
  | { kind: "list"; name: string }
  | { kind: "tag"; tag: string }
  | { kind: "topic"; name: string }
  | { kind: "topics" }
  | { kind: "suggestions" }
  | { kind: "references" }
  | { kind: "timeline" }
  | { kind: "people" }
  | { kind: "places" }
  | { kind: "person"; name: string }
  | { kind: "place"; name: string }
  | { kind: "concepts" }
  | { kind: "concept"; name: string }
  | { kind: "authors" }
  | { kind: "debate" }
  | { kind: "author"; name: string };

/** The statuses on the reading list, in the order of its board's columns. */
export const READING: Status[] = ["to-read", "reading", "processed", "set-aside"];

export const viewKey = (view: View) =>
  view.kind === "tag"
    ? `tag:${view.tag}`
    : view.kind === "list"
      ? `list:${view.name}`
      : view.kind === "topic" ||
          view.kind === "person" ||
          view.kind === "place" ||
          view.kind === "concept" ||
          view.kind === "author"
        ? `${view.kind}:${view.name}`
        : view.kind;

export function viewOfKey(key: string | null): View {
  if (key?.startsWith("tag:")) return { kind: "tag", tag: key.slice(4) };
  if (key?.startsWith("list:")) return { kind: "list", name: key.slice(5) };
  if (key?.startsWith("topic:")) return { kind: "topic", name: key.slice(6) };
  if (key?.startsWith("person:")) return { kind: "person", name: key.slice(7) };
  if (key?.startsWith("place:")) return { kind: "place", name: key.slice(6) };
  if (key === "reading" || key === "notes" || key === "topics" || key === "suggestions")
    return { kind: key };
  if (key?.startsWith("concept:")) return { kind: "concept", name: key.slice(8) };
  if (key === "timeline" || key === "people" || key === "places") return { kind: key };
  if (key?.startsWith("author:")) return { kind: "author", name: key.slice(7) };
  if (
    key === "concepts" ||
    key === "references" ||
    key === "authors" ||
    key === "debate"
  )
    return { kind: key };
  return { kind: "inbox" };
}

export const viewTitle = (view: View) =>
  view.kind === "inbox"
    ? t("Inbox")
    : view.kind === "reading"
      ? t("Reading list")
      : view.kind === "notes"
        ? t("Notes")
        : view.kind === "topics"
          ? t("Topics")
          : view.kind === "suggestions"
            ? t("Suggestions")
            : view.kind === "timeline" ||
                view.kind === "people" ||
                view.kind === "places"
              ? t("Timeline")
              : view.kind === "concepts"
                ? t("Concepts")
                : view.kind === "authors" || view.kind === "debate"
                  ? t("Authors")
                  : view.kind === "references"
                    ? t("Reference check")
                    : view.kind === "tag"
                      ? view.tag
                      : view.name;

/** Whether an item shows in a view. A saved list's filters come from `lists`. */
export function inView(item: Item, view: View, lists: SavedList[] = []): boolean {
  switch (view.kind) {
    case "inbox":
      return item.status === "inbox";
    case "reading":
      return (
        item.status !== null && item.status !== "inbox" && !isOwnWriting(item.kind)
      );
    // Every note and thought, also those still in the inbox.
    case "notes":
      return isOwnWriting(item.kind);
    case "list": {
      const list = lists.find((entry) => entry.name === view.name);
      return list ? inList(item, list) : false;
    }
    case "tag":
      return item.tags.includes(view.tag);
    // A topic shows as a page, not a list: an item opens where it lives.
    case "topic":
    case "topics":
    case "suggestions":
    case "references":
    case "timeline":
    case "people":
    case "places":
    case "person":
    case "place":
    case "concepts":
    case "concept":
    case "authors":
    case "debate":
    case "author":
      return false;
  }
}

/** How many items are in the inbox, on the reading list and among the notes. */
export function viewCounts(
  items: Item[],
): Record<"inbox" | "reading" | "notes", number> {
  const count = (view: View) => items.filter((item) => inView(item, view)).length;
  return {
    inbox: count({ kind: "inbox" }),
    reading: count({ kind: "reading" }),
    notes: count({ kind: "notes" }),
  };
}

const KINDS_OF: Record<ReferenceType, Kind> = {
  article: "article",
  conference: "article",
  book: "book",
  thesis: "book",
  report: "book",
  chapter: "chapter",
  webpage: "webpage",
  other: "article",
};

/** A new item from a work found in Zotero or by its DOI, ISBN, arXiv or PubMed ID. */
export function itemOfReference(ref: Reference | FoundWork): NewItem {
  const ids = "arxiv" in ref ? ref : null;
  return {
    title: ref.title.trim() || t("Untitled"),
    kind: KINDS_OF[ref.type],
    authors: ref.author.length ? ref.author : ref.editor,
    year: ref.year,
    publishedIn: ref.container,
    volume: ref.volume,
    issue: ref.issue,
    pages: ref.pages,
    publisher: ref.publisher,
    doi: ref.doi,
    isbn: ids?.isbn || undefined,
    arxiv: ids?.arxiv || undefined,
    pmid: ids?.pmid || undefined,
    url: ref.url,
  };
}

/** The item a binder has already for a work looked up by this ID, if any. */
export function sameWork(
  items: Item[],
  kind: Lookup["kind"],
  id: string,
): Item | undefined {
  const lower = id.toLowerCase();
  return items.find((item) => {
    switch (kind) {
      case "doi":
        return (
          item.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").toLowerCase() === lower
        );
      case "isbn":
        return item.isbn.replace(/[\s-]/g, "").toUpperCase() === id;
      case "arxiv":
        return item.arxiv.replace(/v\d+$/, "").toLowerCase() === lower;
      case "pubmed":
        return item.pmid === id;
    }
  });
}

/** A web page's title from its address alone: "example.org/library/where-students-read". */
export function titleOfUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = decodeURIComponent(parsed.pathname).replace(/\/+$/, "");
    const last = path.slice(path.lastIndexOf("/") + 1).replace(/\.[a-z0-9]+$/i, "");
    const words = last.replace(/[-_+]+/g, " ").trim();
    const host = parsed.hostname.replace(/^www\./, "");
    return words ? `${words[0].toUpperCase()}${words.slice(1)}` : host;
  } catch {
    return url.trim();
  }
}

/**
 * What a text given to Binder looks up: as anywhere, and a bare number of the length PubMed's IDs
 * have, which can mean nothing else here.
 */
export function typedLookup(text: string): Lookup | null {
  const bare = /^\s*(\d{6,9})\s*$/.exec(text);
  return lookupOf(text) ?? (bare ? { kind: "pubmed", id: bare[1]! } : null);
}

/** An address as typed: "example.org/x" is "https://example.org/x"; null when it is none. */
export function urlOf(text: string): string | null {
  const value = text.trim();
  // A browser reads a bare number as the numbers of a computer: 1 is http://0.0.0.1.
  if (!value || /\s/.test(value) || /^\d+$/.test(value)) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(withScheme);
    return parsed.hostname.includes(".") ? parsed.toString() : null;
  } catch {
    return null;
  }
}
