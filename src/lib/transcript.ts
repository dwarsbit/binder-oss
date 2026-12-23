import { strFromU8, unzipSync } from "fflate";
import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import { formatProperties, parseProperties } from "@scholarkit/editor/lib/properties";
import { baseName } from "@scholarkit/editor/lib/paths";

/**
 * An interview's transcript, kept next to its item in
 * `<item>.transcript.md`: one paragraph per turn, with its time and who
 * speaks. `docs/format.md` describes the file. This file also reads the
 * transcripts other tools make (Word, text and subtitle files), to import.
 */

export interface Turn {
  /** When the turn starts, in seconds from the start; null when the transcript has no times. */
  time: number | null;
  /** Who speaks; empty when the transcript doesn't say. */
  speaker: string;
  /** What they say, on one line. */
  text: string;
}

export interface Transcript {
  turns: Turn[];
  /** The language, as a code such as `nl` or `en`; empty when unknown. */
  language: string;
  /** What made it: `import` for a file brought in, or the speech model that wrote it. */
  madeBy: string;
  /** The recording in Rapport it was made from, by its id: Edit in Rapport opens it. */
  rapport?: string;
}

/** The transcript next to an item, and whether a path is one. */
export const transcriptPathOf = (itemPath: string) =>
  itemPath.replace(/\.md$/i, "") + ".transcript.md";
export const isTranscriptPath = (path: string) => /\.transcript\.md$/i.test(path);

/** A time as transcripts write it: `03:44`, or `1:03:44` from an hour on. */
export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Seconds from a time as written: `03:44`, `1:03:44`, `00:03:44.120` or `0:0:3,5`; null when it is none. */
export function parseTime(text: string): number | null {
  const found = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:[.,]\d+)?$/.exec(text.trim());
  if (!found) return null;
  const [, h, m, s] = found;
  if (Number(s) > 59 || (h !== undefined && Number(m) > 59)) return null;
  return Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s);
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** A turn as a paragraph of the file: `[03:44] **P03:** Only for the exam texts.` */
export const turnLine = (turn: Turn) =>
  [
    turn.time === null ? "" : `[${formatTime(turn.time)}]`,
    turn.speaker ? `**${oneLine(turn.speaker).replace(/\*/g, "")}:**` : "",
    oneLine(turn.text),
  ]
    .filter(Boolean)
    .join(" ");

const TURN =
  /^(?:\[(\d{1,2}:\d{2}(?::\d{2})?)\][ \t]*)?(?:\*\*([^*]+?):\*\*[ \t]*)?([\s\S]*)$/;

/** The transcript a file holds. */
export function readTranscript(source: string | undefined): Transcript {
  if (!source) return { turns: [], language: "", madeBy: "" };
  const page = readPage(source);
  const properties = parseProperties(page.properties);
  const value = (key: string) => {
    const found = properties.find((p) => p.kind !== "raw" && p.key === key);
    return found && found.kind !== "raw" && found.kind !== "list"
      ? String(found.value).trim()
      : "";
  };
  const turns: Turn[] = [];
  for (const paragraph of page.markdown.split(/\r?\n[ \t]*\r?\n/)) {
    if (!paragraph.trim()) continue;
    const found = TURN.exec(paragraph.trim());
    const time = found?.[1] ? parseTime(found[1]) : null;
    turns.push({
      time,
      speaker: found?.[2]?.trim() ?? "",
      text: oneLine(found?.[3] ?? paragraph),
    });
  }
  const rapport = value("rapport");
  return {
    turns,
    language: value("language"),
    madeBy: value("made-by"),
    ...(rapport ? { rapport } : {}),
  };
}

/**
 * The interview made from a recording of Rapport: the item whose transcript names it, also after
 * a rename. `item` is where Rapport wrote it, for a transcript that names no recording. Null when
 * the binder doesn't have it anymore.
 */
