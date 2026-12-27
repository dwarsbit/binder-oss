import type { CheckedWork, Proposal } from "@scholarkit/assistant";
import { authorsShort, type Item, type ItemChanges, isOwnWriting } from "./binder";

/** The kinds that are published, so that a DOI can be missing. */
const isPublished = (kind: Item["kind"]) =>
  kind === "article" || kind === "book" || kind === "chapter";

/**
 * The binder's works for the reference check: articles, books and chapters, and whatever else
 * has an ID to look it up by. Notes, lectures, interviews and web pages aren't in it.
 */
export function checkedWorks(items: Item[]): CheckedWork[] {
  return items
    .filter(
      (item) =>
        !isOwnWriting(item.kind) &&
        (isPublished(item.kind) || item.doi || item.pmid || item.arxiv),
    )
    .map(checkedWork);
}

export function checkedWork(item: Item): CheckedWork {
  return {
    id: item.path,
    title: item.title,
    about: [authorsShort(item.authors), item.year, item.publishedIn]
      .filter(Boolean)
      .join(" · "),
    author: (item.authors[0] ?? "").split(",")[0]!.trim(),
    year: item.year,
    container: item.publishedIn,
    doi: item.doi,
    arxiv: item.arxiv,
    pmid: item.pmid,
    kind: isPublished(item.kind) ? item.kind : "",
  };
}

/**
 * What an item gets from a proposal the person takes: its DOI, or where and when the published
 * version appeared. The title, the authors, the file and the notes stay as they are.
 */
export function changesFor({ kind, version }: Proposal): ItemChanges {
  if (kind === "doi") return { doi: version.doi };
  return {
    kind:
      version.type === "book" || version.type === "chapter" ? version.type : "article",
    ...(version.year ? { year: version.year } : {}),
    "published-in": version.container,
    volume: version.volume,
    issue: version.issue,
    pages: version.pages,
    publisher: version.publisher,
    doi: version.doi,
  };
}
