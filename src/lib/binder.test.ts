import { describe, expect, it } from "vitest";
import {
  authorsShort,
  fileNameFor,
  freeItemPath,
  ownFilePath,
  takesFile,
  itemByline,
  itemsOf,
  kindOfFile,
  newItemSource,
  NO_QUESTION,
  readBinderInfo,
  readItem,
  setProperties,
  sortTags,
  tagCounts,
  thoughtTitle,
  writeBinderAssistant,
  writeBinderInfo,
  zoteroKeyOf,
  zoteroLink,
} from "./binder";

const ARTICLE = `---
title: "Screen or paper: how first-year students read course texts"
kind: article
status: to-read
authors: ["Okafor, Nkem", "Brandt, Sofie"]
year: 2021
published-in: Journal of Higher Education Research
doi: 10.1000/jher.2021.0042
file: Screen or paper.pdf
zotero: zotero://select/library/items/ABCD2345
tags: [survey, laptops]
added: 2026-11-13
---

My notes.
`;

describe("items", () => {
  it("reads an item's properties and notes", () => {
    const item = readItem("items/Screen or paper.md", ARTICLE);
    expect(item).toMatchObject({
      title: "Screen or paper: how first-year students read course texts",
      kind: "article",
      status: "to-read",
      authors: ["Okafor, Nkem", "Brandt, Sofie"],
      year: "2021",
      publishedIn: "Journal of Higher Education Research",
      doi: "10.1000/jher.2021.0042",
      file: "items/Screen or paper.pdf",
      zotero: "zotero://select/library/items/ABCD2345",
      tags: ["survey", "laptops"],
      added: "2026-11-13",
      markdown: "My notes.\n",
    });
    expect(itemByline(item)).toBe("Okafor and Brandt · 2021 · Article");
  });

  it("reads any Markdown file as a note, titled by its file name", () => {
    const item = readItem(
      "Ideas/Questions for my supervisor.md",
      "- Is an e-reader a screen?\n",
    );
    expect(item).toMatchObject({
      title: "Questions for my supervisor",
      kind: "note",
      status: null,
      authors: [],
      file: null,
    });
  });

  it("writes a new item with Binder's properties in order and leaves out empty ones", () => {
    const source = newItemSource(
      {
        title: "Reading compliance in the first year",
        kind: "article",
        authors: ["Hartman, Lea"],
        year: "2019",
        doi: "10.1000/x",
        file: "Reading compliance in the first year.pdf",
        tags: [],
      },
      "2026-11-13",
    );
    expect(source).toBe(`---
title: Reading compliance in the first year
kind: article
status: inbox
authors: ["Hartman, Lea"]
year: 2019
doi: 10.1000/x
file: Reading compliance in the first year.pdf
added: 2026-11-13
---

`);
  });

  it("starts thoughts in the inbox and notes without a status", () => {
    expect(
      readItem("a.md", newItemSource({ title: "A", kind: "thought" })).status,
    ).toBe("inbox");
    expect(
      readItem("b.md", newItemSource({ title: "B", kind: "note" })).status,
    ).toBeNull();
  });

  it("sets and removes properties and keeps lines it doesn't know", () => {
    const source = `---
title: The reading student
kind: book
rating: 4
---

Body
`;
    const changed = setProperties(source, {
      status: "reading",
      year: "2018",
      kind: null,
    });
    expect(changed).toBe(`---
title: The reading student
status: reading
year: 2018
rating: 4
---

Body
`);
    expect(setProperties(changed, { status: "processed" })).toContain(
      "status: processed\n",
    );
  });

  it("round-trips titles and authors that need quotes", () => {
    const source = newItemSource({
      title: "Yes: a study, of 2 parts",
      kind: "book",
      authors: ["de Boer, Anna", "World Health Organization"],
    });
    const item = readItem("items/x.md", source);
    expect(item.title).toBe("Yes: a study, of 2 parts");
    expect(item.authors).toEqual(["de Boer, Anna", "World Health Organization"]);
  });
});

