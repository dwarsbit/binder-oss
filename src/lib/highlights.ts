import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import { formatProperties, parseProperties } from "@scholarkit/editor/lib/properties";
import { relativeHref } from "@scholarkit/editor/lib/links";
import { baseName, parentOf } from "@scholarkit/editor/lib/paths";
import { msg, t } from "@scholarkit/i18n";
import { formatTime, isTranscriptPath, parseTime } from "./transcript";

/**
 * The highlights in a source, kept next to its item in
 * `<item>.highlights.md`. `docs/format.md` describes the file.
 */

export type Category =
  "claim" | "definition" | "method" | "finding" | "quote" | "event" | "response";

/** The categories a passage gets with one click; a response also says what it does, and to what. */
export const CATEGORIES: Array<{ id: Category; label: string }> = [
  { id: "claim", label: msg("Claim") },
  { id: "definition", label: msg("Definition") },
  { id: "method", label: msg("Method") },
  { id: "finding", label: msg("Finding") },
  { id: "quote", label: msg("Quote") },
  { id: "event", label: msg("Event") },
];
export const RESPONSE: { id: Category; label: string } = {
  id: "response",
  label: msg("Response"),
};
export const ALL_CATEGORIES = [...CATEGORIES, RESPONSE];

/** The category's name in the file: English, whatever the interface language. */
export const fileLabel = (category: Category) =>
  ALL_CATEGORIES.find((entry) => entry.id === category)?.label ?? "Quote";

/** The category's name as the interface shows it. */
export const categoryLabel = (category: Category) => t(fileLabel(category));

/** What a response does with the work it answers. */
export type Does = "objects" | "agrees" | "builds" | "discusses";

/** What a response can do: as the interface says it, and as the file does, in English. */
export const DOES: Array<{ id: Does; label: string; file: string }> = [
  { id: "objects", label: msg("Objects to"), file: "objects to" },
  { id: "agrees", label: msg("Agrees with"), file: "agrees with" },
  { id: "builds", label: msg("Builds on"), file: "builds on" },
  { id: "discusses", label: msg("Discusses"), file: "discusses" },
];
export const doesLabel = (does: Does) =>
  t(DOES.find((entry) => entry.id === does)!.label);

/** What a passage does with another work of the binder. */
export interface Response {
  does: Does;
  /** The work it answers, by the name a link gives it: `items/Pragmatism`. Empty when not said. */
  to: string;
  /** What it says, in a few words of yours. */
  short?: string;
}

export interface Highlight {
  id: string;
  category: Category;
  /**
   * The page in a PDF or the chapter in an EPUB, from 1; in an interview's transcript, the time
   * its turn starts, in seconds from 0; null on a web page.
   */
  page: number | null;
  /**
   * The passage in the work's own numbers, whatever the edition: `514a`, `1103a14–18`. Absent
   * when the work has none or they aren't known.
   */
  ref?: string;
  /** The highlighted text, on one line. */
  text: string;
  /** The topics it is on, by name; absent or empty when none. */
  topics?: string[];
  /** The people it names, by name; absent or empty when none. */
  people?: string[];
  /** The places it names, by name; absent or empty when none. */
  places?: string[];
  /** When what it tells happened, as an EDTF date (`1574-10-03`); absent when undated. */
  date?: string;
  /** What happened, in a few words: the event's title on the timeline. */
  event?: string;
  /** What it does with another work; only on a response. */
  response?: Response;
}

/** The highlights file next to an item, and whether a path is one. */
export const highlightsPathOf = (itemPath: string) =>
  itemPath.replace(/\.md$/i, "") + ".highlights.md";
export const isHighlightsPath = (path: string) => /\.highlights\.md$/i.test(path);
/** The item whose highlights a highlights file holds. */
export const itemPathOfHighlights = (path: string) =>
  path.replace(/\.highlights\.md$/i, ".md");

