import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  docxText,
  formatTime,
  importTranscript,
  isTranscriptPath,
  minutesOf,
  parseTime,
  readPlainTranscript,
  readSubtitles,
  readTranscript,
  renameSpeakers,
  interviewOf,
  retargetTranscript,
  speakersOf,
  transcriptPathOf,
  turnAt,
  writeTranscript,
  type Turn,
} from "./transcript";

const TURNS: Turn[] = [
  {
    time: 192,
    speaker: "You",
    text: "When you get a reading for a course, what do you do with it first?",
  },
  { time: 198, speaker: "P03", text: "Honestly, I open it on my phone on the bus." },
  { time: 3824, speaker: "P03", text: "Only for the exam texts." },
];

describe("times", () => {
  it("writes minutes and seconds, and hours from an hour on", () => {
    expect(formatTime(0)).toBe("00:00");
    expect(formatTime(224)).toBe("03:44");
    expect(formatTime(3824)).toBe("1:03:44");
  });

  it("reads the times transcripts and subtitles write", () => {
    expect(parseTime("03:44")).toBe(224);
    expect(parseTime("1:03:44")).toBe(3824);
    expect(parseTime("00:03:44.120")).toBe(224);
    expect(parseTime("00:03:44,120")).toBe(224);
    expect(parseTime("0:0:3.12")).toBe(3);
    expect(parseTime("3:75")).toBeNull();
    expect(parseTime("soon")).toBeNull();
  });
});

describe("the transcript file", () => {
  it("names the file after the item", () => {
    expect(transcriptPathOf("items/Interview with P03.md")).toBe(
      "items/Interview with P03.transcript.md",
    );
    expect(isTranscriptPath("items/Interview with P03.transcript.md")).toBe(true);
    expect(isTranscriptPath("items/Interview with P03.md")).toBe(false);
  });

  it("writes one paragraph per turn and reads it back", () => {
    const source = writeTranscript("items/Interview with P03.md", {
      turns: TURNS,
      language: "en",
      madeBy: "import",
    });
    expect(source).toBe(
      [
        "---",
        "transcript-of: Interview with P03.md",
        "language: en",
        "made-by: import",
        "---",
        "",
        "[03:12] **You:** When you get a reading for a course, what do you do with it first?",
        "",
        "[03:18] **P03:** Honestly, I open it on my phone on the bus.",
        "",
        "[1:03:44] **P03:** Only for the exam texts.",
        "",
      ].join("\n"),
    );
    expect(readTranscript(source)).toEqual({
      turns: TURNS,
      language: "en",
      madeBy: "import",
    });
  });

  it("keeps the recording in Rapport it was made from", () => {
    const source = writeTranscript("items/P07.md", {
      turns: TURNS.slice(0, 1),
      language: "nl",
      madeBy: "rapport voxtral-mini-transcribe-3",
      rapport: "a1B2c3",
    });
    expect(source).toContain(
      "made-by: rapport voxtral-mini-transcribe-3\nrapport: a1B2c3\n",
    );
    expect(readTranscript(source).rapport).toBe("a1B2c3");
    expect(readTranscript(retargetTranscript("items/P08.md", source)).rapport).toBe(
      "a1B2c3",
    );
  });

  it("reads turns without a time or without a speaker", () => {
    const { turns } = readTranscript(
      "**You:** Hello.\n\n[00:05] Some words\non two lines.\n",
    );
    expect(turns).toEqual([
      { time: null, speaker: "You", text: "Hello." },
      { time: 5, speaker: "", text: "Some words on two lines." },
    ]);
  });

  it("points the file at an item's new name and keeps the rest", () => {
    const source = writeTranscript("items/Old.md", {
      turns: TURNS,
      language: "",
      madeBy: "",
    });
    const moved = retargetTranscript("items/New.md", source);
    expect(moved).toContain("transcript-of: New.md");
    expect(readTranscript(moved).turns).toEqual(TURNS);
  });

  it("counts speakers, minutes and finds the turn at a time", () => {
    expect(speakersOf(TURNS)).toEqual([
      { name: "You", turns: 1 },
      { name: "P03", turns: 2 },
    ]);
    expect(minutesOf(TURNS)).toBe(64);
    expect(minutesOf([{ time: null, speaker: "", text: "x" }])).toBeNull();
    expect(turnAt(TURNS, 200)).toBe(1);
    expect(turnAt(TURNS, 10)).toBe(-1);
  });

  it("gives speakers their chosen names", () => {
    const named = renameSpeakers(TURNS, { You: "Interviewer", P03: " P3 " });
    expect(named.map((turn) => turn.speaker)).toEqual(["Interviewer", "P3", "P3"]);
  });
});

