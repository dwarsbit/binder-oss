import { describe, expect, it } from "vitest";
import type { FoundPaper } from "@scholarkit/contracts";
import { newItemSource, readItem } from "./binder";
import { connectedPapersUrl, inBinder, relatedIdOf } from "./related";

const item = (fields: Parameters<typeof newItemSource>[0]) =>
  readItem("items/x.md", newItemSource(fields, "2026-11-29"));

const paper = (fields: Partial<FoundPaper>): FoundPaper => ({
  type: "article",
  author: [],
  editor: [],
  title: "A paper",
  year: "",
  container: "",
  publisher: "",
  place: "",
  volume: "",
  issue: "",
  pages: "",
  doi: "",
  isbn: "",
  arxiv: "",
  pmid: "",
  url: "",
  openAlexId: "W1",
  freePdf: false,
  detailed: true,
  ...fields,
});

describe("related research", () => {
  it("looks a source up by its DOI, PubMed ID or arXiv ID, and never a note", () => {
    expect(
      relatedIdOf(
        item({ title: "a", kind: "article", doi: "https://doi.org/10.1000/X.1" }),
      ),
    ).toEqual({ idKind: "doi", id: "10.1000/X.1" });
    expect(
      relatedIdOf(item({ title: "b", kind: "article", pmid: "31452104" })),
    ).toEqual({
      idKind: "pubmed",
      id: "31452104",
    });
    expect(
      relatedIdOf(item({ title: "c", kind: "article", arxiv: "1706.03762v5" })),
    ).toEqual({ idKind: "doi", id: "10.48550/arXiv.1706.03762" });
    expect(
      relatedIdOf(item({ title: "d", kind: "book", isbn: "9780201134476" })),
    ).toBeNull();
    expect(
      relatedIdOf(item({ title: "e", kind: "note", doi: "10.1000/1" })),
    ).toBeNull();
  });

  it("knows the papers the binder holds already", () => {
    const items = [
      item({ title: "a", kind: "article", doi: "10.1000/ABC" }),
      item({ title: "b", kind: "article", arxiv: "1706.03762" }),
    ];
    expect(inBinder(items, paper({ doi: "10.1000/abc" }))).toBe(true);
    expect(inBinder(items, paper({ doi: "10.48550/arXiv.1706.03762" }))).toBe(true);
    expect(inBinder(items, paper({ doi: "10.1000/other" }))).toBe(false);
  });

  it("links to Connected Papers by DOI, or by title without one", () => {
    expect(connectedPapersUrl({ doi: "10.1000/a b", title: "x" })).toBe(
      "https://www.connectedpapers.com/api/redirect/doi/10.1000/a%20b",
    );
    expect(connectedPapersUrl({ doi: "", title: "Screen or paper" })).toBe(
      "https://www.connectedpapers.com/search?q=Screen%20or%20paper",
    );
  });
});
