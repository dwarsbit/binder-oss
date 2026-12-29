import { describe, expect, it } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import {
  authorNamed,
  authorsOf,
  isOwnPage,
  maybeSame,
  naturalName,
  ownPagesText,
  readOwnPages,
  sameSpelling,
  shortName,
} from "./authors";
import { itemsOf, newItemSource, setProperties } from "./binder";
import { writeEntityFile } from "./people";

const book = (title: string, authors: string[], more: Record<string, string> = {}) =>
  setProperties(newItemSource({ title, kind: "book" }), { authors, ...more });

const project = (pages: Record<string, string>): Project => ({
  name: "Freedom",
  folders: ["items", "people"],
  pages: { "binder.md": "---\nbinder: 7\n---\n", ...pages },
  files: [],
});
const read = (pages: Record<string, string>) => {
  const binder = project(pages);
  return authorsOf(binder, itemsOf(binder));
};

const ROUSSEAU = {
  "items/Du contrat social.md": book("Du contrat social", ["Rousseau, Jean-Jacques"]),
  "items/The Social Contract.md": book("The Social Contract", ["Rousseau, J.-J."]),
  "items/On Liberty.md": book("On Liberty", ["Mill, John Stuart"]),
};

describe("names", () => {
  it("turns a name around as it is said", () => {
    expect(naturalName("Rousseau, Jean-Jacques")).toBe("Jean-Jacques Rousseau");
    expect(naturalName("King, Martin Luther, Jr.")).toBe("Martin Luther King Jr.");
    expect(naturalName("Aristotle")).toBe("Aristotle");
  });

  it("shortens a name to the last one", () => {
    expect(shortName("Rousseau, Jean-Jacques")).toBe("Rousseau");
    expect(shortName("Simone de Beauvoir")).toBe("Beauvoir");
    expect(shortName("Martin Luther King Jr.")).toBe("King");
    expect(shortName("Plato")).toBe("Plato");
  });

  it("knows one name in two orders", () => {
    expect(sameSpelling("Kant, Immanuel", "Immanuel Kant")).toBe(true);
    expect(sameSpelling("Kant, I.", "Immanuel Kant")).toBe(false);
  });

  it("asks about names that may be one person's, and no others", () => {
    expect(maybeSame("J.-J. Rousseau", "Jean-Jacques Rousseau")).toBe(true);
    expect(maybeSame("Kant", "Immanuel Kant")).toBe(true);
    expect(maybeSame("Plato", "Platon")).toBe(true);
    expect(maybeSame("James Mill", "John Stuart Mill")).toBe(false);
    expect(maybeSame("Jean-Jacques Rousseau", "Henri Rousseau")).toBe(false);
  });
});

describe("the authors of a binder", () => {
  it("lists who wrote the sources and asks about two spellings", () => {
    const authors = read(ROUSSEAU);
    expect(authors.list.map((author) => [author.name, author.items.length])).toEqual([
      ["John Stuart Mill", 1],
      ["J.-J. Rousseau", 1],
      ["Jean-Jacques Rousseau", 1],
    ]);
    expect(authors.questions).toEqual([
      { name: "J.-J. Rousseau", other: "Jean-Jacques Rousseau" },
    ]);
  });

  it("takes the names together that a person's file lists", () => {
    const authors = read({
      ...ROUSSEAU,
      "people/Jean-Jacques Rousseau.md": writeEntityFile("person", undefined, {
        aka: ["J.-J. Rousseau"],
      }),
    });
    expect(authors.list.map((author) => author.name)).toEqual([
      "John Stuart Mill",
      "Jean-Jacques Rousseau",
    ]);
    expect(authors.list[1].items).toHaveLength(2);
    expect(authors.byItem.get("items/The Social Contract.md")).toEqual([
      "Jean-Jacques Rousseau",
    ]);
    expect(authors.questions).toEqual([]);
    expect(authorNamed(authors, "Rousseau, J.-J.")?.name).toBe("Jean-Jacques Rousseau");
  });

  it("doesn't ask again about names you said are different people", () => {
    const authors = read({
      ...ROUSSEAU,
      "people/Jean-Jacques Rousseau.md": writeEntityFile("person", undefined, {
        notSame: ["J.-J. Rousseau"],
      }),
    });
    expect(authors.list).toHaveLength(3);
    expect(authors.questions).toEqual([]);
  });

  it("leaves out who wrote your own notes", () => {
    const authors = read({
      "items/Outline.md": setProperties(
        newItemSource({ title: "Outline", kind: "note" }),
        { authors: ["Someone"] },
      ),
    });
    expect(authors.list).toEqual([]);
  });
});

describe("the author's own pages", () => {
  it("reads a span that may be open", () => {
    expect(readOwnPages("7-244")).toEqual({ from: 7, to: 244 });
    expect(readOwnPages(" 7 – ")).toEqual({ from: 7, to: null });
    expect(readOwnPages("-244")).toEqual({ from: null, to: 244 });
    expect(readOwnPages("-")).toBeNull();
    expect(readOwnPages("244-7")).toBeNull();
    expect(readOwnPages("7, 9")).toBeNull();
    expect(ownPagesText({ from: 7, to: null })).toBe("7-");
  });

  it("counts only the pages in it", () => {
    const [item] = itemsOf(
      project({ "items/A.md": book("A", ["B"], { "author-pages": "7-9" }) }),
    );
    expect([6, 7, 9, 10].map((page) => isOwnPage(item, page))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    // A web page has no page numbers.
    expect(isOwnPage(item, null)).toBe(true);
  });
});
