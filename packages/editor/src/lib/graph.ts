import { citedKeys, pageReferences, type Reference } from "../references/reference";
import { databaseOf, readDatabase, readValues, type Field } from "./database";
import { findLinks, linkIndex, linkedPage, matchPageLink } from "./links";
import { readPage } from "./page-file";
import { pageLabel, parentOf } from "./paths";

/**
 * The map of a project: its pages and the works they cite as dots, and
 * the links between them as lines. Built from the pages alone, so it
 * reads the same in the app, in the browser and on a published site.
 *
 * - A `[[link]]` or a Markdown link to another page is a line.
 * - A database entry's page field (`chapter: 2 Trust in automation`) is
 *   a line too.
 * - A citation `[@lee2004]` is a line to the work it cites. A work cited
 *   on several pages is one dot: works are told apart by their Binder
 *   item, then their DOI, then their citation key.
 * - A database entry whose citation field names a work stands for that
 *   work: the entry and the work are one dot.
 */

export type DotKind = "page" | "work";
export type LineKind = "link" | "field" | "cites";

export interface Dot {
  /** A page's path, or `work:` and the work's identity. */
  id: string;
  kind: DotKind;
  label: string;
  /** A page's folder, "" at the top of the project. */
  folder: string;
  /** The database a page is an entry of. */
  database?: string;
  /** A database entry's values, by field key. */
  values?: Record<string, unknown>;
  /** The cited work: a work's own, or the work an entry stands for. */
  reference?: Reference;
}

export interface Line {
  from: string;
  to: string;
  kind: LineKind;
}

export interface Graph {
  dots: Dot[];
  lines: Line[];
}

/** A work's identity: its Binder item, its DOI or its citation key. */
export function workId(ref: Reference): string {
  if (ref.binder?.id && ref.binder.item)
    return `work:binder:${ref.binder.id}/${ref.binder.item}`;
  const doi = ref.doi
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
  if (doi) return `work:doi:${doi}`;
  return `work:key:${ref.key}`;
}

const familyName = (name: string) => name.split(",")[0].trim();

/** A work as the map names it: "Lee and See 2004", "Hoff et al. 2015". */
export function workLabel(ref: Reference): string {
  const people = (ref.author.length ? ref.author : ref.editor).map(familyName);
  const who =
    people.length === 0
      ? ""
      : people.length === 1
        ? people[0]
        : people.length === 2
          ? `${people[0]} and ${people[1]}`
          : `${people[0]} et al.`;
  const label = [who || ref.title.trim(), ref.year.trim()].filter(Boolean).join(" ");
  return label || ref.key;
}

/** The text of a page or citation field: a `[[link]]` or plain words. */
function fieldTarget(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  return matchPageLink(text)?.target ?? text.replace(/^@/, "");
}

/** The fields of the database each page is an entry of. */
function entryFields(
  pages: Record<string, string>,
): Map<string, { database: string; fields: Field[] }> {
  const fieldsOf = new Map<string, Field[]>();
  const out = new Map<string, { database: string; fields: Field[] }>();
  for (const path of Object.keys(pages)) {
    const database = databaseOf(pages, path);
    if (!database) continue;
    let fields = fieldsOf.get(database);
    if (!fields) {
      fields = readDatabase(readPage(pages[database]).properties)?.properties ?? [];
      fieldsOf.set(database, fields);
    }
    out.set(path, { database, fields });
  }
  return out;
}

export interface GraphOptions {
  /** Leave out the works cited without a page of their own. */
  pagesOnly?: boolean;
}