const LINE =
  /^[-*] \*\*([A-Za-z]+)\*\*(?: · (?:(?:p|ch)\. (\d+)|t\. (\d{1,2}:\d{2}(?::\d{2})?)))?(?: · ref\. ([^·“”]+?))?(?: · ((?:-?\d{4}|\.\.)[\dX?~%./-]*))?(?: · ([^“·\s][^“·]*?))? · “(.*)”(?: · ((?:\[\[[^\]]+\]\][ \t]*)+))? \^([A-Za-z0-9]+)\s*$/;

const RESPONSE_LINE =
  /^[-*] \*\*Response\*\*(?: · (?:(?:p|ch)\. (\d+)|t\. (\d{1,2}:\d{2}(?::\d{2})?)))?(?: · ref\. ([^·“”]+?))?(?: · ((?:-?\d{4}|\.\.)[\dX?~%./-]*)(?: · ([^“·\s][^“·]*?))?)? · (objects to|agrees with|builds on|discusses)(?: \[\[([^[\]|\n]+)(?:\|[^\]\n]*)?\]\])?(?: · ([^“·\s][^“·]*?))? · “(.*)”(?: · ((?:\[\[[^\]]+\]\][ \t]*)+))? \^([A-Za-z0-9]+)\s*$/i;

/** The folders of people and places, as links name them: `[[people/Louis de Boisot]]`. */
export const PEOPLE = "people";
export const PLACES = "places";

/**
 * The topics, people and places at the end of a highlight's line:
 * `[[Recall]] [[people/Louis de Boisot]] [[places/Leiden]]`.
 */
function namesOfLinks(links: string | undefined) {
  const names = {
    topics: [] as string[],
    people: [] as string[],
    places: [] as string[],
  };
  if (!links) return names;
  for (const link of links.matchAll(/\[\[([^\]]+)\]\]/g)) {
    const name = link[1].trim();
    const folder = /^(people|places)\/(.+)$/.exec(name);
    if (!folder) names.topics.push(name);
    else names[folder[1] as "people" | "places"].push(folder[2].trim());
  }
  return names;
}

/** How a source counts its places: pages in a PDF, chapters in an EPUB, time in a transcript. */
export type Unit = "page" | "chapter" | "time";
export const unitOf = (file: string | null | undefined): Unit =>
  file && /\.epub$/i.test(file)
    ? "chapter"
    : file && isTranscriptPath(file)
      ? "time"
      : "page";
/** A place as the files and quotes write it, in English: “p. 4”, “ch. 3”, “t. 03:44”. */
export const placeMark = (unit: Unit, n: number) =>
  unit === "time" ? `t. ${formatTime(n)}` : `${unit === "chapter" ? "ch." : "p."} ${n}`;
/** Where a highlight is, as the interface shows it: “514a · p. 223”, “514a” on a web page. */
export const placeText = (h: Pick<Highlight, "page" | "ref">, unit: Unit) =>
  [h.ref, hasPlace(h.page, unit) ? placeMark(unit, h.page) : ""]
    .filter(Boolean)
    .join(" · ");
/** A place's key in a link: `page`, `chapter`, or `t` in a transcript. */
const placeKey = (unit: Unit) => (unit === "time" ? "t" : unit);

/** One line of text: what a highlight keeps of a selection. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** The highlights a file holds, and the lines it holds besides them. */
export function readHighlights(source: string | undefined): {
  highlights: Highlight[];
  other: string[];
} {
  if (!source) return { highlights: [], other: [] };
  return readHighlightLines(readPage(source).markdown);
}

/** A response's line, read; null for any other line. */
function readResponseLine(line: string): Highlight | null {
  const found = RESPONSE_LINE.exec(line);
  if (!found) return null;
  const { topics, people, places } = namesOfLinks(found[10]);
  const short = found[8]?.trim();
  return {
    id: found[11],
    category: "response",
    page: found[1] ? Number(found[1]) : found[2] ? parseTime(found[2]) : null,
    text: found[9],
    ...(topics.length ? { topics } : {}),
    ...(people.length ? { people } : {}),
    ...(places.length ? { places } : {}),
    ...(found[3] ? { ref: found[3].trim() } : {}),
    ...(found[4] ? { date: found[4] } : {}),
    ...(found[5] ? { event: found[5].trim() } : {}),
    response: {
      does: DOES.find((entry) => entry.file === found[6].toLowerCase())!.id,
      to: found[7]?.trim() ?? "",
      ...(short ? { short } : {}),
    },
  };
}

