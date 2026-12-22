import type { Project } from "@scholarkit/editor/lib/paths";
import { authorsShort, type Item } from "./binder";
import { dateBounds, dateKey, parseDate, startYear, type EdtfDate } from "./dates";
import { hasPlace, placeMark, unitOf, type Highlight, type Unit } from "./highlights";
import { highlightsBy } from "./topics";
import { assistantPathOf, proposedEvents, readAssistant } from "./assistant/file";

/**
 * The timeline: every dated highlight, and every item with a date of its
 * own, such as a letter, in the order they happened.
 */

export interface TimelineEntry {
  /** Unique on the timeline: the item's path, and the highlight's id. */
  key: string;
  item: Item;
  /** The highlight; null when the item itself is dated. */
  highlight: Highlight | null;
  /** The date as written: EDTF. */
  edtf: string;
  date: EdtfDate;
  /** What happened, the item's title, or the passage when neither is given. */
  title: string;
  /** The passage, when the title isn't it. */
  quote: string;
  people: string[];
  places: string[];
  topics: string[];
  unit: Unit;
  /** Proposed by the assistant: in its file next to the item until you keep it. */
  proposed?: boolean;
}

function entryOf(
  item: Item,
  highlight: Highlight | null,
  proposed = false,
): TimelineEntry | null {
  const edtf = highlight ? highlight.date : item.dated;
  const date = parseDate(edtf);
  if (!edtf || !date) return null;
  const title = highlight ? highlight.event || highlight.text : item.title;
  return {
    key: highlight
      ? `${item.path}#${proposed ? "proposed:" : ""}${highlight.id}`
      : item.path,
    item,
    highlight,
    edtf,
    date,
    title,
    quote: highlight && highlight.event ? highlight.text : "",
    people: highlight?.people ?? item.people,
    places: highlight?.places ?? item.places,
    topics: highlight?.topics ?? item.topics,
    unit: unitOf(item.file),
    ...(proposed ? { proposed: true } : {}),
  };
}

/** The events the assistant proposes in the binder's sources, earliest first. */
export function proposedEntries(project: Project, items: Item[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  for (const item of items) {
    const written = project.pages[assistantPathOf(item.path)];
    if (written === undefined || !item.assistant) continue;
    for (const highlight of proposedEvents(readAssistant(written))) {
      const entry = entryOf(item, highlight, true);
      if (entry) entries.push(entry);
    }
  }
  return entries.sort(byDate);
}

/** Entries in the order they happened. */
export const byDate = (a: TimelineEntry, b: TimelineEntry) =>
  dateKey(a.date) - dateKey(b.date) || a.title.localeCompare(b.title);

/** Every entry of a binder's timeline, earliest first. */
export function timelineEntries(project: Project, items: Item[]): TimelineEntry[] {
  const marks = highlightsBy(project, items);
  const entries: TimelineEntry[] = [];
  for (const item of items) {
    const own = entryOf(item, null);
    if (own) entries.push(own);
    for (const highlight of marks.get(item.path) ?? []) {
      const entry = entryOf(item, highlight);
      if (entry) entries.push(entry);
    }
  }
  return entries.sort(byDate);
}

/** What the timeline shows: everything, or what names one person, place, topic or source. */
export interface TimelineFilter {
  person?: string | null;
  place?: string | null;
  topic?: string | null;
  /** The item's path. */
  source?: string | null;
  /** The years shown, both included. */
  from?: number | null;
  to?: number | null;
}

export function filterEntries(
  entries: TimelineEntry[],
  filter: TimelineFilter,
): TimelineEntry[] {
  return entries.filter(
    (entry) =>
      (!filter.person || entry.people.includes(filter.person)) &&
      (!filter.place || entry.places.includes(filter.place)) &&
      (!filter.topic || entry.topics.includes(filter.topic)) &&
      (!filter.source || entry.item.path === filter.source) &&
      (filter.from == null || startYear(entry.date) >= filter.from) &&
      (filter.to == null || startYear(entry.date) <= filter.to),
  );
}

/** How many entries start in each year, and the first and last year. */
export function yearCounts(entries: TimelineEntry[]): {
  counts: Map<number, number>;
  first: number;
  last: number;
} | null {
  if (!entries.length) return null;
  const counts = new Map<number, number>();
  for (const entry of entries) {
    const year = startYear(entry.date);
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  const years = [...counts.keys()];
  return { counts, first: Math.min(...years), last: Math.max(...years) };
}

/** Entries by the year they start in, in order. */
export function byYear(
  entries: TimelineEntry[],
): Array<{ year: number; entries: TimelineEntry[] }> {
  const groups: Array<{ year: number; entries: TimelineEntry[] }> = [];
  for (const entry of entries) {
    const year = startYear(entry.date);
    const last = groups[groups.length - 1];
    if (last?.year === year) last.entries.push(entry);
    else groups.push({ year, entries: [entry] });
  }
  return groups;
}

/** A source as an entry cites it: “Vermeulen 2014, p. 168”. */
export function entryCitation(entry: TimelineEntry): string {
  const who =
    [authorsShort(entry.item.authors), entry.item.year].filter(Boolean).join(" ") ||
    entry.item.title;
  const page = entry.highlight?.page;
  return hasPlace(page, entry.unit) ? `${who}, ${placeMark(entry.unit, page)}` : who;
}

const cell = (value: string) =>
  /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/**
 * The timeline as CSV, for a spreadsheet or another timeline tool: one
 * row an entry, with its first and last possible day. The headings are
 * in English, as the binder's files are.
 */
export function timelineCsv(entries: TimelineEntry[]): string {
  const rows = [
    [
      "date",
      "start",
      "end",
      "event",
      "passage",
      "source",
      "page",
      "people",
      "places",
      "topics",
    ],
  ];
  for (const entry of entries) {
    const { start, end } = dateBounds(entry.date);
    const page = entry.highlight?.page;
    rows.push([
      entry.edtf,
      start,
      end,
      entry.highlight ? (entry.highlight.event ?? "") : entry.title,
      entry.highlight?.text ?? "",
      entry.item.title,
      hasPlace(page, entry.unit) ? placeMark(entry.unit, page) : "",
      entry.people.join("; "),
      entry.places.join("; "),
      entry.topics.join("; "),
    ]);
  }
  return `${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
