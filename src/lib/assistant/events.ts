import { parseDate, readTypedDate, startYear } from "../dates";
import { eventTitle, newHighlightId, type Highlight } from "../highlights";
import type { EntityKind } from "../people";
import { normalize } from "../text";
import { topicName } from "../topics";
import { findQuote, type Passage } from "./passages";

/**
 * Events and names the assistant finds in a source: what happened and
 * when, with who and where, each resting on a passage that gives the
 * date. Names are matched against the people and places of the binder;
 * one that may be someone already there becomes a question for you.
 */

/** A person or place of the binder, with the other names the sources use. */
export interface Known {
  name: string;
  aka: string[];
}

export type KnownNames = Record<EntityKind, Known[]>;

/**
 * What the assistant says about a name on its proposed events: other
 * names the source uses, and a person or place of the binder it may be.
 */
export interface NameNote {
  kind: EntityKind;
  /** The name as the proposed events give it. */
  name: string;
  /** Other names the source uses for them. */
  aka: string[];
  /** A person or place of the binder they may be: the question “Same person?”. */
  maybe?: string;
}

/** A name compared without case, accents and punctuation. */
export const fold = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Words that don't tell two names apart. */
const SMALL = new Set(
  "van von der den de la le les of the and du des di da del dei ten ter het y e saint st sint san santa sankt".split(
    " ",
  ),
);
const words = (name: string) =>
  fold(name)
    .split(" ")
    .filter((word) => word.length >= 3 && !SMALL.has(word));

/** Edits between two words, up to a few. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(
        previous[j] + 1,
        row[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    previous = row;
  }
  return previous[b.length];
}

/** Whether two words may be one name spelled two ways: Willem and William, Leyden and Leiden. */
const alike = (a: string, b: string) =>
  a === b ||
  (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4)) ||
  (a.length >= 5 && b.length >= 5 && distance(a, b) <= 1);

/** Whether every word of one name has a word like it in the other. */
const covers = (some: string[], all: string[]) =>
  some.length > 0 && some.every((word) => all.some((other) => alike(word, other)));

export interface Match {
  /** The name to write: the binder's when it is someone there already. */
  name: string;
  /** Names the source uses that the binder doesn't have for them yet. */
  aka: string[];
  /** Someone in the binder they may be, to ask about. */
  maybe?: string;
}

/**
 * Matches a name the assistant found against the people or places of the
 * binder: the same name or another name of theirs is them; a name that
 * may be theirs (“Willem van Oranje” and “William of Orange”) is asked
 * about; any other is new.
 */
export function matchName(name: string, aka: string[], known: Known[]): Match {
  const all = [name, ...aka];
  const folded = new Set(all.map(fold).filter(Boolean));
  const newNames = (them: Known) => {
    const theirs = new Set([them.name, ...them.aka].map(fold));
    return [...new Set(all.filter((n) => n && !theirs.has(fold(n))))];
  };
  for (const them of known)
    if ([them.name, ...them.aka].some((n) => folded.has(fold(n))))
      return { name: them.name, aka: newNames(them) };
  const mine = all.map(words);
  for (const them of known) {
    const theirs = [them.name, ...them.aka].map(words);
    if (mine.some((a) => theirs.some((b) => covers(a, b) || covers(b, a))))
      return { name, aka: aka.filter((n) => fold(n) !== fold(name)), maybe: them.name };
  }
  return { name, aka: aka.filter((n) => fold(n) !== fold(name)) };
}

/** A short key for something you dismissed, so the assistant doesn't propose it again. */
export function dismissKey(text: string): string {
  let hash = 0x811c9dc5;
  for (const char of fold(text)) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(7, "0");
}

/** The key of a highlight or event you dismissed. */
export const passageKey = (h: Pick<Highlight, "text">) => dismissKey(h.text);
/** The key of “not the same” for a name and someone in the binder. */
export const differentKey = (kind: EntityKind, name: string, other: string) =>
  dismissKey(`${kind} ${name} ≠ ${other}`);

// The Names part of the assistant's file: one line per name.

const NAME_LINE =
  /^[-*] \*\*(Person|Place)\*\* · (.+?)(?: · also: (.+?))?(?: · maybe \[\[(?:people|places)\/([^\]]+)\]\])?\s*$/;

export function readNameLines(markdown: string): NameNote[] {
  const notes: NameNote[] = [];
  for (const line of markdown.split("\n")) {
    const found = NAME_LINE.exec(line.trim());
    if (!found) continue;
    notes.push({
      kind: found[1] === "Person" ? "person" : "place",
      name: found[2].trim(),
      aka: (found[3] ?? "")
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean),
      ...(found[4] ? { maybe: found[4].trim() } : {}),
    });
  }
  return notes;
}

export function nameLine(note: NameNote): string {
  const folder = note.kind === "person" ? "people" : "places";
  return `- **${note.kind === "person" ? "Person" : "Place"}** · ${note.name}${
    note.aka.length ? ` · also: ${note.aka.join(", ")}` : ""
  }${note.maybe ? ` · maybe [[${folder}/${note.maybe}]]` : ""}`;
}

/** Notes worth keeping: those with other names or a question. */
export const usefulNotes = (notes: NameNote[]) =>
  notes.filter((note) => note.aka.length || note.maybe);

// What the model answers, checked.

export interface RawName {
  name: string;
  aka: string[];
}

export interface RawEvent {
  date: string;
  asWritten: string;
  event: string;
  people: RawName[];
  places: RawName[];
  passage: number;
  quote: string;
}

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(str(value).replace(/^\D+/, ""));
  return Number.isInteger(n) ? n : 0;
};