/** The highlight lines of a list in Markdown, and its other lines. */
export function readHighlightLines(markdown: string): {
  highlights: Highlight[];
  other: string[];
} {
  const highlights: Highlight[] = [];
  const other: string[] = [];
  for (const line of markdown.split("\n")) {
    const response = readResponseLine(line);
    if (response) {
      highlights.push(response);
      continue;
    }
    const found = LINE.exec(line);
    const category = found?.[1].toLowerCase() as Category | undefined;
    if (found && category && CATEGORIES.some((entry) => entry.id === category)) {
      const { topics, people, places } = namesOfLinks(found[8]);
      highlights.push({
        id: found[9],
        category,
        page: found[2] ? Number(found[2]) : found[3] ? parseTime(found[3]) : null,
        text: found[7],
        ...(topics.length ? { topics } : {}),
        ...(people.length ? { people } : {}),
        ...(places.length ? { places } : {}),
        ...(found[4] ? { ref: found[4].trim() } : {}),
        ...(found[5] ? { date: found[5] } : {}),
        ...(found[6] ? { event: found[6].trim() } : {}),
      });
    } else if (line.trim()) {
      other.push(line);
    }
  }
  return { highlights, other };
}

/** Whether a place is one: a page from 1, or any time in a transcript, from 0. */
export const hasPlace = (n: number | null | undefined, unit: Unit): n is number =>
  typeof n === "number" && (unit === "time" ? n >= 0 : n > 0);

/** An event's title as a line can hold it: one line, without `·` or `“`. */
export const eventTitle = (text: string) => oneLine(text.replace(/[·“”]/g, " "));

/** What a response says in short, as a line can hold it. */
export const shortText = eventTitle;

/** A passage as a line can hold it: one line, without `·` or `“`. */
const refText = (text: string) => oneLine(text.replace(/[·“”]/g, " "));

/** What a response does, to which work and in short, as its line has it. */
function responseText({ does, to, short }: Response): string {
  const link = oneLine(to.replace(/[[\]|]/g, " "));
  const words = short ? shortText(short) : "";
  return `${DOES.find((entry) => entry.id === does)!.file}${link ? ` [[${link}]]` : ""}${
    words ? ` · ${words}` : ""
  }`;
}

/** A highlight as a line of its file. */
export function highlightLine(h: Highlight, unit: Unit = "page"): string {
  const links = [
    ...(h.topics ?? []),
    ...(h.people ?? []).map((name) => `${PEOPLE}/${name}`),
    ...(h.places ?? []).map((name) => `${PLACES}/${name}`),
  ].map((name) => `[[${name}]]`);
  const { response } = h;
  // A response without what it does would be read as nothing: it's written as a quote.
  const category = h.category === "response" && !response ? "quote" : h.category;
  const answers = category === "response" ? responseText(response!) : "";
  const date = h.date?.trim();
  const event = date && h.event ? eventTitle(h.event) : "";
  return `- **${fileLabel(category)}**${hasPlace(h.page, unit) ? ` · ${placeMark(unit, h.page)}` : ""}${
    h.ref && refText(h.ref) ? ` · ref. ${refText(h.ref)}` : ""
  }${date ? ` · ${date}` : ""}${event ? ` · ${event}` : ""}${
    answers ? ` · ${answers}` : ""
  } · “${oneLine(h.text)}”${links.length ? ` · ${links.join(" ")}` : ""} ^${h.id}`;
}