describe("importing", () => {
  it("reads a WebVTT file from Teams, one turn per run of a speaker", () => {
    const vtt = [
      "WEBVTT",
      "",
      "00:00:03.120 --> 00:00:07.500",
      "<v Anna Jansen>When you get a reading,</v>",
      "",
      "00:00:07.500 --> 00:00:09.000",
      "<v Anna Jansen>what do you do first?</v>",
      "",
      "00:00:09.400 --> 00:00:12.000",
      "<v Speaker 2>I open it on my phone.</v>",
    ].join("\n");
    expect(readSubtitles(vtt)).toEqual([
      {
        time: 3,
        speaker: "Anna Jansen",
        text: "When you get a reading, what do you do first?",
      },
      { time: 9, speaker: "Speaker 2", text: "I open it on my phone." },
    ]);
  });

  it("reads a SubRip file with names before a colon", () => {
    const srt = [
      "1",
      "00:03:12,000 --> 00:03:17,000",
      "Interviewer: And do you ever print it?",
      "",
      "2",
      "00:03:18,000 --> 00:03:20,000",
      "P03: Only for the exam texts.",
    ].join("\r\n");
    expect(importTranscript("p03.srt", strToU8(srt))).toEqual([
      { time: 192, speaker: "Interviewer", text: "And do you ever print it?" },
      { time: 198, speaker: "P03", text: "Only for the exam texts." },
    ]);
  });

  it("reads Otter's text: who and when on a line, then the words", () => {
    const otter =
      "Speaker 1  0:03\nWhen you get a reading,\nwhat do you do?\n\nSpeaker 2  0:09\nI open it on my phone.\n";
    expect(readPlainTranscript(otter)).toEqual([
      {
        time: 3,
        speaker: "Speaker 1",
        text: "When you get a reading, what do you do?",
      },
      { time: 9, speaker: "Speaker 2", text: "I open it on my phone." },
    ]);
  });

  it("reads lines with the time first, and lines with only a name", () => {
    const text =
      "[00:03:12] You: What do you do first?\n(03:18) P03: I scroll through it.\nYou: And then?\nP03: Then I read.\nIt takes a while.";
    expect(readPlainTranscript(text)).toEqual([
      { time: 192, speaker: "You", text: "What do you do first?" },
      { time: 198, speaker: "P03", text: "I scroll through it." },
      { time: null, speaker: "You", text: "And then?" },
      { time: null, speaker: "P03", text: "Then I read. It takes a while." },
    ]);
  });

  it("reads older Teams transcripts: a time range, a name, the words", () => {
    const text =
      "0:0:3.120 --> 0:0:7.500\nAnna Jansen\nWhen you get a reading, what do you do?\n\n0:0:9.400 --> 0:0:12.0\nSpeaker 2\nI open it.";
    expect(readPlainTranscript(text)).toEqual([
      {
        time: 3,
        speaker: "Anna Jansen",
        text: "When you get a reading, what do you do?",
      },
      { time: 9, speaker: "Speaker 2", text: "I open it." },
    ]);
  });

  it("keeps a sentence with a colon as words, and paragraphs without names as turns", () => {
    const text = "This is it: the whole story.\n\nA second paragraph.";
    expect(readPlainTranscript(text)).toEqual([
      { time: null, speaker: "", text: "This is it: the whole story." },
      { time: null, speaker: "", text: "A second paragraph." },
    ]);
  });

  it("reads the paragraphs of a Word file", () => {
    const xml = `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Speaker 1</w:t></w:r><w:r><w:tab/><w:t>0:03</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">When you get </w:t></w:r><w:r><w:t>a reading?</w:t></w:r></w:p><w:p><w:r><w:t>Speaker 2   0:09</w:t></w:r></w:p><w:p><w:r><w:t>I open it.</w:t></w:r></w:p></w:body></w:document>`;
    const docx = zipSync({ "word/document.xml": strToU8(xml) });
    expect(docxText(docx)).toBe(
      "Speaker 1\t0:03\nWhen you get a reading?\nSpeaker 2   0:09\nI open it.",
    );
    expect(importTranscript("P05 interview.docx", docx)).toEqual([
      { time: 3, speaker: "Speaker 1", text: "When you get a reading?" },
      { time: 9, speaker: "Speaker 2", text: "I open it." },
    ]);
  });
});

describe("the interview of a recording", () => {
  const made = (rapport?: string) =>
    writeTranscript("items/P08.md", {
      language: "en",
      madeBy: "",
      turns: [],
      ...(rapport ? { rapport } : {}),
    });

  it("finds it by the recording its transcript names, also after a rename", () => {
    const pages = {
      "items/Pilot.md": "# Pilot",
      "items/Pilot.transcript.md": made("r1"),
    };
    expect(interviewOf(pages, "r1", "items/P08.md")).toBe("items/Pilot.md");
  });

  it("falls back to where Rapport wrote it when the transcript names no recording", () => {
    const pages = { "items/P08.md": "# P08", "items/P08.transcript.md": made() };
    expect(interviewOf(pages, "r1", "items/P08.md")).toBe("items/P08.md");
    expect(interviewOf(pages, "r1")).toBeNull();
  });

  it("finds none once it is deleted, also when another interview took its name", () => {
    expect(
      interviewOf({ "items/Other.md": "# Other" }, "r1", "items/P08.md"),
    ).toBeNull();
    const pages = { "items/P08.md": "# P08", "items/P08.transcript.md": made("r2") };
    expect(interviewOf(pages, "r1", "items/P08.md")).toBeNull();
  });
});