export function interviewOf(
  pages: Record<string, string>,
  recording: string,
  item?: string,
): string | null {
  for (const [path, source] of Object.entries(pages)) {
    if (!isTranscriptPath(path)) continue;
    if (readTranscript(source).rapport !== recording) continue;
    const owner = path.replace(/\.transcript\.md$/i, ".md");
    if (owner in pages) return owner;
  }
  if (!item || !(item in pages)) return null;
  const other = readTranscript(pages[transcriptPathOf(item)]).rapport;
  return other ? null : item;
}

/** The transcript file for an item. */
export function writeTranscript(itemPath: string, transcript: Transcript): string {
  return writePage({
    title: "",
    properties: formatProperties([
      { kind: "text", key: "transcript-of", value: baseName(itemPath) },
      ...(transcript.language
        ? [{ kind: "text" as const, key: "language", value: transcript.language }]
        : []),
      ...(transcript.madeBy
        ? [{ kind: "text" as const, key: "made-by", value: transcript.madeBy }]
        : []),
      ...(transcript.rapport
        ? [{ kind: "text" as const, key: "rapport", value: transcript.rapport }]
        : []),
    ]),
    markdown: transcript.turns.length
      ? `${transcript.turns.map(turnLine).join("\n\n")}\n`
      : "",
  });
}

/** A transcript file with `transcript-of` pointing at the item's new name. */
export function retargetTranscript(itemPath: string, source: string): string {
  const page = readPage(source);
  const properties = parseProperties(page.properties).map((p) =>
    p.kind !== "raw" && p.key === "transcript-of"
      ? { kind: "text" as const, key: p.key, value: baseName(itemPath) }
      : p,
  );
  return writePage({ ...page, properties: formatProperties(properties) });
}

/** Who speaks, in the order they first speak, with how many turns each has. */
export function speakersOf(turns: Turn[]): Array<{ name: string; turns: number }> {
  const counts = new Map<string, number>();
  for (const turn of turns)
    if (turn.speaker) counts.set(turn.speaker, (counts.get(turn.speaker) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, turns: count }));
}

/** How long the interview runs, in whole minutes, from its last time; null without times. */
export function minutesOf(turns: Turn[]): number | null {
  const times = turns.map((turn) => turn.time).filter((time) => time !== null);
  return times.length ? Math.max(1, Math.round(Math.max(...times) / 60)) : null;
}

/** The turn a time falls in: the last that starts at it or before. */
export function turnAt(turns: Turn[], time: number): number {
  let found = -1;
  turns.forEach((turn, index) => {
    if (turn.time !== null && turn.time <= time) found = index;
  });
  return found;
}

// Reading the transcripts other tools make.

/** One line of a subtitle file's cue: `<v Name>words</v>` as Teams writes it, or `Name: words`. */
function cueSpeaker(line: string): { speaker: string; text: string } {
  const voice = /^<v(?:\.[^ >]*)? ([^>]+)>([\s\S]*?)(?:<\/v>)?$/.exec(line.trim());
  if (voice) return { speaker: voice[1].trim(), text: voice[2] };
  return { speaker: "", text: line };
}

const stripTags = (text: string) => text.replace(/<[^>]+>/g, "");

/** A cue's lines into turns, merged with the turn before when the same person goes on. */
function addCue(turns: Turn[], time: number | null, lines: string[]) {
  let speaker = "";
  const words: string[] = [];
  for (const line of lines) {
    const voice = cueSpeaker(line);
    if (voice.speaker) speaker = voice.speaker;
    words.push(stripTags(voice.text));
  }
  let text = oneLine(words.join(" "));
  if (!speaker) {
    const named = NAMED.exec(text);
    if (named && isName(named[1])) {
      speaker = named[1].trim();
      text = named[2].trim();
    }
  }
  if (!text) return;
  const last = turns[turns.length - 1];
  if (last && speaker && last.speaker === speaker) {
    last.text = `${last.text} ${text}`;
    return;
  }
  if (last && !speaker && !last.speaker && turns.length > 0 && time === null) {
    last.text = `${last.text} ${text}`;
    return;
  }
  turns.push({ time, speaker, text });
}

