import {
  SUGGESTIONS_SOURCES,
  type FoundPaper,
  type Suggestion,
  type SuggestionsRequest,
  type SuggestionsResponse,
} from "@scholarkit/contracts";
import {
  formatProperties,
  parseProperties,
  type Property,
} from "@scholarkit/editor/lib/properties";
import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import { t } from "@scholarkit/i18n";
import type { Item } from "./binder";
import { relatedIdOf } from "./related";

/** The binder.md property that holds the papers hidden from Suggestions. */
export const HIDDEN = "hidden-suggestions";

/** How a suggestion is hidden: its DOI in lower case, else its OpenAlex ID. */
export const suggestionKey = (paper: FoundPaper) =>
  paper.doi.trim().toLowerCase() || paper.openAlexId;

/** The papers hidden from Suggestions, as `hidden-suggestions` in `binder.md` gives them. */
export function hiddenSuggestions(binderSource: string | undefined): string[] {
  const properties = parseProperties(readPage(binderSource ?? "").properties);
  const found = properties.find((p) => p.kind !== "raw" && p.key === HIDDEN);
  if (!found || found.kind === "raw") return [];
  if (found.kind === "list") return found.value;
  const one = String(found.value).trim();
  return one ? [one] : [];
}

/** `binder.md` with one more paper hidden from Suggestions. Its other lines stay as written. */
export function writeHiddenSuggestion(
  binderSource: string | undefined,
  paper: FoundPaper,
): string {
  const page = readPage(binderSource ?? "");
  const properties = parseProperties(page.properties);
  const key = suggestionKey(paper);
  const hidden = hiddenSuggestions(binderSource);
  if (hidden.includes(key)) return binderSource ?? writePage(page);
  const line: Property = { kind: "list", key: HIDDEN, value: [...hidden, key] };
  const at = properties.findIndex((p) => p.kind !== "raw" && p.key === HIDDEN);
  const next =
    at >= 0
      ? properties.map((p, index) => (index === at ? line : p))
      : [...properties, line];
  return writePage({ ...page, properties: formatProperties(next) });
}

/**
 * What the server looks at for Suggestions: the binder's papers by DOI or PubMed ID, the
 * newest first, at most 500. Notes, thoughts and sources without an ID are left out.
 */
export function suggestionSources(items: Item[]): SuggestionsRequest["works"] {
  const seen = new Set<string>();
  const works: SuggestionsRequest["works"] = [];
  const newest = [...items].sort((a, b) => b.added.localeCompare(a.added));
  for (const item of newest) {
    const id = relatedIdOf(item);
    if (!id) continue;
    const key = `${id.idKind}:${id.id.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    works.push({ idKind: id.idKind, id: id.id });
    if (works.length === SUGGESTIONS_SOURCES) break;
  }
  return works;
}

export type SuggestionFilter = "all" | "cited-by" | "cites" | "similar";

/** Whether a suggestion shows under a filter chip. */
export const passes = (suggestion: Suggestion, filter: SuggestionFilter) =>
  filter === "all" ||
  (filter === "cited-by" && suggestion.citedBy > 0) ||
  (filter === "cites" && suggestion.cites > 0) ||
  (filter === "similar" && suggestion.similar > 0);

/** Why a paper is suggested: "Cited by 4 of your sources · Similar to 2 of your sources". */
export function reasonOf(suggestion: Suggestion): string {
  const count = (n: number) => ({ count: n });
  return [
    suggestion.citedBy > 0 &&
      t("Cited by {count} of your sources", count(suggestion.citedBy)),
    suggestion.cites > 0 && t("Cites {count} of your sources", count(suggestion.cites)),
    suggestion.similar > 0 &&
      t("Similar to {count} of your sources", count(suggestion.similar)),
  ]
    .filter((part): part is string => Boolean(part))
    .join(" · ");
}

/** Suggestions keep a day in this browser, for the same papers. */
const KEEP_MS = 24 * 60 * 60 * 1000;

/** A short name for a set of papers, for the kept suggestions. */
export function sourcesKey(works: SuggestionsRequest["works"]): string {
  const text = works
    .map((work) => `${work.idKind}:${work.id.toLowerCase()}`)
    .sort()
    .join("\n");
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `binder-suggestions:${(hash >>> 0).toString(36)}:${works.length}`;
}

/** Suggestions kept for these papers, when less than a day old. */
export function keptSuggestions(
  key: string,
  now = Date.now(),
): SuggestionsResponse | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? "null") as {
      at?: number;
      answer?: SuggestionsResponse;
    } | null;
    if (!kept?.answer || typeof kept.at !== "number" || now - kept.at >= KEEP_MS)
      return null;
    return kept.answer;
  } catch {
    return null;
  }
}

export function keepSuggestions(
  key: string,
  answer: SuggestionsResponse,
  now = Date.now(),
) {
  try {
    localStorage.setItem(key, JSON.stringify({ at: now, answer }));
  } catch {
    // Without storage, Suggestions asks again next time.
  }
}
