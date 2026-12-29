import { describe, expect, it, vi } from "vitest";
import type { ToolOutcome } from "@scholarkit/assistant";
import { NO_QUESTION, readItem, type Item } from "../binder";
import {
  conceptUses,
  EMPTY_USES,
  matcherOf,
  sourceDate,
  type ConceptSource,
} from "../concepts";
import type { Answer, Debate, DebateLink, Work } from "../debate";
import type { Highlight } from "../highlights";
import {
  binderKit,
  newNumbering,
  systemPrompt,
  userMessage,
  type BinderCard,
  type BinderHost,
} from "./tools";

const item = (path: string, properties: string, body = ""): Item =>
  readItem(path, `---\n${properties}\n---\n\n${body}`);

const ROOFS = item(
  "items/Green roofs.md",
  "kind: article\nauthors: Santamouris, Mat\nyear: 2014\nfile: Green roofs.pdf\ntags: heat",
  "My notes on roofs.",
);
const STREETS = item(
  "items/Street level.md",
  "kind: article\nauthors: Sailor, David\nyear: 2012\nfile: Street level.pdf",
);
const PRIVATE = item(
  "items/Diary.md",
  "kind: article\nfile: Diary.pdf\nassistant: false",
  "Private.",
);
const THOUGHT = item(
  "items/Idea.md",
  "kind: thought\nstatus: inbox",
  "Roofs and trees?",
);

const TEXTS: Record<string, string[]> = {
  "items/Green roofs.pdf": [
    "Field studies in Athens show large effects. On days above 35 °C, the surface of an extensive green roof stayed between 25 and 30 degrees cooler than a conventional bitumen roof.",
    "Water supply is the main limit. When the substrate dried out, evapotranspiration fell sharply and the roofs lost most of their cooling advantage within a week.",
  ],
  "items/Street level.pdf": [
    "Simulations for a full city block found that greening every roof lowers the pedestrian-level air temperature by 0.3 to 0.8 °C.",
  ],
  "items/Diary.pdf": ["Roofs are cooler in my private diary."],
};

function host(overrides: Partial<BinderHost> = {}): BinderHost {
  const highlights: Record<string, Highlight[]> = {};
  return {
    items: () => [ROOFS, STREETS, PRIVATE, THOUGHT],
    allowed: (entry) => entry.assistant,
    about: () => ({
      ...NO_QUESTION,
      question: "How much do green roofs cool a city?",
    }),
    highlights: (path) => highlights[path] ?? [],
    topics: () => [],
    pagesOf: async (entry) => (entry.file ? (TEXTS[entry.file] ?? null) : null),
    canRead: (entry) => entry.assistant && Boolean(entry.file),
    ...overrides,
  };
}

async function run(kit: ReturnType<typeof binderKit>, name: string, args: object) {
  const tool = kit.get(name);
  if (!tool) throw new Error(`no tool ${name}`);
  const out = await tool.run(args as Record<string, unknown>);
  return typeof out === "string"
    ? { result: out, attachment: undefined }
    : (out as ToolOutcome<BinderCard>);
}

