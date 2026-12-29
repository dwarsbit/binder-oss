import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import {
  formatProperties,
  parseProperties,
  type Property,
} from "@scholarkit/editor/lib/properties";
import { baseName, join, parentOf, type Project } from "@scholarkit/editor/lib/paths";
import { t } from "@scholarkit/i18n";
import { isExtractPath } from "@scholarkit/search/extract";
import { highlightsPathOf, readHighlights } from "./highlights";

/**
 * A binder: a folder of Markdown files, one per item, with the original
 * files next to them. `docs/format.md` describes the format; this file
 * reads and writes it.
 */

/** The newest version of the format this Binder reads and writes. */
export const FORMAT = 8;
/**
 * The version a binder keeps until it gets its first topic: Binder 0.9
 * and older read it, and can't read the highlights of version 2.
 */
export const FIRST_FORMAT = 1;
/** The version that brought topics. */
export const TOPICS_FORMAT = 2;
/** The version that brought the text of pictures, in a file next to each. */
export const PICTURE_TEXT_FORMAT = 3;
/** The version that brought interviews, with their transcripts next to them. */
export const INTERVIEWS_FORMAT = 4;
/** The version that brought people, places and dates: the timeline. */
export const TIMELINE_FORMAT = 5;
/** The version that brought passages: the numbers a work is cited by, whatever the edition. */
export const PASSAGES_FORMAT = 6;
/** The version that brought concepts: a term followed through the sources. */
export const CONCEPTS_FORMAT = 7;
/** The version that brought responses: what a passage does with another work. */
export const RESPONSES_FORMAT = 8;
/** The file that makes a folder a binder and holds its research question. */
export const BINDER_FILE = "binder.md";
/** The folder new items are written to. */
export const ITEMS = "items";

export type Kind =
  | "article"
  | "book"
  | "chapter"
  | "webpage"
  | "lecture"
  | "slides"
  | "interview"
  | "note"
  | "thought"
  | "file";

export const KINDS: Array<{ id: Kind; label: string }> = [
  { id: "article", label: t("Article") },
  { id: "book", label: t("Book") },
  { id: "chapter", label: t("Chapter") },
  { id: "webpage", label: t("Web page") },
  { id: "lecture", label: t("Lecture") },
  { id: "slides", label: t("Slides") },
  { id: "interview", label: t("Interview") },
  { id: "note", label: t("Note") },
  { id: "thought", label: t("Thought") },
  { id: "file", label: t("File") },
];

export const kindLabel = (kind: Kind) =>
  KINDS.find((entry) => entry.id === kind)?.label ?? t("Note");

/** Kinds you write yourself, as opposed to sources you read. */
export const isOwnWriting = (kind: Kind) => kind === "note" || kind === "thought";

export type Status = "inbox" | "to-read" | "reading" | "processed" | "set-aside";

export const STATUSES: Array<{ id: Status; label: string }> = [
  { id: "inbox", label: t("Inbox") },
  { id: "to-read", label: t("To read") },
  { id: "reading", label: t("Reading") },
  { id: "processed", label: t("Processed") },
  { id: "set-aside", label: t("Set aside") },
];

export const statusLabel = (status: Status) =>
  STATUSES.find((entry) => entry.id === status)?.label ?? t("Inbox");

const isKind = (value: string): value is Kind =>
  KINDS.some((kind) => kind.id === value);
const isStatus = (value: string): value is Status =>
  STATUSES.some((status) => status.id === value);

