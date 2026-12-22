import { describe, expect, it } from "vitest";
import {
  BINDER_FILE,
  FIRST_FORMAT,
  itemsOf,
  readBinderInfo,
  writeBinderFormat,
  writeBinderInfo,
} from "./binder";
import { readHighlights, writeHighlights, type Highlight } from "./highlights";
import { inList } from "./lists";
import {
  orderAfterRegroup,
  overviewMarkdown,
  readTopicFile,
  topicGroups,
  topicOverview,
  topicContents,
  topicMarkdown,
  topicName,
  topicOrder,
  topicsIn,
  topicWrites,
  writeTopicFile,
  writeTopicOrder,
} from "./topics";

const MARKS: Highlight[] = [
  {
    id: "k3x9q2",
    category: "claim",
    page: 4,
    text: "Students who read on paper remembered more.",
    topics: ["Recall", "Reading on screen"],
  },
  { id: "q0w8ea", category: "quote", page: null, text: "Slower on screen." },
];

const project = () => ({
  name: "Thesis",
  folders: ["items", "topics"],
  pages: {
    [BINDER_FILE]:
      "---\nbinder: 2\ntopics: [Reading on screen, Recall]\n---\n\nQuestion\n",
    "items/Screen or paper.md":
      '---\ntitle: Screen or paper\nkind: article\nstatus: to-read\nauthors: ["Okafor, Nkem"]\nyear: 2021\n---\n',
    "items/Screen or paper.highlights.md": writeHighlights(
      "items/Screen or paper.md",
      MARKS,
    ),
    "items/The reading student.md":
      "---\ntitle: The reading student\nkind: book\nstatus: to-read\nyear: 2019\ntopics: [Recall]\n---\n",
    "items/A thought.md":
      "---\ntitle: A thought\nkind: thought\ntopics: [Recall]\n---\n",
    "topics/Recall.md":
      "---\nkind: topic\nabout: What students remember.\n---\n\nMy notes.\n",
  } as Record<string, string>,
});