describe("Binder's tools", () => {
  it("list the items, without the ones the assistant is kept away from", async () => {
    const kit = binderKit(host(), newNumbering());
    const { result } = await run(kit, "list_items", {});
    expect(result).toContain("items/Green roofs.md");
    expect(result).toContain("has text");
    expect(result).not.toContain("Diary");
    expect((await run(kit, "list_items", { view: "inbox" })).result).toContain(
      "items/Idea.md",
    );
    expect((await run(kit, "list_items", { tag: "heat" })).result).not.toContain(
      "Street level",
    );
    await expect(run(kit, "read_item", { path: "items/Diary.md" })).rejects.toThrow(
      "may read",
    );
  });

  it("search every source, the best passage first", async () => {
    const kit = binderKit(host(), newNumbering());
    const { result } = await run(kit, "search_sources", {
      query: "pedestrian air temperature",
    });
    expect(result).toMatch(/^Searched 2 sources/);
    expect(result.split("\n\n")[1]).toContain("[items/Street level.md]");
    expect(result).not.toContain("private diary");
  });

  it("check quotes word for word, and number them once", async () => {
    const numbers = newNumbering();
    const kit = binderKit(host(), numbers);
    const quote =
      "stayed between 25 and 30 degrees cooler than a conventional bitumen roof";
    const first = await run(kit, "quote", { path: ROOFS.path, quote });
    expect(first.result).toBe("Checked. Cite it as [1].");
    expect(first.attachment).toMatchObject({
      type: "quote",
      n: 1,
      page: 1,
      source: "Santamouris · 2014 · p. 1",
    });
    const second = await run(kit, "quote", {
      path: STREETS.path,
      quote: "lowers the pedestrian-level air temperature by 0.3 to 0.8 °C",
    });
    expect(second.result).toContain("[2]");
    // Cited again: the same number, its card under the new answer too.
    const again = await run(kit, "quote", { path: ROOFS.path, quote });
    expect(again.result).toContain("[1]");
    expect(numbers.quotes).toHaveLength(2);
    const wrong = await run(kit, "quote", {
      path: ROOFS.path,
      quote: "green roofs cool the whole city by ten degrees every day",
    });
    expect(wrong.result).toMatch(/^Not found word for word/);
    expect(wrong.attachment).toBeUndefined();
  });

  it("propose only the properties that change", async () => {
    const kit = binderKit(host(), newNumbering());
    const { attachment } = await run(kit, "propose_properties", {
      path: ROOFS.path,
      year: "2014",
      title: "Green roofs and the urban heat island",
      tags: ["heat", "roofs"],
    });
    expect(attachment).toMatchObject({
      type: "properties",
      id: 1,
      changes: [
        {
          field: "title",
          before: "Green roofs",
          after: "Green roofs and the urban heat island",
        },
        { field: "tags", after: "roofs" },
      ],
    });
    expect(
      (await run(kit, "propose_properties", { path: ROOFS.path, year: "2014" })).result,
    ).toMatch(/^Nothing to change/);
  });

  it("propose highlights that are in the source, and leave out the others", async () => {
    const kit = binderKit(host(), newNumbering());
    const { result, attachment } = await run(kit, "propose_highlights", {
      path: ROOFS.path,
      highlights: [
        {
          quote: "the roofs lost most of their cooling advantage within a week",
          category: "finding",
        },
        { quote: "this sentence is nowhere in the source at all", category: "claim" },
      ],
    });
    expect(result).toContain("1 were left out");
    expect(attachment).toMatchObject({
      type: "highlights",
      highlights: [{ category: "finding", page: 2 }],
    });
  });

  it("propose an argument map, linking only the claims whose words are in the source", async () => {
    const kit = binderKit(host(), newNumbering());
    const { result, attachment } = await run(kit, "propose_argument_map", {
      path: ROOFS.path,
      title: "Do green roofs cool?",
      claims: [
        { id: "c", text: "Green roofs cool buildings in summer." },
        {
          id: "r1",
          parent: "c",
          relation: "reason",
          text: "Green roofs stay far cooler than bitumen.",
          quote:
            "stayed between 25 and 30 degrees cooler than a conventional bitumen roof",
        },
        {
          id: "o1",
          parent: "c",
          relation: "objection",
          text: "Without water they stop cooling.",
          quote: "the roofs lost all of their cooling at once",
        },
        {
          id: "u",
          parent: "c",
          text: "A cooler roof makes a cooler building.",
          unstated: true,
        },
      ],
    });
    expect(result).toContain("1 of 3 stated claims link to the source");
    expect(attachment).toMatchObject({ type: "argument", linked: 1, stated: 3 });
    const argdown = (attachment as { argdown: string }).argdown;
    expect(argdown).toContain("# Do green roofs cool?");
    expect(argdown).toContain(
      "[Santamouris 2014, p. 1](Green%20roofs.pdf#page=1&text=",
    );
    expect(argdown).toContain(
      "<- [Without water they stop]: Without water they stop cooling.\n",
    );
    expect(argdown).toContain("A cooler roof makes a cooler building. #unstated");
  });

  it("read a topic, and propose topics for highlights and items", async () => {
    const marks: Highlight[] = [
      {
        id: "h1",
        category: "finding",
        page: 2,
        text: "the roofs lost most of their cooling advantage within a week",
        topics: ["Cooling"],
      },
      {
        id: "h2",
        category: "claim",
        page: 1,
        text: "Field studies in Athens show large effects.",
      },
    ];
    const kit = binderKit(
      host({
        highlights: (path) => (path === ROOFS.path ? marks : []),
        topics: () => [
          { name: "Cooling", about: "How much roofs cool", notes: "My notes" },
        ],
      }),
      newNumbering(),
    );
    const read = await run(kit, "read_topic", { name: "cooling" });
    expect(read.result).toContain("Covers: How much roofs cool");
    expect(read.result).toContain("My notes");
    expect(read.result).toContain("[h1] (finding, page 2)");
    expect(read.result).not.toContain("[h2]");
    expect((await run(kit, "list_topics", {})).result).toContain(
      "Cooling (How much roofs cool): 1 items, 1 highlights",
    );
    const { attachment } = await run(kit, "propose_topics", {
      entries: [
        { path: ROOFS.path, highlight: "h1", topics: ["Cooling"] },
        { path: ROOFS.path, highlight: "h2", topics: ["Cooling", "[[Field work]]"] },
        { path: STREETS.path, topics: ["Cooling"] },
        { path: PRIVATE.path, topics: ["Cooling"] },
      ],
    });
    expect(attachment).toMatchObject({
      type: "topics",
      entries: [
        {
          path: ROOFS.path,
          highlight: { id: "h2" },
          topics: ["Cooling", "Field work"],
        },
        { path: STREETS.path, highlight: null, topics: ["Cooling"] },
      ],
    });
  });

  it("say which topic a question is about", () => {
    expect(
      userMessage("What do they say?", {
        item: null,
        selection: null,
        topic: "Cooling",
      }),
    ).toBe(
      'The question is about the topic "Cooling": read it with read_topic first.\n\nWhat do they say?',
    );
  });

  it("offer the account's tools only with an account, and look up through it", async () => {
    expect(binderKit(host(), newNumbering()).get("find_papers")).toBeUndefined();
    const searchPapers = vi.fn(async () => ({
      works: [
        {
          type: "article" as const,
          author: ["Clinton, Virginia"],
          editor: [],
          title: "Reading from paper compared to screens",
          year: "2019",
          container: "Journal of Research in Reading",
          publisher: "",
          place: "",
          volume: "",
          issue: "",
          pages: "",
          doi: "10.1111/1467-9817.12269",
          url: "",
          isbn: "",
          arxiv: "",
          pmid: "",
          openAlexId: "W1",
          freePdf: true,
          detailed: true,
        },
      ],
    }));
    const freePdfs = vi.fn(async () => ["https://example.org/a.pdf"]);
    const kit = binderKit(
      host({ searchPapers, freePdfs, lookUp: async () => null }),
      newNumbering(),
    );
    const papers = await run(kit, "find_papers", { query: "paper screens" });
    expect(searchPapers).toHaveBeenCalledWith("paper screens");
    expect(papers.attachment).toMatchObject({
      type: "papers",
      papers: [{ openAlexId: "W1" }],
    });
    expect((await run(kit, "find_free_pdf", { path: THOUGHT.path })).result).toContain(
      "no DOI",
    );
  });

  it("propose background reading only for what can be read", async () => {
    const kit = binderKit(host(), newNumbering());
    const { attachment } = await run(kit, "read_in_background", {
      paths: [ROOFS.path, PRIVATE.path, THOUGHT.path],
    });
    expect(attachment).toMatchObject({ type: "reading", paths: [ROOFS.path] });
  });

  it("tell the model what the question is about", () => {
    expect(
      userMessage("What does it say?", {
        item: ROOFS,
        selection: { text: "35 °C", page: 1 },
      }),
    ).toBe(
      'The user has "Green roofs" open (path: items/Green roofs.md). They selected this in its source on page 1: "35 °C"\n\nWhat does it say?',
    );
  });

  it("read the timeline, a person or a place, and propose events checked against the source", async () => {
    const marks: Record<string, Highlight[]> = {
      [ROOFS.path]: [
        {
          id: "aaaaaa",
          category: "finding",
          page: 1,
          text: "Field studies in Athens show large effects.",
          date: "2013-07",
          event: "Athens field study",
          places: ["Athens"],
        },
        {
          id: "bbbbbb",
          category: "claim",
          page: 2,
          text: "Water supply is the main limit.",
        },
      ],
    };
    const kit = binderKit(
      host({
        highlights: (path) => marks[path] ?? [],
        names: (kind) =>
          kind === "place"
            ? [
                {
                  name: "Athens",
                  about: "Capital of Greece.",
                  aka: ["Athina"],
                  lived: "",
                  location: "37.98, 23.73",
                  notes: "Hot summers.",
                },
              ]
            : [],
      }),
      newNumbering(),
    );
    const events = await run(kit, "list_events", { from: "2010", to: "2014" });
    expect(events.result).toContain(
      "2013-07 | Athens field study | items/Green roofs.md#aaaaaa",
    );
    expect(events.result).toContain("places: Athens");
    expect((await run(kit, "list_events", { from: "2014" })).result).toContain(
      "No events",
    );
    expect((await run(kit, "list_events", { place: "athens" })).result).toContain(
      "2013-07",
    );

    const athens = await run(kit, "read_person_or_place", {
      kind: "place",
      name: "Athina",
    });
    expect(athens.result).toContain("Place: Athens");
    expect(athens.result).toContain("Hot summers.");
    expect(athens.result).toContain("[aaaaaa] (2013-07, Athens field study, page 1)");
    expect(
      (await run(kit, "read_person_or_place", { kind: "person", name: "Nobody" }))
        .result,
    ).toContain("no people yet");

    const proposed = await run(kit, "propose_events", {
      path: ROOFS.path,
      events: [
        {
          quote: "Water supply is the main limit.",
          date: "summer 2013",
          event: "Roofs dried out",
          places: ["Athina"],
        },
        { quote: "Roofs never dry out.", date: "2013" },
        {
          quote: "the roofs lost most of their cooling advantage within a week",
          date: "soon",
        },
      ],
    });
    expect(proposed.result).toContain("1 were left out: not in the source");
    expect(proposed.result).toContain("1 were left out: their date");
    expect(proposed.attachment).toMatchObject({
      type: "events",
      path: ROOFS.path,
      events: [
        {
          category: "claim",
          existing: "bbbbbb",
          date: "2013-22",
          event: "Roofs dried out",
          places: ["Athens"],
        },
      ],
    });
  });

  it("say when the question is about the timeline or a person", () => {
    expect(
      userMessage("What happened?", {
        item: null,
        selection: null,
        subject: { kind: "timeline" },
      }),
    ).toContain("list_events");
    expect(
      userMessage("Who?", {
        item: null,
        selection: null,
        subject: { kind: "person", name: "Louis de Boisot" },
      }),
    ).toContain('the person "Louis de Boisot"');
  });

  it("read a concept: its senses, its sources and its uses by date and sense", async () => {
    const source = (entry: Item, pages: string[]): ConceptSource => ({
      item: entry,
      file: entry.file!,
      pages,
      paged: true,
      unit: "page",
      ...sourceDate(entry),
    });
    const ethics = item(
      "items/Ethics.md",
      "kind: book\nauthors: Aristotle\nyear: 1908\ndated: -0339~\nfile: Ethics.pdf",
    );
    const enquiry = item(
      "items/Enquiry.md",
      "kind: book\nauthors: Hume, David\nyear: 1751\nfile: Enquiry.pdf",
    );
    const sources = [
      source(ethics, [
        "Virtue, then, is a state of character. The virtues we get by first exercising them.",
      ]),
      source(enquiry, [
        "",
        "Every virtue is useful or agreeable to ourselves or to others.",
      ]),
    ];
    const decided = {
      ...EMPTY_USES,
      senses: [{ name: "Excellence of character", about: "A settled state." }],
      uses: [
        {
          sense: "Excellence of character",
          file: "items/Ethics.pdf",
          page: 1,
          sentence: "Virtue, then, is a state of character.",
        },
      ],
    };
    const kit = binderKit(
      host({
        concepts: () => [
          {
            name: "Virtue",
            about: "What makes a person good.",
            forms: ["virtue*"],
            notes: "The break is Machiavelli.",
            senses: decided.senses,
            uses: () => conceptUses(sources, matcherOf(["virtue*"]), decided).uses,
          },
        ],
      }),
      newNumbering(),
    );

    const all = (await run(kit, "read_concept", { name: "virtue" })).result;
    expect(all).toContain("Concept: Virtue");
    expect(all).toContain("- Excellence of character: A settled state. (1 use)");
    expect(all).toContain("- no sense yet (2 uses)");
    expect(all).toContain("The break is Machiavelli.");
    expect(all).toContain(
      '- c. 340 BC | items/Ethics.md | Aristotle, "Ethics" | 2 uses',
    );
    expect(all).toContain("1751 (published; when it was written isn't set)");
    expect(all).toContain("Uses: 3.");
    expect(all).toContain(
      'p. 1 | form: virtue* | sense: Excellence of character | "Virtue, then, is a state of character."',
    );
    // The earliest source comes first.
    expect(all.indexOf("state of character")).toBeLessThan(
      all.indexOf("useful or agreeable"),
    );

    const late = (await run(kit, "read_concept", { name: "Virtue", from: "1700" }))
      .result;
    expect(late).toContain("Uses: 1.");
    expect(late).not.toContain('state of character."');
    const old = (await run(kit, "read_concept", { name: "Virtue", to: "300 BC" }))
      .result;
    expect(old).toContain("Uses: 2.");
    const unsorted = (await run(kit, "read_concept", { name: "Virtue", sense: "none" }))
      .result;
    expect(unsorted).toContain("Uses: 2.");
    const hume = (await run(kit, "read_concept", { name: "Virtue", source: "hume" }))
      .result;
    expect(hume).toContain("Uses: 1.");
    expect(
      (await run(kit, "read_concept", { name: "Virtue", from: "1900" })).result,
    ).toContain("none of its 3 uses match");
    expect((await run(kit, "read_concept", { name: "Honor" })).result).toContain(
      'No concept "Honor" in the binder. The concepts: Virtue.',
    );
  });

  it("say that a question is about a concept", () => {
    expect(
      userMessage("How does it change?", {
        item: null,
        selection: null,
        subject: { kind: "concept", name: "Virtue" },
      }),
    ).toContain('the concept "Virtue"');
  });
});