/** The highlights file for an item, keeping the lines Binder doesn't read. */
export function writeHighlights(
  itemPath: string,
  highlights: Highlight[],
  previous?: string,
  unit: Unit = "page",
): string {
  const before = previous ? readPage(previous) : null;
  const properties = parseProperties(before?.properties ?? "").filter(
    (p) => p.kind === "raw" || p.key !== "highlights-of",
  );
  const other = readHighlights(previous).other;
  const lines = highlights.map((h) => highlightLine(h, unit));
  const body = [...lines, ...other];
  return writePage({
    title: "",
    properties: formatProperties([
      { kind: "text", key: "highlights-of", value: baseName(itemPath) },
      ...properties,
    ]),
    markdown: body.length ? `${body.join("\n")}\n` : "",
  });
}

/** A new id, not yet in `taken`. */
export function newHighlightId(taken: Iterable<string> = []): string {
  const used = new Set(taken);
  for (;;) {
    const id = Math.random().toString(36).slice(2, 8).padEnd(6, "0");
    if (!used.has(id)) return id;
  }
}

/** Where a link to a place in a source leads: the file, its page and its highlight. */
export interface Place {
  file: string;
  page: number | null;
  highlight: string | null;
  /** The words of a passage, from a link the assistant wrote. */
  text?: string | null;
}

/** `text=` in a link: spaces as %20, as other apps read them, and nothing that ends the link. */
const encodeText = (text: string) =>
  encodeURIComponent(text)
    .replace(/'/g, "%27")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");

/** A path in a Markdown link: parentheses escaped, so a name like "Notes (draft)" keeps the link whole. */
const linkPath = (href: string) => href.replace(/\(/g, "%28").replace(/\)/g, "%29");

/** A link from a page in `fromDir` to a place in a source file. */
export function placeHref(fromDir: string, place: Place): string {
  const unit = unitOf(place.file);
  const params = [
    hasPlace(place.page, unit)
      ? `${placeKey(unit)}=${unit === "time" ? formatTime(place.page) : place.page}`
      : "",
    place.highlight ? `highlight=${place.highlight}` : "",
    place.text ? `text=${encodeText(place.text)}` : "",
  ].filter(Boolean);
  return (
    linkPath(relativeHref(fromDir, place.file)) +
    (params.length ? `#${params.join("&")}` : "")
  );
}

/** A path in the binder from a relative link in a page at `fromDir`; null when it leads out. */
export function resolveHref(fromDir: string, href: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:|^\/|^#/i.test(href)) return null;
  const parts = fromDir ? fromDir.split("/") : [];
  for (const raw of href.split("/")) {
    let part: string;
    try {
      part = decodeURIComponent(raw);
    } catch {
      return null;
    }
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.length ? parts.join("/") : null;
}

/** The place a link in a page at `fromDir` leads to, when it leads into a file of the binder. */
export function placeOfHref(fromDir: string, href: string): Place | null {
  const hash = href.indexOf("#");
  const file = resolveHref(fromDir, hash < 0 ? href : href.slice(0, hash));
  if (!file || (/\.md$/i.test(file) && !isTranscriptPath(file))) return null;
  const params = new URLSearchParams(hash < 0 ? "" : href.slice(hash + 1));
  const unit = unitOf(file);
  const page =
    unit === "time"
      ? parseTime(params.get("t") ?? "")
      : Number(params.get(unit) ?? params.get("page"));
  return {
    file,
    page: page !== null && Number.isInteger(page) && hasPlace(page, unit) ? page : null,
    highlight: params.get("highlight"),
    text: params.get("text"),
  };
}

/**
 * The pages with their links to `from` pointed at `to`, a file that
 * moved: only the pages that change.
 */
export function retargetFileLinks(
  pages: Record<string, string>,
  from: string,
  to: string,
): Array<[path: string, source: string]> {
  const writes: Array<[string, string]> = [];
  for (const [path, source] of Object.entries(pages)) {
    const name = baseName(from);
    if (
      !source.includes(encodeURIComponent(name)) &&
      !source.includes(linkPath(encodeURIComponent(name))) &&
      !source.includes(name)
    )
      continue;
    const dir = parentOf(path);
    const next = source.replace(/\]\(([^()\s]+)\)/g, (whole, href: string) => {
      const hash = href.indexOf("#");
      const target = resolveHref(dir, hash < 0 ? href : href.slice(0, hash));
      if (target !== from) return whole;
      return `](${linkPath(relativeHref(dir, to))}${hash < 0 ? "" : href.slice(hash)})`;
    });
    if (next !== source) writes.push([path, next]);
  }
  return writes;
}

/**
 * Text as highlights are looked for in a file's text: lower case, the
 * same quotes and dashes, without spaces, line breaks or soft hyphens.
 * A highlight is in a page when its key is in the page's key.
 */
export function matchKey(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[“”„]/g, '"')
    .replace(/[‘’‚]/g, "'")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/[\s\u00ad]+/g, "");
}

