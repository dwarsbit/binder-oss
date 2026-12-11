import { parentOf, type Project } from "@scholarkit/editor/lib/paths";
import { authorsShort, isOwnWriting, type Item } from "./binder";
import { placeOfHref, type Highlight } from "./highlights";
import type { QdaCode, QdaProject, QdaSelection, QdaSource } from "./qdpx";
import { highlightsBy, topicFiles, type TopicSummary } from "./topics";
import { formatTime, readTranscript, type Turn } from "./transcript";

/**
 * Coded interviews: a binder's interviews, and if asked its papers, as a
 * REFI-QDA project for NVivo, ATLAS.ti and MAXQDA. Topics are the codes,
 * a passage on a topic is a coded selection of the source's text.
 */

/** What goes in: the interviews, and the papers on a topic. */
export interface CodedScope {
  interviews: Item[];
  papers: Item[];
}

/** The interviews among these items, and the other sources that are on a topic or have a passage on one. */
export function codedScope(project: Project, items: Item[]): CodedScope {
  const marks = highlightsBy(project, items);
  const interviews: Item[] = [];
  const papers: Item[] = [];
  for (const item of items) {
    if (isOwnWriting(item.kind)) continue;
    if (item.kind === "interview") interviews.push(item);
    else if (
      item.topics.length ||
      (marks.get(item.path) ?? []).some((h) => h.topics?.length)
    )
      papers.push(item);
  }
  return { interviews, papers };
}

/** The passages on a topic in these sources. */
export function codedPassages(project: Project, items: Item[]): number {
  let count = 0;
  for (const highlights of highlightsBy(project, items).values())
    count += highlights.filter((h) => h.topics?.length).length;
  return count;
}

/** What to take along besides the sources and the codes. */
export interface CodedOptions {
  /** Your notes on each topic, as memos on its code. */
  topicNotes: boolean;
  /** Your notes and thoughts that quote a passage, as memos on it. */
  passageNotes: boolean;
}

