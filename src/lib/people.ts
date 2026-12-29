import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import {
  formatProperties,
  parseProperties,
  type Property,
} from "@scholarkit/editor/lib/properties";
import { baseName, join, type Project } from "@scholarkit/editor/lib/paths";
import { msg } from "@scholarkit/i18n";
import {
  BINDER_FILE,
  indexKind,
  isOwnWriting,
  setProperties,
  type Item,
} from "./binder";
import {
  highlightsPathOf,
  PEOPLE,
  PLACES,
  readHighlights,
  unitOf,
  writeHighlights,
  type Highlight,
} from "./highlights";
import { highlightsBy } from "./topics";

/**
 * People and places: who a binder's sources are about, and where. Each
 * is a file in `people/` or `places/` with your notes on them; items and
 * highlights name them. `docs/format.md` describes the files.
 */

export type EntityKind = "person" | "place";

/** The folder each kind is written to, and the property and link that name it. */
export const FOLDER: Record<EntityKind, typeof PEOPLE | typeof PLACES> = {
  person: PEOPLE,
  place: PLACES,
};

export const ENTITY_KINDS: Array<{ id: EntityKind; label: string; many: string }> = [
  { id: "person", label: msg("Person"), many: msg("People") },
  { id: "place", label: msg("Place"), many: msg("Places") },
];

/** Where a person's or place's file is written. */
export const entityPathFor = (kind: EntityKind, name: string) =>
  join(FOLDER[kind], `${name}.md`);

/** A person's or place's file, read. */
export interface EntityFile {
  kind: EntityKind;
  name: string;
  path: string;
  /** One line on who or what they are. */
  about: string;
  /** Other names the sources use. */
  aka: string[];
  /** Names like theirs that you said are someone else's, so Binder doesn't ask again. */
  notSame: string[];
  /** When a person lived, as an EDTF span; empty when not given. */
  lived: string;
  /** Where a place is, for the map; null when not known. */
  location: Location | null;
  /** The gazetteer entry a place was found in: a Wikidata item (`Q…`) or `whg:…`. */
  ref: string;
  /** Your notes: the file's body. */
  markdown: string;
}

/** A point on the earth, in degrees. */
export interface Location {
  lat: number;
  lon: number;
}

/** "52.16011, 4.49701" (latitude first, as maps write it); null for anything else. */
export function readLocation(text: string): Location | null {
  const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(
    text,
  );
  if (!match) return null;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

/** A location as the file has it: latitude, longitude, to about a metre. */
export const locationText = ({ lat, lon }: Location) =>
  `${Number(lat.toFixed(5))}, ${Number(lon.toFixed(5))}`;

/** A gazetteer reference from the file's `wikidata` or `whg` line. */
const refOf = (properties: Property[]) => {
  const wikidata = textOf(properties, "wikidata");
  if (/^Q\d+$/.test(wikidata)) return wikidata;
  const whg = textOf(properties, "whg");
  return whg ? `whg:${whg}` : "";
};

/** Where a gazetteer reference can be seen. */
export const refUrl = (ref: string) =>
  ref.startsWith("whg:")
    ? `https://whgazetteer.org/places/${encodeURIComponent(ref.slice(4))}/portal/`
    : `https://www.wikidata.org/wiki/${ref}`;

const textOf = (properties: Property[], key: string) => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  if (!found || found.kind === "raw") return "";
  return found.kind === "list" ? found.value.join(", ") : String(found.value).trim();
};

const listOf = (properties: Property[], key: string) => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  if (!found || found.kind === "raw") return [];
  if (found.kind === "list") return found.value.map((v) => v.trim()).filter(Boolean);
  const one = String(found.value).trim();
  return one ? [one] : [];
};

export function readEntityFile(
  kind: EntityKind,
  path: string,
  source: string,
): EntityFile {
  const page = readPage(source);
  const properties = parseProperties(page.properties);
  return {
    kind,
    name: baseName(path).replace(/\.md$/i, ""),
    path,
    about: textOf(properties, "about"),
    aka: listOf(properties, "also-known-as"),
    notSame: kind === "person" ? listOf(properties, "not-the-same-as") : [],
    lived: textOf(properties, "lived"),
    location: kind === "place" ? readLocation(textOf(properties, "location")) : null,
    ref: kind === "place" ? refOf(properties) : "",
    markdown: page.markdown,
  };
}

/** Every file of a kind in a binder, wherever it is. */
export function entityFiles(project: Project, kind: EntityKind): EntityFile[] {
  return Object.entries(project.pages)
    .filter(([path, source]) => path !== BINDER_FILE && indexKind(source) === kind)
    .map(([path, source]) => readEntityFile(kind, path, source));
}

