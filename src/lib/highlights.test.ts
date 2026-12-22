import { describe, expect, it } from "vitest";
import {
  matchKey,
  missingHighlights,
  placeHighlights,
  highlightsPathOf,
  isHighlightsPath,
  newHighlightId,
  placeHref,
  placeInAddress,
  placeText,
  placeOfHref,
  readHighlights,
  retargetFileLinks,
  writeHighlights,
  type Highlight,
} from "./highlights";
import { itemsOf } from "./binder";

const HIGHLIGHTS: Highlight[] = [
  {
    id: "k3x9q2",
    category: "claim",
    page: 4,
    text: "Students who read on paper remembered more of the argument.",
  },
  {
    id: "q0w8ea",
    category: "quote",
    page: null,
    text: "Reading is “slower” on screen.",
  },
];

describe("highlights", () => {
  it("writes and reads the highlights file", () => {
    const source = writeHighlights("items/Screen or paper.md", HIGHLIGHTS);
    expect(source).toBe(`---
highlights-of: Screen or paper.md
---

- **Claim** · p. 4 · “Students who read on paper remembered more of the argument.” ^k3x9q2
- **Quote** · “Reading is “slower” on screen.” ^q0w8ea
`);
    expect(readHighlights(source).highlights).toEqual(HIGHLIGHTS);
  });

  it("keeps lines and properties it doesn't read", () => {
    const before = `---
highlights-of: Old.md
reviewed: true
---

- **Finding** · p. 2 · “A finding.” ^a1
- A line of my own
`;
    const after = writeHighlights("items/New.md", [], before);
    expect(after).toBe(`---
highlights-of: New.md
reviewed: true
---

- A line of my own
`);
  });

  it("keeps the passage in the work's own numbers", () => {
    const passage: Highlight = {
      id: "p1",
      category: "quote",
      page: 223,
      ref: "A51/B75",
      text: "Thoughts without content are empty.",
      date: "1781",
      event: "First edition",
    };
    const onPage: Highlight = {
      id: "p2",
      category: "claim",
      page: null,
      ref: "I-II, q. 94, a. 2",
      text: "Good is to be done.",
    };
    const source = writeHighlights("items/A.md", [passage, onPage]);
    expect(source).toContain(
      "- **Quote** · p. 223 · ref. A51/B75 · 1781 · First edition · “Thoughts",
    );
    expect(source).toContain("- **Claim** · ref. I-II, q. 94, a. 2 · “Good");
    expect(readHighlights(source).highlights).toEqual([passage, onPage]);
    expect(placeText(passage, "page")).toBe("A51/B75 · p. 223");
    expect(placeText(onPage, "page")).toBe("I-II, q. 94, a. 2");
    // An event called “ref.” of its own is still an event.
    const event = "- **Event** · p. 1 · 1574 · ref. to Leiden · “Text” ^e1";
    expect(readHighlights(event).highlights[0]).toMatchObject({
      date: "1574",
      event: "ref. to Leiden",
    });
  });

  it("names the file after the item and leaves it out of the items", () => {
    expect(highlightsPathOf("items/Screen or paper.md")).toBe(
      "items/Screen or paper.highlights.md",
    );
    expect(isHighlightsPath("items/Screen or paper.highlights.md")).toBe(true);
    const project = {
      name: "Thesis",
      folders: ["items"],
      pages: {
        "items/A.md": "---\ntitle: A\n---\n",
        "items/A.highlights.md": writeHighlights("items/A.md", HIGHLIGHTS),
      },
    };
    expect(itemsOf(project).map((item) => item.path)).toEqual(["items/A.md"]);
  });

  it("makes ids that are not taken", () => {
    const id = newHighlightId(["abc123"]);
    expect(id).toMatch(/^[a-z0-9]{6}$/);
    expect(id).not.toBe("abc123");
  });
});