/** The turns in a WebVTT (.vtt) or SubRip (.srt) file. */
export function readSubtitles(source: string): Turn[] {
  const turns: Turn[] = [];
  const blocks = source.replace(/^\uFEFF/, "").split(/\r?\n[ \t]*\r?\n/);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).filter((line) => line.trim());
    const at = lines.findIndex((line) => line.includes("-->"));
    if (at < 0) continue;
    const start = parseTime(lines[at].split("-->")[0].trim());
    addCue(turns, start, lines.slice(at + 1));
  }
  return turns;
}

/** A speaker's label as tools write it: `Speaker 1`, `Interviewer`, `Participant B`. */
const LABEL =
  /^(?:(?:speaker|spreker|sprecher|interviewer|interviewee|participant|respondent|deelnemer)(?:\s+\w{1,3})?|you|me|ik)$/i;
/** A participant's code: `P03`, `R12`, `I`. */
const CODE = /^(?:[A-Z]{1,3}\d{1,3}|[A-Z])$/;
/** `Name: words`, as many tools write a turn. */
const NAMED = /^([^:\n]{1,40}):[ \t]+([\s\S]+)$/;
/** Whether text before a colon reads as who speaks: a few words, not a sentence or a time. */
const isName = (text: string) => {
  const name = text.trim();
  return (
    name.length > 0 &&
    name.split(/\s+/).length <= 4 &&
    !/[.?!,;"“”]/.test(name) &&
    !/^\d+$/.test(name) &&
    !/^(?:https?|note|nb|ps)$/i.test(name)
  );
};

const TIME = String.raw`\d{1,2}:\d{1,2}(?::\d{1,2})?(?:[.,]\d+)?`;
/** `Speaker 1  0:03`, `Anna Jansen 03:12` or `[Anna] 00:03:12`: who speaks and when, on a line of their own (Otter, Teams, Zoom). */
const HEADER = new RegExp(
  String.raw`^\[?([^\[\]\d:][^\[\]:]{0,39}?)\]?[ \t]+[\[(]?(${TIME})[\])]?$`,
);
/** `[03:12] Anna: words`, `00:03:12 Anna: words` or `(03:12) words`: the time first. */
const TIMED = new RegExp(
  String.raw`^[\[(]?(${TIME})[\])]?[ \t]*(?:[-–—][ \t]*)?([\s\S]*)$`,
);
/** `0:0:3.12 --> 0:0:7.5`, as older Teams transcripts in Word have it. */
const RANGE = new RegExp(String.raw`^(${TIME})[ \t]*-->[ \t]*${TIME}$`);

/** The turns in plain text, as transcription tools and people write them. */
export function readPlainTranscript(source: string): Turn[] {
  const turns: Turn[] = [];
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  // `Name: words` names who speaks only when that name comes back, or reads as a speaker's label.
  const seen = new Map<string, number>();
  for (const line of lines) {
    const rest = TIMED.exec(line.trim())?.[2] ?? line.trim();
    const named = NAMED.exec(rest);
    if (named) seen.set(named[1].trim(), (seen.get(named[1].trim()) ?? 0) + 1);
  }
  const isSpeaker = (name: string) =>
    isName(name) &&
    ((seen.get(name.trim()) ?? 0) > 1 ||
      LABEL.test(name.trim()) ||
      CODE.test(name.trim()));
  const current: { turn: Turn | null } = { turn: null };
  // After a time range on its own line, the next short line names who speaks.
  let pendingTime: number | null = null;
  let expectName = false;
  const start = (time: number | null, speaker: string, text: string) => {
    const turn = { time, speaker, text: oneLine(text) };
    current.turn = turn;
    turns.push(turn);
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      // A blank line ends a turn that names nobody: the next paragraph is a turn of its own.
      if (current.turn && !current.turn.speaker && current.turn.time === null)
        current.turn = null;
      continue;
    }
    if (/^WEBVTT/.test(line)) continue;
    const range = RANGE.exec(line);
    if (range) {
      pendingTime = parseTime(range[1]);
      expectName = true;
      current.turn = null;
      continue;
    }
    if (expectName) {
      expectName = false;
      if (isName(line) && line.length <= 40 && !/[.?!]$/.test(line)) {
        start(pendingTime, line, "");
        pendingTime = null;
        continue;
      }
      start(pendingTime, "", line);
      pendingTime = null;
      continue;
    }
    const header = HEADER.exec(line);
    if (header && isName(header[1])) {
      start(parseTime(header[2]), header[1].trim(), "");
      continue;
    }
    const timed = TIMED.exec(line);
    if (timed && parseTime(timed[1]) !== null) {
      const rest = timed[2].trim();
      const named = NAMED.exec(rest);
      if (named && isSpeaker(named[1]))
        start(parseTime(timed[1]), named[1].trim(), named[2]);
      else start(parseTime(timed[1]), "", rest);
      continue;
    }
    const named = NAMED.exec(line);
    if (named && isSpeaker(named[1])) {
      start(null, named[1].trim(), named[2]);
      continue;
    }
    if (current.turn) {
      const turn: Turn = current.turn;
      turn.text = oneLine(`${turn.text} ${line}`);
    } else start(null, "", line);
  }
  return turns.filter((turn) => turn.text);
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};
const unescapeXml = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) =>
    name[0] === "#"
      ? String.fromCodePoint(
          name[1].toLowerCase() === "x"
            ? parseInt(name.slice(2), 16)
            : Number(name.slice(1)),
        )
      : (ENTITIES[name] ?? whole),
  );

