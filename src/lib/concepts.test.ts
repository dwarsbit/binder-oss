import { describe, expect, it } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { itemsOf, newItemSource, setProperties } from "./binder";
import {
  addSense,
  changeSense,
  chartOf,
  conceptCsv,
  conceptFiles,
  conceptMarkdown,
  removeSense,
  withLeftOut,
  withSense,
  conceptName,
  conceptSources,
  conceptUses,
  findUses,
  fold,
  formText,
  joinVocabularies,
  matcherOf,
  nearSpellings,
  readConceptFile,
  readUses,
  sentencesOf,
  sourceDate,
  stretchesOf,
  summaryOf,
  keyOfUse,
  usesPathOf,
  vocabularyOf,
  wordsNear,
  writeConceptFile,
  writeUses,
  EMPTY_USES,
  type UsesFile,
} from "./concepts";

const VIRTUE = writeConceptFile(undefined, {
  about: "What makes a person good.",
  forms: ["virtue", "virtues", "vertue", "virtut*", "virtù", "Tugend*", "ἀρετή"],
  leaveOut: ["by virtue of", "in virtue of"],
  markdown: "The break is Machiavelli.\n",
});

describe("a concept's file", () => {
  it("is written with its forms and read back", () => {
    expect(VIRTUE).toBe(
      "---\nkind: concept\nabout: What makes a person good.\nforms: [virtue, virtues, vertue, virtut*, virtù, Tugend*, ἀρετή]\nleave-out: [by virtue of, in virtue of]\n---\n\nThe break is Machiavelli.\n",
    );
    const file = readConceptFile("concepts/Virtue.md", VIRTUE);
    expect(file.name).toBe("Virtue");
    expect(file.forms).toEqual([
      "virtue",
      "virtues",
      "vertue",
      "virtut*",
      "virtù",
      "Tugend*",
      "ἀρετή",
    ]);
    expect(file.leaveOut).toEqual(["by virtue of", "in virtue of"]);
    expect(file.markdown).toBe("The break is Machiavelli.\n");
  });

  it("keeps the lines Binder doesn't know and each form once", () => {
    const edited = VIRTUE.replace("kind: concept", "kind: concept\ncolor: teal");
    const next = writeConceptFile(edited, {
      forms: ["virtue", "Virtue", "VIRTÙ", "virtù"],
    });
    expect(next).toContain("color: teal");
    expect(readConceptFile("concepts/Virtue.md", next).forms).toEqual([
      "virtue",
      "VIRTÙ",
    ]);
  });

  it("isn't an item, and neither are the files next to it", () => {
    const project: Project = {
      name: "Thesis",
      folders: ["concepts", "items"],
      pages: {
        "binder.md": "---\nbinder: 7\n---\n",
        "concepts/Virtue.md": VIRTUE,
        "concepts/Virtue.uses.md": "---\nconcept: Virtue\n---\n",
        "concepts/Virtue.assistant.md": "---\nassistant: m\n---\n",
        "items/After Virtue.md": newItemSource({ title: "After Virtue", kind: "book" }),
      },
    };
    expect(itemsOf(project).map((item) => item.path)).toEqual([
      "items/After Virtue.md",
    ]);
    expect(conceptFiles(project).map((file) => file.name)).toEqual(["Virtue"]);
  });

  it("cleans names and forms", () => {
    expect(conceptName("  Virtue [arete] ")).toBe("Virtue arete");
    expect(formText(" Tugend * ")).toBe("Tugend*");
    expect(formText("*virt*ue**")).toBe("virtue*");
    expect(formText("by virtue, of")).toBe("by virtue of");
  });
});

