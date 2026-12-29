import type { Project } from "@scholarkit/editor/lib/paths";
import { isOwnWriting, type Item } from "./binder";
import { fold } from "./assistant/events";
import { entitiesIn, entityFiles, type EntityFile } from "./people";
import { topicName } from "./topics";

/**
 * Authors: everyone who wrote a source of the binder. An item names its
 * authors as the source does, “Rousseau, J.-J.” on one and “Rousseau,
 * Jean-Jacques” on the next; the file of a person in `people/` says which
 * names are the same person. `docs/format.md` describes the files.
 */

/** An author, with the sources of the binder they wrote. */
export interface Author {
  /** Their name as Binder shows it, given name first: also what their file is called. */
  name: string;
  /** Their last name, for a short line: “Rousseau”. */
  short: string;
  /** What the items call them, each once. */
  spellings: string[];
  /** Their file, once there is something to keep on them. */
  file: EntityFile | null;
  items: Item[];
}

/** Two names that may be one person's. */
export interface AuthorQuestion {
  /** The one asked about, and the author they may be. */
  name: string;
  other: string;
}

export interface Authors {
  /** Everyone, by last name. */
  list: Author[];
  /** The names of each item's authors as `list` has them, by the item's path. */
  byItem: Map<string, string[]>;
  questions: AuthorQuestion[];
}

export const NO_AUTHORS: Authors = { list: [], byItem: new Map(), questions: [] };

/** “Rousseau, Jean-Jacques” as it is said: “Jean-Jacques Rousseau”. “King, Martin, Jr.” is “Martin King Jr.”. */
export function naturalName(name: string): string {
  const [family, given = "", ...rest] = name.split(",").map((part) => part.trim());
  return [given, family, ...rest].filter(Boolean).join(" ").replace(/\s+/g, " ");
}

const keys = new Map<string, string>();

/** A name's words in one order, so that “Kant, Immanuel” and “Immanuel Kant” are the same. */
function nameKey(name: string): string {
  let key = keys.get(name);
  if (key === undefined) {
    if (keys.size > 50_000) keys.clear();
    keys.set(name, (key = fold(name).split(" ").sort().join(" ")));
  }
  return key;
}

/** Words of a last name that don't tell two names apart. */
const PARTICLES = new Set(
  "van von der den de la le les du di da del dei della ten ter het af al el ibn".split(
    " ",
  ),
);

/** Titles after a name, which aren't the last name. */
const TITLES = new Set(["jr", "sr", "ii", "iii", "iv"]);

interface Parts {
  family: string[];
  given: string[];
}

function partsOf(name: string): Parts {
  const [first, ...rest] = name.split(",");
  if (rest.length)
    return {
      family: fold(first)
        .split(" ")
        .filter((word) => word && !PARTICLES.has(word)),
      given: fold(rest[0])
        .split(" ")
        .filter((word) => word && !PARTICLES.has(word)),
    };
  const words = fold(name)
    .split(" ")
    .filter((word) => word && !PARTICLES.has(word) && !TITLES.has(word));
  return { family: words.slice(-1), given: words.slice(0, -1) };
}

/** The last name on its own: “Rousseau”, “de Beauvoir” as “Beauvoir”. */
export function shortName(name: string): string {
  const [family, ...rest] = name.split(",");
  const words = (rest.length ? family : name).trim().split(/\s+/);
  while (words.length > 1 && TITLES.has(fold(words[words.length - 1]))) words.pop();
  const own = rest.length
    ? words.filter((word) => !PARTICLES.has(fold(word)))
    : words.slice(-1);
  return own.join(" ") || name.trim();
}

/** Whether two given names may be one: “J.” and “Jean”, “Friedrich” and “Friedrich”. */
const givenAlike = (a: string, b: string) =>
  a === b ||
  ((a.length === 1 || b.length === 1) && a[0] === b[0]) ||
  // Wilhelm and William, Emmanuel and Emanuel: near enough to ask.
  (a.length > 3 && b.length > 3 && a.slice(0, 4) === b.slice(0, 4));

/**
 * Whether two names may be one person's: the same last name, and given
 * names that don't speak against it. “Rousseau, J.-J.” may be
 * Jean-Jacques Rousseau; James Mill isn't John Stuart Mill.
 */
export function maybeSame(a: string, b: string): boolean {
  const one = partsOf(a);
  const two = partsOf(b);
  if (!one.family.length || !two.family.length) return false;
  if (one.family.join(" ") !== two.family.join(" ")) {
    // One word each, spelled as another language does: Plato and Platon.
    if (one.given.length || two.given.length) return false;
    const [x, y] = [one.family[0], two.family[0]];
    return x.length > 3 && y.length > 3 && x.slice(0, 4) === y.slice(0, 4);
  }
  // The shorter list of given names fits the longer one from its start.
  const [few, many] =
    one.given.length <= two.given.length
      ? [one.given, two.given]
      : [two.given, one.given];
  return few.every((word, i) => givenAlike(word, many[i]));
}

/** How much a name tells: more letters of given names tell more. */
const fullness = (name: string) =>
  partsOf(name).given.reduce((sum, word) => sum + (word.length > 1 ? 10 : 1), 0) * 100 +
  name.length;

/** A name as a file and a list have it. */
const cleanName = (name: string) => topicName(naturalName(name));

