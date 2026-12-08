import { readPage } from "./page-file";
import { pageLabel, parentOf } from "./paths";
import type { SearchEntry } from "@scholarkit/search";
import { searchText } from "@scholarkit/search/text";

export { searchText };

/** A project's pages as entries for search, one a page: Cursive's search. */
export function pageEntries(pages: Record<string, string>): SearchEntry[] {
  return Object.entries(pages).map(([path, source]) => ({
    id: path,
    item: path,
    scope: "pages",
    place: { kind: "notes" },
    title: pageLabel(path, source),
    byline: parentOf(path),
    meta: parentOf(path),
    text: searchText(readPage(source).markdown),
  }));
}
