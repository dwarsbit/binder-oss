import type { FoundPaper, Suggestion } from "@scholarkit/contracts";
import { describe, expect, it, vi } from "vitest";
import type { Item } from "./binder";
import {
  hiddenSuggestions,
  keepSuggestions,
  keptSuggestions,
  passes,
  reasonOf,
  sourcesKey,
  suggestionSources,
  writeHiddenSuggestion,
} from "./suggestions";

const paper = (doi: string, openAlexId = "W1"): FoundPaper => ({
  type: "article",
  author: [],
  editor: [],
  title: "Reading on screen",
  year: "2017",
  container: "",
  publisher: "",
  place: "",
  volume: "",
  issue: "",
  pages: "",
  doi,
  url: "",
  isbn: "",
  arxiv: "",
  pmid: "",
  openAlexId,
  freePdf: false,
  detailed: true,
});

const item = (path: string, added: string, ids: Partial<Item>): Item =>
  ({
    path,
    title: path,
    kind: "article",
    added,
    doi: "",
    pmid: "",
    arxiv: "",
    ...ids,
  }) as Item;

describe("hidden suggestions", () => {
  it("adds a paper to binder.md once, by DOI or else OpenAlex ID, keeping the other lines", () => {
    const binder = "---\nbinder: 2\ntopics: [Recall]\n---\n\nHow do students read?\n";
    const once = writeHiddenSuggestion(binder, paper("10.1037/XAP0000045"));
    const twice = writeHiddenSuggestion(once, paper("", "W2741809807"));
    expect(hiddenSuggestions(twice)).toEqual(["10.1037/xap0000045", "W2741809807"]);
    expect(twice).toContain("topics:");
    expect(twice).toContain("How do students read?");
    expect(writeHiddenSuggestion(twice, paper("10.1037/xap0000045"))).toBe(twice);
  });
});

describe("suggestionSources", () => {
  it("sends the papers with a DOI or PubMed ID, the newest first, once each", () => {
    expect(
      suggestionSources([
        item("a", "2026-01-01", { doi: "10.1000/a" }),
        item("b", "2026-03-01", { pmid: "123" }),
        item("c", "2026-02-01", { doi: "https://doi.org/10.1000/A" }),
        item("d", "2026-04-01", {}),
        item("e", "2026-05-01", { kind: "note", doi: "10.1000/e" } as Partial<Item>),
      ]),
    ).toEqual([
      { idKind: "pubmed", id: "123" },
      { idKind: "doi", id: "10.1000/A" },
    ]);
  });
});

describe("reasons and filters", () => {
  const entry: Suggestion = {
    paper: paper("10.1/x"),
    citedBy: 4,
    cites: 0,
    similar: 2,
  };
  it("says why a paper is here", () => {
    expect(reasonOf(entry)).toBe(
      "Cited by 4 of your sources · Similar to 2 of your sources",
    );
  });
  it("shows a paper under the chips that fit it", () => {
    expect(
      ["all", "cited-by", "cites", "similar"].map((f) => passes(entry, f as never)),
    ).toEqual([true, true, false, true]);
  });
});

describe("kept suggestions", () => {
  it("keeps an answer a day for the same papers, in any order", () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    });
    const works = [
      { idKind: "doi" as const, id: "10.1/a" },
      { idKind: "pubmed" as const, id: "123" },
    ];
    const key = sourcesKey(works);
    expect(sourcesKey([...works].reverse())).toBe(key);
    keepSuggestions(key, { suggestions: [], known: 2 }, 1000);
    expect(keptSuggestions(key, 1000 + 60_000)).toEqual({ suggestions: [], known: 2 });
    expect(keptSuggestions(key, 1000 + 24 * 3600_000)).toBeNull();
    vi.unstubAllGlobals();
  });
});
