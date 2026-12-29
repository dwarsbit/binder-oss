import { beforeEach, describe, expect, it } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { withProposedResponses, writeAssistant } from "./assistant/file";
import { authorsOf } from "./authors";
import { itemsOf, newItemSource, setProperties } from "./binder";
import { conceptSources } from "./concepts";
import {
  asWritten,
  canAnswer,
  debateOf,
  exchangeOf,
  filterDebate,
  mainAnswer,
  partnersOf,
  periodsOf,
  suggestWork,
  threadsOf,
  worksIn,
  worksOf,
  type Reply,
} from "./debate";
import { debateCsv, debateMarkdown, exchangeMaps } from "./debate-export";
import { findNames, nameIndexOf } from "./debate-names";
import { readHighlights, writeHighlights, type Highlight } from "./highlights";

const work = (
  title: string,
  author: string | string[],
  dated: string,
  more: Record<string, string | string[]> = {},
) =>
  setProperties(newItemSource({ title, kind: "book" }), {
    authors: [author].flat(),
    dated: dated || null,
    file: `${title}.pdf`,
    ...more,
  });

const PAGES: Record<string, string> = {
  "binder.md": "---\nbinder: 8\n---\n",
  "items/Ethics of Belief.md": work("The Ethics of Belief", "Clifford, W. K.", "1877"),
  "items/Will to Believe.md": work("The Will to Believe", "James, William", "1896"),
  "items/Pragmatism.md": work("Pragmatism", "James, William", "1907", {
    topics: ["Truth"],
  }),
  "items/Transatlantic Truth.md": work(
    "Transatlantic Truth",
    "Russell, Bertrand",
    "1908",
  ),
  "items/Meaning of Truth.md": work("The Meaning of Truth", "James, William", "1909"),
};
const TEXT: Record<string, string[]> = {
  "Will to Believe": ["Clifford writes that belief is desecrated. He is wrong."],
  Pragmatism: ["Henry James is my brother. Russell hasn’t written on this yet."],
  "Transatlantic Truth": [
    "In The Will to Believe, James asks for a right to believe.",
    "Mr. James holds, in Pragmatism, that truth is what works. In Pragmatism he says so often.",
    "James’s theory of truth is to be condemned. Henry James would agree.",
  ],
  "Meaning of Truth": ["Mr. Russell fails to see our position. I, James, know it."],
};

const passage = (
  id: string,
  page: number,
  text: string,
  response: Highlight["response"],
): Highlight => ({ id, category: "response", page, text, response });

function setUp(
  marks: Record<string, Highlight[]> = {},
  more: Record<string, string> = {},
) {
  const pages = { ...PAGES, ...more };
  for (const [name, list] of Object.entries(marks))
    pages[`items/${name}.highlights.md`] = writeHighlights(`items/${name}.md`, list);
  const project: Project = { name: "Truth", folders: ["items"], pages, files: [] };
  const items = itemsOf(project);
  const authors = authorsOf(project, items);
  const text = Object.fromEntries(
    Object.keys(PAGES)
      .slice(1)
      .map((path) => {
        const name = path.slice(6, -3);
        return [
          `items/${items.find((item) => item.path === path)!.title}.pdf`,
          { hash: name, pages: TEXT[name] ?? ["Nobody is named here."] },
        ];
      }),
  );
  const sources = conceptSources(project, items, text as never);
  const index = nameIndexOf(authors);
  const debate = debateOf(project, items, authors, sources, index);
  return { project, items, authors, sources, index, debate };
}

const OBJECTS = passage("a1", 3, "James’s theory of truth is to be condemned.", {
  does: "objects",
  to: "items/Pragmatism",
  short: "Useful isn’t true",
});
const REPLY = passage("b1", 1, "Mr. Russell fails to see our position.", {
  does: "objects",
  to: "Transatlantic Truth",
});
const AGREES = passage("a2", 1, "I agree with this part.", {
  does: "agrees",
  to: "items/Pragmatism",
});

const say = (debate: ReturnType<typeof setUp>["debate"]) =>
  debate.links.map(
    ({ from, to, answers, named }) =>
      `${from.item.title} > ${to.item.title}: ${answers.map((a) => a.does).join(" ")} ${named.length}`,
  );