/** The map of every page of a project. */
export function projectGraph(
  pages: Record<string, string>,
  options: GraphOptions = {},
): Graph {
  const index = linkIndex(pages);
  const entries = entryFields(pages);
  const read = new Map(
    Object.entries(pages).map(([path, source]) => [path, readPage(source)]),
  );
  const refsOf = new Map<string, Reference[]>();
  const refsByKey = new Map<string, Reference>();
  for (const [path, page] of read) {
    const refs = pageReferences(page.markdown);
    refsOf.set(path, refs);
    for (const ref of refs) if (!refsByKey.has(ref.key)) refsByKey.set(ref.key, ref);
  }

  // Entries that stand for a work, by the work's identity.
  const owner = new Map<string, string>();
  const ownRef = new Map<string, Reference>();
  for (const [path, { fields }] of entries) {
    const values = readValues(read.get(path)!.properties);
    for (const field of fields) {
      if (field.kind !== "citation") continue;
      const key = fieldTarget(values[field.key]);
      if (!key) continue;
      const ref =
        refsOf.get(path)!.find((other) => other.key === key) ?? refsByKey.get(key);
      const id = ref ? workId(ref) : `work:key:${key}`;
      if (!owner.has(id)) {
        owner.set(id, path);
        if (ref) ownRef.set(path, ref);
      }
    }
  }

  const dots = new Map<string, Dot>();
  for (const [path, page] of read) {
    const entry = entries.get(path);
    const dot: Dot = {
      id: path,
      kind: "page",
      label: pageLabel(path, pages[path]),
      folder: parentOf(path),
    };
    if (entry) {
      dot.database = entry.database;
      dot.values = readValues(page.properties);
    }
    const ref = ownRef.get(path);
    if (ref) dot.reference = ref;
    dots.set(path, dot);
  }

  const lines: Line[] = [];
  const seen = new Set<string>();
  const add = (from: string, to: string, kind: LineKind) => {
    if (from === to) return;
    const id = `${from}\n${to}`;
    if (seen.has(id) || seen.has(`${to}\n${from}`)) return;
    seen.add(id);
    lines.push({ from, to, kind });
  };

  for (const [path, page] of read) {
    for (const link of findLinks(page.markdown)) {
      const to = linkedPage(link, path, index, pages);
      if (to) add(path, to, "link");
    }
    const entry = entries.get(path);
    if (entry) {
      const values = dots.get(path)!.values ?? {};
      for (const field of entry.fields) {
        if (field.kind !== "page") continue;
        const target = fieldTarget(values[field.key]);
        const to = target ? index.resolve(target) : null;
        if (to) add(path, to, "field");
      }
    }
    const refs = refsOf.get(path)!;
    for (const key of citedKeys(page.markdown)) {
      const ref = refs.find((other) => other.key === key) ?? refsByKey.get(key);
      const id = ref ? workId(ref) : `work:key:${key}`;
      const to = owner.get(id);
      if (to) {
        add(path, to, "cites");
        continue;
      }
      if (options.pagesOnly) continue;
      if (!dots.has(id)) {
        dots.set(id, {
          id,
          kind: "work",
          label: ref ? workLabel(ref) : key,
          folder: "",
          ...(ref ? { reference: ref } : {}),
        });
      }
      add(path, id, "cites");
    }
  }

  return { dots: [...dots.values()], lines };
}

/** How a dot near a page is tied to it. */
export type Role = "center" | "links-to" | "linked-from" | "cites" | "further";

export interface Neighbourhood extends Graph {
  roles: Record<string, Role>;
}

/**
 * The dots up to `steps` lines away from one dot, and the lines between
 * them, with each dot's tie to the one in the middle.
 */
export function neighbourhood(graph: Graph, id: string, steps = 1): Neighbourhood {
  const near = new Map<string, Set<string>>();
  const tie = (a: string, b: string) => {
    if (!near.has(a)) near.set(a, new Set());
    near.get(a)!.add(b);
  };
  for (const line of graph.lines) {
    tie(line.from, line.to);
    tie(line.to, line.from);
  }
  const keep = new Set([id]);
  let edge = [id];
  for (let step = 0; step < steps; step++) {
    const next: string[] = [];
    for (const at of edge)
      for (const other of near.get(at) ?? [])
        if (!keep.has(other)) {
          keep.add(other);
          next.push(other);
        }
    edge = next;
  }
  const dots = graph.dots.filter((dot) => keep.has(dot.id));
  const lines = graph.lines.filter((line) => keep.has(line.from) && keep.has(line.to));
  const roles: Record<string, Role> = {};
  for (const dot of dots) roles[dot.id] = dot.id === id ? "center" : "further";
  for (const line of lines) {
    if (line.from === id) roles[line.to] = line.kind === "cites" ? "cites" : "links-to";
    else if (line.to === id && roles[line.from] === "further")
      roles[line.from] = "linked-from";
  }
  return { dots, lines, roles };
}

/** How many lines each dot has. */
export function degrees(graph: Graph): Map<string, number> {
  const count = new Map<string, number>(graph.dots.map((dot) => [dot.id, 0]));
  for (const line of graph.lines) {
    count.set(line.from, (count.get(line.from) ?? 0) + 1);
    count.set(line.to, (count.get(line.to) ?? 0) + 1);
  }
  return count;
}