/** The binder's topics as codes. */
export function codesOf(
  project: Project,
  topics: TopicSummary[],
  notes: boolean,
): QdaCode[] {
  const files = new Map(topicFiles(project).map((file) => [file.name, file]));
  return topics.map((topic) => ({
    name: topic.name,
    description: topic.about,
    group: topic.group,
    memo: notes ? (files.get(topic.name)?.markdown.trim() ?? "") : "",
  }));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Where a highlight's text is in a source's text, between `from` and
 * `to` if it is there, else anywhere: its start and end, or null. Spaces
 * and line breaks count as one, and case counts only when it can.
 */
export function findPassage(
  text: string,
  passage: string,
  from = 0,
  to = text.length,
): [start: number, end: number] | null {
  const words = passage.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const pattern = words.map(escape).join("\\s+");
  const tries: Array<[number, number]> = [[from, to]];
  if (from > 0 || to < text.length) tries.push([0, text.length]);
  for (const flags of ["g", "gi"])
    for (const [start, end] of tries) {
      const found = new RegExp(pattern, flags).exec(text.slice(start, end));
      if (found) return [start + found.index, start + found.index + found[0].length];
    }
  return null;
}

/** A transcript as plain text, a turn a line, with where each turn's line starts and ends. */
export function transcriptPlain(turns: Turn[]): {
  text: string;
  lines: Array<{ time: number | null; start: number; end: number }>;
} {
  let text = "";
  const lines: Array<{ time: number | null; start: number; end: number }> = [];
  for (const turn of turns) {
    const head = [
      turn.time !== null ? `[${formatTime(turn.time)}]` : "",
      turn.speaker ? `${turn.speaker}:` : "",
    ]
      .filter(Boolean)
      .join(" ");
    const line = head ? `${head} ${turn.text}` : turn.text;
    if (text) text += "\n";
    lines.push({ time: turn.time, start: text.length, end: text.length + line.length });
    text += line;
  }
  return { text: text ? `${text}\n` : "", lines };
}

/** Notes on passages: the notes and thoughts that link to a highlight, by the source's file and the highlight's id. */
export function passageNotes(
  items: Item[],
): Map<string, Array<{ name: string; text: string }>> {
  const found = new Map<string, Array<{ name: string; text: string }>>();
  const link = /\]\(([^)\s]+)\)/g;
  for (const item of items) {
    if (!isOwnWriting(item.kind) || !item.markdown.includes("highlight=")) continue;
    const seen = new Set<string>();
    for (const match of item.markdown.matchAll(link)) {
      const place = placeOfHref(parentOf(item.path), match[1]);
      if (!place?.highlight) continue;
      const key = `${place.file}#${place.highlight}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const list = found.get(key) ?? [];
      list.push({ name: item.title, text: item.markdown.trim() });
      found.set(key, list);
    }
  }
  return found;
}

/** A paper's name in the project: its title, with its authors and year. */
const paperName = (item: Item) => {
  const who = [authorsShort(item.authors), item.year].filter(Boolean).join(" ");
  return who ? `${item.title} (${who})` : item.title;
};

/** The passages of a source on a topic, as selections of its text; those Binder can't find in it stay out. */
function selectionsOf(
  text: string,
  highlights: Highlight[],
  rangeOf: (h: Highlight) => [number, number] | null,
  memosOf: (h: Highlight) => Array<{ name: string; text: string }>,
): QdaSelection[] {
  const selections: QdaSelection[] = [];
  for (const h of highlights) {
    if (!h.topics?.length) continue;
    const range = rangeOf(h);
    const found = findPassage(text, h.text, ...(range ?? [0, text.length]));
    if (!found) continue;
    selections.push({
      start: found[0],
      end: found[1],
      codes: h.topics,
      memos: memosOf(h),
    });
  }
  return selections.sort((a, b) => a.start - b.start);
}

/**
 * The project: the interviews' transcripts and the papers' text, each
 * with its passages on a topic. `pagesOf` reads a paper's text, a string
 * a page; a paper whose text Binder can't read stays out.
 */
export async function codedProject(
  project: Project,
  scope: CodedScope,
  topics: TopicSummary[],
  options: CodedOptions,
  allItems: Item[],
  pagesOf: (item: Item) => Promise<string[] | null>,
  created = new Date(),
): Promise<QdaProject> {
  const marks = highlightsBy(project, [...scope.interviews, ...scope.papers]);
  const notes = options.passageNotes ? passageNotes(allItems) : new Map();
  const memosFor = (item: Item) => (h: Highlight) =>
    (item.file && notes.get(`${item.file}#${h.id}`)) || [];
  const sources: QdaSource[] = [];

  for (const item of scope.interviews) {
    const turns = item.file ? readTranscript(project.pages[item.file]).turns : [];
    if (!turns.length) continue;
    const { text, lines } = transcriptPlain(turns);
    sources.push({
      name: item.title,
      text,
      codes: item.topics,
      selections: selectionsOf(
        text,
        marks.get(item.path) ?? [],
        (h) => {
          const line = lines.find((entry) => entry.time === h.page);
          return line ? [line.start, line.end] : null;
        },
        memosFor(item),
      ),
    });
  }

  for (const item of scope.papers) {
    const pages = await pagesOf(item).catch(() => null);
    if (!pages?.length) continue;
    const starts: number[] = [];
    let text = "";
    for (const page of pages) {
      if (text) text += "\n\n";
      starts.push(text.length);
      text += page;
    }
    text += "\n";
    sources.push({
      name: paperName(item),
      text,
      codes: item.topics,
      selections: selectionsOf(
        text,
        marks.get(item.path) ?? [],
        (h) => {
          const at = (h.page ?? 0) - 1;
          if (at < 0 || at >= starts.length) return null;
          return [starts[at], at + 1 < starts.length ? starts[at + 1] : text.length];
        },
        memosFor(item),
      ),
    });
  }

  return {
    name: project.name,
    codes: codesOf(project, topics, options.topicNotes),
    sources,
    created,
  };
}