describe("who names whom", () => {
  let base: ReturnType<typeof setUp>;
  beforeEach(() => {
    base = setUp();
  });

  it("links a source to the work it names, never to a later one", () => {
    expect(say(base.debate)).toEqual([
      "The Will to Believe > The Ethics of Belief:  1",
      "Transatlantic Truth > The Will to Believe:  1",
      "Transatlantic Truth > Pragmatism:  2",
      "The Meaning of Truth > Transatlantic Truth:  1",
    ]);
  });

  it("passes over others with the same last name", () => {
    const { index } = base;
    const names = (text: string) =>
      findNames([text], false, index).uses.map(({ who }) => who);
    expect(names("As Henry James wrote.")).toEqual([]);
    expect(names("As H. James wrote.")).toEqual([]);
    expect(names("As W. James wrote.")).toEqual(["William James"]);
    expect(names("As James Ward wrote.")).toEqual([]);
    expect(names("As Professor James wrote.")).toEqual(["William James"]);
    expect(names("that, whatever WILLIAM JAMES' “PRAGMATISM” we mean")).toEqual([]);
    expect(names("It was of a russell colour.")).toEqual([]);
    expect(names("James, 12, 34, 56, Russell, 77, 78, 90")).toEqual([]);
  });

  it("tells two authors by one last name apart by their full names", () => {
    const { index } = setUp(
      {},
      {
        "items/Portrait.md": work("Portrait", "James, Henry", "1881"),
      },
    );
    const names = (text: string) =>
      findNames([text], false, index).uses.map(({ who }) => who);
    expect(names("James wrote it.")).toEqual([]);
    expect(names("Henry James wrote it, not William James.")).toEqual([
      "Henry James",
      "William James",
    ]);
  });

  it("finds the genitive of languages that write it with an s", () => {
    const found = (ending: boolean) =>
      findNames(["Das ist Russells Lehre."], false, base.index, undefined, ending).uses;
    expect(found(true)).toHaveLength(1);
    expect(found(false)).toHaveLength(0);
  });

  it("skips pages that aren't the author's own", () => {
    const { debate } = setUp(
      {},
      {
        "items/Will to Believe.md": work(
          "The Will to Believe",
          "James, William",
          "1896",
          {
            "author-pages": "2-",
          },
        ),
      },
    );
    expect(say(debate).join()).not.toContain("Ethics of Belief");
  });
});

describe("responses", () => {
  it("are written to the file and read back", () => {
    const list = [
      OBJECTS,
      AGREES,
      passage("c3", 2, "No work.", { does: "builds", to: "" }),
    ];
    const source = writeHighlights("items/Transatlantic Truth.md", list);
    expect(source).toContain(
      "- **Response** · p. 3 · objects to [[items/Pragmatism]] · Useful isn’t true · “James’s theory of truth is to be condemned.” ^a1",
    );
    expect(source).toContain("- **Response** · p. 2 · builds on · “No work.” ^c3");
    expect(readHighlights(source).highlights).toEqual(list);
  });

  it("keep a passage number, topics and people", () => {
    const full: Highlight = {
      ...OBJECTS,
      ref: "1098a7",
      topics: ["Truth"],
      people: ["William James"],
    };
    const source = writeHighlights("items/A.md", [full]);
    expect(readHighlights(source).highlights).toEqual([full]);
  });

  it("keep their place on the timeline", () => {
    const dated: Highlight = { ...OBJECTS, date: "1907-05", event: "The lectures" };
    const source = writeHighlights("items/A.md", [dated]);
    expect(source).toContain("· p. 3 · 1907-05 · The lectures · objects to [[");
    expect(readHighlights(source).highlights).toEqual([dated]);
    const { event: _event, ...bare } = dated;
    void _event;
    expect(readHighlights(writeHighlights("items/A.md", [bare])).highlights).toEqual([
      bare,
    ]);
  });

  it("leave a line Binder can't read as it is", () => {
    const line = "- **Response** · p. 2 · doubts [[items/Pragmatism]] · “Hm.” ^zz";
    const source = `---\nhighlights-of: A.md\n---\n\n${line}\n`;
    expect(readHighlights(source)).toEqual({ highlights: [], other: [line] });
    expect(writeHighlights("items/A.md", [], source)).toContain(line);
  });

  it("make lines, and take the place of the name in the same sentence", () => {
    const { debate } = setUp({
      "Transatlantic Truth": [OBJECTS, AGREES],
      "Meaning of Truth": [REPLY],
    });
    expect(say(debate)).toEqual([
      "The Will to Believe > The Ethics of Belief:  1",
      "Transatlantic Truth > The Will to Believe:  1",
      "Transatlantic Truth > Pragmatism: agrees objects 1",
      "The Meaning of Truth > Transatlantic Truth: objects 0",
    ]);
    const link = debate.links[2];
    expect(link.answers.map((a) => a.inPart)).toEqual([true, false]);
    expect(mainAnswer(link)?.does).toBe("objects");
  });

  it("that the assistant proposes are there, as proposed", () => {
    const note = withProposedResponses(
      { model: "m", provider: "p", written: "2026-12-29", proposal: {}, parts: [] },
      [OBJECTS],
    );
    const { debate } = setUp(
      {},
      {
        "items/Transatlantic Truth.assistant.md": writeAssistant(
          "items/Transatlantic Truth.md",
          note,
        ),
      },
    );
    expect(debate.links[2].answers.map((a) => a.proposed)).toEqual([true]);
  });

  it("can be to a work that has no name in the text, or to none", () => {
    const { debate } = setUp({
      "Transatlantic Truth": [
        passage("x", 1, "Somewhere.", { does: "builds", to: "items/Ethics of Belief" }),
        passage("y", 1, "Nowhere.", { does: "builds", to: "Gone" }),
      ],
    });
    expect(debate.links.flatMap((l) => l.answers).map((a) => a.to.who)).toEqual([
      "Clifford",
    ]);
  });
});