describe("finding uses", () => {
  const matcher = matcherOf(
    ["virtue", "virtues", "vertue", "virtut*", "virtù", "Tugend*", "ἀρετή"],
    ["by virtue of"],
  );
  const uses = (text: string) => findUses([text], true, matcher).uses;

  it("finds whole words only, whatever the capitals and accents", () => {
    expect(fold("Aretē")).toBe("arete");
    expect(fold("ἀρετῆς")).toBe("αρετησ");
    expect(fold("Vertuouſ")).toBe("vertuous");
    const found = uses(
      "Virtue, then, is a state of character. The virtuoso plays. VIRTÙ e fortuna. Virtual worlds.",
    );
    expect(found.map((use) => use.sentence)).toEqual([
      "Virtue, then, is a state of character.",
      "VIRTÙ e fortuna.",
    ]);
    expect(found[0].form).toBe("virtue");
    expect(found[0].sentence.slice(...found[0].mark)).toBe("Virtue");
    expect(found[1].form).toBe("virtù");
  });

  it("takes any ending after a star, and Greek without its accents", () => {
    const found = uses(
      "Die Tugendlehre ist ein System. Virtutis enim laus omnis in actione consistit. Ἡ ἀρετὴ ἕξις προαιρετική.",
    );
    expect(found.map((use) => use.form)).toEqual(["Tugend*", "virtut*", "ἀρετή"]);
    expect(found[2].sentence.slice(...found[2].mark)).toBe("ἀρετὴ");
  });

  it("leaves out a phrase, but not a sentence that has the term besides it", () => {
    const found = findUses(
      [
        "He rules by virtue of his office. By virtue of habit we gain a virtue. Nothing here.",
      ],
      true,
      matcher,
    );
    expect(found.uses.map((use) => use.sentence)).toEqual([
      "By virtue of habit we gain a virtue.",
    ]);
    expect(found.uses[0].sentence.slice(...found.uses[0].mark)).toBe("virtue");
    expect(found.uses[0].mark[0]).toBeGreaterThan(20);
    expect(found.leftOut).toEqual({ "by virtue of": 2 });
  });

  it("joins a word broken over a line and counts a sentence once a page", () => {
    const found = findUses(
      [
        "Of vir-\ntue we say little. Of vir-\ntue we say little.",
        "",
        "Vertue is like a rich stone.",
      ],
      true,
      matcher,
    );
    expect(found.uses.map((use) => [use.page, use.sentence, use.form])).toEqual([
      [1, "Of virtue we say little.", "virtue"],
      [3, "Vertue is like a rich stone.", "vertue"],
    ]);
  });

  it("has no pages in a web page, and cuts a long sentence around the form", () => {
    const long = `${"word ".repeat(120)}virtue ${"more ".repeat(120)}`.trim();
    const [use] = findUses([long], false, matcher).uses;
    expect(use.page).toBeNull();
    expect(use.sentence.length).toBeLessThanOrEqual(360);
    expect(use.sentence.slice(...use.mark)).toBe("virtue");
    expect(use.sentence.startsWith("word")).toBe(true);
  });

  it("gives the other words of the sentence, for the words it appears with", () => {
    const [use] = uses("Virtue is a habit of choice.");
    expect(use.near).toEqual(["is", "a", "habit", "of", "choice"]);
  });

  it("cuts sentences", () => {
    expect(sentencesOf("One. Two? “Three!” Four")).toEqual([
      "One.",
      "Two?",
      "“Three!”",
      "Four",
    ]);
    expect(
      sentencesOf(
        "See p. 36 and St. Thomas, i.e. Aquinas. J. S. Mill agrees, cf. Hume. Done.",
      ),
    ).toEqual([
      "See p. 36 and St. Thomas, i.e. Aquinas.",
      "J. S. Mill agrees, cf. Hume.",
      "Done.",
    ]);
    expect(sentencesOf("Is it so? no. It is.")).toEqual(["Is it so? no.", "It is."]);
  });
});

const source = (title: string, changes: Record<string, string | string[]>) =>
  setProperties(newItemSource({ title, kind: "book" }), {
    file: `${title}.pdf`,
    ...changes,
  });

const project: Project = {
  name: "Virtue ethics",
  folders: ["concepts", "items"],
  pages: {
    "binder.md": "---\nbinder: 7\n---\n",
    "concepts/Virtue.md": VIRTUE,
    "items/Ethics.md": source("Ethics", {
      authors: ["Aristotle"],
      year: "1908",
      dated: "-0339~",
    }),
    "items/Enquiry.md": source("Enquiry", { authors: ["Hume, David"], year: "1751" }),
    "items/After Virtue.md": source("After Virtue", {
      authors: ["MacIntyre, Alasdair"],
      year: "1981",
    }),
    "items/Undated.md": source("Undated", {}),
    "items/Note.md": newItemSource({ title: "Note", kind: "note", markdown: "virtue" }),
  },
  files: [],
};
const TEXT = {
  "items/Ethics.pdf": {
    hash: "a",
    pages: [
      "Virtue, then, is a state of character concerned with choice. Each virtue is a mean.",
      "Moral virtue comes about as a result of habit.",
    ],
  },
  "items/Enquiry.pdf": {
    hash: "b",
    pages: [
      "Personal Merit consists in useful qualities. Every virtue is useful or agreeable.",
    ],
  },
  "items/After Virtue.pdf": {
    hash: "c",
    pages: ["A virtue is an acquired human quality. He writes by virtue of his chair."],
  },
  "items/Undated.pdf": { hash: "d", pages: ["The virtues are many."] },
};

