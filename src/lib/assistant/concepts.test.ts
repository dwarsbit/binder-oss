import { describe, expect, it } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { itemsOf, newItemSource, setProperties } from "../binder";
import {
  conceptSources,
  conceptUses,
  EMPTY_USES,
  matcherOf,
  readConceptFile,
  writeConceptFile,
  type Sense,
  type Use,
} from "../concepts";
import {
  changeNote,
  countForm,
  differNote,
  noteMarkdown,
  otherWords,
  proposeSenses,
  readConceptNote,
  sampleUses,
  sortUses,
  suggestForms,
  writeConceptNote,
  type ConceptAsk,
  type ConceptNote,
} from "./concepts";

const source = (title: string, properties: Record<string, string | string[]>) =>
  setProperties(newItemSource({ title, kind: "book" }), {
    file: `${title}.pdf`,
    ...properties,
  });

const project: Project = {
  name: "Virtue ethics",
  folders: ["concepts", "items"],
  pages: {
    "binder.md": "---\nbinder: 7\n---\n",
    "items/Ethics.md": source("Ethics", { authors: ["Aristotle"], dated: "-0339~" }),
    "items/Enquiry.md": source("Enquiry", { authors: ["Hume, David"], dated: "1751" }),
  },
  files: [],
};
const TEXT = {
  "items/Ethics.pdf": {
    hash: "a",
    pages: [
      "Virtue, then, is a state of character concerned with choice. Each virtue is a mean.",
      "Moral virtue comes about as a result of habit. Happiness is activity of soul in accordance with excellence.",
    ],
  },
  "items/Enquiry.pdf": {
    hash: "b",
    pages: [
      "Personal Merit consists altogether in useful or agreeable qualities. Every virtue is useful or agreeable.",
    ],
  },
};
const concept = readConceptFile(
  "concepts/Virtue.md",
  writeConceptFile(undefined, {
    about: "What makes a person good.",
    forms: ["virtue*"],
  }),
);
const sources = conceptSources(project, itemsOf(project), TEXT);
const uses = conceptUses(sources, matcherOf(concept.forms), EMPTY_USES).uses;
const SENSES: Sense[] = [
  { name: "Excellence of character", about: "A settled state." },
  { name: "Useful quality", about: "" },
];

/** A model that answers each request with the next of these. */
function asking(answers: unknown[], senses: Sense[] = []) {
  const asked: string[] = [];
  const input: ConceptAsk = {
    concept,
    senses,
    budget: 24_000,
    signal: new AbortController().signal,
    complete: async (messages) => {
      asked.push(messages[messages.length - 1].content);
      const next = answers.shift();
      return typeof next === "string" ? next : JSON.stringify(next);
    },
  };
  return { input, asked };
}