describe("the debate", () => {
  const { debate, project, items, authors, sources, index } = setUp({
    "Transatlantic Truth": [AGREES, OBJECTS],
    "Meaning of Truth": [REPLY],
    Pragmatism: [
      { id: "p1", category: "claim", page: 1, text: "Truth is what works." },
    ],
  });

  it("filters by author, topic and period", () => {
    const from = (filter: Parameters<typeof filterDebate>[1]) =>
      filterDebate(debate, filter).links.map((l) => l.from.item.title);
    expect(from({ author: "W. K. Clifford" })).toEqual(["The Will to Believe"]);
    expect(from({ topic: "Truth" })).toEqual(["Transatlantic Truth"]);
    expect(from({ from: 1900, to: 1908 })).toEqual([
      "Transatlantic Truth",
      "Transatlantic Truth",
    ]);
    expect(periodsOf(worksIn(debate.links))).toEqual([
      { from: 1870, to: 1879 },
      { from: 1890, to: 1899 },
      { from: 1900, to: 1909 },
    ]);
  });

  it("reads as conversations, with every answer once", () => {
    const threads = threadsOf(debate);
    const read = (replies: Reply[]): unknown[] =>
      replies.map((r) =>
        r.replies.length
          ? [`${r.link.from.who} ${r.answer?.does ?? "names"}`, ...read(r.replies)]
          : `${r.link.from.who} ${r.answer?.does ?? "names"}`,
      );
    expect(threads.map((t) => [t.work.item.title, ...read(t.replies)])).toEqual([
      ["The Ethics of Belief", ["James names", "Russell names"]],
      ["Pragmatism", "Russell agrees", ["Russell objects", "James objects"]],
    ]);
    expect(threads[1]).toMatchObject({ answers: 2, authors: 1 });
  });

  it("follows two authors, the claims that are answered first", () => {
    const marks = (path: string) =>
      readHighlights(project.pages[path.replace(/\.md$/, ".highlights.md")] ?? "")
        .highlights;
    const { turns, named } = exchangeOf(
      debate,
      "William James",
      "Bertrand Russell",
      marks,
    );
    expect(turns.map((t) => `${t.who} ${t.answer?.does ?? "claim"}`)).toEqual([
      "William James claim",
      "Bertrand Russell agrees",
      "Bertrand Russell objects",
      "William James objects",
    ]);
    expect(named).toHaveLength(2);
  });

  it("says whom an author answers and who answers them", () => {
    const { answers, answeredBy } = partnersOf(debate, "William James");
    expect(answers).toEqual([
      { name: "Bertrand Russell", does: [{ does: "objects", count: 1 }], named: 0 },
      { name: "W. K. Clifford", does: [], named: 1 },
    ]);
    expect(answeredBy).toEqual([
      {
        name: "Bertrand Russell",
        does: [
          { does: "agrees", count: 1 },
          { does: "objects", count: 1 },
        ],
        named: 2,
      },
    ]);
  });

  it("suggests the work a passage answers", () => {
    const works = worksOf(items, authors);
    const from = works.find((w) => w.item.title === "Transatlantic Truth")!;
    const source = sources.find((s) => s.item.path === from.path)!;
    const suggest = (text: string) => {
      const found = suggestWork(source, from, works, index, text);
      return found && [found.to.item.title, found.why];
    };
    expect(suggest("In The Will to Believe, James says so.")).toEqual([
      "The Will to Believe",
      "passage",
    ]);
    expect(suggest("It doesn’t work.")).toEqual(["Pragmatism", "source"]);
    expect(works.filter((w) => canAnswer(from, w)).map((w) => w.who)).toEqual([
      "Clifford",
      "James",
      "James",
    ]);
  });

  it("finds a sentence as its page has it", () => {
    expect(
      asWritten(
        "He said:\nthe prag-\nmatist  theory\u00ad fails. So.",
        "the pragmatist theory fails.",
      ),
    ).toBe("the prag- matist theory\u00ad fails.");
    expect(asWritten("Something else.", "Not there")).toBe("Not there");
  });
});