describe("topics", () => {
  it("writes and reads topics on a highlight", () => {
    const source = writeHighlights("items/A.md", MARKS);
    expect(source).toContain(
      "- **Claim** · p. 4 · “Students who read on paper remembered more.” · [[Recall]] [[Reading on screen]] ^k3x9q2",
    );
    expect(source).toContain("- **Quote** · “Slower on screen.” ^q0w8ea");
    expect(readHighlights(source).highlights).toEqual(MARKS);
  });

  it("keeps names a file and a link can hold", () => {
    expect(topicName("  [[Recall]] ")).toBe("Recall");
    expect(topicName("Screen | paper # 2")).toBe("Screen paper 2");
    expect(topicName("[]")).toBe("");
  });

  it("leaves topic files out of the items and reads them", () => {
    const p = project();
    const items = itemsOf(p);
    expect(items.map((item) => item.path)).not.toContain("topics/Recall.md");
    const screen = items.find((item) => item.title === "Screen or paper");
    expect(screen?.highlightTopics).toEqual(["Recall", "Reading on screen"]);
    expect(readTopicFile("topics/Recall.md", p.pages["topics/Recall.md"])).toEqual({
      name: "Recall",
      path: "topics/Recall.md",
      about: "What students remember.",
      group: "",
      markdown: "My notes.\n",
    });
  });

  it("finds every topic in the order of binder.md", () => {
    const p = project();
    expect(topicsIn(p, itemsOf(p))).toEqual([
      {
        name: "Reading on screen",
        path: null,
        group: "",
        about: "",
        highlights: 1,
        items: 0,
      },
      {
        name: "Recall",
        path: "topics/Recall.md",
        group: "",
        about: "What students remember.",
        highlights: 1,
        items: 2,
      },
    ]);
  });

  it("gathers a topic's sources, highlights and notes", () => {
    const p = project();
    const contents = topicContents(p, itemsOf(p), "Recall");
    expect(contents.highlights).toBe(1);
    expect(
      contents.sources.map((s) => [s.item.title, s.highlights.length, s.onItem]),
    ).toEqual([
      ["Screen or paper", 1, false],
      ["The reading student", 0, true],
    ]);
    expect(contents.notes.map((note) => note.title)).toEqual(["A thought"]);
  });

  it("renames a topic everywhere", () => {
    const p = project();
    const writes = Object.fromEntries(topicWrites(p, itemsOf(p), "Recall", "Memory"));
    expect(writes["items/The reading student.md"]).toContain("topics: [Memory]");
    expect(writes["items/A thought.md"]).toContain("topics: [Memory]");
    expect(writes["items/Screen or paper.highlights.md"]).toContain(
      "· [[Memory]] [[Reading on screen]] ^k3x9q2",
    );
    expect(topicOrder(writes[BINDER_FILE])).toEqual(["Reading on screen", "Memory"]);
  });

  it("takes a deleted topic off everything", () => {
    const p = project();
    const writes = Object.fromEntries(
      topicWrites(p, itemsOf(p), "Reading on screen", null),
    );
    expect(writes["items/Screen or paper.highlights.md"]).toContain(
      "· [[Recall]] ^k3x9q2",
    );
    expect(topicOrder(writes[BINDER_FILE])).toEqual(["Recall"]);
    expect(writes["items/The reading student.md"]).toBeUndefined();
  });

  it("writes a topic's file and keeps lines it doesn't know", () => {
    const before = "---\nkind: topic\ncolor: red\n---\n\nOld notes\n";
    expect(writeTopicFile(before, { about: "One line" })).toBe(
      "---\nkind: topic\nabout: One line\ncolor: red\n---\n\nOld notes\n",
    );
    expect(writeTopicFile(undefined, { markdown: "New\n" })).toBe(
      "---\nkind: topic\n---\n\nNew\n",
    );
  });

  it("writes the order into binder.md", () => {
    const source = writeTopicOrder("---\nbinder: 2\n---\n\nQ\n", ["B", "A"]);
    expect(source).toBe("---\nbinder: 2\ntopics: [B, A]\n---\n\nQ\n");
    expect(topicOrder(writeTopicOrder(source, []))).toEqual([]);
  });

  it("filters lists on item and highlight topics", () => {
    const p = project();
    const items = itemsOf(p);
    const list = {
      name: "On screen",
      filters: { topics: ["Reading on screen"] },
      unknown: [],
    };
    expect(
      items.filter((item) => inList(item, list)).map((item) => item.title),
    ).toEqual(["Screen or paper"]);
  });

  it("moves a binder to version 2 and never back", () => {
    const info = (source: string) =>
      readBinderInfo({ name: "B", folders: [], pages: { [BINDER_FILE]: source } })
        .format;
    const one = writeBinderInfo(undefined, { question: "Question" });
    expect(info(one)).toBe(FIRST_FORMAT);
    const two = writeBinderFormat(one, 2);
    expect(info(two)).toBe(2);
    expect(info(writeBinderFormat(two, 1))).toBe(2);
    expect(two).toContain("Question");
  });

  it("exports a topic as Markdown with its works", () => {
    const p = project();
    const items = itemsOf(p);
    const file = readTopicFile("topics/Recall.md", p.pages["topics/Recall.md"]);
    const markdown = topicMarkdown("Recall", file, topicContents(p, items, "Recall"), {
      notes: "Notes",
      sources: "What your sources say",
      notesAndThoughts: "Notes and thoughts",
      works: "Works",
      noHighlights: "No highlights yet.",
    });
    expect(markdown).toContain(
      "# Recall\n\nWhat students remember.\n\n## Notes\n\nMy notes.",
    );
    expect(markdown).toContain(
      "### Okafor 2021: Screen or paper\n\n- **Claim** · p. 4 · “Students who read on paper remembered more.”",
    );
    expect(markdown).toContain("### 2019: The reading student\n\nNo highlights yet.");
    expect(markdown).toContain("## Notes and thoughts\n\n- A thought");
    expect(markdown).toContain("## Works\n\n- Okafor, N. (2021). Screen or paper.");
  });

  it("writes a topic's group and takes it out again", () => {
    const grouped = writeTopicFile(project().pages["topics/Recall.md"], {
      group: " Barriers, [old] ",
    });
    expect(grouped).toContain("about: What students remember.\ngroup: Barriers old\n");
    expect(readTopicFile("topics/Recall.md", grouped).group).toBe("Barriers old");
    expect(writeTopicFile(grouped, { group: "" })).not.toContain("group:");
  });

  it("puts topics in a group together, the others last", () => {
    const p = project();
    p.pages["topics/Recall.md"] = writeTopicFile(p.pages["topics/Recall.md"], {
      group: "Memory",
    });
    p.pages[BINDER_FILE] = writeTopicOrder(p.pages[BINDER_FILE], [
      "Reading on screen",
      "Recall",
    ]);
    const topics = topicsIn(p, itemsOf(p));
    expect(topics.map((topic) => [topic.name, topic.group])).toEqual([
      ["Recall", "Memory"],
      ["Reading on screen", ""],
    ]);
    expect(topicGroups(topics).map((group) => group.name)).toEqual(["Memory", ""]);
  });

  it("moves a topic after its new group's last topic", () => {
    const topics = [
      { name: "A", group: "One" },
      { name: "B", group: "Two" },
      { name: "C", group: "One" },
      { name: "D", group: "" },
    ];
    expect(orderAfterRegroup(topics, "D", "One")).toEqual(["A", "B", "C", "D"]);
    expect(orderAfterRegroup(topics, "A", "")).toEqual(["B", "C", "D", "A"]);
    expect(orderAfterRegroup(topics, "B", "New")).toEqual(["A", "C", "D", "B"]);
  });

  it("shows every interview in the overview, and the papers on a topic", () => {
    const p = project();
    p.pages["items/Interview with P03.md"] =
      "---\ntitle: Interview with P03\nkind: interview\nrecorded: 2026-11-04\nspeakers: [You, P03]\n---\n";
    p.pages["items/Interview with P01.md"] =
      "---\ntitle: Interview with P01\nkind: interview\nrecorded: 2026-10-28\nspeakers: [You, P01]\ntopics: [Recall]\n---\n";
    const names = ["Reading on screen", "Recall"];
    const rows = topicOverview(p, itemsOf(p), names);
    expect(rows.map((row) => row.item.title)).toEqual([
      "Interview with P01",
      "Interview with P03",
      "Screen or paper",
      "The reading student",
    ]);
    const topics = topicsIn(p, itemsOf(p));
    const words = {
      topic: "Topic",
      about: "What it means",
      papers: "Papers",
      other: "Other",
      onTopic: "On topic",
    };
    expect(overviewMarkdown(topics, rows, "interviews", words)).toBe(
      [
        "| Topic | What it means | P01 | P03 | Papers |",
        "| --- | --- | --- | --- | --- |",
        "| Reading on screen |  |  |  | 1 |",
        "| Recall | What students remember. | On topic |  | 1 |",
        "",
      ].join("\n"),
    );
  });
});