/** Everyone who wrote a source of the binder, with the spellings of one name taken together. */
export function authorsOf(project: Project, items: Item[]): Authors {
  const files = entityFiles(project, "person");
  // Whose name each name is: a person's own, or one their file lists.
  const owner = new Map<string, string>();
  for (const file of files)
    for (const name of file.aka)
      if (!owner.has(nameKey(name))) owner.set(nameKey(name), file.name);
  const people = entitiesIn(project, items, "person");
  for (const person of people) owner.set(nameKey(person.name), person.name);

  const found = new Map<string, { names: Map<string, number>; items: Item[] }>();
  const keysOfItem = new Map<string, string[]>();
  for (const item of items) {
    if (isOwnWriting(item.kind)) continue;
    const keys: string[] = [];
    for (const name of new Set(item.authors)) {
      if (!cleanName(name)) continue;
      const person = owner.get(nameKey(naturalName(name)));
      const key = person === undefined ? nameKey(naturalName(name)) : `=${person}`;
      if (!key) continue;
      let entry = found.get(key);
      if (!entry) found.set(key, (entry = { names: new Map(), items: [] }));
      entry.names.set(name, (entry.names.get(name) ?? 0) + 1);
      if (keys.includes(key)) continue;
      entry.items.push(item);
      keys.push(key);
    }
    if (keys.length) keysOfItem.set(item.path, keys);
  }

  const list: Author[] = [];
  const nameOf = new Map<string, string>();
  for (const [key, entry] of found) {
    const spellings = [...entry.names]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name]) => name);
    const fullest = [...spellings].sort((a, b) => fullness(b) - fullness(a))[0];
    const name = key.startsWith("=") ? key.slice(1) : cleanName(fullest);
    nameOf.set(key, name);
    list.push({
      name,
      short: shortName(spellings.find((other) => other.includes(",")) ?? name),
      spellings,
      file: files.find((file) => file.name === name) ?? null,
      items: entry.items,
    });
  }
  list.sort((a, b) => a.short.localeCompare(b.short) || a.name.localeCompare(b.name));
  return {
    list,
    byItem: new Map(
      [...keysOfItem].map(([path, keys]) => [
        path,
        keys.map((key) => nameOf.get(key)!),
      ]),
    ),
    questions: questionsOn(
      list,
      people.map((person) => person.name),
      files,
    ),
  };
}

/** Pairs of names that may be one person's, until you say they aren't. */
function questionsOn(
  authors: Author[],
  people: string[],
  files: EntityFile[],
): AuthorQuestion[] {
  const apart = new Set(
    files.flatMap((file) =>
      file.notSame.map((name) => [nameKey(file.name), nameKey(name)].sort().join("\n")),
    ),
  );
  const written = new Set(authors.map((author) => author.name));
  // Only names that begin alike can be the same, so each is held against those alone.
  const alike = new Map<string, string[]>();
  for (const name of new Set([...written, ...people])) {
    const start = partsOf(name).family.join(" ").slice(0, 4);
    if (!start) continue;
    const group = alike.get(start);
    if (group) group.push(name);
    else alike.set(start, [name]);
  }
  const questions: AuthorQuestion[] = [];
  const asked = new Set<string>();
  for (const names of alike.values())
    for (const [i, a] of names.entries())
      for (const b of names.slice(i + 1)) {
        // Two people who are only named are the timeline's to ask about.
        if (!written.has(a) && !written.has(b)) continue;
        if (!maybeSame(a, b)) continue;
        if (apart.has([nameKey(a), nameKey(b)].sort().join("\n"))) continue;
        const [name, other] = fullness(a) < fullness(b) ? [a, b] : [b, a];
        // One question a name at a time.
        if (asked.has(name)) continue;
        asked.add(name);
        questions.push({ name, other });
      }
  return questions;
}

/** The author by one of their names, however it is spelled. */
export const authorNamed = (authors: Authors, name: string) =>
  authors.list.find((author) => author.name === name) ??
  authors.list.find((author) =>
    [...author.spellings, ...(author.file?.aka ?? [])].some(
      (other) => nameKey(naturalName(other)) === nameKey(naturalName(name)),
    ),
  ) ??
  null;

/** Whether two spellings are one name written two ways, which nobody has to say. */
export const sameSpelling = (a: string, b: string) =>
  nameKey(naturalName(a)) === nameKey(naturalName(b));

// ---------- The author's own pages ----------

/** The first and last page of the author's own text; null for no end on that side. */
export interface OwnPages {
  from: number | null;
  to: number | null;
}

/** Reads `author-pages`: `7-244`, `7-` or `-244`. Null for none, or for anything else. */
export function readOwnPages(text: string): OwnPages | null {
  const match = /^\s*(\d{1,5})?\s*[-–]\s*(\d{1,5})?\s*$/.exec(text);
  if (!match || (!match[1] && !match[2])) return null;
  const from = match[1] ? Number(match[1]) : null;
  const to = match[2] ? Number(match[2]) : null;
  if (from !== null && to !== null && to < from) return null;
  return { from, to };
}

export const ownPagesText = ({ from, to }: OwnPages) =>
  from === null && to === null ? "" : `${from ?? ""}-${to ?? ""}`;

/** Whether a page of an item is the author's own text, and not an introduction or notes by others. */
export function isOwnPage(item: Item, page: number | null): boolean {
  const own = item.authorPages ? readOwnPages(item.authorPages) : null;
  if (!own || page === null) return true;
  return (own.from === null || page >= own.from) && (own.to === null || page <= own.to);
}