/** An item as the app shows it: its file's properties, read. */
export interface Item {
  path: string;
  title: string;
  kind: Kind;
  status: Status | null;
  authors: string[];
  /** Who translated the text in the file, as "Family, Given"; empty for an original. */
  translators: string[];
  /** The language of the text, as a code: `de`. Empty when not said: Binder reads it from the text. */
  language: string;
  year: string;
  publishedIn: string;
  volume: string;
  issue: string;
  /** The pages, as "45-67". */
  pages: string;
  publisher: string;
  doi: string;
  isbn: string;
  /** The arXiv ID, as `1706.03762`. */
  arxiv: string;
  /** The PubMed ID. */
  pmid: string;
  url: string;
  /** The library, archive or museum that holds a source from an open collection. */
  heldBy: string;
  /** The collection it was found in, such as `Internet Archive`. */
  collection: string;
  /** What the collection says about the rights in it, such as `Public domain`. */
  rights: string;
  /** The original file, as a path in the binder. */
  file: string | null;
  /** An interview's recording, as a path in the binder, kept next to the item. */
  recording: string | null;
  /** The `zotero://select/…` link of the item in Zotero. */
  zotero: string;
  /**
   * How the work's passages are numbered, whatever the edition: a scheme's id, `pages` for a
   * work cited by its pages, or empty when not said, for Binder to know by author and title.
   */
  numbering: string;
  /** What citations call the work: `Rep.`; empty when not said. */
  citeAs: string;
  /**
   * The numbers you checked or corrected in the file, as `514a @ 223:0.12`: the number, its
   * page and how far down the page it is.
   */
  numbers: string[];
  /** The pages of the file that hold the author's own text, as `7-244`; empty for all of them. */
  authorPages: string;
  tags: string[];
  /** The topics the item is on as a whole. */
  topics: string[];
  /** The topics its highlights are on, each once; empty for items read alone. */
  highlightTopics: string[];
  /** The people the item is about as a whole. */
  people: string[];
  /** The places the item is about as a whole. */
  places: string[];
  /** When the item itself was written or made, as an EDTF date; empty when not given. */
  dated: string;
  /** The date it was added, `YYYY-MM-DD`. */
  added: string;
  /** Who added it, in a shared binder: their name. Empty otherwise. */
  addedBy: string;
  /** What its copies in your other binders share: they stay in step. Empty without any. */
  linked: string;
  /** When an interview took place, `YYYY-MM-DD`; empty for other kinds. */
  recorded: string;
  /** Who speaks in an interview, the interviewer first; empty for other kinds. */
  speakers: string[];
  /** The notes: the file's body. */
  markdown: string;
  /** False when the assistant is to stay away from the item. */
  assistant: boolean;
}

/** The properties Binder writes, in the order it writes them. */
const KEYS = [
  "kind",
  "status",
  "recorded",
  "speakers",
  "dated",
  "authors",
  "translators",
  "language",
  "year",
  "published-in",
  "volume",
  "issue",
  "pages",
  "publisher",
  "doi",
  "isbn",
  "arxiv",
  "pmid",
  "url",
  "held-by",
  "collection",
  "rights",
  "file",
  "recording",
  "zotero",
  "zotero-version",
  "numbering",
  "cite-as",
  "numbers",
  "author-pages",
  "tags",
  "topics",
  "people",
  "places",
  "added",
  "added-by",
  "linked",
  "assistant",
] as const;
type Key = (typeof KEYS)[number];

const LIST_KEYS = new Set<Key>([
  "authors",
  "translators",
  "speakers",
  "numbers",
  "tags",
  "topics",
  "people",
  "places",
]);

const text = (properties: Property[], key: string): string => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  if (!found || found.kind === "raw") return "";
  if (found.kind === "list") return found.value.join(", ");
  return String(found.value).trim();
};

const list = (properties: Property[], key: string): string[] => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  if (!found || found.kind === "raw") return [];
  if (found.kind === "list") return found.value;
  const value = String(found.value).trim();
  return value ? [value] : [];
};

/** A page's title, or its file's name without `.md`. */
const titleOf = (path: string, title: string) =>
  title.trim() || baseName(path).replace(/\.md$/i, "");

/** Whether an `assistant` property keeps the assistant out: `false`, or `off` as typed by hand. */
const keepsOut = (value: string) =>
  ["false", "off", "no"].includes(value.toLowerCase());