/** What can change in a person's or place's file. */
export interface EntityChanges {
  about?: string;
  aka?: string[];
  notSame?: string[];
  lived?: string;
  /** Null takes the location off. */
  location?: Location | null;
  /** A gazetteer reference; empty takes it off. */
  ref?: string;
  markdown?: string;
}

const OWN_KEYS = new Set([
  "kind",
  "about",
  "also-known-as",
  "not-the-same-as",
  "lived",
  "location",
  "wikidata",
  "whg",
]);

/** A person's or place's file. Lines of its front matter Binder doesn't know stay as written. */
export function writeEntityFile(
  kind: EntityKind,
  previous: string | undefined,
  changes: EntityChanges,
): string {
  const page = readPage(previous ?? "");
  const before = parseProperties(page.properties);
  const rest = before.filter((p) => p.kind === "raw" || !OWN_KEYS.has(p.key));
  const about = (changes.about ?? textOf(before, "about")).replace(/\s+/g, " ").trim();
  const names = (list: string[]) => [
    ...new Set(
      list
        .map((name) =>
          name
            .replace(/[[\],]/g, " ")
            .replace(/\s+/g, " ")
            .trim(),
        )
        .filter(Boolean),
    ),
  ];
  const aka = names(changes.aka ?? listOf(before, "also-known-as"));
  // Someone who turned out to be the same after all isn't kept apart.
  const notSame = names(changes.notSame ?? listOf(before, "not-the-same-as")).filter(
    (name) => !aka.includes(name),
  );
  const lived =
    kind === "person" ? (changes.lived ?? textOf(before, "lived")).trim() : "";
  const location =
    kind === "place"
      ? changes.location === undefined
        ? readLocation(textOf(before, "location"))
        : changes.location
      : null;
  const ref = kind === "place" ? (changes.ref ?? refOf(before)).trim() : "";
  const own: Property[] = [{ kind: "text", key: "kind", value: kind }];
  if (about) own.push({ kind: "text", key: "about", value: about });
  if (aka.length) own.push({ kind: "list", key: "also-known-as", value: aka });
  if (notSame.length && kind === "person")
    own.push({ kind: "list", key: "not-the-same-as", value: notSame });
  if (lived) own.push({ kind: "text", key: "lived", value: lived });
  if (location)
    own.push({ kind: "text", key: "location", value: locationText(location) });
  if (ref.startsWith("whg:"))
    own.push({ kind: "text", key: "whg", value: ref.slice(4) });
  else if (ref) own.push({ kind: "text", key: "wikidata", value: ref });
  return writePage({
    title: "",
    properties: formatProperties([...own, ...rest]),
    markdown: changes.markdown ?? page.markdown,
  });
}

/** The names a highlight or an item gives for a kind. */
export const namesOn = (thing: Highlight | Item, kind: EntityKind): string[] =>
  thing[FOLDER[kind]] ?? [];

/** A person or place in a list: their file, and how much names them. */
export interface EntitySummary {
  kind: EntityKind;
  name: string;
  /** Their file; null for one only named on items or highlights. */
  path: string | null;
  about: string;
  aka: string[];
  lived: string;
  /** Where a place is; null when not known. */
  location: Location | null;
  /** The gazetteer entry it was found in, or empty. */
  ref: string;
  /** Dated highlights that name them: their events on the timeline. */
  events: number;
  highlights: number;
  /** Sources, notes and thoughts that name them, as a whole or in a highlight. */
  sources: number;
}

