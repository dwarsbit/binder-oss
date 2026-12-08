import { readPage } from "./page-file";
import { pageLabel, parentOf } from "./paths";
import { lineWords } from "./search";
import type { SearchEntry } from "./search-engine";

/** `*word*` and `_word_` as the word, leaving a lone `*` or a snake_case name alone. */
function withoutEmphasis(line: string): string {
  return line.replace(
    /(^|[^\p{L}\p{N}*_])([*_])(?=\S)([^*_\n]*?\S)\2(?![\p{L}\p{N}])/gu,
    "$1$3",
  );
}

/** Markdown as the words a page shows, for search: a line per block, a table row as its cells, math and code kept (unlike `plainText`, which counts words). */
export function searchText(markdown: string): string {
  const lines: string[] = [];
  let fence = false;
  // A slide's settings (a `slide` fence) aren't words the page shows.
  let settings = false;
  for (const raw of markdown.split("\n")) {
    const marker = /^\s*(`{3,}|~{3,})\s*(\S*)/.exec(raw);
    if (marker) {
      fence = !fence;
      settings = fence && marker[2] === "slide";
      continue;
    }
    if (fence) {
      if (raw.trim() && !settings) lines.push(raw.trim());
      continue;
    }
    // A table's rule row says nothing; its other rows read as their cells.
    if (/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(raw)) continue;
    const line = /^\s*\|/.test(raw)
      ? raw
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((cell) => lineWords(cell.trim()))
          .join(" · ")
      : lineWords(raw);
    if (line) lines.push(withoutEmphasis(line));
  }
  return lines.join("\n");
}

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