describe("the binder file", () => {
  it("reads and writes the research question and the format version", () => {
    const written = writeBinderInfo(undefined, {
      question: "Do students read less on screen?",
    });
    expect(written).toBe("---\nbinder: 1\n---\n\nDo students read less on screen?\n");
    const project = { name: "Thesis", folders: [], pages: { "binder.md": written } };
    expect(readBinderInfo(project)).toEqual({
      format: 1,
      question: "Do students read less on screen?",
      description: "",
      subQuestions: [],
      keywords: [],
      assistant: true,
    });
    expect(readBinderInfo({ ...project, pages: {} })).toEqual({
      format: 1,
      ...NO_QUESTION,
      assistant: true,
    });
    const later = { ...project, pages: { "binder.md": "---\nbinder: 3\n---\n" } };
    expect(readBinderInfo(later).format).toBe(3);
  });

  it("keeps what goes with the research question, and changes only what is given", () => {
    const pages = (source: string) => ({
      name: "Thesis",
      folders: [],
      pages: { "binder.md": source },
    });
    const about = {
      question: "Do students read less on screen?",
      description: "My thesis: a survey.\n\nAnd a diary study.",
      subQuestions: [
        'What counts as "a screen, or paper"?',
        "How much do they finish, and when?",
      ],
      keywords: ["academic reading", "first-year students"],
    };
    const written = writeBinderInfo("---\nbinder: 2\nlists: []\n---\n\nOld?\n", about);
    expect(written).toBe(
      [
        "---",
        "binder: 2",
        "lists: []",
        'description: "My thesis: a survey.\\n\\nAnd a diary study."',
        'sub-questions: ["What counts as \\"a screen, or paper\\"?", "How much do they finish, and when?"]',
        "keywords: [academic reading, first-year students]",
        "---",
        "",
        "Do students read less on screen?",
        "",
      ].join("\n"),
    );
    expect(readBinderInfo(pages(written))).toMatchObject(about);

    const less = writeBinderInfo(written, { description: " ", subQuestions: [""] });
    expect(readBinderInfo(pages(less))).toMatchObject({
      ...about,
      description: "",
      subQuestions: [],
    });
    expect(less).not.toContain("description");
    expect(less).not.toContain("sub-questions");
  });

  it("keeps the assistant out of a binder and lets it in again", () => {
    const off = writeBinderAssistant(
      "---\nbinder: 1\nmine: 2\n---\n\nQuestion?\n",
      false,
    );
    expect(off).toBe("---\nbinder: 1\nassistant: false\nmine: 2\n---\n\nQuestion?\n");
    const project = { name: "Thesis", folders: [], pages: { "binder.md": off } };
    expect(readBinderInfo(project).assistant).toBe(false);
    expect(writeBinderAssistant(off, true)).toBe(
      "---\nbinder: 1\nmine: 2\n---\n\nQuestion?\n",
    );
    expect(writeBinderAssistant(undefined, false)).toBe(
      "---\nbinder: 1\nassistant: false\n---\n\n",
    );
  });

  it("keeps the assistant away from an item", () => {
    const source = "---\ntitle: A\nkind: article\n---\n";
    expect(readItem("items/A.md", source).assistant).toBe(true);
    const off = setProperties(source, { assistant: "false" });
    expect(off).toContain("assistant: false");
    expect(readItem("items/A.md", off).assistant).toBe(false);
    expect(setProperties(off, { assistant: null })).not.toContain("assistant");
  });

  it("doesn't take the files next to items for items", () => {
    const items = itemsOf({
      name: "T",
      folders: ["items"],
      pages: {
        "items/A.md": "---\ntitle: A\n---\n",
        "items/A.highlights.md": "---\nhighlights-of: A.md\n---\n",
        "items/A.assistant.md": "---\nassistant-of: A.md\n---\n",
        "items/A.jpg.scholarkit-text.md":
          "---\nkind: scholarkit-text\n---\n\nWhiteboard",
      },
    });
    expect(items.map((i) => i.path)).toEqual(["items/A.md"]);
  });
});

describe("names", () => {
  it("names files after titles and finds a free one for the item and its file", () => {
    expect(fileNameFor("Screen or paper: a/b test?")).toBe("Screen or paper a b test");
    const project = {
      name: "Thesis",
      folders: ["items"],
      pages: { "items/Notes.md": "" },
      files: ["items/Paper.pdf"],
    };
    expect(freeItemPath(project, "Notes")).toEqual({
      path: "items/Notes 2.md",
      file: null,
    });
    expect(freeItemPath(project, "Paper", ".pdf")).toEqual({
      path: "items/Paper 2.md",
      file: "items/Paper 2.pdf",
    });
    expect(freeItemPath(project, "Notes", "", "items", "items/Notes.md").path).toBe(
      "items/Notes.md",
    );
  });

  it("names an item's own file after the item, unless another file has that name", () => {
    const project = {
      name: "Thesis",
      folders: ["items"],
      pages: { "items/Paper.md": "", "items/Book.md": "" },
      files: ["items/Book.epub", "items/Paper.pdf"],
    };
    expect(ownFilePath(project, "items/Book.md", ".PDF")).toBe("items/Book.pdf");
    expect(ownFilePath(project, "items/Book.md", ".epub")).toBeNull();
    expect(ownFilePath(project, "items/Book.md", ".epub", "items/Book.epub")).toBe(
      "items/Book.epub",
    );
    expect(
      ownFilePath(project, "items/Paper.md", ".pdf", "items/Other.pdf"),
    ).toBeNull();
    expect(takesFile("article")).toBe(true);
    expect(takesFile("note")).toBe(false);
    expect(takesFile("interview")).toBe(false);
  });

  it("takes a file's kind and title from its name", () => {
    expect(kindOfFile("okafor_brandt-2021.PDF")).toBe("article");
    expect(kindOfFile("week 3.pptx")).toBe("slides");
    expect(kindOfFile("data.csv")).toBe("file");
  });

  it("titles a thought by its first line", () => {
    expect(thoughtTitle("Does an e-reader count?\nAsk my supervisor")).toBe(
      "Does an e-reader count?",
    );
    expect(thoughtTitle("word ".repeat(30)).length).toBeLessThanOrEqual(81);
  });

  it("shortens author lists", () => {
    expect(authorsShort([])).toBe("");
    expect(authorsShort(["Lee, Min"])).toBe("Lee");
    expect(authorsShort(["A, B", "C, D", "E, F"])).toBe("A et al.");
  });
});