/**
 * The highlights that aren't in a file's text, by id: each is looked for
 * on its page (or chapter), or anywhere in a file without pages. `pages`
 * holds the text of each page, from page 1. A page without text, as in a
 * scan Binder hasn't read, has none missing.
 */
export function missingHighlights(
  highlights: Highlight[],
  pages: string[],
): Set<string> {
  const keys = pages.map(matchKey);
  const whole = keys.join("");
  const missing = new Set<string>();
  for (const h of highlights) {
    const needle = matchKey(h.text);
    if (!needle) continue;
    const page =
      typeof h.page === "number" && h.page > 0 ? keys[h.page - 1] : undefined;
    const text = page ?? whole;
    // A page without text, such as a scan, can't tell.
    if (text && !text.includes(needle)) missing.add(h.id);
  }
  return missing;
}

/**
 * The highlights placed again in a new file, as when a file is replaced:
 * a highlight not on its page moves to the first page that has its
 * text, and one the file doesn't have at all stays as it was. Gives the
 * highlights, whether any moved, and the ids of the ones not found.
 */
export function placeHighlights(
  highlights: Highlight[],
  pages: string[],
): { highlights: Highlight[]; moved: boolean; missing: string[] } {
  const keys = pages.map(matchKey);
  const paged = pages.length > 1;
  const missing: string[] = [];
  let moved = false;
  const placed = highlights.map((h) => {
    const needle = matchKey(h.text);
    if (!needle) return h;
    const own = typeof h.page === "number" && h.page > 0 ? keys[h.page - 1] : undefined;
    if (own?.includes(needle)) return h;
    const at = keys.findIndex((key) => key.includes(needle));
    if (at < 0) {
      missing.push(h.id);
      return h;
    }
    const page = paged || typeof h.page === "number" ? at + 1 : h.page;
    if (page === h.page) return h;
    moved = true;
    return { ...h, page };
  });
  return { highlights: placed, moved, missing };
}

/** The passage a citation check asks Binder to show, and the app that asked. */
export interface AddressPlace {
  /** The page of a PDF or the chapter of an EPUB. */
  page: number | null;
  text: string;
  /** The app's name, as people read it. */
  from: string;
}

const CHECKING_APPS: Record<string, string> = {
  cursive: "Cursive",
  polemic: "Polemic",
};

/**
 * The passage named in a binder's address by a citation check in another app:
 * `?item=<path>&page=<n>&text=<its words>&from=<app>`, with `chapter` in
 * place of `page` in an EPUB. Null when the address names no passage.
 */
export function placeInAddress(search: string): AddressPlace | null {
  const params = new URLSearchParams(search);
  const text = params.get("text")?.trim();
  if (!params.get("item") || !text) return null;
  const page = Number(params.get("page") ?? params.get("chapter"));
  return {
    page: Number.isInteger(page) && page > 0 ? page : null,
    text,
    from: CHECKING_APPS[params.get("from") ?? ""] ?? "Scholarkit",
  };
}
