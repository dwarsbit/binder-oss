import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { BINDER_FILE, itemsOf } from "./binder";
import {
  codedPassages,
  codedProject,
  codedScope,
  findPassage,
  passageNotes,
  transcriptPlain,
} from "./coded-export";
import { writeHighlights } from "./highlights";
import { codebookXml, codePointAt, qdpx, qdpxFiles, xmlText } from "./qdpx";
import { topicsIn, writeTopicFile } from "./topics";

const project = () => ({
  name: "Thesis",
  folders: ["items", "topics"],
  pages: {
    [BINDER_FILE]: "---\nbinder: 4\ntopics: [Skimming, Printing costs]\n---\n",
    "items/Interview with P03.md":
      "---\ntitle: Interview with P03\nkind: interview\nrecorded: 2026-11-04\nspeakers: [You, P03]\nfile: Interview with P03.transcript.md\n---\n",
    "items/Interview with P03.transcript.md":
      "---\ntranscript-of: Interview with P03.md\nlanguage: en\nmade-by: import\n---\n\n[03:12] **You:** What do you do with a reading first?\n\n[03:18] **P03:** I open it on my phone on the bus. I skim the headings first.\n",
    "items/Interview with P03.highlights.md": writeHighlights(
      "items/Interview with P03.md",
      [
        {
          id: "a1b2c3",
          category: "quote",
          page: 198,
          text: "I skim the headings first.",
          topics: ["Skimming"],
        },
        { id: "d4e5f6", category: "quote", page: 192, text: "What do you do" },
      ],
      undefined,
      "time",
    ),
    "items/Screen or paper.md":
      '---\ntitle: Screen or paper\nkind: article\nauthors: ["Okafor, Nkem"]\nyear: 2021\nfile: Screen or paper.pdf\n---\n',
    "items/Screen or paper.highlights.md": writeHighlights("items/Screen or paper.md", [
      {
        id: "k3x9q2",
        category: "claim",
        page: 2,
        text: "Printing is expensive.",
        topics: ["Printing costs"],
      },
    ]),
    "items/On skimming.md":
      "---\ntitle: On skimming\nkind: note\n---\n\n> “I skim the headings first.” [P03, t. 03:18](Interview%20with%20P03.transcript.md#t=03:18&highlight=a1b2c3)\n\nShe skims to save time.\n",
    "topics/Skimming.md": writeTopicFile(undefined, {
      about: "Reading for headings.",
      group: "Reading practices",
      markdown: "Seen in most interviews.\n",
    }),
  } as Record<string, string>,
});

const guids = () => {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
};

describe("coded interviews", () => {
  it("finds a passage whatever its spaces, near its place first", () => {
    const text = "one two\nthree. one two three.";
    expect(findPassage(text, "one  two three")).toEqual([0, 13]);
    expect(findPassage(text, "one two three", 15)).toEqual([15, 28]);
    expect(findPassage(text, "ONE TWO")).toEqual([0, 7]);
    expect(findPassage(text, "four")).toBeNull();
  });

  it("writes a transcript a turn a line", () => {
    const { text, lines } = transcriptPlain([
      { time: 0, speaker: "You", text: "Hello." },
      { time: null, speaker: "", text: "Noise." },
    ]);
    expect(text).toBe("[00:00] You: Hello.\nNoise.\n");
    expect(lines).toEqual([
      { time: 0, start: 0, end: 19 },
      { time: null, start: 20, end: 26 },
    ]);
  });

  it("counts characters as code points and escapes XML", () => {
    expect(codePointAt("a😀b", 3)).toBe(2);
    expect(xmlText('a < b & "c"\u0001')).toBe("a &lt; b &amp; &quot;c&quot;");
  });

  it("finds the notes that quote a passage", () => {
    const notes = passageNotes(itemsOf(project()));
    expect([...notes.keys()]).toEqual([
      "items/Interview with P03.transcript.md#a1b2c3",
    ]);
  });

  it("makes a project of the interviews and papers on a topic", async () => {
    const p = project();
    const items = itemsOf(p);
    const scope = codedScope(p, items);
    expect(scope.interviews.map((item) => item.title)).toEqual(["Interview with P03"]);
    expect(scope.papers.map((item) => item.title)).toEqual(["Screen or paper"]);
    expect(codedPassages(p, [...scope.interviews, ...scope.papers])).toBe(2);

    const made = await codedProject(
      p,
      scope,
      topicsIn(p, items),
      { topicNotes: true, passageNotes: true },
      items,
      async () => ["Page one.", "Printing is\nexpensive. So we read on screens."],
      new Date("2026-12-10T12:00:00Z"),
    );
    const [interview, paper] = made.sources;
    expect(interview.name).toBe("Interview with P03");
    const [selection] = interview.selections;
    expect(interview.text.slice(selection.start, selection.end)).toBe(
      "I skim the headings first.",
    );
    expect(selection.memos[0].name).toBe("On skimming");
    expect(paper.name).toBe("Screen or paper (Okafor 2021)");
    expect(paper.text.slice(paper.selections[0].start, paper.selections[0].end)).toBe(
      "Printing is\nexpensive.",
    );

    const files = qdpxFiles(made, guids());
    const xml = files["project.qde"];
    expect(xml).toContain(
      '<Project xmlns="urn:QDA-XML:project:1.0" name="Thesis" origin="Binder"',
    );
    expect(xml).toMatch(
      /<Code guid="[^"]+" name="Skimming" isCodable="true"><Description>Reading for headings\.<\/Description><NoteRef targetGUID="[^"]+"\/><\/Code>/,
    );
    expect(xml).toContain('<Set guid="');
    expect(xml).toContain('name="Reading practices"><MemberCode targetGUID="');
    expect(xml).toMatch(/plainTextPath="internal:\/\/[0-9a-f-]+\.txt"/);
    expect(xml).toContain(
      "<PlainTextContent>Seen in most interviews.</PlainTextContent>",
    );
    // Sources come before notes, and notes before sets, as the schema orders them.
    expect(xml.indexOf("<Sources>")).toBeLessThan(xml.indexOf("<Notes>"));
    expect(xml.indexOf("<Notes>")).toBeLessThan(xml.indexOf("<Sets>"));
    const texts = Object.keys(files).filter((path) => path.startsWith("sources/"));
    expect(texts).toHaveLength(2);

    const zip = unzipSync(qdpx(made, guids()));
    expect(Object.keys(zip).sort()).toEqual(["project.qde", ...texts].sort());
    expect(strFromU8(zip["project.qde"])).toBe(xml);
  });

  it("writes a codebook alone", () => {
    const xml = codebookXml(
      [
        {
          name: "Skimming",
          description: "Reading for headings.",
          group: "Practices",
          memo: "",
        },
        { name: "Recall", description: "", group: "", memo: "" },
      ],
      guids(),
    );
    expect(xml).toContain(
      '<CodeBook xmlns="urn:QDA-XML:codebook:1.0" origin="Binder">',
    );
    expect(xml).toContain(
      '<Code guid="00000000-0000-4000-8000-000000000002" name="Recall" isCodable="true"/>',
    );
    expect(xml).toContain(
      '<Set guid="00000000-0000-4000-8000-000000000003" name="Practices"><MemberCode guid="00000000-0000-4000-8000-000000000001"/></Set>',
    );
  });
});
