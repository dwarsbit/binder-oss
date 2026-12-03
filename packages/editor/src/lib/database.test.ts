import { describe, expect, it } from "vitest";
import {
  applyView,
  databaseOf,
  fromCsv,
  isDatabase,
  newDatabase,
  newEntry,
  parseCsv,
  readDatabase,
  readDatabaseBlock,
  readEntries,
  readValues,
  setEntryValue,
  splitEntryProperties,
  joinEntryProperties,
  toCsv,
  viewFields,
  writeDatabase,
  writeDatabaseBlock,
  type DatabaseSettings,
  type Field,
} from "./database";
import { readPage, writePage } from "./page-file";

const settings: DatabaseSettings = {
  properties: [
    {
      key: "status",
      kind: "status",
      options: [
        { name: "To read", color: "sky" },
        { name: "Reading", color: "amber" },
        { name: "Read", color: "green" },
      ],
    },
    { key: "year", kind: "number" },
    { key: "themes", kind: "tags" },
    { key: "words", name: "Word count", kind: "words" },
  ],
  views: [
    {
      name: "Matrix",
      type: "table",
      columns: ["year", "status"],
      filter: [{ key: "year", op: "at-least", value: "2000" }],
      sort: [{ key: "year", descending: true }],
    },
  ],
};

const databasePage = writePage({
  title: "Reading list",
  properties: writeDatabase("tags: [thesis]", settings),
  markdown: "Every paper for chapter 2.\n",
});

const pages: Record<string, string> = {
  "Reading list.md": databasePage,
  "Reading list/Lee and See 2004.md": writePage({
    title: "Lee and See 2004",
    properties: "status: Read\nyear: 2004\nthemes: [trust, design]",
    markdown: "Trust guides reliance.\n",
  }),
  "Reading list/Parasuraman and Riley 1997.md": writePage({
    title: "Parasuraman and Riley 1997",
    properties: "status: Read\nyear: 1997",
    markdown: "",
  }),
  "Reading list/Hoff and Bashir 2015.md": writePage({
    title: "Hoff and Bashir 2015",
    properties: "status: Reading\nyear: 2015\nthemes: [trust, model]",
    markdown: "",
  }),
  "Reading list/Notes/Deeper.md": writePage({
    title: "Deeper",
    properties: "",
    markdown: "",
  }),
  "Introduction.md": writePage({ title: "Introduction", properties: "", markdown: "" }),
};

describe("database settings", () => {
  it("reads back what it writes, and keeps the other front matter lines", () => {
    const page = readPage(databasePage);
    expect(page.properties.startsWith("tags: [thesis]\ndatabase:")).toBe(true);
    expect(readDatabase(page.properties)).toEqual(settings);
  });

  it("replaces the block in place", () => {
    const first = writeDatabase("a: 1\nb: 2", newDatabase());
    const lines = first.split("\n");
    lines.push("c: 3");
    const next = writeDatabase(lines.join("\n"), settings);
    expect(next.startsWith("a: 1\nb: 2\ndatabase:")).toBe(true);
    expect(next.endsWith("\nc: 3")).toBe(true);
    expect(readDatabase(next)).toEqual(settings);
  });

  it("knows a database page from a page", () => {
    expect(isDatabase(databasePage)).toBe(true);
    expect(isDatabase(pages["Introduction.md"])).toBe(false);
    expect(readDatabase("title: x")).toBeNull();
    expect(databaseOf(pages, "Reading list/Lee and See 2004.md")).toBe(
      "Reading list.md",
    );
    expect(databaseOf(pages, "Introduction.md")).toBeNull();
  });

  it("is lenient with settings typed by hand", () => {
    const read = readDatabase(
      "database:\n  properties:\n    - key: status\n      kind: nonsense\n    - status\n    - key: title\n  views: nothing",
    );
    expect(read).toEqual({
      properties: [{ key: "status", kind: "text" }],
      views: [{ name: "Table", type: "table" }],
    });
  });
});