/** Every person or place of a binder: those with a file and those only named. By name. */
export function entitiesIn(
  project: Project,
  items: Item[],
  kind: EntityKind,
): EntitySummary[] {
  const found = new Map<string, EntitySummary>();
  const get = (name: string) => {
    let entry = found.get(name);
    if (!entry) {
      entry = {
        kind,
        name,
        path: null,
        about: "",
        aka: [],
        lived: "",
        location: null,
        ref: "",
        events: 0,
        highlights: 0,
        sources: 0,
      };
      found.set(name, entry);
    }
    return entry;
  };
  for (const file of entityFiles(project, kind))
    Object.assign(get(file.name), {
      path: file.path,
      about: file.about,
      aka: file.aka,
      lived: file.lived,
      location: file.location,
      ref: file.ref,
    });
  const marks = highlightsBy(project, items);
  for (const item of items) {
    const named = new Set(namesOn(item, kind));
    for (const h of marks.get(item.path) ?? [])
      for (const name of new Set(namesOn(h, kind))) {
        const entry = get(name);
        entry.highlights++;
        if (h.date) entry.events++;
        named.add(name);
      }
    if (item.dated) for (const name of namesOn(item, kind)) get(name).events++;
    for (const name of named) get(name).sources++;
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** A source that names a person or place: its highlights that do, and whether it does as a whole. */
export interface EntitySource {
  item: Item;
  highlights: Highlight[];
  onItem: boolean;
}

/** What a person's or place's page lists besides the timeline. */
export interface EntityContents {
  sources: EntitySource[];
  notes: Item[];
}

export function entityContents(
  project: Project,
  items: Item[],
  kind: EntityKind,
  name: string,
): EntityContents {
  const marks = highlightsBy(project, items);
  const sources: EntitySource[] = [];
  const notes: Item[] = [];
  for (const item of items) {
    const onItem = namesOn(item, kind).includes(name);
    if (isOwnWriting(item.kind)) {
      if (onItem) notes.push(item);
      continue;
    }
    const highlights = (marks.get(item.path) ?? []).filter((h) =>
      namesOn(h, kind).includes(name),
    );
    if (onItem || highlights.length) sources.push({ item, highlights, onItem });
  }
  sources.sort(
    (a, b) =>
      b.highlights.length - a.highlights.length ||
      a.item.title.localeCompare(b.item.title),
  );
  notes.sort((a, b) => a.title.localeCompare(b.title));
  return { sources, notes };
}

function replaced(names: string[], from: string, to: string | null): string[] {
  const next = names.map((name) => (name === from ? to : name)).filter(Boolean);
  return [...new Set(next as string[])];
}

/**
 * The files that change when a person or place gets another name, is
 * merged into another (`to` names one that exists), or goes (`to` null):
 * the items and highlights that name them. Their own file is left to the
 * caller, which moves, merges or removes it.
 */
export function entityWrites(
  project: Project,
  items: Item[],
  kind: EntityKind,
  from: string,
  to: string | null,
): Array<[path: string, source: string]> {
  const key = FOLDER[kind];
  const writes: Array<[string, string]> = [];
  for (const item of items) {
    const source = project.pages[item.path];
    if (source !== undefined && item[key].includes(from))
      writes.push([
        item.path,
        setProperties(source, { [key]: replaced(item[key], from, to) }),
      ]);
    const marksPath = highlightsPathOf(item.path);
    const marks = project.pages[marksPath];
    if (!marks) continue;
    const { highlights } = readHighlights(marks);
    if (!highlights.some((h) => h[key]?.includes(from))) continue;
    const next = highlights.map((h) => {
      if (!h[key]?.includes(from)) return h;
      const names = replaced(h[key]!, from, to);
      const copy = { ...h };
      delete copy[key];
      return names.length ? { ...copy, [key]: names } : copy;
    });
    writes.push([
      marksPath,
      writeHighlights(item.path, next, marks, unitOf(item.file)),
    ]);
  }
  return writes;
}

/**
 * The file of the one kept when `from` is merged into `into`: `from` and
 * its other names join `into`'s, and `from`'s notes follow `into`'s.
 */
export function mergedEntityFile(
  kind: EntityKind,
  into: string | undefined,
  intoName: string,
  from: string | undefined,
  fromName: string,
): string {
  const kept = readEntityFile(kind, `${intoName}.md`, into ?? "");
  const gone = readEntityFile(kind, `${fromName}.md`, from ?? "");
  const notes = [kept.markdown.trim(), gone.markdown.trim()]
    .filter(Boolean)
    .join("\n\n");
  return writeEntityFile(kind, into, {
    aka: [...kept.aka, fromName, ...gone.aka].filter((name) => name !== intoName),
    notSame: [...kept.notSame, ...gone.notSame].filter((name) => name !== fromName),
    about: kept.about || gone.about,
    lived: kept.lived || gone.lived,
    location: kept.location ?? gone.location,
    ref: kept.ref || gone.ref,
    markdown: notes ? `${notes}\n` : "",
  });
}

/** The people or places of a binder as the assistant reads them: with their notes. */
export function nameInfos(project: Project, items: Item[], kind: EntityKind) {
  const files = new Map(entityFiles(project, kind).map((file) => [file.name, file]));
  return entitiesIn(project, items, kind).map((entry) => ({
    name: entry.name,
    about: entry.about,
    aka: entry.aka,
    lived: entry.lived,
    location: entry.location ? locationText(entry.location) : "",
    notes: files.get(entry.name)?.markdown ?? "",
  }));
}