describe("the debate as files", () => {
  const proposed = passage("p1", 2, "In Pragmatism he says so often.", {
    does: "builds",
    to: "items/Pragmatism",
  });
  const claim: Highlight = {
    id: "c1",
    category: "claim",
    page: 1,
    text: "Truth is what works.",
  };
  const made = () => {
    const note = withProposedResponses(
      {
        model: "",
        provider: "",
        written: "",
        proposal: {},
        parts: [],
      },
      [proposed],
    );
    return setUp(
      {
        Pragmatism: [claim],
        "Transatlantic Truth": [{ ...OBJECTS, topics: ["Truth"] }, AGREES],
        "Meaning of Truth": [REPLY],
      },
      {
        "items/Transatlantic Truth.assistant.md": writeAssistant(
          "items/Transatlantic Truth.md",
          note,
        ),
      },
    );
  };

  it("lists each response in a table, without what is only proposed", () => {
    const rows = debateCsv(made().debate).trim().split("\r\n");
    expect(rows[0]).toMatch(/^year,author,source,page,does,/);
    expect(rows.find((row) => row.includes("Useful isn’t true"))).toBe(
      "1908,Bertrand Russell,Transatlantic Truth,p. 3,objects to,William James,Pragmatism,1907,Useful isn’t true,James’s theory of truth is to be condemned.,Truth,1",
    );
    expect(rows.some((row) => row.includes(",names,"))).toBe(true);
    expect(rows.join("\n")).not.toContain("builds on");
  });

  it("writes the conversations as Markdown", () => {
    const text = debateMarkdown(made().debate, {
      title: "Debate",
      does: (answer) => answer.does,
      named: (link) => `names ${link.to.who}`,
    });
    expect(text).toContain("## James, *Pragmatism*, 1907");
    expect(text).toContain(
      "- **Russell 1908** objects: Useful isn’t true. “James’s theory of truth is to be condemned.” (Russell, p. 3)",
    );
    expect(text).not.toContain("builds");
  });

  it("makes an argument map of what two authors say", () => {
    const { debate, project } = made();
    const marks = (path: string) =>
      readHighlights(project.pages[path.replace(/\.md$/, ".highlights.md")] ?? "")
        .highlights;
    const maps = exchangeMaps(
      exchangeOf(debate, "William James", "Bertrand Russell", marks),
    );
    expect(maps).toContain("## James, Pragmatism, 1907");
    expect(maps).toContain("Truth is what works.");
    expect(maps).toMatch(/- .*Useful isn’t true/);
    expect(maps).toMatch(/\+ .*I agree with this part\./);
    expect(maps).toMatch(/- .*Mr\. Russell fails to see our position\./);
  });
});