describe("tags and Zotero", () => {
  it("counts tags", () => {
    const items = [ARTICLE, ARTICLE.replace("laptops", "paper")].map((s, i) =>
      readItem(`${i}.md`, s),
    );
    expect(tagCounts(items)).toEqual([
      { tag: "laptops", count: 1 },
      { tag: "paper", count: 1 },
      { tag: "survey", count: 2 },
    ]);
  });

  it("sorts tags from A to Z or by use", () => {
    const tags = [
      { tag: "survey", count: 2 },
      { tag: "paper", count: 1 },
      { tag: "laptops", count: 1 },
    ];
    const names = (sort: "name" | "used") => sortTags(tags, sort).map((t) => t.tag);
    expect(names("name")).toEqual(["laptops", "paper", "survey"]);
    expect(names("used")).toEqual(["survey", "laptops", "paper"]);
  });

  it("links to Zotero items", () => {
    expect(zoteroLink("local", "ABCD2345")).toBe(
      "zotero://select/library/items/ABCD2345",
    );
    expect(zoteroLink("groups/42", "X1")).toBe("zotero://select/groups/42/items/X1");
    expect(zoteroKeyOf("zotero://select/groups/42/items/X1")).toBe("X1");
  });

  it("keeps who added an item, and leaves it out otherwise", () => {
    const shared = readItem(
      "items/x.md",
      newItemSource({ title: "On reading", kind: "article", addedBy: "Anna de Boer" }),
    );
    expect(shared.addedBy).toBe("Anna de Boer");
    const own = newItemSource({ title: "On reading", kind: "article" });
    expect(own).not.toContain("added-by");
    expect(readItem("items/y.md", own).addedBy).toBe("");
  });
});

describe("interviews", () => {
  const source = newItemSource(
    {
      title: "Interview with P03",
      kind: "interview",
      recorded: "2026-11-04",
      speakers: ["You", "P03"],
      file: "Interview with P03.transcript.md",
    },
    "2026-11-05",
  );

  it("writes the interview's date and speakers after its status", () => {
    expect(source).toBe(
      [
        "---",
        "title: Interview with P03",
        "kind: interview",
        "status: inbox",
        "recorded: 2026-11-04",
        "speakers: [You, P03]",
        "file: Interview with P03.transcript.md",
        "added: 2026-11-05",
        "---",
        "",
        "",
      ].join("\n"),
    );
    const item = readItem("items/Interview with P03.md", source);
    expect(item).toMatchObject({
      kind: "interview",
      recorded: "2026-11-04",
      speakers: ["You", "P03"],
      file: "items/Interview with P03.transcript.md",
    });
  });

  it("lists a speaker named twice once", () => {
    const merged = setProperties(source, {
      speakers: ["Noor", "Resident", "Resident"],
    });
    expect(readItem("items/Interview with P03.md", merged).speakers).toEqual([
      "Noor",
      "Resident",
    ]);
  });

  it("reads the recording next to it, and writes it after the transcript", () => {
    const kept = setProperties(source, { recording: "Interview with P03.m4a" });
    expect(kept).toContain(
      "file: Interview with P03.transcript.md\nrecording: Interview with P03.m4a\n",
    );
    expect(readItem("items/Interview with P03.md", kept).recording).toBe(
      "items/Interview with P03.m4a",
    );
    expect(readItem("items/Interview with P03.md", source).recording).toBeNull();
  });

  it("keeps the transcript out of the items", () => {
    const items = itemsOf({
      name: "Thesis",
      folders: ["items"],
      pages: {
        "items/Interview with P03.md": source,
        "items/Interview with P03.transcript.md":
          "---\ntranscript-of: Interview with P03.md\n---\n\n[03:12] **You:** Hello.\n",
      },
    });
    expect(items.map((item) => item.path)).toEqual(["items/Interview with P03.md"]);
  });

  it("finds a name free for the item and its transcript", () => {
    const project = {
      name: "Thesis",
      folders: ["items"],
      pages: { "items/Interview with P03.transcript.md": "" },
    };
    expect(freeItemPath(project, "Interview with P03", ".transcript.md")).toEqual({
      path: "items/Interview with P03 2.md",
      file: "items/Interview with P03 2.transcript.md",
    });
  });
});