/** A name and its other names, as the model gives them: a string, or {name, also}. */
function rawNames(value: unknown): RawName[] {
  return arr(value)
    .map((entry): RawName | null => {
      if (typeof entry === "string") return { name: cleanName(entry), aka: [] };
      const e = (entry ?? {}) as Record<string, unknown>;
      const name = cleanName(str(e.name));
      if (!name) return null;
      const aka = arr(e.also ?? e.aka ?? e.also_known_as)
        .map((n) => cleanName(str(n)))
        .filter((n) => n && fold(n) !== fold(name));
      return { name, aka: [...new Set(aka)].slice(0, 5) };
    })
    .filter((n): n is RawName => Boolean(n?.name));
}

/** A name as Binder keeps it, or empty for one it can't: too long, or no letters. */
function cleanName(text: string) {
  const name = topicName(normalize(text).replace(/[·,]/g, " "));
  return name.length <= 80 && /\p{L}/u.test(name) ? name : "";
}

export function rawEvents(value: unknown): RawEvent[] {
  return arr(value)
    .map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      return {
        date: str(e.date),
        asWritten: str(e.as_written ?? e.asWritten ?? e.written),
        event: str(e.event ?? e.title),
        people: rawNames(e.people),
        places: rawNames(e.places),
        passage: num(e.passage),
        quote: str(e.quote),
      };
    })
    .filter((e) => e.quote && (e.date || e.asWritten));
}

/** Whether a passage, or one next to it, gives the date's year: 1574, or 400 for 400 BC. */
function dateIn(passages: Passage[], found: Passage, edtf: string) {
  const date = parseDate(edtf);
  if (!date) return false;
  const year = startYear(date);
  const written = year > 0 ? year : 1 - year;
  const around = [passages[found.n - 2], found, passages[found.n]]
    .filter((p): p is Passage => Boolean(p))
    .map((p) => p.text)
    .join(" ");
  return new RegExp(`(^|\\D)${written}(\\D|$)`).test(around);
}

/** Whether a passage names someone: one of the words of their name, or one of their other names. */
function namedIn(text: string, name: RawName) {
  const folded = ` ${fold(text)} `;
  return [name.name, ...name.aka].some((n) =>
    words(n).some(
      (word) => folded.includes(` ${word} `) || folded.includes(` ${word}s `),
    ),
  );
}

export interface EventsFound {
  events: Highlight[];
  names: NameNote[];
  /** How many were left out: the quote isn't in the source, or the passage gives no date. */
  unchecked: number;
}

export interface EventContext {
  passages: Passage[];
  known: KnownNames;
  /** Ids taken already, in the highlights file and among the proposals. */
  ids: string[];
  /** Passages that are highlights or proposed already, by their text. */
  taken: Set<string>;
  /** Keys of what you dismissed. */
  dismissed: Set<string>;
}

/** How many events one source may propose. */
export const MOST_EVENTS = 40;

/**
 * The events the model found that hold: the quote is in the source, the
 * date reads as EDTF and the passage gives it, and each name is in the
 * passage. Names are matched against the binder's people and places.
 */
export function checkEvents(raw: RawEvent[], context: EventContext): EventsFound {
  const events: Highlight[] = [];
  const notes = new Map<string, NameNote>();
  let unchecked = 0;
  const note = (kind: EntityKind, match: Match) => {
    const key = `${kind}:${match.name}`;
    const before = notes.get(key);
    notes.set(key, {
      kind,
      name: match.name,
      aka: [...new Set([...(before?.aka ?? []), ...match.aka])],
      ...((before?.maybe ?? match.maybe)
        ? { maybe: before?.maybe ?? match.maybe }
        : {}),
    });
  };
  for (const e of raw) {
    if (events.length >= MOST_EVENTS) break;
    const found = findQuote(context.passages, e.quote, e.passage);
    const edtf = readTypedDate(e.date) ?? readTypedDate(e.asWritten);
    if (!found || !edtf || !dateIn(context.passages, found, edtf)) {
      unchecked++;
      continue;
    }
    const text = normalize(e.quote).replace(/^["'“]|["'”]$/g, "");
    const key = text.toLowerCase();
    if (context.taken.has(key) || /\.\.\.|…/.test(text)) continue;
    if (context.dismissed.has(dismissKey(text))) continue;
    context.taken.add(key);
    const names = (kind: EntityKind, list: RawName[]) => {
      const kept: string[] = [];
      for (const name of list.slice(0, 6)) {
        if (!namedIn(found.text, name)) continue;
        const match = matchName(name.name, name.aka, context.known[kind]);
        if (
          match.maybe &&
          context.dismissed.has(differentKey(kind, match.name, match.maybe))
        )
          delete match.maybe;
        note(kind, match);
        if (!kept.includes(match.name)) kept.push(match.name);
      }
      return kept;
    };
    const people = names("person", e.people);
    const places = names("place", e.places);
    const id = newHighlightId(context.ids);
    context.ids.push(id);
    const title = eventTitle(e.event).slice(0, 80);
    events.push({
      id,
      category: "event",
      page: found.page,
      text,
      date: edtf,
      ...(title ? { event: title } : {}),
      ...(people.length ? { people } : {}),
      ...(places.length ? { places } : {}),
    });
  }
  return { events, names: usefulNotes([...notes.values()]), unchecked };
}

/** Name notes joined: one per name, with all its other names. */
export function joinNotes(...lists: NameNote[][]): NameNote[] {
  const joined = new Map<string, NameNote>();
  for (const note of lists.flat()) {
    const key = `${note.kind}:${note.name}`;
    const before = joined.get(key);
    joined.set(
      key,
      before
        ? {
            ...before,
            aka: [...new Set([...before.aka, ...note.aka])],
            ...((before.maybe ?? note.maybe)
              ? { maybe: before.maybe ?? note.maybe }
              : {}),
          }
        : note,
    );
  }
  return [...joined.values()];
}