describe("links to a place in a source", () => {
  it("writes and reads a link to a page and a highlight", () => {
    const href = placeHref("items", {
      file: "items/Screen or paper.pdf",
      page: 4,
      highlight: "k3x9q2",
    });
    expect(href).toBe("Screen%20or%20paper.pdf#page=4&highlight=k3x9q2");
    expect(placeOfHref("items", href)).toEqual({
      file: "items/Screen or paper.pdf",
      page: 4,
      highlight: "k3x9q2",
      text: null,
    });
    expect(placeOfHref("notes", "../items/Screen%20or%20paper.pdf")).toEqual({
      file: "items/Screen or paper.pdf",
      page: null,
      highlight: null,
      text: null,
    });
  });

  it("keeps a link whole when the file's name has parentheses", () => {
    const href = placeHref("items", {
      file: "items/A (copy).pdf",
      page: 1,
      highlight: null,
    });
    expect(href).toBe("A%20%28copy%29.pdf#page=1");
    expect(placeOfHref("items", href)?.file).toBe("items/A (copy).pdf");
    const [[, moved]] = retargetFileLinks(
      { "items/A.md": `[p. 1](${href})` },
      "items/A (copy).pdf",
      "items/B (2).pdf",
    );
    expect(moved).toBe("[p. 1](B%20%282%29.pdf#page=1)");
  });

  it("carries the words of a passage", () => {
    const href = placeHref("items", {
      file: "items/A.pdf",
      page: 2,
      highlight: null,
      text: "students' recall, a week later",
    });
    expect(href).toBe("A.pdf#page=2&text=students%27%20recall%2C%20a%20week%20later");
    expect(placeOfHref("items", href)?.text).toBe("students' recall, a week later");
  });

  it("leaves web links and pages alone", () => {
    expect(placeOfHref("items", "https://example.org/a.pdf")).toBeNull();
    expect(placeOfHref("items", "Notes.md")).toBeNull();
    expect(placeOfHref("", "../outside.pdf")).toBeNull();
  });

  it("points links at a file that moved", () => {
    const pages = {
      "items/A.md": "> “Quote” [p. 4](Old%20name.pdf#page=4&highlight=k3)\n",
      "notes/B.md": "See [the PDF](../items/Old%20name.pdf).\n",
      "items/C.md": "Nothing here.\n",
    };
    expect(
      retargetFileLinks(pages, "items/Old name.pdf", "items/New name.pdf"),
    ).toEqual([
      ["items/A.md", "> “Quote” [p. 4](New%20name.pdf#page=4&highlight=k3)\n"],
      ["notes/B.md", "See [the PDF](../items/New%20name.pdf).\n"],
    ]);
  });
});

describe("highlights in an interview's transcript", () => {
  const TRANSCRIPT = "items/Interview with P03.transcript.md";
  const MARKS: Highlight[] = [
    {
      id: "v3k8pa",
      category: "quote",
      page: 224,
      text: "Only for the exam texts.",
      topics: ["Printing costs"],
    },
    { id: "a0b1c2", category: "quote", page: 0, text: "Hello." },
  ];

  it("places them by the time of their turn, from 00:00", () => {
    const source = writeHighlights(
      "items/Interview with P03.md",
      MARKS,
      undefined,
      "time",
    );
    expect(source).toContain(
      "- **Quote** · t. 03:44 · “Only for the exam texts.” · [[Printing costs]] ^v3k8pa",
    );
    expect(source).toContain("- **Quote** · t. 00:00 · “Hello.” ^a0b1c2");
    expect(readHighlights(source).highlights).toEqual(MARKS);
  });

  it("links to a time in the transcript, and follows such a link", () => {
    const href = placeHref("items", {
      file: TRANSCRIPT,
      page: 224,
      highlight: "v3k8pa",
    });
    expect(href).toBe("Interview%20with%20P03.transcript.md#t=03:44&highlight=v3k8pa");
    expect(placeOfHref("items", href)).toEqual({
      file: TRANSCRIPT,
      page: 224,
      highlight: "v3k8pa",
      text: null,
    });
    // Other Markdown files are notes, not places in a source.
    expect(placeOfHref("items", "Interview%20with%20P03.md")).toBeNull();
  });
});