describe("the sources of a concept", () => {
  const sources = conceptSources(project, itemsOf(project), TEXT);

  it("are the items with text, oldest first, by when they were written", () => {
    expect(sources.map((s) => [s.item.title, s.dated])).toEqual([
      ["Ethics", true],
      ["Enquiry", false],
      ["After Virtue", false],
      ["Undated", false],
    ]);
    expect(sources[3].date).toBeNull();
  });

  it("stand at the year they were published until they are dated", () => {
    const [item] = itemsOf(project).filter((entry) => entry.title === "Enquiry");
    expect(sourceDate(item)).toEqual({
      date: { start: { year: 1751 }, end: { year: 1751 } },
      dated: false,
    });
  });
});

describe("the uses of a concept", () => {
  const sources = conceptSources(project, itemsOf(project), TEXT);
  const concept = readConceptFile("concepts/Virtue.md", VIRTUE);
  const matcher = matcherOf(concept.forms, concept.leaveOut);
  const decided: UsesFile = {
    authors: [],
    senses: [
      { name: "Excellence of character", about: "A settled state." },
      { name: "Useful or agreeable quality", about: "" },
    ],
    uses: [
      {
        sense: "Excellence of character",
        file: "items/Ethics.pdf",
        page: 1,
        sentence: "Virtue, then, is a state of character concerned with choice.",
      },
      {
        sense: "Useful or agreeable quality",
        file: "items/Enquiry.pdf",
        page: 1,
        sentence: "Personal Merit consists in useful qualities.",
        otherWords: true,
      },
      {
        sense: "Excellence of character",
        file: "items/After Virtue.pdf",
        page: 9,
        sentence: "A sentence the new file no longer has.",
      },
    ],
    leftOut: [
      {
        sense: null,
        file: "items/Ethics.pdf",
        page: 1,
        sentence: "Each virtue is a mean.",
      },
    ],
    dismissed: ["0abc123"],
    other: [],
  };

  it("are found in order, with the senses you gave", () => {
    const found = conceptUses(sources, matcher, decided);
    expect(
      found.uses.map((use) => [
        use.source.item.title,
        use.sentence,
        use.sense,
        use.form,
      ]),
    ).toEqual([
      [
        "Ethics",
        "Virtue, then, is a state of character concerned with choice.",
        "Excellence of character",
        "virtue",
      ],
      ["Ethics", "Moral virtue comes about as a result of habit.", null, "virtue"],
      ["Enquiry", "Every virtue is useful or agreeable.", null, "virtue"],
      [
        "Enquiry",
        "Personal Merit consists in useful qualities.",
        "Useful or agreeable quality",
        null,
      ],
      ["After Virtue", "A virtue is an acquired human quality.", null, "virtue"],
      [
        "After Virtue",
        "A sentence the new file no longer has.",
        "Excellence of character",
        null,
      ],
      ["Undated", "The virtues are many.", null, "virtues"],
    ]);
    expect(found.uses[3].otherWords).toBe(true);
    expect(found.uses[5].missing).toBe(true);
    expect(found.hidden.map((use) => use.sentence)).toEqual(["Each virtue is a mean."]);
    expect(found.forms).toMatchObject({ virtue: 4, virtues: 1, vertue: 0 });
    expect(found.leftOut).toEqual({ "by virtue of": 1, "in virtue of": 0 });
    expect(found.sources.map((entry) => entry.uses)).toEqual([2, 2, 2, 1]);
  });

  it("get a sense, lose it and are left out", () => {
    const found = conceptUses(sources, matcher, decided);
    const at = (n: number) => ({ ...found.uses[n], file: found.uses[n].source.file });
    const sorted = withSense(decided, at(1), "Excellence of character");
    expect(sorted.uses.at(-1)).toEqual({
      sense: "Excellence of character",
      file: "items/Ethics.pdf",
      page: 2,
      sentence: "Moral virtue comes about as a result of habit.",
    });
    // Without a sense a use isn't kept; a passage in other words is.
    expect(withSense(sorted, at(1), null).uses).toHaveLength(3);
    const plain = withSense(decided, at(3), null);
    expect(plain.uses.find((use) => use.otherWords)).toMatchObject({ sense: null });
    const out = withLeftOut(decided, at(0), true);
    expect(out.uses).toHaveLength(2);
    expect(out.leftOut.map((use) => use.sentence)).toEqual([
      "Each virtue is a mean.",
      "Virtue, then, is a state of character concerned with choice.",
    ]);
    expect(withLeftOut(out, at(0), false).leftOut).toHaveLength(1);
  });

  it("follow a sense that gets another name, and lose one that goes", () => {
    const more = addSense(decided, " Strength in duty ", "Kant");
    expect(more.senses.at(-1)).toEqual({ name: "Strength in duty", about: "Kant" });
    expect(addSense(more, "strength in duty")).toBe(more);
    const renamed = changeSense(decided, "Excellence of character", {
      name: "Excellence",
    });
    expect(renamed.senses[0]).toEqual({
      name: "Excellence",
      about: "A settled state.",
    });
    expect(renamed.uses.map((use) => use.sense)).toEqual([
      "Excellence",
      "Useful or agreeable quality",
      "Excellence",
    ]);
    // A name another sense has is not taken.
    expect(
      changeSense(decided, "Excellence of character", {
        name: "useful or agreeable quality",
      }),
    ).toBe(decided);
    const gone = removeSense(decided, "Useful or agreeable quality");
    expect(gone.senses).toHaveLength(1);
    expect(gone.uses.find((use) => use.otherWords)).toMatchObject({ sense: null });
    expect(removeSense(decided, "Excellence of character").uses).toHaveLength(1);
    let full = decided;
    for (let n = 0; n < 12; n++) full = addSense(full, `Sense ${n}`);
    expect(full.senses).toHaveLength(8);
  });

  it("are written as Markdown and as CSV", () => {
    const found = conceptUses(sources, matcher, decided);
    const markdown = conceptMarkdown(concept, decided, found);
    expect(markdown.split("\n").slice(0, 12)).toEqual([
      "# Virtue",
      "",
      "What makes a person good.",
      "",
      "Forms: virtue, virtues, vertue, virtut*, virtù, Tugend*, ἀρετή",
      "",
      "Left out: “by virtue of”, “in virtue of”",
      "",
      "## Senses",
      "",
      "- **Excellence of character** (2): A settled state.",
      "- **Useful or agreeable quality** (1)",
    ]);
    expect(markdown).toContain("## Notes\n\nThe break is Machiavelli.\n");
    expect(markdown).toContain(
      "### Aristotle, Ethics (c. 340 BC)\n\n- “Virtue, then, is a state of character concerned with choice.” (p. 1) · Excellence of character\n- “Moral virtue comes about as a result of habit.” (p. 2)\n",
    );
    const rows = conceptCsv(found).split("\r\n");
    expect(rows[0]).toBe("written,year,dated,author,source,page,form,sense,sentence");
    expect(rows[1]).toBe(
      '-0339~,-339,yes,Aristotle,Ethics,p. 1,virtue,Excellence of character,"Virtue, then, is a state of character concerned with choice."',
    );
    expect(rows).toHaveLength(9);
  });

  it("show what the assistant proposes until you decide", () => {
    const found = conceptUses(sources, matcher, decided, [
      {
        sense: "Excellence of character",
        file: "items/Ethics.pdf",
        page: 2,
        sentence: "Moral virtue comes about as a result of habit.",
      },
      // A sense that isn't listed, a use that is sorted and a passage the text doesn't hold.
      {
        sense: "Gone",
        file: "items/Enquiry.pdf",
        page: 1,
        sentence: "Every virtue is useful or agreeable.",
      },
      {
        sense: "Useful or agreeable quality",
        file: "items/Ethics.pdf",
        page: 1,
        sentence: "Virtue, then, is a state of character concerned with choice.",
      },
      {
        sense: null,
        file: "items/After Virtue.pdf",
        page: 1,
        sentence: "Made up by the model.",
        otherWords: true,
      },
    ]);
    expect(found.uses.filter((use) => use.proposed).map((use) => use.sentence)).toEqual(
      ["Moral virtue comes about as a result of habit."],
    );
  });

  it("are counted per decade or century, with the empty ones between", () => {
    const found = conceptUses(sources, matcher, decided);
    const chart = chartOf(found.uses, (use) => use.sense ?? "");
    expect(chart.size).toBe(100);
    expect(chart.periods[0]).toEqual({
      index: -4,
      counts: { "Excellence of character": 1, "": 1 },
      total: 2,
    });
    expect(chart.periods).toHaveLength(24);
    expect(chart.periods.at(-1)!.index).toBe(19);
    expect(chart.most).toBe(2);
    expect(chart.undated).toBe(1);
    const modern = chartOf(
      found.uses.filter((use) => use.source.item.title !== "Ethics"),
      () => "",
    );
    expect(modern.size).toBe(10);
    expect(modern.periods[0].index).toBe(175);
    expect(modern.periods).toHaveLength(24);
  });

  it("sum up for the list of concepts", () => {
    const summary = summaryOf(concept, decided, conceptUses(sources, matcher, decided));
    expect(summary).toMatchObject({ uses: 7, sources: 4, first: -339, last: 1981 });
    expect(summary.bySense).toEqual([
      { sense: "Excellence of character", count: 2 },
      { sense: "Useful or agreeable quality", count: 1 },
      { sense: null, count: 4 },
    ]);
  });

  it("are written next to the concept and read back", () => {
    const written = writeUses(decided, "concepts/Virtue.md");
    expect(written).toBe(
      `---
concept: Virtue
dismissed: [0abc123]
---

## Senses

- **Excellence of character** · A settled state.
- **Useful or agreeable quality**

## Uses

- **Excellence of character** · [p. 1](../items/Ethics.pdf#page=1) · “Virtue, then, is a state of character concerned with choice.”
- **Useful or agreeable quality** · [p. 1](../items/Enquiry.pdf#page=1) · other words · “Personal Merit consists in useful qualities.”
- **Excellence of character** · [p. 9](../items/After%20Virtue.pdf#page=9) · “A sentence the new file no longer has.”

## Left out

- [p. 1](../items/Ethics.pdf#page=1) · “Each virtue is a mean.”
`,
    );
    expect(readUses(written, "concepts/Virtue.md")).toEqual(decided);
    expect(usesPathOf("concepts/Virtue.md")).toBe("concepts/Virtue.uses.md");
  });

  it("keep lines Binder doesn't know, and drop a sense that is gone from its uses", () => {
    const edited = writeUses(decided, "concepts/Virtue.md")
      .replace("- **Useful or agreeable quality**\n", "")
      .replace("## Left out", "## Mine\n\nA line of my own.\n\n## Left out");
    const read = readUses(edited, "concepts/Virtue.md");
    expect(read.other).toEqual(["## Mine", "A line of my own."]);
    expect(read.uses[1].sense).toBeNull();
    expect(writeUses(read, "concepts/Virtue.md", edited)).toContain(
      "- [p. 1](../items/Enquiry.pdf#page=1) · other words · “Personal Merit",
    );
    expect(readUses(undefined, "concepts/Virtue.md")).toBe(EMPTY_USES);
  });

  it("find a decision again whatever the spaces and quotes", () => {
    expect(keyOfUse("a.pdf", "“Virtue”  is one")).toBe(
      keyOfUse("a.pdf", '"Virtue" is one'),
    );
    expect(keyOfUse("a.pdf", "Virtue")).not.toBe(keyOfUse("b.pdf", "Virtue"));
  });
});

