import { describe, expect, it } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { authorsOf } from "./authors";
import { itemsOf, newItemSource, setProperties } from "./binder";
import {
  AUTHOR_CELLS,
  authorLine,
  authorSummaries,
  columnsOf,
  shownColumns,
  wordingLabel,
} from "./by-author";
import {
  conceptCsv,
  conceptSources,
  conceptUses,
  findsWith,
  matcherOf,
  matchersOf,
  readUses,
  writeUses,
  EMPTY_USES,
} from "./concepts";

const book = (
  title: string,
  author: string | string[],
  dated: string,
  more: Record<string, string | string[]> = {},
) =>
  setProperties(newItemSource({ title, kind: "book" }), {
    authors: [author].flat(),
    dated,
    file: `${title}.pdf`,
    ...more,
  });
const project: Project = {
  name: "Freedom",
  folders: ["items"],
  pages: {
    "binder.md": "---\nbinder: 7\n---\n",
    "items/Contrat.md": book("Contrat", "Rousseau, Jean-Jacques", "1762", {
      language: "fr",
    }),
    "items/Contract.md": book("Contract", "Rousseau, Jean-Jacques", "1762", {
      language: "en",
      translators: ["Cole, G. D. H."],
      "author-pages": "2-",
    }),
    "items/Grundlegung.md": book("Grundlegung", "Kant, Immanuel", "1785", {
      language: "de",
    }),
    "items/Liberty.md": book("Liberty", "Mill, John Stuart", "1859", {
      language: "en",
    }),
    "items/Undated.md": setProperties(book("Undated", "Berlin, Isaiah", ""), {
      dated: null,
      language: "en",
    }),
  },
  files: [],
};
const TEXT = {
  "items/Contrat.pdf": {
    hash: "a",
    pages: ["La liberté est un bien. L’indépendance n’est pas la liberté."],
  },
  "items/Contract.pdf": {
    hash: "b",
    pages: [
      "This introduction by the translator speaks of freedom.",
      "To renounce liberty is to renounce being a man. Moral freedom is obedience to a law.",
    ],
  },
  "items/Grundlegung.pdf": {
    hash: "c",
    pages: ["Freiheit muss vorausgesetzt werden. Die Freiheitsidee ist eine Idee."],
  },
  "items/Liberty.pdf": {
    hash: "d",
    pages: ["The subject is civil liberty. A despotism is no freedom of theirs."],
  },
  "items/Undated.pdf": { hash: "e", pages: ["Two senses of liberty."] },
};
const items = itemsOf(project);
const authors = authorsOf(project, items);
const sources = conceptSources(project, items, TEXT);
const FORMS = ["freedom", "liberty", "liberté", "Freiheit*"];
const found = conceptUses(sources, matcherOf(FORMS), EMPTY_USES);
const columns = columnsOf(found, authors, [
  { name: "Immanuel Kant", means: "The will giving itself a law.", forms: [] },
]);

describe("a concept by author", () => {
  it("has a column for everyone with a use, the oldest first and no date last", () => {
    expect(
      columns.map((column) => [column.author.short, column.first, column.uses.length]),
    ).toEqual([
      ["Rousseau", 1762, 4],
      ["Kant", 1785, 2],
      ["Mill", 1859, 2],
      ["Berlin", null, 1],
    ]);
    expect(columns[1].note?.means).toBe("The will giving itself a law.");
  });

  it("doesn't count the pages someone else wrote", () => {
    expect(columns[0].outside).toBe(1);
    expect(columns[0].uses.some((use) => /translator/.test(use.sentence))).toBe(false);
  });

  it("sets the original before the translation, with the words of each", () => {
    expect(
      columns[0].wordings.map((wording) => [
        wordingLabel(wording),
        wording.forms.map(({ form, count }) => `${form} ${count}`),
      ]),
    ).toEqual([
      ["French, original", ["liberté 2"]],
      ["English, tr. Cole", ["freedom 1", "liberty 1"]],
    ]);
  });

  it("doesn't call a text the original when nothing says so", () => {
    expect(columns[2].wordings.map(wordingLabel)).toEqual(["English"]);
  });

  it("shows the authors you picked, or the ones with the most uses", () => {
    expect(shownColumns(columns, null)).toHaveLength(4);
    expect(
      shownColumns(columns, ["John Stuart Mill", "Jean-Jacques Rousseau"]).map(
        (column) => column.author.short,
      ),
    ).toEqual(["Rousseau", "Mill"]);
    // Picks that are all gone, as after a rename, don't leave the page empty.
    expect(shownColumns(columns, ["Nobody"])).toHaveLength(4);
    const five = [...columns, { ...columns[3], uses: [] }];
    expect(shownColumns(five, null)).toHaveLength(3);
  });

  it("finds an author's own forms in their sources alone", () => {
    const notes = [
      {
        name: "Jean-Jacques Rousseau",
        means: "",
        forms: ["indépendance", "despotism"],
      },
    ];
    const own = conceptUses(
      sources,
      matcherOf(FORMS),
      EMPTY_USES,
      [],
      findsWith(
        matchersOf(
          { forms: FORMS, leaveOut: [] },
          notes,
          (source) => authors.byItem.get(source.item.path) ?? [],
        ),
      ),
    );
    const forms = columnsOf(own, authors, notes).map((column) =>
      column.wordings.flatMap((wording) => wording.forms.map(({ form }) => form)),
    );
    expect(forms[0]).toContain("indépendance");
    expect(forms[2]).not.toContain("despotism");
  });

  it("sums up each author for the Authors page", () => {
    const [berlin, , , rousseau] = authorSummaries(authors, sources, () => [1762], [
      { name: "Freedom", uses: found },
    ]);
    expect(berlin.author.short).toBe("Berlin");
    expect(rousseau.languages).toEqual(["fr", "en"]);
    expect(rousseau.concepts).toEqual([{ name: "Freedom", uses: 4 }]);
  });

  it("goes along in the exports", () => {
    expect(authorLine(columns[0])).toBe(
      "**Jean-Jacques Rousseau** (4)\n  - French, original: liberté (2)\n  - English, tr. Cole: freedom (1), liberty (1)",
    );
    const [heading, , introduction] = conceptCsv(found, AUTHOR_CELLS).split("\r\n");
    expect(heading.endsWith(",sentence,language,translator,by the author")).toBe(true);
    expect(introduction).toBeDefined();
    const rows = conceptCsv(found, AUTHOR_CELLS).split("\r\n");
    expect(rows.find((row) => /introduction/.test(row))).toMatch(
      /,en,"Cole, G\. D\. H\.",no$/,
    );
    // Without them the file is as it was.
    expect(conceptCsv(found).split("\r\n")[0].endsWith(",sentence")).toBe(true);
  });
});

describe("what you write on an author in a concept", () => {
  it("is kept in the uses file and read back", () => {
    const file = {
      ...EMPTY_USES,
      authors: [
        {
          name: "Jean-Jacques Rousseau",
          means: "Obeying a law you gave yourself.",
          forms: ["indépendance", "indépendant*"],
        },
        { name: "Immanuel Kant", means: "", forms: ["Autonomie"] },
      ],
    };
    const text = writeUses(file, "concepts/Freedom.md");
    expect(text).toContain(
      "## Authors\n\n- **Jean-Jacques Rousseau** · Obeying a law you gave yourself.\n  - forms: indépendance, indépendant*\n- **Immanuel Kant**\n  - forms: Autonomie\n",
    );
    expect(readUses(text, "concepts/Freedom.md")).toEqual(file);
  });
});