describe("the assistant's file for a concept", () => {
  const note: ConceptNote = {
    model: "mistral-large-latest",
    provider: "Scholarkit",
    written: "2026-12-22",
    senses: [
      {
        name: "Excellence of character",
        about: "A settled state.",
        examples: [
          {
            sense: null,
            file: "items/Ethics.pdf",
            page: 1,
            sentence: "Virtue, then, is a state of character concerned with choice.",
          },
        ],
      },
    ],
    uses: [
      {
        sense: "Useful quality",
        file: "items/Enquiry.pdf",
        page: 1,
        sentence:
          "Personal Merit consists altogether in useful or agreeable qualities.",
        otherWords: true,
      },
    ],
    change: [
      {
        text: "For Aristotle virtue is a state of character.",
        label: "Aristotle, p. 1",
        file: "items/Ethics.pdf",
        page: 1,
        quote: "Virtue, then, is a state of character",
      },
    ],
    differ: [
      {
        text: "Hume asks what others approve of.",
        label: "Hume, p. 1",
        file: "items/Enquiry.pdf",
        page: 1,
        quote: "(4) useful or agreeable",
      },
    ],
    other: [],
  };

  it("is written as format.md gives it and read back", () => {
    const text = writeConceptNote(note, "concepts/Virtue.md");
    expect(text).toBe(
      [
        "---",
        "assistant-of: Virtue.md",
        "model: mistral-large-latest",
        "provider: Scholarkit",
        'written: "2026-12-22"',
        "---",
        "",
        "## Proposed senses",
        "",
        "- **Excellence of character** · A settled state.",
        "  - [p. 1](../items/Ethics.pdf#page=1) · “Virtue, then, is a state of character concerned with choice.”",
        "",
        "## Proposed uses",
        "",
        "- **Useful quality** · [p. 1](../items/Enquiry.pdf#page=1) · other words · “Personal Merit consists altogether in useful or agreeable qualities.”",
        "",
        "## How its use changes",
        "",
        "For Aristotle virtue is a state of character. [Aristotle, p. 1](../items/Ethics.pdf#page=1&text=Virtue%2C%20then%2C%20is%20a%20state%20of%20character)",
        "",
        "## How they differ",
        "",
        "Hume asks what others approve of. [Hume, p. 1](../items/Enquiry.pdf#page=1&text=%284%29%20useful%20or%20agreeable)",
        "",
      ].join("\n"),
    );
    expect(readConceptNote(text, "concepts/Virtue.md")).toEqual(note);
  });

  it("gives the note as a paragraph for your notes", () => {
    expect(noteMarkdown(note.change, "concepts/Virtue.md")).toBe(
      "For Aristotle virtue is a state of character. ([Aristotle, p. 1](../items/Ethics.pdf#page=1&text=Virtue%2C%20then%2C%20is%20a%20state%20of%20character))",
    );
  });
});

describe("how the authors differ", () => {
  const by = (title: string) => uses.filter((use) => use.source.item.title === title);
  const authors = [
    { name: "Aristotle", means: "A settled state.", uses: by("Ethics") },
    { name: "David Hume", means: "", uses: by("Enquiry") },
  ];

  it("lists each author's own uses, and keeps what rests on one", async () => {
    const { input, asked } = asking([
      {
        note: [
          { text: "Aristotle means a state of character.", use: 1 },
          { text: "Hume means what is useful.", use: by("Ethics").length + 1 },
          { text: "Both agree.", use: 99 },
        ],
      },
    ]);
    const { change, unchecked } = await differNote({ ...input, authors });
    expect(asked[0]).toContain(
      "Aristotle (the researcher's own line: A settled state.):",
    );
    expect(asked[0]).toContain("David Hume:");
    expect(change.map((sentence) => [sentence.text, sentence.file])).toEqual([
      ["Aristotle means a state of character.", "items/Ethics.pdf"],
      ["Hume means what is useful.", "items/Enquiry.pdf"],
    ]);
    expect(unchecked).toBe(1);
  });

  it("takes two authors", async () => {
    const { input } = asking([]);
    await expect(
      differNote({ ...input, authors: authors.slice(0, 1) }),
    ).rejects.toThrow(/two authors/);
  });
});