describe("words", () => {
  const pages = [
    "Vertue is like a rich stone. The virtues of habit. Virtuous men have habit. Vniuersal vertue. Virtutis laus. A virtual habit of habit and fortune.",
    "Fortune and stones and men and fortune, and many other things besides the fortune of rich men.",
  ];

  it("near a form in spelling are offered, the most used first", () => {
    const vocabulary = vocabularyOf(pages);
    expect(nearSpellings(vocabulary, ["virtue"]).map((n) => [n.word, n.count])).toEqual(
      [
        ["vertue", 2],
        ["virtual", 1],
        ["virtues", 1],
        ["Virtuous", 1],
        ["Virtutis", 1],
      ],
    );
    expect(nearSpellings(vocabulary, ["virtue", "virtu*", "vertue"])).toEqual([]);
    expect(nearSpellings(vocabulary, ["universal"]).map((n) => n.word)).toEqual([
      "Vniuersal",
    ]);
  });

  it("that stand with the term more than elsewhere are counted", () => {
    const all = joinVocabularies([vocabularyOf(pages)]);
    const sources = conceptSources(
      {
        ...project,
        pages: { "items/Essays.md": source("Essays", { year: "1625" }) },
      },
      itemsOf({
        ...project,
        pages: { "items/Essays.md": source("Essays", { year: "1625" }) },
      }),
      { "items/Essays.pdf": { hash: "e", pages } },
    );
    const found = conceptUses(sources, matcherOf(["virtu*", "vertue"]), EMPTY_USES);
    expect(wordsNear(found.uses, all).map((w) => [w.word, w.count])).toEqual([
      ["habit", 4],
    ]);
  });

  it("split the years at the widest gaps, at round years", () => {
    expect(stretchesOf([-339, -44, 1270, 1513, 1625, 1714, 1751, 1797, 1981])).toEqual([
      { from: null, to: 1500 },
      { from: 1500, to: 1750 },
      { from: 1750, to: null },
    ]);
    expect(stretchesOf([1990, 2001, 2014])).toEqual([{ from: null, to: null }]);
    expect(stretchesOf([1751, 1981])).toEqual([
      { from: null, to: 1900 },
      { from: 1900, to: null },
    ]);
  });
});
