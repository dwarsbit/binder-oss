import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import {
  formatProperties,
  parseProperties,
  type Property,
} from "@scholarkit/editor/lib/properties";
import { baseName, join, type Project } from "@scholarkit/editor/lib/paths";
import { referenceEntry, sortReferences } from "@scholarkit/editor/references/apa";
import {
  authorsShort,
  BINDER_FILE,
  fileNameFor,
  isOwnWriting,
  isTopicSource,
  setProperties,
  type Item,
} from "./binder";
import { exportReferences } from "./export";
import {
  CATEGORIES,
  highlightsPathOf,
  placeMark,
  readHighlights,
  unitOf,
  writeHighlights,
  type Highlight,
} from "./highlights";

/**
 * Topics: the themes of a binder's research question. A topic is a
 * file in `topics/` with your notes on it; items, notes and highlights
 * name the topics they are on. `docs/format.md` describes the files.
 */

/** The folder topics are written to. */
export const TOPICS = "topics";

/**
 * A topic's name as Binder keeps it: the name of its file, without the
 * characters a file system refuses and those that end a link in a
 * highlight's line. Empty when nothing is left.
 */
export function topicName(wanted: string): string {
  const cleaned = wanted
    .replace(/[[\]|#^]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? fileNameFor(cleaned) : "";
}

/** Where a topic's file is written. */
export const topicPathFor = (name: string) => join(TOPICS, `${name}.md`);

/** A topic's file, read. */
export interface TopicFile {
  name: string;
  path: string;
  /** One line on what the topic covers. */
  about: string;
  /** Your notes on the topic: the file's body. */
  markdown: string;
}

const textOf = (properties: Property[], key: string) => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  if (!found || found.kind === "raw") return "";
  return found.kind === "list" ? found.value.join(", ") : String(found.value).trim();
};

/** A topic's file, read: its name is the file's name. */
export function readTopicFile(path: string, source: string): TopicFile {
  const page = readPage(source);
  return {
    name: baseName(path).replace(/\.md$/i, ""),
    path,
    about: textOf(parseProperties(page.properties), "about"),
    markdown: page.markdown,
  };
}

/** Every topic file of a binder, wherever it is. */
export function topicFiles(project: Project): TopicFile[] {
  return Object.entries(project.pages)
    .filter(([path, source]) => path !== BINDER_FILE && isTopicSource(source))
    .map(([path, source]) => readTopicFile(path, source));
}

/**
 * A topic's file with what it covers and your notes. Lines of its front
 * matter Binder doesn't know stay as written.
 */
export function writeTopicFile(
  previous: string | undefined,
  changes: { about?: string; markdown?: string },
): string {
  const page = readPage(previous ?? "");
  let properties = parseProperties(page.properties).filter(
    (p) => p.kind === "raw" || (p.key !== "kind" && p.key !== "about"),
  );
  const about = (
    changes.about ?? textOf(parseProperties(page.properties), "about")
  ).trim();
  const own: Property[] = [{ kind: "text", key: "kind", value: "topic" }];
  if (about)
    own.push({ kind: "text", key: "about", value: about.replace(/\s+/g, " ") });
  properties = [...own, ...properties];
  return writePage({
    title: "",
    properties: formatProperties(properties),
    markdown: changes.markdown ?? page.markdown,
  });
}

/** The order of the topics, as `topics` in `binder.md` gives it. */
export function topicOrder(binderSource: string | undefined): string[] {
  const properties = parseProperties(readPage(binderSource ?? "").properties);
  const found = properties.find((p) => p.kind !== "raw" && p.key === "topics");
  if (!found || found.kind === "raw") return [];
  if (found.kind === "list") return found.value;
  const one = String(found.value).trim();
  return one ? [one] : [];
}

/** `binder.md` with the topics in this order. Its other lines stay as written. */
export function writeTopicOrder(
  binderSource: string | undefined,
  names: string[],
): string {
  const page = readPage(binderSource ?? "");
  const properties = parseProperties(page.properties);
  const at = properties.findIndex((p) => p.kind !== "raw" && p.key === "topics");
  const line: Property = { kind: "list", key: "topics", value: names };
  const next =
    names.length === 0
      ? properties.filter((_, index) => index !== at)
      : at >= 0
        ? properties.map((p, index) => (index === at ? line : p))
        : [...properties, line];
  return writePage({ ...page, properties: formatProperties(next) });
}

/** The highlights of every item, by the item's path. */
export function highlightsBy(
  project: Project,
  items: Item[],
): Map<string, Highlight[]> {
  const found = new Map<string, Highlight[]>();
  for (const item of items) {
    const source = project.pages[highlightsPathOf(item.path)];
    if (source) found.set(item.path, readHighlights(source).highlights);
  }
  return found;
}

/** A topic in the sidebar: its name, and what is on it. */
export interface TopicSummary {
  name: string;
  /** The topic's file; null for a topic only named on items or highlights. */
  path: string | null;
  highlights: number;
  /** Items, notes and thoughts on the topic as a whole. */
  items: number;
}

/**
 * Every topic of a binder: those with a file, and those named on an item
 * or a highlight. In the order of `topics` in `binder.md`; the others
 * after them, by name.
 */
export function topicsIn(project: Project, items: Item[]): TopicSummary[] {
  const found = new Map<string, TopicSummary>();
  const get = (name: string) => {
    let entry = found.get(name);
    if (!entry) {
      entry = { name, path: null, highlights: 0, items: 0 };
      found.set(name, entry);
    }
    return entry;
  };
  for (const file of topicFiles(project)) get(file.name).path = file.path;
  for (const item of items) for (const name of new Set(item.topics)) get(name).items++;
  for (const highlights of highlightsBy(project, items).values())
    for (const h of highlights)
      for (const name of new Set(h.topics ?? [])) get(name).highlights++;
  const order = topicOrder(project.pages[BINDER_FILE]);
  const rank = (name: string) => {
    const at = order.indexOf(name);
    return at < 0 ? order.length : at;
  };
  return [...found.values()].sort(
    (a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name),
  );
}

/** A source on a topic: its highlights on it, and whether the whole source is on it. */
export interface TopicSource {
  item: Item;
  highlights: Highlight[];
  onItem: boolean;
}

/** What a topic page shows: the sources on it and your notes and thoughts on it. */
export interface TopicContents {
  sources: TopicSource[];
  notes: Item[];
  highlights: number;
}

/** The order sources are cited in: by first author, then year, then title. */
const sourceOrder = (a: Item, b: Item) =>
  (authorsShort(a.authors) || a.title).localeCompare(
    authorsShort(b.authors) || b.title,
  ) ||
  a.year.localeCompare(b.year) ||
  a.title.localeCompare(b.title);

export function topicContents(
  project: Project,
  items: Item[],
  name: string,
): TopicContents {
  const marks = highlightsBy(project, items);
  const sources: TopicSource[] = [];
  const notes: Item[] = [];
  let count = 0;
  for (const item of items) {
    const onItem = item.topics.includes(name);
    if (isOwnWriting(item.kind)) {
      if (onItem) notes.push(item);
      continue;
    }
    const highlights = (marks.get(item.path) ?? []).filter((h) =>
      h.topics?.includes(name),
    );
    count += highlights.length;
    if (onItem || highlights.length) sources.push({ item, highlights, onItem });
  }
  sources.sort(
    (a, b) =>
      Number(b.highlights.length > 0) - Number(a.highlights.length > 0) ||
      sourceOrder(a.item, b.item),
  );
  notes.sort((a, b) => a.title.localeCompare(b.title));
  return { sources, notes, highlights: count };
}

/** A list of topics with one name changed into another, or taken out; each name once. */
function replaced(names: string[], from: string, to: string | null): string[] {
  const next = names.map((name) => (name === from ? to : name)).filter(Boolean);
  return [...new Set(next as string[])];
}

/**
 * The files that change when a topic gets another name, or goes (`to`
 * null): the items and highlights on it and the order in `binder.md`.
 * The topic's own file is left to the caller, which moves or removes it.
 */
export function topicWrites(
  project: Project,
  items: Item[],
  from: string,
  to: string | null,
): Array<[path: string, source: string]> {
  const writes: Array<[string, string]> = [];
  for (const item of items) {
    const source = project.pages[item.path];
    if (source !== undefined && item.topics.includes(from))
      writes.push([
        item.path,
        setProperties(source, { topics: replaced(item.topics, from, to) }),
      ]);
    const marksPath = highlightsPathOf(item.path);
    const marks = project.pages[marksPath];
    if (!marks) continue;
    const { highlights } = readHighlights(marks);
    if (!highlights.some((h) => h.topics?.includes(from))) continue;
    const next = highlights.map((h) => {
      if (!h.topics?.includes(from)) return h;
      const topics = replaced(h.topics, from, to);
      const { topics: _old, ...rest } = h;
      void _old;
      return topics.length ? { ...rest, topics } : rest;
    });
    writes.push([
      marksPath,
      writeHighlights(item.path, next, marks, unitOf(item.file)),
    ]);
  }
  const binder = project.pages[BINDER_FILE];
  const order = topicOrder(binder);
  if (order.includes(from))
    writes.push([BINDER_FILE, writeTopicOrder(binder, replaced(order, from, to))]);
  return writes;
}

const categoryName = (h: Highlight) =>
  CATEGORIES.find((entry) => entry.id === h.category)?.label ?? "Quote";

/** A topic as one Markdown file: your notes, the highlights by source, your notes and thoughts, the works cited. */
export function topicMarkdown(
  name: string,
  file: TopicFile | null,
  contents: TopicContents,
  words: {
    notes: string;
    sources: string;
    notesAndThoughts: string;
    works: string;
    noHighlights: string;
  },
): string {
  const out: string[] = [`# ${name}`];
  if (file?.about) out.push(file.about);
  if (file?.markdown.trim()) out.push(`## ${words.notes}`, file.markdown.trim());
  if (contents.sources.length) {
    out.push(`## ${words.sources}`);
    for (const { item, highlights } of contents.sources) {
      const who = [authorsShort(item.authors), item.year].filter(Boolean).join(" ");
      out.push(`### ${who ? `${who}: ` : ""}${item.title}`);
      out.push(
        highlights.length
          ? highlights
              .map(
                (h) =>
                  `- **${categoryName(h)}**${h.page ? ` · ${placeMark(unitOf(item.file), h.page)}` : ""} · “${h.text}”`,
              )
              .join("\n")
          : words.noHighlights,
      );
    }
  }
  if (contents.notes.length)
    out.push(
      `## ${words.notesAndThoughts}`,
      contents.notes.map((note) => `- ${note.title}`).join("\n"),
    );
  const works = sortReferences(exportReferences(contents.sources.map((s) => s.item)));
  if (works.length)
    out.push(
      `## ${words.works}`,
      works
        .map(
          (ref) =>
            `- ${referenceEntry(ref)
              .map((run) => (run.italic ? `*${run.text}*` : run.text))
              .join("")}`,
        )
        .join("\n"),
    );
  return `${out.join("\n\n")}\n`;
}

/** What a source has on one topic: its highlights on it, and whether it is on it as a whole. */
export interface OverviewCell {
  highlights: number;
  onItem: boolean;
}

/** A source in the overview: what it has on each topic, in the topics' order. */
export interface OverviewRow {
  item: Item;
  cells: OverviewCell[];
}

/** The sources on any of these topics, each with what it has on each: the overview's rows. */
export function topicOverview(
  project: Project,
  items: Item[],
  names: string[],
): OverviewRow[] {
  const marks = highlightsBy(project, items);
  const rows: OverviewRow[] = [];
  for (const item of items) {
    if (isOwnWriting(item.kind)) continue;
    const highlights = marks.get(item.path) ?? [];
    const cells = names.map((name) => ({
      highlights: highlights.filter((h) => h.topics?.includes(name)).length,
      onItem: item.topics.includes(name),
    }));
    if (cells.some((cell) => cell.highlights > 0 || cell.onItem))
      rows.push({ item, cells });
  }
  return rows.sort((a, b) => sourceOrder(a.item, b.item));
}

/** The overview as a Markdown table: a row for each source, a column for each topic. */
export function overviewMarkdown(
  names: string[],
  rows: OverviewRow[],
  words: { source: string; onTopic: string },
): string {
  const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s+/g, " ");
  const head = `| ${[words.source, ...names].map(cell).join(" | ")} |`;
  const rule = `| ${["---", ...names.map(() => "---")].join(" | ")} |`;
  const body = rows.map(({ item, cells }) => {
    const who = [authorsShort(item.authors), item.year].filter(Boolean).join(" ");
    const source = who ? `${item.title} (${who})` : item.title;
    return `| ${[
      cell(source),
      ...cells.map((c) =>
        c.highlights ? String(c.highlights) : c.onItem ? cell(words.onTopic) : "",
      ),
    ].join(" | ")} |`;
  });
  return `${[head, rule, ...body].join("\n")}\n`;
}