/** The paragraphs of a Word file (.docx), as lines of text. */
export function docxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, {
    filter: (file) => file.name === "word/document.xml",
  });
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("not a Word file");
  const lines: string[] = [];
  for (const paragraph of strFromU8(xml).matchAll(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)) {
    let line = "";
    for (const part of paragraph[0].matchAll(
      /<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:(?:br|cr)(?: [^>]*)?\/>/g,
    )) {
      if (part[1] !== undefined) line += unescapeXml(part[1]);
      else line += part[0].startsWith("<w:tab") ? "\t" : "\n";
    }
    lines.push(line);
  }
  return lines.join("\n");
}

/** The kinds of file a transcript is imported from, by extension. */
export const TRANSCRIPT_EXTENSIONS = [".docx", ".txt", ".vtt", ".srt"];

/** The turns in a transcript file from another tool; empty when it holds none. */
export function importTranscript(name: string, bytes: Uint8Array): Turn[] {
  const extension = name.toLowerCase().slice(name.lastIndexOf("."));
  if (extension === ".docx") return readPlainTranscript(docxText(bytes));
  const text = new TextDecoder().decode(bytes);
  if (extension === ".vtt" || extension === ".srt" || /^\uFEFF?WEBVTT/.test(text))
    return readSubtitles(text);
  return readPlainTranscript(text);
}

/** The turns with each speaker given the name chosen for them. */
export function renameSpeakers(turns: Turn[], names: Record<string, string>): Turn[] {
  return turns.map((turn) => ({
    ...turn,
    speaker: turn.speaker
      ? oneLine(names[turn.speaker] ?? turn.speaker) || turn.speaker
      : "",
  }));
}

/** The text of a transcript for search and the assistant: one turn per line. */
export function transcriptText(turns: Turn[]): string {
  return turns
    .map((turn) => (turn.speaker ? `${turn.speaker}: ${turn.text}` : turn.text))
    .join("\n");
}