describe("entries", () => {
  const entries = readEntries(pages, "Reading list.md");

  it("are the pages directly in the database's folder", () => {
    expect(entries.map((entry) => entry.title)).toEqual([
      "Hoff and Bashir 2015",
      "Lee and See 2004",
      "Parasuraman and Riley 1997",
    ]);
    expect(entries[1].values).toEqual({
      status: "Read",
      year: 2004,
      themes: ["trust", "design"],
    });
    expect(entries[1].words).toBe(3);
  });

  it("are filtered and sorted by a view", () => {
    const view = settings.views[0];
    expect(applyView(entries, view, settings.properties).map((e) => e.title)).toEqual([
      "Hoff and Bashir 2015",
      "Lee and See 2004",
    ]);
    expect(viewFields(view, settings.properties).map((f) => f.key)).toEqual([
      "year",
      "status",
    ]);
  });

  it("sort a status in the order of its options, and search every value", () => {
    const view = { name: "", type: "table" as const, sort: [{ key: "status" }] };
    expect(
      applyView(entries, view, settings.properties).map((e) => e.values.status),
    ).toEqual(["Reading", "Read", "Read"]);
    expect(
      applyView(entries, view, settings.properties, "design").map((e) => e.title),
    ).toEqual(["Lee and See 2004"]);
    const tagged = {
      name: "",
      type: "table" as const,
      filter: [{ key: "themes", op: "is" as const, value: "model" }],
    };
    expect(applyView(entries, tagged, settings.properties).map((e) => e.title)).toEqual(
      ["Hoff and Bashir 2015"],
    );
  });

  it("change one line of their front matter", () => {
    const [status, year, themes, words] = settings.properties as [
      Field,
      Field,
      Field,
      Field,
    ];
    const source = pages["Reading list/Lee and See 2004.md"];
    const read = setEntryValue(source, status, "Reading");
    expect(readPage(read).properties).toBe(
      "status: Reading\nyear: 2004\nthemes: [trust, design]",
    );
    expect(readPage(setEntryValue(source, year, null)).properties).toBe(
      "status: Read\nthemes: [trust, design]",
    );
    expect(readPage(setEntryValue(source, themes, "a, b")).properties).toBe(
      "status: Read\nyear: 2004\nthemes: [a, b]",
    );
    expect(setEntryValue(source, words, 12)).toBe(source);
    expect(readPage(setEntryValue(source, year, "2004b")).properties).toBe(
      "status: Read\nyear: 2004b\nthemes: [trust, design]",
    );
  });

  it("keep the lines of their fields apart from the rest", () => {
    const properties = "status: Read\nnote: x\nthemes:\n  - a\n  - b\nyear: 2004";
    const { own, rest } = splitEntryProperties(properties, settings.properties);
    expect(own).toBe("status: Read\nthemes:\n  - a\n  - b\nyear: 2004");
    expect(rest).toBe("note: x");
    expect(readValues("status: Read\nyear: 2004\nthemes: [a, b]")).toEqual({
      status: "Read",
      year: 2004,
      themes: ["a", "b"],
    });
    expect(joinEntryProperties(own, "")).toBe(own);
    expect(joinEntryProperties("", rest)).toBe(rest);
  });

  it("start with a title and values", () => {
    const source = newEntry("New paper", settings.properties, { status: "To read" });
    expect(readPage(source)).toEqual({
      title: "New paper",
      properties: "status: To read",
      markdown: "",
    });
  });
});

describe("CSV", () => {
  it("writes a view and reads it back", () => {
    const entries = readEntries(pages, "Reading list.md");
    const fields = settings.properties.slice(0, 3);
    const csv = toCsv(entries, fields);
    expect(csv.split("\r\n")[0]).toBe("Title,Status,Year,Themes");
    expect(csv).toContain('Lee and See 2004,Read,2004,"trust, design"');
    const read = fromCsv(csv, fields);
    expect(read.fields).toEqual(fields);
    expect(read.rows[1]).toEqual({
      title: "Lee and See 2004",
      values: { status: "Read", year: 2004, themes: ["trust", "design"] },
    });
  });

  it("makes fields of the kinds the values suggest", () => {
    const read = fromCsv(
      'Name;Method;N;Date;Notes\n"Smith; 2020";Survey;120;2024-01-05;"a ""quoted"" note"\nLee;Survey;80;2024-02-01;\nKim;Interviews;12;2024-03-01;x\n',
      [],
    );
    expect(read.fields.map((field) => [field.key, field.kind])).toEqual([
      ["method", "select"],
      ["n", "number"],
      ["date", "date"],
      ["notes", "text"],
    ]);
    expect(read.fields[1].name).toBeUndefined();
    expect(read.rows[0]).toEqual({
      title: "Smith; 2020",
      values: {
        method: "Survey",
        n: 120,
        date: "2024-01-05",
        notes: 'a "quoted" note',
      },
    });
  });

  it("reads quoted line breaks", () => {
    expect(parseCsv('a,b\r\n"one\ntwo",3\r\n')).toEqual([
      ["a", "b"],
      ["one\ntwo", "3"],
    ]);
  });
});

describe("the database block", () => {
  it("names a database and a view", () => {
    const text = writeDatabaseBlock({ source: "Reading list", view: "To read" });
    expect(text).toBe("source: Reading list\nview: To read");
    expect(readDatabaseBlock(text)).toEqual({
      source: "Reading list",
      view: "To read",
    });
    expect(readDatabaseBlock("view: x")).toBeNull();
    expect(readDatabaseBlock(": :")).toBeNull();
  });
});