/** Reads an item from its file. */
export function readItem(path: string, source: string): Item {
  const page = readPage(source);
  const properties = parseProperties(page.properties);
  const kindText = text(properties, "kind").toLowerCase();
  const kind: Kind = isKind(kindText) ? kindText : "note";
  const statusText = text(properties, "status").toLowerCase();
  const fileText = text(properties, "file");
  const recordingText = text(properties, "recording");
  return {
    path,
    title: titleOf(path, page.title),
    kind,
    status: isStatus(statusText) ? statusText : null,
    authors: list(properties, "authors"),
    translators: list(properties, "translators"),
    language: text(properties, "language"),
    year: text(properties, "year"),
    publishedIn: text(properties, "published-in"),
    volume: text(properties, "volume"),
    issue: text(properties, "issue"),
    pages: text(properties, "pages"),
    publisher: text(properties, "publisher"),
    doi: text(properties, "doi"),
    isbn: text(properties, "isbn"),
    arxiv: text(properties, "arxiv"),
    pmid: text(properties, "pmid"),
    url: text(properties, "url"),
    heldBy: text(properties, "held-by"),
    collection: text(properties, "collection"),
    rights: text(properties, "rights"),
    file: fileText ? join(parentOf(path), fileText) : null,
    recording: recordingText ? join(parentOf(path), recordingText) : null,
    zotero: text(properties, "zotero"),
    numbering: text(properties, "numbering").toLowerCase(),
    citeAs: text(properties, "cite-as"),
    numbers: list(properties, "numbers"),
    authorPages: text(properties, "author-pages"),
    tags: list(properties, "tags"),
    topics: list(properties, "topics"),
    highlightTopics: [],
    people: list(properties, "people"),
    places: list(properties, "places"),
    dated: text(properties, "dated"),
    added: text(properties, "added"),
    addedBy: text(properties, "added-by"),
    linked: text(properties, "linked"),
    recorded: text(properties, "recorded"),
    // Two speakers merged in Rapport by giving them one name, before it listed names once.
    speakers: [...new Set(list(properties, "speakers"))],
    markdown: page.markdown,
    assistant: !keepsOut(text(properties, "assistant")),
  };
}

/** What changes in an item's properties: a value, or null to take it out. */
export type ItemChanges = Partial<Record<Key, string | string[] | null>>;

/**
 * An item's file with some properties set or taken out. The other
 * lines of its front matter stay as written, in their place; a new
 * property goes where Binder's order puts it.
 */
export function setProperties(source: string, changes: ItemChanges): string {
  const page = readPage(source);
  let properties = parseProperties(page.properties);
  for (const key of KEYS) {
    if (!(key in changes)) continue;
    const value = changes[key];
    const at = properties.findIndex((p) => p.kind !== "raw" && p.key === key);
    const empty =
      value === null ||
      value === undefined ||
      (Array.isArray(value) ? value.length === 0 : value.trim() === "");
    if (empty) {
      if (at >= 0) properties = properties.filter((_, index) => index !== at);
      continue;
    }
    const next: Property =
      LIST_KEYS.has(key) || Array.isArray(value)
        ? {
            kind: "list",
            key,
            value: (Array.isArray(value) ? value : [value])
              .map((v) => v.trim())
              .filter(Boolean),
          }
        : key === "assistant"
          ? { kind: "boolean", key, value: false }
          : key === "year" && /^\d+$/.test(value)
            ? { kind: "number", key, value }
            : (key === "added" || key === "recorded") &&
                /^\d{4}-\d{2}-\d{2}$/.test(value)
              ? { kind: "date", key, value }
              : { kind: "text", key, value: value.trim() };
    if (at >= 0) {
      properties = properties.map((p, index) => (index === at ? next : p));
      continue;
    }
    // After the last of Binder's properties that comes before it.
    const order = KEYS.indexOf(key);
    let place = 0;
    properties.forEach((p, index) => {
      if (p.kind === "raw") return;
      const known = KEYS.indexOf(p.key as Key);
      if (known >= 0 && known < order) place = index + 1;
    });
    properties = [...properties.slice(0, place), next, ...properties.slice(place)];
  }
  return writePage({ ...page, properties: formatProperties(properties) });
}

/** The fields of a new item. */
export interface NewItem {
  title: string;
  kind: Kind;
  status?: Status | null;
  authors?: string[];
  translators?: string[];
  /** The language of the text, as a code: `de`. */
  language?: string;
  year?: string;
  publishedIn?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  publisher?: string;
  doi?: string;
  isbn?: string;
  arxiv?: string;
  pmid?: string;
  url?: string;
  /** Who holds a source from an open collection, where it was found and the rights in it. */
  heldBy?: string;
  collection?: string;
  rights?: string;
  /** When the item itself was written or printed, as an EDTF date. */
  dated?: string;
  /** The original file's name, next to the item. */
  file?: string;
  zotero?: string;
  zoteroVersion?: number;
  tags?: string[];
  /** The topics the whole item is on. */
  topics?: string[];
  /** When an interview took place, `YYYY-MM-DD`. */
  recorded?: string;
  /** Who speaks in an interview, the interviewer first. */
  speakers?: string[];
  markdown?: string;
  /** Who added it, in a shared binder. */
  addedBy?: string;
}

