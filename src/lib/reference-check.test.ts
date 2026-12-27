import { describe, expect, it } from "vitest";
import { readItem, setProperties } from "./binder";
import { changesFor, checkedWorks } from "./reference-check";

const item = (path: string, fields: string) =>
  readItem(path, `---\n${fields}\n---\n\n# ${path.replace(/\.md$/, "")}\n`);

describe("checkedWorks", () => {
  it("takes articles, books and chapters, and what has an ID", () => {
    const works = checkedWorks([
      item(
        "Defaults.md",
        'kind: article\nauthors: ["Johnson, Eric J.", "Goldstein, Daniel"]\nyear: 2003\npublished-in: Science',
      ),
      item("Nudge.md", "kind: book"),
      item("A page.md", "kind: webpage"),
      item("A dataset page.md", "kind: webpage\ndoi: 10.5281/zenodo.1"),
      item("An idea.md", "kind: thought"),
      item("Interview with Ana.md", "kind: interview"),
    ]);
    expect(works.map((work) => [work.id, work.kind])).toEqual([
      ["Defaults.md", "article"],
      ["Nudge.md", "book"],
      ["A dataset page.md", ""],
    ]);
    expect(works[0]).toMatchObject({
      about: "Johnson and Goldstein · 2003 · Science",
      author: "Johnson",
      year: "2003",
      container: "Science",
    });
  });
});

describe("changesFor", () => {
  const version = {
    type: "article",
    author: ["DellaVigna, Stefano"],
    editor: [],
    title: "RCTs to Scale",
    year: "2022",
    container: "Econometrica",
    publisher: "The Econometric Society",
    place: "",
    volume: "90",
    issue: "1",
    pages: "81–116",
    doi: "10.3982/ecta18709",
    url: "",
    isbn: "",
    arxiv: "",
    pmid: "",
  };
  const source =
    "---\ntitle: RCTs to scale\nkind: article\nyear: 2020\npublished-in: NBER\ndoi: 10.3386/w27594\nfile: a.pdf\n---\nMy notes.\n";

  it("adds only the DOI", () => {
    expect(changesFor({ kind: "doi", version })).toEqual({ doi: "10.3982/ecta18709" });
  });

  it("takes over where a published version appeared, and keeps the rest", () => {
    const next = setProperties(source, changesFor({ kind: "published", version }));
    expect(readItem("items/a.md", next)).toMatchObject({
      title: "RCTs to scale",
      year: "2022",
      publishedIn: "Econometrica",
      volume: "90",
      doi: "10.3982/ecta18709",
      file: "items/a.pdf",
      markdown: "My notes.\n",
    });
  });
});