describe("dated highlights", () => {
  it("keeps the date, the event, people and places on the line", () => {
    const line =
      "- **Event** · p. 168 · 1574-10-03 · Relief of Leiden · “Boisot’s ships reached the starving town on 3 October.” · [[Sieges]] [[people/Louis de Boisot]] [[places/Leiden]] ^v2c7rn";
    const source = `---\nhighlights-of: Towns in revolt.md\n---\n\n${line}\n`;
    const [h] = readHighlights(source).highlights;
    expect(h).toEqual({
      id: "v2c7rn",
      category: "event",
      page: 168,
      text: "Boisot’s ships reached the starving town on 3 October.",
      topics: ["Sieges"],
      people: ["Louis de Boisot"],
      places: ["Leiden"],
      date: "1574-10-03",
      event: "Relief of Leiden",
    });
    expect(writeHighlights("items/Towns in revolt.md", [h])).toContain(line);
  });

  it("reads a date without an event, and on a web page", () => {
    const { highlights } = readHighlights(
      "- **Quote** · 1566-08~ · “within a fortnight” ^a1\n- **Claim** · ..1576 · “x” ^a2\n",
    );
    expect(highlights[0]).toMatchObject({ page: null, date: "1566-08~" });
    expect(highlights[0].event).toBeUndefined();
    expect(highlights[1]).toMatchObject({ date: "..1576" });
  });

  it("writes no event without a date, and keeps · and “ out of it", () => {
    const base = { id: "a1", category: "event" as const, page: 3, text: "t" };
    expect(writeHighlights("a.md", [{ ...base, event: "Siege" }])).toContain(
      "- **Event** · p. 3 · “t” ^a1",
    );
    expect(
      writeHighlights("a.md", [{ ...base, date: "1573", event: "A · “B”" }]),
    ).toContain("- **Event** · p. 3 · 1573 · A B · “t” ^a1");
  });
});

describe("highlights in a new file", () => {
  const mark = (id: string, page: number | null, text: string) => ({
    id,
    category: "quote" as const,
    page,
    text,
  });

  it("compares text without spaces, line breaks, soft hyphens or curly quotes", () => {
    expect(matchKey("Students who “read”\non pa\u00adper")).toBe(
      matchKey('students who "read" on paper'),
    );
  });

  it("moves a highlight to the page that has its text, and keeps the ones it can't find", () => {
    const pages = [
      "Title page",
      "We asked 1,204 first-year\nstudents.",
      "Reading on paper.",
    ];
    const result = placeHighlights(
      [
        mark("a", 2, "We asked 1,204 first-year students."),
        mark("b", 1, "Reading on paper."),
        mark("c", 4, "A sentence the new file hasn't got."),
      ],
      pages,
    );
    expect(result.highlights.map((h) => h.page)).toEqual([2, 3, 4]);
    expect(result.moved).toBe(true);
    expect(result.missing).toEqual(["c"]);
  });

  it("leaves highlights where they are when the file has them there", () => {
    const highlights = [mark("a", 1, "Reading on paper.")];
    expect(placeHighlights(highlights, ["Reading on paper."])).toEqual({
      highlights,
      moved: false,
      missing: [],
    });
  });

  it("looks for a web page's highlights in all of its text", () => {
    const result = placeHighlights(
      [mark("w", null, "where students read")],
      ["A survey of where students read."],
    );
    expect(result.highlights[0].page).toBeNull();
    expect(result.missing).toEqual([]);
  });

  it("names the highlights a file doesn't have on their page", () => {
    const missing = missingHighlights(
      [mark("a", 1, "Reading on paper."), mark("b", 2, "Reading on paper.")],
      ["Reading on paper.", "Something else."],
    );
    expect([...missing]).toEqual(["b"]);
    expect(missingHighlights([mark("a", 1, "Reading on paper.")], [""]).size).toBe(0);
  });
});

describe("a passage in a binder's address", () => {
  it("reads the page, the words and the app a citation check names", () => {
    expect(
      placeInAddress(
        "?item=items%2FOn+Liberty.md&page=6&text=even+opinions&from=cursive",
      ),
    ).toEqual({ page: 6, text: "even opinions", from: "Cursive" });
    expect(
      placeInAddress("?item=items%2FOn+Liberty.md&chapter=3&text=even+opinions&from=x"),
    ).toEqual({ page: 3, text: "even opinions", from: "Scholarkit" });
  });

  it("names no passage without an item or its words", () => {
    expect(placeInAddress("?item=items%2FOn+Liberty.md")).toBeNull();
    expect(placeInAddress("?text=even+opinions")).toBeNull();
  });
});