/** Today as `YYYY-MM-DD`, in the computer's time zone. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A new item's file. New sources and thoughts start in the inbox; notes have no status. */
export function newItemSource(item: NewItem, added = today()): string {
  const status =
    item.status === undefined ? (item.kind === "note" ? null : "inbox") : item.status;
  const base = writePage({
    title: item.title.trim(),
    properties: "",
    markdown: item.markdown ?? "",
  });
  return setProperties(base, {
    kind: item.kind,
    status,
    recorded: item.recorded ?? null,
    speakers: item.speakers ?? null,
    authors: item.authors ?? null,
    translators: item.translators ?? null,
    language: item.language ?? null,
    year: item.year ?? null,
    "published-in": item.publishedIn ?? null,
    volume: item.volume ?? null,
    issue: item.issue ?? null,
    pages: item.pages ?? null,
    publisher: item.publisher ?? null,
    doi: item.doi ?? null,
    isbn: item.isbn ?? null,
    arxiv: item.arxiv ?? null,
    pmid: item.pmid ?? null,
    url: item.url ?? null,
    "held-by": item.heldBy ?? null,
    collection: item.collection ?? null,
    rights: item.rights ?? null,
    dated: item.dated ?? null,
    file: item.file ?? null,
    zotero: item.zotero ?? null,
    "zotero-version":
      item.zoteroVersion === undefined ? null : String(item.zoteroVersion),
    tags: item.tags ?? null,
    topics: item.topics ?? null,
    added,
    "added-by": item.addedBy ?? null,
  });
}

/** What a binder is for: its research question, and what goes with it. */
export interface ResearchQuestion {
  question: string;
  /** What the project is about, in a few sentences. */
  description: string;
  subQuestions: string[];
  keywords: string[];
}

export const NO_QUESTION: ResearchQuestion = {
  question: "",
  description: "",
  subQuestions: [],
  keywords: [],
};

/** The binder's research question and format version, from `binder.md`. */
export interface BinderInfo extends ResearchQuestion {
  format: number;
  /** False when the binder keeps the assistant out. */
  assistant: boolean;
}

export function readBinderInfo(project: Project): BinderInfo {
  const source = project.pages[BINDER_FILE];
  if (source === undefined)
    return { format: FIRST_FORMAT, ...NO_QUESTION, assistant: true };
  const page = readPage(source);
  const properties = parseProperties(page.properties);
  const version = Number(text(properties, "binder"));
  return {
    format: Number.isInteger(version) && version > 0 ? version : FIRST_FORMAT,
    question: page.markdown.trim(),
    description: text(properties, "description"),
    subQuestions: list(properties, "sub-questions"),
    keywords: list(properties, "keywords"),
    assistant: !keepsOut(text(properties, "assistant")),
  };
}

/** `binder.md` with the assistant let in or kept out. Its other lines stay as written. */
export function writeBinderAssistant(source: string | undefined, on: boolean): string {
  const page = readPage(source ?? "");
  let properties = parseProperties(page.properties).filter(
    (p) => p.kind === "raw" || p.key !== "assistant",
  );
  if (!properties.some((p) => p.kind !== "raw" && p.key === "binder"))
    properties = [
      { kind: "number", key: "binder", value: String(FIRST_FORMAT) },
      ...properties,
    ];
  if (!on) {
    const at = properties.findIndex((p) => p.kind !== "raw" && p.key === "binder");
    properties.splice(at + 1, 0, { kind: "boolean", key: "assistant", value: false });
  }
  return writePage({ ...page, properties: formatProperties(properties) });
}

/** Texts on one line each, without the empty ones. */
const lines = (values: string[]) =>
  values.map((value) => value.replace(/\s+/g, " ").trim()).filter(Boolean);

/**
 * `binder.md` with this research question, or with these parts of it. What
 * isn't given, and the file's other lines, stay as written.
 */
export function writeBinderInfo(
  source: string | undefined,
  { question, description, subQuestions, keywords }: Partial<ResearchQuestion>,
): string {
  const page = readPage(source ?? "");
  let properties = parseProperties(page.properties);
  if (!properties.some((p) => p.kind !== "raw" && p.key === "binder"))
    properties = [
      { kind: "number", key: "binder", value: String(FIRST_FORMAT) },
      ...properties,
    ];
  const put = (key: string, next: Property | null) => {
    const at = properties.findIndex((p) => p.kind !== "raw" && p.key === key);
    if (at >= 0) properties.splice(at, 1, ...(next ? [next] : []));
    else if (next) properties.push(next);
  };
  if (description !== undefined) {
    const value = description.trim();
    put("description", value ? { kind: "text", key: "description", value } : null);
  }
  if (subQuestions) {
    const value = lines(subQuestions);
    put(
      "sub-questions",
      value.length ? { kind: "list", key: "sub-questions", value } : null,
    );
  }
  if (keywords) {
    const value = lines(keywords);
    put("keywords", value.length ? { kind: "list", key: "keywords", value } : null);
  }
  const body = question === undefined ? page.markdown.trim() : question.trim();
  return writePage({
    title: page.title,
    properties: formatProperties(properties),
    markdown: body ? `${body}\n` : "",
  });
}