describe("who responds to whom", () => {
  const work = (who: string, title: string, year: number): Work => ({
    path: `items/${title}.md`,
    item: readItem(
      `items/${title}.md`,
      `---\ntitle: ${title}\nkind: book\nfile: ${title}.pdf\n---\n`,
    )!,
    authors: [who],
    who: who.split(" ").pop()!,
    date: null,
    year,
  });
  const james = work("William James", "Pragmatism", 1907);
  const russell = work("Bertrand Russell", "Essays", 1908);
  const moore = work("G. E. Moore", "Studies", 1908);
  const answer = (id: string, text: string, proposed: boolean): Answer => ({
    key: id,
    from: russell,
    to: james,
    does: "objects",
    inPart: false,
    highlight: {
      id,
      category: "response",
      page: 3,
      text,
      response: { does: "objects", to: "items/Pragmatism", short: "Not the same" },
    },
    proposed,
  });
  const debate: Debate = {
    works: [james, russell, moore],
    links: [
      {
        key: "1",
        from: russell,
        to: james,
        answers: [answer("a1", "It fails.", false), answer("p1", "Only maybe.", true)],
        named: [],
      },
      {
        key: "2",
        from: moore,
        to: james,
        answers: [],
        named: [
          { page: 4, sentence: "Mr. James says so." } as DebateLink["named"][number],
        ],
      },
    ],
  };
  const kit = binderKit(host({ debate: () => debate }), newNumbering());

  it("lists what is marked, and says what is only named", async () => {
    const { result } = await run(kit, "list_responses", {});
    expect(result).toContain('"Essays" (Russell 1908) -> items/Pragmatism.md');
    expect(result).toContain("[a1] objects to: Not the same");
    expect(result).toContain('"It fails."');
    expect(result).not.toContain("Only maybe.");
    expect(result).toContain("names the author in 1 sentences that aren't marked yet");
  });

  it("narrows to two authors, in either direction", async () => {
    const between = { author: "James", other: "Russell" };
    const { result } = await run(kit, "list_responses", between);
    expect(result).toContain("Essays");
    expect(result).not.toContain("Studies");
    expect((await run(kit, "list_responses", { author: "Royce" })).result).toContain(
      "No responses match",
    );
  });

  it("isn't there without the debate view", () => {
    expect(binderKit(host(), newNumbering()).get("list_responses")).toBeUndefined();
  });
});

describe("the system prompt", () => {
  it("says what the project is about, as far as it is written down", () => {
    const full = systemPrompt(
      {
        question: "How much do green roofs cool a city?",
        description: "A thesis on roofs in Utrecht.",
        subQuestions: ["In summer?", "At night?"],
        keywords: ["heat island", "sedum"],
      },
      false,
    );
    expect(full).toContain('"How much do green roofs cool a city?"');
    expect(full).toContain("A thesis on roofs in Utrecht.");
    expect(full).toContain("1. In summer?\n2. At night?");
    expect(full).toContain("heat island, sedum");
    const none = systemPrompt(NO_QUESTION, false);
    expect(none).not.toContain("The research question is");
    expect(none).not.toContain("sub-questions are");
  });
});