describe("what the assistant proposes for a concept", () => {
  it("samples the uses of every source", () => {
    const many: Use[] = [
      ...Array.from({ length: 40 }, (_, i) => ({ ...uses[0], id: `a${i}` })),
      ...Array.from({ length: 3 }, (_, i) => ({ ...uses[3], id: `h${i}` })),
    ];
    const sample = sampleUses(many, 10);
    expect(sample).toHaveLength(10);
    expect(sample.filter((use) => use.source.item.title === "Enquiry")).toHaveLength(3);
  });

  it("keeps the suggested forms that find a use", async () => {
    const { input, asked } = asking([
      { forms: ["vertue", "Virtue*", "moral*", "aretē"] },
    ]);
    const forms = await suggestForms({
      ...input,
      near: ["virtues"],
      counts: (form) => countForm(sources, form),
    });
    expect(forms).toEqual([{ form: "moral*", count: 1 }]);
    expect(asked[0]).toContain("spelled almost the same: virtues");
  });

  it("proposes senses that rest on uses of the sample", async () => {
    const { input, asked } = asking([
      "Here you go:",
      {
        senses: [
          {
            name: "Excellence of character",
            about: "A settled state.",
            examples: [1, 3],
          },
          { name: "Made up", about: "No example.", examples: [99] },
          { name: "**Useful quality**", about: "What others like.", examples: ["[4]"] },
        ],
      },
    ]);
    const { senses, read } = await proposeSenses({ ...input, uses });
    expect(read).toBe(4);
    expect(asked[0]).toContain(
      "[1] Aristotle, c. 340 BC: Virtue, then, is a state of character concerned with choice.",
    );
    // The first answer wasn't JSON: Binder asked once more.
    expect(asked).toHaveLength(2);
    expect(senses.map((sense) => [sense.name, sense.examples.length])).toEqual([
      ["Excellence of character", 2],
      ["Useful quality", 1],
    ]);
    expect(senses[1].examples[0]).toEqual({
      sense: null,
      file: "items/Enquiry.pdf",
      page: 1,
      sentence: "Every virtue is useful or agreeable.",
    });
  });

  it("sorts the uses without a sense by the senses you have", async () => {
    const { input } = asking(
      [
        {
          uses: [
            { n: 1, sense: 1 },
            { n: 2, sense: 0 },
            { n: 3, sense: "useful quality" },
            { n: 9, sense: 1 },
          ],
        },
      ],
      SENSES,
    );
    const sorted = { ...uses[0], sense: "Excellence of character" };
    const { uses: proposed, read } = await sortUses({
      ...input,
      uses: [sorted, ...uses.slice(1)],
      dismissed: [],
    });
    expect(read).toBe(3);
    expect(proposed.map((use) => [use.sentence, use.sense])).toEqual([
      ["Each virtue is a mean.", "Excellence of character"],
      ["Every virtue is useful or agreeable.", "Useful quality"],
    ]);
  });

  it("keeps a passage in other words whose quote is in it", async () => {
    const { input } = asking(
      [
        {
          passages: [
            {
              n: 1,
              quote:
                "Personal Merit consists altogether in useful or agreeable qualities.",
              sense: 2,
            },
            { n: 2, quote: "Happiness is the reward of a good character.", sense: 1 },
          ],
        },
      ],
      SENSES,
    );
    const found = await otherWords({
      ...input,
      passages: [
        {
          file: "items/Enquiry.pdf",
          page: 1,
          who: "Hume",
          text: TEXT["items/Enquiry.pdf"].pages[0].split(". ")[0] + ".",
        },
        {
          file: "items/Ethics.pdf",
          page: 2,
          who: "Aristotle",
          text: "Happiness is activity of soul in accordance with excellence.",
        },
        {
          file: "items/Ethics.pdf",
          page: 1,
          who: "Aristotle",
          text: "Each virtue is a mean.",
        },
      ],
      dismissed: [],
      known: new Set(),
    });
    expect(found.read).toBe(2);
    expect(found.unchecked).toBe(1);
    expect(found.uses).toEqual([
      {
        sense: "Useful quality",
        file: "items/Enquiry.pdf",
        page: 1,
        sentence:
          "Personal Merit consists altogether in useful or agreeable qualities.",
        otherWords: true,
      },
    ]);
  });

  it("writes how the use changes, each sentence on a use", async () => {
    const { input } = asking([
      {
        note: [
          { text: "For Aristotle virtue is a state of character [1].", use: 1 },
          { text: "Nobody says this.", use: 42 },
          { text: "Hume counts what is useful or agreeable.", use: 4 },
        ],
      },
    ]);
    const { change, unchecked } = await changeNote({ ...input, uses });
    expect(unchecked).toBe(1);
    expect(change).toEqual([
      {
        text: "For Aristotle virtue is a state of character.",
        label: "Aristotle, p. 1",
        file: "items/Ethics.pdf",
        page: 1,
        quote: "Virtue, then, is a state of character concerned with choice.",
      },
      {
        text: "Hume counts what is useful or agreeable.",
        label: "Hume, p. 1",
        file: "items/Enquiry.pdf",
        page: 1,
        quote: "Every virtue is useful or agreeable.",
      },
    ]);
  });
});