/** `binder.md` at this version of the format, when it is at an older one. Its other lines stay as written. */
export function writeBinderFormat(source: string | undefined, version: number): string {
  const page = readPage(source ?? "");
  const properties = parseProperties(page.properties);
  const at = properties.findIndex((p) => p.kind !== "raw" && p.key === "binder");
  const line: Property = { kind: "number", key: "binder", value: String(version) };
  const now = at >= 0 ? Number(text(properties, "binder")) : 0;
  if (Number.isInteger(now) && now >= version) return source ?? writePage(page);
  const next =
    at >= 0
      ? properties.map((p, index) => (index === at ? line : p))
      : [line, ...properties];
  return writePage({ ...page, properties: formatProperties(next) });
}

/**
 * Files next to an item that aren't items: its highlights, what the assistant wrote, an
 * interview's transcript and the text read from its picture. Also the files next to a
 * concept: its uses and what the assistant proposes for it.
 */
export const isCompanionPath = (path: string) =>
  /\.(?:highlights|assistant|transcript|uses)\.md$/i.test(path) || isExtractPath(path);

/** Whether a file is a topic: `kind: topic` in its front matter. */
export function isTopicSource(source: string): boolean {
  return indexKind(source) === "topic";
}

/** What a file in the binder's index is: a topic, a person, a place or a concept; null for an item. */
export function indexKind(
  source: string,
): "topic" | "person" | "place" | "concept" | null {
  const properties = parseProperties(readPage(source).properties);
  const kind = text(properties, "kind").toLowerCase();
  return kind === "topic" || kind === "person" || kind === "place" || kind === "concept"
    ? kind
    : null;
}

/** The topics of a highlights file's highlights, each once. */
function topicsInHighlights(source: string | undefined): string[] {
  return [...new Set(readHighlights(source).highlights.flatMap((h) => h.topics ?? []))];
}

/**
 * Every item of a binder: every Markdown file but `binder.md`, topics, people, places,
 * concepts and the files next to items and concepts.
 */
export function itemsOf(project: Project): Item[] {
  return Object.entries(project.pages)
    .filter(
      ([path, source]) =>
        path !== BINDER_FILE && !isCompanionPath(path) && indexKind(source) === null,
    )
    .map(([path, source]) => {
      const item = readItem(path, source);
      const marks = project.pages[highlightsPathOf(path)];
      return marks ? { ...item, highlightTopics: topicsInHighlights(marks) } : item;
    });
}

/**
 * A file or folder name made from a title: readable, and safe on
 * macOS, Windows and Linux. As Cursive names its pages.
 */
export function fileNameFor(title: string): string {
  const name = title
    .normalize("NFKC")
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/[. ]+$/, "")
    .slice(0, 80)
    .trim();
  if (!name || /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) return "Untitled";
  return name;
}

/** A file's extension, lower case with its dot: ".pdf". Empty when it has none. */
export function extensionOf(name: string): string {
  const base = baseName(name);
  const dot = base.lastIndexOf(".");
  return dot > 0
    ? base
        .slice(dot)
        .toLowerCase()
        .replace(/[^.a-z0-9]/g, "")
    : "";
}

const taken = (project: Project, path: string) => {
  const lower = path.toLowerCase();
  return (
    Object.keys(project.pages).some((p) => p.toLowerCase() === lower) ||
    project.folders.some((f) => f.toLowerCase() === lower) ||
    (project.files ?? []).some((f) => f.toLowerCase() === lower)
  );
};

/**
 * A free name for an item in `dir`: "Screen or paper", then "Screen or
 * paper 2". Free for its Markdown file and, with `extension`, for its
 * original file too. `except` is an item path that may be reused.
 */
export function freeItemPath(
  project: Project,
  title: string,
  extension = "",
  dir = ITEMS,
  except?: string,
): { path: string; file: string | null } {
  const stem = fileNameFor(title);
  const own = (path: string) => path.toLowerCase() === except?.toLowerCase();
  const ownFile = (path: string) =>
    except !== undefined &&
    path.toLowerCase() === except.replace(/\.md$/i, extension).toLowerCase();
  for (let n = 1; ; n++) {
    const name = n === 1 ? stem : `${stem} ${n}`;
    const path = join(dir, `${name}.md`);
    const file = extension ? join(dir, `${name}${extension}`) : null;
    const pathFree = own(path) || !taken(project, path);
    const fileFree = !file || ownFile(file) || !taken(project, file);
    if (pathFree && fileFree) return { path, file };
  }
}

/** Whether an item of this kind can be given a file of its own: not a note, a thought or an interview. */
export const takesFile = (kind: Kind) =>
  kind !== "note" && kind !== "thought" && kind !== "interview";

/**
 * Where an item's own file goes: next to it, named after it, with the
 * file's extension. Null when another file has that name already;
 * `replacing` is the file it takes the place of, which may have it.
 */
export function ownFilePath(
  project: Project,
  itemPath: string,
  extension: string,
  replacing?: string | null,
): string | null {
  const file = itemPath.replace(/\.md$/i, extension.toLowerCase());
  if (replacing && replacing.toLowerCase() === file.toLowerCase()) return file;
  return taken(project, file) ? null : file;
}

/** Kinds a file is taken for, by its extension. */
export function kindOfFile(name: string): Kind {
  const extension = extensionOf(name);
  if ([".ppt", ".pptx", ".key", ".odp"].includes(extension)) return "slides";
  if ([".epub", ".mobi", ".djvu"].includes(extension)) return "book";
  if ([".pdf"].includes(extension)) return "article";
  if ([".html", ".htm", ".mhtml", ".webarchive"].includes(extension)) return "webpage";
  return "file";
}

/** A title from a file's name: "okafor_brandt-2021.pdf" reads "okafor brandt 2021". */
export function titleOfFile(name: string): string {
  const base = baseName(name);
  const dot = base.lastIndexOf(".");
  return (dot > 0 ? base.slice(0, dot) : base)
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A thought's title: its first line, cut at a word near 80 characters. */
export function thoughtTitle(text: string): string {
  const line = text.trim().split(/\r?\n/)[0]?.trim() ?? "";
  if (line.length <= 80) return line;
  const cut = line.slice(0, 80);
  const space = cut.lastIndexOf(" ");
  return `${(space > 40 ? cut.slice(0, space) : cut).trim()}…`;
}

/** "Okafor, Nkem" and "Brandt, Sofie" read "Okafor and Brandt"; three or more "Okafor et al." */
export function authorsShort(authors: string[]): string {
  const family = authors.map((name) => name.split(",")[0].trim()).filter(Boolean);
  if (family.length === 0) return "";
  if (family.length === 1) return family[0];
  if (family.length === 2)
    return t("{first} and {second}", { first: family[0], second: family[1] });
  return t("{first} et al.", { first: family[0] });
}

/** The line under an item's title in a list: "Okafor and Brandt · 2021 · Article". */
export function itemByline(item: Item): string {
  return [authorsShort(item.authors), item.year, kindLabel(item.kind)]
    .filter(Boolean)
    .join(" · ");
}

/** Items in the order lists show them: the newest first, then by title. */
export function sortItems(items: Item[]): Item[] {
  return [...items].sort(
    (a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title),
  );
}

/** Every tag in the binder, with how many items carry it, by name. */
export function tagCounts(items: Item[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const tag of new Set(item.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => a.tag.localeCompare(b.tag));
}

/** Tags from A to Z, or the most used first. */
export type TagSort = "name" | "used";

/** The tags in this order; as many uses, then from A to Z. */
export function sortTags<T extends { tag: string; count: number }>(
  tags: T[],
  sort: TagSort,
): T[] {
  return [...tags].sort(
    (a, b) => (sort === "used" ? b.count - a.count : 0) || a.tag.localeCompare(b.tag),
  );
}

/** A Zotero item's link, as `zotero` keeps it. `library` is `local`, `users/…` or `groups/…`. */
export function zoteroLink(library: string, key: string): string {
  const group = /^groups\/(\d+)$/.exec(library);
  return group
    ? `zotero://select/groups/${group[1]}/items/${key}`
    : `zotero://select/library/items/${key}`;
}

/** The Zotero item key of a `zotero://select/…` link. */
export function zoteroKeyOf(link: string): string | null {
  return /\/items\/([A-Z0-9]+)$/i.exec(link.trim())?.[1] ?? null;
}
