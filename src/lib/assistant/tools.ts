import { isTranscriptPath } from "../transcript";
import {
  stringArg,
  toolkit,
  type CardState,
  type Tool,
  type ToolArgs,
  type Toolkit,
} from "@scholarkit/assistant";
import type {
  FoundPaper,
  FoundWork,
  PaperSearch,
} from "@scholarkit/editor/references/lookup";
import { t, tn } from "@scholarkit/i18n";
import {
  authorsShort,
  isOwnWriting,
  KINDS,
  kindLabel,
  statusLabel,
  type Item,
  type Kind,
  type ResearchQuestion,
} from "../binder";
import {
  CATEGORIES,
  DOES,
  hasPlace,
  newHighlightId,
  placeMark,
  type Category,
  type Highlight,
} from "../highlights";
import { itemOfReference } from "../items";
import { topicName } from "../topics";
import { isPaged, isReadable } from "../text";
import { draftMap, passageSource, type DraftClaim } from "../arguments";
import { writeArgdown } from "@scholarkit/argdown";
import { findQuote, PassageIndex, passagesOf, type Passage } from "./passages";
import {
  dateBounds,
  dateKey,
  endYear,
  parseDate,
  readTypedDate,
  startYear,
} from "../dates";
import {
  senseCounts,
  sourceLabel as conceptSourceLabel,
  whenText,
  type Sense,
  type Use,
} from "../concepts";
import type { Debate, Work } from "../debate";
import { sampleUses } from "./concepts";
import type { EntityKind } from "../people";
import { fold } from "./events";

/**
 * The assistant's tools in Binder: it lists and reads the items, searches
 * and reads the sources' text, checks every quote it gives, and proposes
 * properties, notes, highlights, topics, papers, free PDFs and background reading
 * as cards that change nothing until you accept them. Lookups go through
 * our server, never straight to the source. Items the assistant is kept
 * away from don't exist for it.
 */

/** A property a card proposes, as it is now and as it would be. */
export interface PropertyChange {
  field:
    | "kind"
    | "title"
    | "authors"
    | "year"
    | "publishedIn"
    | "publisher"
    | "doi"
    | "tags";
  before: string;
  after: string;
}

/** Topics a card proposes for an item as a whole, or for one of its highlights. */
export interface TopicProposal {
  path: string;
  title: string;
  /** The highlight, when the topics are for one; null for the whole item. */
  highlight: { id: string; text: string } | null;
  /** The topics to add: the binder's, or new ones. */
  topics: string[];
}

/** An event a card proposes: a new highlight, or a date for one the source has (`existing`). */
export type EventProposal = Omit<Highlight, "id"> & { existing?: string };

/** Highlights with a card's events: new ones added, the ones named given their date. */
export function withEvents(list: Highlight[], events: EventProposal[]): Highlight[] {
  const taken = list.map((h) => h.id);
  const dated = new Map(events.filter((e) => e.existing).map((e) => [e.existing!, e]));
  const next = list.map((h) => {
    const event = dated.get(h.id);
    if (!event) return h;
    const { existing: _existing, ...rest } = event;
    void _existing;
    return { ...h, ...rest, id: h.id, category: h.category, text: h.text };
  });
  for (const event of events) {
    if (event.existing && list.some((h) => h.id === event.existing)) continue;
    const { existing: _existing, ...rest } = event;
    void _existing;
    const id = newHighlightId(taken);
    taken.push(id);
    next.push({ ...rest, id });
  }
  return next;
}

/** A person or place of the binder, as the assistant reads them. */
export interface NameInfo {
  name: string;
  about: string;
  aka: string[];
  /** When a person lived, as EDTF; empty when not given. */
  lived: string;
  /** Where a place is, as “lat, lon”; empty when not known. */
  location: string;
  /** Your notes on them. */
  notes: string;
}

/** What a card shows, and what accepting it does. */
export type BinderCard = { state?: CardState; note?: string | null } & (
  | {
      type: "quote";
      n: number;
      path: string;
      /** Such as "Santamouris · 2014 · p. 12". */
      source: string;
      page: number | null;
      quote: string;
    }
  | {
      type: "properties";
      id: number;
      path: string;
      title: string;
      changes: PropertyChange[];
    }
  | { type: "note"; id: number; title: string; markdown: string }
  | {
      type: "highlights";
      id: number;
      path: string;
      title: string;
      highlights: Array<Omit<Highlight, "id">>;
    }
  | {
      type: "papers";
      id: number;
      papers: FoundPaper[];
      /** The ones added to the binder, by their place in the list. */
      added?: number[];
      /** Why adding one failed. */
      notes?: Record<number, string>;
    }
  | { type: "pdf"; id: number; path: string; title: string; doi: string }
  | { type: "reading"; id: number; paths: string[]; titles: string[] }
  | { type: "topics"; id: number; entries: TopicProposal[] }
  | {
      type: "events";
      id: number;
      path: string;
      title: string;
      events: EventProposal[];
    }
  | {
      type: "argument";
      id: number;
      path: string;
      title: string;
      /** The map, in Argdown, as it goes into the item's notes. */
      argdown: string;
      /** How many stated claims link to their words in the source, of how many. */
      linked: number;
      stated: number;
    }
);

/** What the tools reach in the binder. */
export interface BinderHost {
  /** Every item, the notes and thoughts too. */
  items(): Item[];
  /** Whether the assistant may look at an item: the binder and the item let it. */
  allowed(item: Item): boolean;
  /** The binder's research question and what goes with it; may be empty. */
  about(): ResearchQuestion;
  highlights(path: string): Highlight[];
  /** The binder's topics, in their order: what each covers and your notes on it. */
  topics(): Array<{ name: string; about: string; notes: string }>;
  /** The text of an item's source, by page (an EPUB's by chapter); null without one. */
  pagesOf(item: Item): Promise<string[] | null>;
  /** Papers by their title or authors, through our server. Absent without an account. */
  searchPapers?: (q: string) => Promise<PaperSearch>;
  /** A work by its DOI, arXiv or PubMed ID, through our server. Absent without an account. */
  lookUp?: (kind: "doi" | "arxiv" | "pubmed", id: string) => Promise<FoundWork | null>;
  /** Links to free PDFs of a work, through our server. Absent without an account. */
  freePdfs?: (doi: string) => Promise<string[]>;
  /** Whether the background reader can read an item now. */
  canRead(item: Item): boolean;
  /** The people or places of the binder, those named without a file of their own too. */
  names?(kind: EntityKind): NameInfo[];
  /** The concepts the binder follows through its sources. */
  concepts?(): ConceptInfo[];
  /** Who responds to whom in the sources the assistant may read. Absent where there is no debate view. */
  debate?(): Debate;
}

/** A concept as the assistant reads it: a term followed through the sources. */
export interface ConceptInfo {
  name: string;
  /** One line on what the term means. */
  about: string;
  /** The spellings, endings and translations Binder looks for. */
  forms: string[];
  /** The user's notes on it. */
  notes: string;
  senses: Sense[];
  /** Its uses in the sources the assistant may read, the earliest source first. */
  uses(): Use[];
}

/** How many of a concept's uses one answer lists. */
const MOST_USES = 60;

/** Numbers shared by one conversation: citations and cards. */
export interface Numbering {
  quotes: Array<{ path: string; quote: string; n: number }>;
  cards: number;
}

export const newNumbering = (): Numbering => ({ quotes: [], cards: 0 });

/** Room for one tool's answer, in characters. */
const ROOM = 12_000;
/** At most this many passages a search gives. */
const FOUND = 12;

const KIND_IDS = KINDS.map((kind) => kind.id).filter(
  (id) => id !== "note" && id !== "thought",
);

const objectOf = (properties: Record<string, object>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
});

const str = (description: string) => ({ type: "string", description });
const int = (description: string) => ({ type: "integer", description });

/** An item as the lists show it to the model. */
function line(item: Item): string {
  const parts = [
    `${item.path}`,
    kindLabel(item.kind),
    `"${item.title}"`,
    [authorsShort(item.authors), item.year].filter(Boolean).join(" "),
    item.status ? statusLabel(item.status) : "",
    item.tags.length ? `tags: ${item.tags.join(", ")}` : "",
    item.topics.length ? `topics: ${item.topics.join(", ")}` : "",
    item.file && (isReadable(item.file) || isTranscriptPath(item.file))
      ? "has text"
      : "no text",
  ];
  return parts.filter(Boolean).join(" | ");
}

/** The source as a quote card names it: "Santamouris · 2014 · p. 12". */
export function sourceLabel(item: Item, page: number | null, unit: "page" | "chapter") {
  const place =
    page === null
      ? ""
      : unit === "chapter"
        ? t("ch. {n}", { n: page })
        : t("p. {n}", { n: page });
  return [authorsShort(item.authors) || item.title, item.year, place]
    .filter(Boolean)
    .join(" · ");
}

const numberArg = (args: ToolArgs, name: string): number | null => {
  const value = args[name];
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && value !== null && value !== "" ? Math.round(n) : null;
};

const listArg = (args: ToolArgs, name: string): string[] | null => {
  const value = args[name];
  if (Array.isArray(value))
    return value
      .map(String)
      .map((v) => v.trim())
      .filter(Boolean);
  if (typeof value === "string")
    return value
      .split(/[;,]/)
      .map((v) => v.trim())
      .filter(Boolean);
  return null;
};

export function binderKit(host: BinderHost, numbers: Numbering): Toolkit<BinderCard> {
  // Passages of each source, worked out once per text.
  const passages = new WeakMap<string[], Passage[]>();
  const passagesOfItem = async (item: Item): Promise<Passage[] | null> => {
    const pages = await host.pagesOf(item);
    if (!pages || !item.file) return null;
    let found = passages.get(pages);
    if (!found) {
      found = passagesOf(pages, isPaged(item.file));
      passages.set(pages, found);
    }
    return found;
  };
  const unitOf = (item: Item) =>
    item.file && /\.epub$/i.test(item.file) ? "chapter" : "page";
  /**
   * Where a highlight is, after a comma: "page 4", "chapter 3", "t. 03:44" in an interview's
   * transcript, and before it the passage in the work's own numbers, such as 514a.
   */
  const highlightPlace = (
    item: Item,
    { page, ref }: { page: number | null; ref?: string },
  ) =>
    [
      ref,
      page === null
        ? ""
        : item.file && isTranscriptPath(item.file)
          ? placeMark("time", page)
          : `${unitOf(item)} ${page}`,
    ]
      .filter(Boolean)
      .map((place) => `, ${place}`)
      .join("");

  /** The item at a path the model gave, when the assistant may look at it. */
  const itemAt = (args: ToolArgs): Item => {
    const path = stringArg(args, "path")?.trim() ?? "";
    const item = host.items().find((entry) => entry.path === path);
    if (!item || !host.allowed(item))
      throw new Error(
        `No item at "${path}" that the assistant may read. Use list_items for the paths.`,
      );
    return item;
  };

  const card = () => ++numbers.cards;

  const titleOf = (args: ToolArgs) => {
    const path = stringArg(args, "path");
    return host.items().find((entry) => entry.path === path)?.title ?? path ?? "";
  };

  const tools: Tool<BinderCard>[] = [
    {
      name: "list_items",
      description:
        "Lists the binder's items: path, kind, title, authors and year, status, tags and whether its source has text to read. Narrow it with a view, a tag or words in the title, authors or notes.",
      parameters: objectOf({
        view: {
          type: "string",
          enum: ["all", "inbox", "reading", "notes"],
          description:
            "inbox: just added; reading: the reading list; notes: your own notes and thoughts; all: everything (default).",
        },
        tag: str("Only items with this tag."),
        words: str("Only items with all these words in the title, authors or notes."),
      }),
      kind: "read",
      run: async (args) => {
        const view = stringArg(args, "view") ?? "all";
        const tag = stringArg(args, "tag")?.trim().toLowerCase();
        const words = (stringArg(args, "words") ?? "")
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        const shown = host
          .items()
          .filter(host.allowed)
          .filter((item) =>
            view === "inbox"
              ? item.status === "inbox"
              : view === "reading"
                ? item.status !== null && item.status !== "inbox"
                : view === "notes"
                  ? isOwnWriting(item.kind)
                  : true,
          )
          .filter((item) => !tag || item.tags.some((t) => t.toLowerCase() === tag))
          .filter((item) => {
            const text =
              `${item.title} ${item.authors.join(" ")} ${item.markdown}`.toLowerCase();
            return words.every((word) => text.includes(word));
          });
        if (!shown.length) return "No items match.";
        const lines = shown.map(line);
        let out = "";
        for (const [i, text] of lines.entries()) {
          if (out.length + text.length > ROOM) {
            out += `…and ${lines.length - i} more. Narrow the list.`;
            break;
          }
          out += `${text}\n`;
        }
        return out.trim();
      },
      describe: (_args, result) =>
        result.startsWith("No items")
          ? t("Listed the items: none match")
          : t("Listed the items"),
    },
    {
      name: "read_item",
      description:
        "Reads one item: its properties, your notes on it and your highlights in its source.",
      parameters: objectOf({ path: str("The item's path, from list_items.") }, [
        "path",
      ]),
      kind: "read",
      run: async (args) => {
        const item = itemAt(args);
        const properties = [
          `Title: ${item.title}`,
          `Kind: ${kindLabel(item.kind)}`,
          item.authors.length ? `Authors: ${item.authors.join("; ")}` : "",
          item.year ? `Year: ${item.year}` : "",
          item.publishedIn ? `Published in: ${item.publishedIn}` : "",
          item.publisher ? `Publisher: ${item.publisher}` : "",
          item.doi ? `DOI: ${item.doi}` : "",
          item.arxiv ? `arXiv: ${item.arxiv}` : "",
          item.pmid ? `PubMed: ${item.pmid}` : "",
          item.isbn ? `ISBN: ${item.isbn}` : "",
          item.url ? `URL: ${item.url}` : "",
          item.status ? `Status: ${statusLabel(item.status)}` : "",
          item.tags.length ? `Tags: ${item.tags.join(", ")}` : "",
          item.topics.length ? `Topics: ${item.topics.join(", ")}` : "",
          `Source text: ${item.file && (isReadable(item.file) || isTranscriptPath(item.file)) ? "yes" : "none"}`,
        ].filter(Boolean);
        const highlights = host
          .highlights(item.path)
          .map(
            (h) =>
              `- [${h.id}] (${h.category}${highlightPlace(item, h)}) ${h.text}${h.topics?.length ? ` {topics: ${h.topics.join(", ")}}` : ""}`,
          );
        const notes = item.markdown.trim();
        let out = `${properties.join("\n")}\n\nNotes:\n${notes || "(none)"}`;
        if (highlights.length) out += `\n\nHighlights:\n${highlights.join("\n")}`;
        return out.length > ROOM ? `${out.slice(0, ROOM)}\n[cut]` : out;
      },
      describe: (args) => t("Read “{title}”", { title: titleOf(args) }),
    },
    {
      name: "search_sources",
      description:
        "Finds the passages about a question in the text of the sources (PDFs, EPUBs and kept web pages), the best first. Search all sources, or only some.",
      parameters: objectOf(
        {
          query: str("Words to look for: the question's key terms."),
          paths: {
            type: "array",
            items: { type: "string" },
            description: "Only these items' sources. Leave it out to search them all.",
          },
        },
        ["query"],
      ),
      kind: "read",
      run: async (args) => {
        const query = stringArg(args, "query") ?? "";
        const only = listArg(args, "paths");
        const sources = host
          .items()
          .filter(host.allowed)
          .filter(
            (item) =>
              item.file && (isReadable(item.file) || isTranscriptPath(item.file)),
          )
          .filter((item) => !only || only.includes(item.path));
        const all: Array<{ item: Item; passage: Passage }> = [];
        for (const item of sources) {
          for (const passage of (await passagesOfItem(item)) ?? [])
            all.push({ item, passage });
        }
        if (!all.length) return "No source has text to search.";
        // One index over every passage: numbers stay each source's own.
        const index = new PassageIndex(
          all.map((entry, i) => ({ ...entry.passage, n: i })),
        );
        const found = index.search(query, FOUND);
        if (!found.length)
          return `No passage matches "${query}" in ${sources.length} sources.`;
        const out = found.map(({ n }) => {
          const { item, passage } = all[n];
          const place =
            passage.page === null ? "" : `, ${unitOf(item)} ${passage.page}`;
          return `[${item.path}] "${item.title}" (${sourceLabel(item, null, "page")})${place}, passage ${passage.n}:\n${passage.text}`;
        });
        return `Searched ${sources.length} sources.\n\n${out.join("\n\n")}`;
      },
      describe: (_args, result) => {
        const searched = /^Searched (\d+) sources/.exec(result);
        return searched
          ? tn(
              Number(searched[1]),
              "Searched {count} source",
              "Searched {count} sources",
            )
          : t("Searched the sources");
      },
    },
    {
      name: "read_source",
      description:
        "Reads the text of an item's source, by page (an EPUB by chapter), as numbered passages. Read a few pages at a time.",
      parameters: objectOf(
        {
          path: str("The item's path."),
          from: int("The first page or chapter, from 1."),
          to: int("The last page or chapter."),
        },
        ["path"],
      ),
      kind: "read",
      run: async (args) => {
        const item = itemAt(args);
        const all = await passagesOfItem(item);
        if (!all) return `"${item.title}" has no source text.`;
        const from = numberArg(args, "from") ?? 1;
        const to = numberArg(args, "to") ?? Number.MAX_SAFE_INTEGER;
        const shown = all.filter(
          (p) => p.page === null || (p.page >= from && p.page <= to),
        );
        let out = "";
        for (const passage of shown) {
          const head =
            passage.page === null
              ? `Passage ${passage.n}`
              : `${unitOf(item)} ${passage.page}, passage ${passage.n}`;
          const text = `${head}:\n${passage.text}\n\n`;
          if (out.length + text.length > ROOM) {
            const last = passage.page ?? 0;
            out += `[cut: read on from ${unitOf(item)} ${last}]`;
            break;
          }
          out += text;
        }
        const pages = all.reduce((n, p) => Math.max(n, p.page ?? 0), 0);
        return `"${item.title}"${pages ? `, ${pages} ${unitOf(item)}s` : ""}.\n\n${out.trim() || "Nothing on those pages."}`;
      },
      describe: (args) => {
        const from = numberArg(args, "from");
        return from === null
          ? t("Read the source of “{title}”", { title: titleOf(args) })
          : t("Read “{title}” from page {page}", { title: titleOf(args), page: from });
      },
    },
    {
      name: "quote",
      description:
        "Checks a quote against an item's source, word for word, before you use it. Gives the number to cite it by, as [n] after the statement it backs. Quote 5 to 25 words exactly as the source has them.",
      parameters: objectOf(
        {
          path: str("The item's path."),
          quote: str("The words, copied exactly from a passage."),
          passage: int("The passage's number, from search_sources or read_source."),
        },
        ["path", "quote"],
      ),
      kind: "read",
      run: async (args) => {
        const item = itemAt(args);
        const quote = (stringArg(args, "quote") ?? "").trim();
        const all = await passagesOfItem(item);
        if (!all) return `"${item.title}" has no source text to quote.`;
        const found = findQuote(all, quote, numberArg(args, "passage") ?? undefined);
        if (!found)
          return `Not found word for word in "${item.title}". Don't use this quote: read the passage again and copy its words exactly.`;
        // A quote cited before keeps its number, and shows again under this answer.
        const known = numbers.quotes.find(
          (q) => q.path === item.path && q.quote === quote,
        );
        const n = known?.n ?? numbers.quotes.length + 1;
        if (!known) numbers.quotes.push({ path: item.path, quote, n });
        return {
          result: `Checked. Cite it as [${n}].`,
          attachment: {
            type: "quote",
            n,
            path: item.path,
            source: sourceLabel(item, found.page, unitOf(item)),
            page: found.page,
            quote,
          },
        };
      },
      describe: (_args, result) =>
        result.startsWith("Checked")
          ? t("Checked a quote")
          : t("A quote wasn't in the source"),
    },
    {
      name: "propose_properties",
      description:
        "Proposes new properties for an item, as a card the user accepts or dismisses. Give only the properties that change.",
      parameters: objectOf(
        {
          path: str("The item's path."),
          kind: { type: "string", enum: KIND_IDS },
          title: str("The title."),
          authors: {
            type: "array",
            items: { type: "string" },
            description: 'As "Family, Given".',
          },
          year: str("The year."),
          published_in: str("The journal, the book or the website."),
          publisher: str("The publisher."),
          doi: str("The DOI."),
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Tags to add. Prefer tags the binder uses.",
          },
        },
        ["path"],
      ),
      kind: "propose",
      run: async (args) => {
        const item = itemAt(args);
        const changes: PropertyChange[] = [];
        const set = (
          field: PropertyChange["field"],
          before: string,
          after: string | null,
        ) => {
          if (after !== null && after.trim() && after.trim() !== before)
            changes.push({ field, before, after: after.trim() });
        };
        const kind = stringArg(args, "kind");
        if (kind && (KIND_IDS as string[]).includes(kind))
          set("kind", item.kind, kind as Kind);
        set("title", item.title, stringArg(args, "title"));
        const authors = listArg(args, "authors");
        if (authors?.length)
          set("authors", item.authors.join("; "), authors.join("; "));
        set("year", item.year, stringArg(args, "year"));
        set("publishedIn", item.publishedIn, stringArg(args, "published_in"));
        set("publisher", item.publisher, stringArg(args, "publisher"));
        set("doi", item.doi, stringArg(args, "doi"));
        const tags = (listArg(args, "tags") ?? []).filter(
          (tag) => !item.tags.includes(tag),
        );
        if (tags.length)
          changes.push({ field: "tags", before: "", after: tags.join(", ") });
        if (!changes.length) return "Nothing to change: the item has these properties.";
        const id = card();
        return {
          result: `Proposed as card ${id}. The user accepts or dismisses it.`,
          attachment: {
            type: "properties",
            id,
            path: item.path,
            title: item.title,
            changes,
          },
        };
      },
      describe: (args) =>
        t("Proposed properties for “{title}”", { title: titleOf(args) }),
    },
    {
      name: "propose_note",
      description:
        "Proposes a new note in the binder, as a card the user saves or dismisses: a summary, a comparison of sources, an outline. Keep the [n] citations in it.",
      parameters: objectOf(
        {
          title: str("The note's title."),
          markdown: str("The note, in Markdown."),
        },
        ["title", "markdown"],
      ),
      kind: "propose",
      run: async (args) => {
        const title = (stringArg(args, "title") ?? "").trim() || t("Untitled");
        const markdown = (stringArg(args, "markdown") ?? "").trim();
        if (!markdown) return "The note is empty.";
        const id = card();
        return {
          result: `Proposed as card ${id}. The user saves or dismisses it.`,
          attachment: { type: "note", id, title, markdown: `${markdown}\n` },
        };
      },
      describe: (args) =>
        t("Proposed a note: {title}", { title: stringArg(args, "title") ?? "" }),
    },
    {
      name: "propose_highlights",
      description:
        "Proposes highlights in an item's source, as a card the user keeps or dismisses. Each is a quote copied word for word, which is checked against the source.",
      parameters: objectOf(
        {
          path: str("The item's path."),
          highlights: {
            type: "array",
            items: {
              type: "object",
              properties: {
                quote: str("The words, copied exactly, 5 to 40 words."),
                passage: int("The passage's number."),
                category: {
                  type: "string",
                  enum: CATEGORIES.map((c) => c.id),
                },
              },
              required: ["quote", "category"],
            },
          },
        },
        ["path", "highlights"],
      ),
      kind: "propose",
      run: async (args) => {
        const item = itemAt(args);
        const all = await passagesOfItem(item);
        if (!all) return `"${item.title}" has no source text to highlight.`;
        const asked = Array.isArray(args.highlights)
          ? (args.highlights as Array<Record<string, unknown>>)
          : [];
        const taken = new Set(host.highlights(item.path).map((h) => h.text));
        const kept: Array<Omit<Highlight, "id">> = [];
        let missed = 0;
        for (const entry of asked) {
          const quote = typeof entry.quote === "string" ? entry.quote.trim() : "";
          const found = findQuote(all, quote, numberArg(entry, "passage") ?? undefined);
          if (!found) {
            missed++;
            continue;
          }
          const category = CATEGORIES.some((c) => c.id === entry.category)
            ? (entry.category as Category)
            : "quote";
          if (taken.has(quote)) continue;
          taken.add(quote);
          kept.push({ category, page: found.page, text: quote });
        }
        if (!kept.length)
          return missed
            ? "None of the quotes is in the source word for word. Copy them exactly."
            : "The source has these highlights already.";
        const id = card();
        return {
          result:
            `Proposed ${kept.length} highlights as card ${id}.` +
            (missed
              ? ` ${missed} were left out: not in the source word for word.`
              : ""),
          attachment: {
            type: "highlights",
            id,
            path: item.path,
            title: item.title,
            highlights: kept,
          },
        };
      },
      describe: (args) =>
        t("Proposed highlights in “{title}”", { title: titleOf(args) }),
    },
    {
      name: "propose_argument_map",
      description:
        "Proposes an argument map of a passage in an item's source, as a card the user keeps in the item's notes or discards: the conclusion, the reasons for it, objections to them and replies. Use it when the user asks to map an argument. Give each stated claim the words it comes from, copied exactly: they are checked, and a claim whose words aren't in the source gets no link. Add premises the argument needs but the text doesn't state, marked unstated. Never change a map the user made; to comment on one, answer in words.",
      parameters: objectOf(
        {
          path: str("The item's path."),
          title: str(
            "The map's title: the question the argument answers, in a few words.",
          ),
          claims: {
            type: "array",
            description: "The claims. Exactly one, the conclusion, has no parent.",
            items: {
              type: "object",
              properties: {
                id: str('A short id, such as "c", "r1", "o1".'),
                parent: str(
                  "The id of the claim it speaks to. Leave out for the conclusion.",
                ),
                relation: {
                  type: "string",
                  enum: ["reason", "objection"],
                  description:
                    "reason: it supports its parent. objection: it speaks against it; an objection to an objection is a reply.",
                },
                text: str("The claim in one plain sentence, in the user's language."),
                quote: str("The words it comes from, copied exactly, 5 to 40 words."),
                passage: int(
                  "The passage's number, from search_sources or read_source.",
                ),
                unstated: {
                  type: "boolean",
                  description: "A premise the text leaves out. It has no quote.",
                },
              },
              required: ["id", "text"],
            },
          },
        },
        ["path", "claims"],
      ),
      kind: "propose",
      run: async (args) => {
        const item = itemAt(args);
        const all = await passagesOfItem(item);
        const asked = Array.isArray(args.claims)
          ? (args.claims as Array<Record<string, unknown>>)
          : [];
        const claims: DraftClaim[] = [];
        let stated = 0;
        let linked = 0;
        for (const entry of asked) {
          const text = typeof entry.text === "string" ? entry.text.trim() : "";
          const id = typeof entry.id === "string" ? entry.id.trim() : "";
          if (!text || !id || claims.some((claim) => claim.id === id)) continue;
          const unstated = entry.unstated === true;
          const quote = typeof entry.quote === "string" ? entry.quote.trim() : "";
          let source: string | null = null;
          if (!unstated) {
            stated++;
            const found =
              all && quote
                ? findQuote(all, quote, numberArg(entry, "passage") ?? undefined)
                : null;
            if (found) {
              source = passageSource(item, { text: quote, page: found.page });
              linked++;
            }
          }
          claims.push({
            id,
            parent:
              typeof entry.parent === "string" && entry.parent.trim()
                ? entry.parent.trim()
                : null,
            relation: entry.relation === "objection" ? "objection" : "reason",
            text,
            unstated,
            source,
          });
        }
        const map = draftMap(stringArg(args, "title") ?? "", claims);
        if (!map) return "The map has no claims.";
        const id = card();
        const missed = stated - linked;
        return {
          result:
            `Proposed as card ${id}. ${linked} of ${stated} stated claims link to the source.` +
            (missed
              ? ` ${missed} have no link: their words aren't in the source word for word.`
              : ""),
          attachment: {
            type: "argument",
            id,
            path: item.path,
            title: map.title,
            argdown: writeArgdown(map),
            linked,
            stated,
          },
        };
      },
      describe: (args) =>
        t("Proposed an argument map of “{title}”", { title: titleOf(args) }),
    },
    {
      name: "list_events",
      description:
        "Lists the events on the binder's timeline, earliest first: highlights with a date, and items with a date of their own such as letters. Each has its date in EDTF, what happened, its source and page, the people, places and topics, and the passage. Narrow it to a range of dates, a person, a place or a topic. The passages are the sources' own words: check one with the quote tool before you cite it.",
      parameters: objectOf({
        from: str("The earliest date, in EDTF or as a year: 1572."),
        to: str("The latest date, in EDTF or as a year: 1574."),
        person: str("Only events that name this person."),
        place: str("Only events that name this place."),
        topic: str("Only events on this topic."),
      }),
      kind: "read",
      run: async (args) => {
        const bound = (name: string) => {
          const text = stringArg(args, name)?.trim() ?? "";
          const edtf = text ? readTypedDate(text) : null;
          return edtf ? parseDate(edtf) : null;
        };
        const from = bound("from");
        const to = bound("to");
        const start = from ? dateBounds(from).start : null;
        const end = to ? dateBounds(to).end : null;
        const wanted = (name: string) => fold(stringArg(args, name) ?? "");
        const person = wanted("person");
        const place = wanted("place");
        const topic = wanted("topic");
        const names = (list: string[] | undefined, want: string) =>
          !want || (list ?? []).some((name) => fold(name) === want);
        const found: Array<{ key: number; line: string }> = [];
        for (const item of host.items().filter(host.allowed)) {
          const entries: Array<{
            edtf: string;
            title: string;
            quote: string;
            page: number | null;
            ref?: string;
            id: string | null;
            people: string[];
            places: string[];
            topics: string[];
          }> = [];
          if (item.dated)
            entries.push({
              edtf: item.dated,
              title: item.title,
              quote: "",
              page: null,
              id: null,
              people: item.people,
              places: item.places,
              topics: item.topics,
            });
          for (const h of host.highlights(item.path))
            if (h.date)
              entries.push({
                edtf: h.date,
                title: h.event ?? "",
                quote: h.text,
                page: h.page,
                ref: h.ref,
                id: h.id,
                people: h.people ?? [],
                places: h.places ?? [],
                topics: h.topics ?? [],
              });
          for (const entry of entries) {
            const date = parseDate(entry.edtf);
            if (!date) continue;
            const bounds = dateBounds(date);
            if (start && bounds.end < start) continue;
            if (end && bounds.start > end) continue;
            if (!names(entry.people, person) || !names(entry.places, place)) continue;
            if (!names(entry.topics, topic)) continue;
            const line = [
              entry.edtf,
              entry.title || "(no title)",
              `${item.path}${entry.id ? `#${entry.id}` : ""} "${item.title}"${highlightPlace(item, entry)}`,
              entry.people.length ? `people: ${entry.people.join(", ")}` : "",
              entry.places.length ? `places: ${entry.places.join(", ")}` : "",
              entry.topics.length ? `topics: ${entry.topics.join(", ")}` : "",
              entry.quote ? `"${entry.quote}"` : "",
            ]
              .filter(Boolean)
              .join(" | ");
            found.push({ key: dateKey(date), line });
          }
        }
        if (!found.length)
          return "No events match. The timeline holds highlights with a date: propose_events puts passages on it.";
        found.sort((a, b) => a.key - b.key);
        let out = "";
        for (const [i, { line: text }] of found.entries()) {
          if (out.length + text.length > ROOM) {
            out += `…and ${found.length - i} more. Narrow the range.`;
            break;
          }
          out += `${text}\n`;
        }
        return out.trim();
      },
      describe: (_args, result) =>
        result.startsWith("No events")
          ? t("Read the timeline: no events match")
          : t("Read the timeline"),
    },
    ...(host.debate
      ? [
          {
            name: "list_responses",
            description:
              "Lists who responds to whom in the user's sources, earliest first: each source with the works it answers, what each marked response does (objects to, agrees with, builds on, discusses) with its passage, and how often a source only names the other author. Narrow it to one author, or to what two authors say to each other. The passages are the sources' own words: check one with the quote tool before you cite it.",
            parameters: objectOf({
              author: str("Only what this author says or gets as an answer."),
              other: str("With author: only what passes between these two."),
            }),
            kind: "read" as const,
            run: async (args: Record<string, unknown>) => {
              const wanted = [stringArg(args, "author"), stringArg(args, "other")]
                .map((name) => fold(name ?? ""))
                .filter(Boolean);
              const has = (work: Work, name: string) =>
                [work.who, ...work.authors].some((entry) =>
                  ` ${fold(entry)} `.includes(` ${name} `),
                );
              const links = host.debate!().links.filter(({ from, to }) => {
                const [one, two] = wanted;
                if (!one) return true;
                if (!two) return has(from, one) || has(to, one);
                return (
                  (has(from, one) && has(to, two)) || (has(from, two) && has(to, one))
                );
              });
              if (!links.length)
                return "No responses match. A source shows here when it names the author of an earlier source in the binder.";
              const label = (work: Work) =>
                `${work.path} "${work.item.title}" (${[work.who, work.year].filter(Boolean).join(" ")})`;
              let out = "";
              for (const [i, link] of links.entries()) {
                const lines = [
                  `${label(link.from)} -> ${label(link.to)}`,
                  ...link.answers
                    .filter((answer) => !answer.proposed)
                    .map(
                      ({ does, highlight }) =>
                        `  - [${highlight.id}] ${DOES.find((d) => d.id === does)!.file}${highlight.response?.short ? `: ${highlight.response.short}` : ""}${highlightPlace(link.from.item, highlight)} "${highlight.text}"`,
                    ),
                  ...(link.named.length
                    ? [
                        `  - names the author in ${link.named.length} ${link.answers.length ? "more " : ""}sentences that aren't marked yet, such as${highlightPlace(link.from.item, { page: link.named[0].page })} "${link.named[0].sentence}"`,
                      ]
                    : []),
                ].join("\n");
                if (out.length + lines.length > ROOM) {
                  out += `…and ${links.length - i} more. Narrow it to an author.`;
                  break;
                }
                out += `${lines}\n`;
              }
              return out.trim();
            },
            describe: () => t("Read who responds to whom"),
          },
        ]
      : []),
    {
      name: "read_person_or_place",
      description:
        "Reads a person or a place of the binder: who or what they are, their other names, when a person lived or where a place is, the user's notes on them, and the highlights that name them by source. Start here for a question about a person or a place.",
      parameters: objectOf(
        {
          kind: { type: "string", enum: ["person", "place"] },
          name: str("Their name, or another name of theirs."),
        },
        ["kind", "name"],
      ),
      kind: "read",
      run: async (args) => {
        const kind: EntityKind =
          stringArg(args, "kind") === "place" ? "place" : "person";
        const asked = stringArg(args, "name") ?? "";
        const all = host.names?.(kind) ?? [];
        const them = all.find((entry) =>
          [entry.name, ...entry.aka].some((name) => fold(name) === fold(asked)),
        );
        if (!them)
          return `No ${kind} "${asked}" in the binder. ${
            all.length
              ? `The ${kind === "person" ? "people" : "places"}: ${all
                  .map((entry) => entry.name)
                  .slice(0, 80)
                  .join(", ")}.`
              : `It has no ${kind === "person" ? "people" : "places"} yet.`
          }`;
        const key = kind === "person" ? "people" : "places";
        const parts = [`${kind === "person" ? "Person" : "Place"}: ${them.name}`];
        if (them.about) parts.push(`About: ${them.about}`);
        if (them.aka.length) parts.push(`Also known as: ${them.aka.join(", ")}`);
        if (them.lived) parts.push(`Lived: ${them.lived}`);
        if (them.location) parts.push(`Location: ${them.location}`);
        parts.push(`The user's notes on them:\n${them.notes.trim() || "(none)"}`);
        const sources: string[] = [];
        for (const item of host.items().filter(host.allowed)) {
          const marks = host
            .highlights(item.path)
            .filter((h) => h[key]?.includes(them.name));
          const whole = item[key].includes(them.name);
          if (!marks.length && !whole) continue;
          const head = `${item.path} | "${item.title}"${whole ? " | names them as a whole" : ""}`;
          const lines = marks.map(
            (h) =>
              `  - [${h.id}] (${h.date ? `${h.date}${h.event ? `, ${h.event}` : ""}` : h.category}${highlightPlace(item, h)}) ${h.text}`,
          );
          sources.push([head, ...lines].join("\n"));
        }
        parts.push(
          sources.length
            ? `Sources:\n${sources.join("\n")}`
            : "Sources: none name them yet.",
        );
        const out = parts.join("\n\n");
        return out.length > ROOM ? `${out.slice(0, ROOM)}\n[cut]` : out;
      },
      describe: (args) =>
        t("Read about {name}", { name: stringArg(args, "name") ?? "" }),
    },
    {
      name: "read_concept",
      description:
        "Reads a concept of the binder: a term the user follows through the sources over time. Gives what it means, the forms Binder looks for, the senses the user tells apart with how many uses each has, the user's notes, how many uses each source has, and the uses themselves: sentences of the sources that hold the term, the earliest source first, each with when its source was written, the source, the place and its sense. Narrow the uses to a range of years, a sense or a source; a long list is a sample spread over the sources. The sentences are the sources' own words: check one with the quote tool before you cite it. Start here for a question about how a term is used or how its meaning changes.",
      parameters: objectOf(
        {
          name: str("The concept's name."),
          from: str(
            "Only uses in sources written in or after this year: 1500, or 340 BC.",
          ),
          to: str("Only uses in sources written in or before this year."),
          sense: str('Only uses in this sense; "none" for the uses without one.'),
          source: str(
            "Only uses in this source: its path, or words of its title or author.",
          ),
        },
        ["name"],
      ),
      kind: "read",
      run: async (args) => {
        const asked = stringArg(args, "name") ?? "";
        const all = host.concepts?.() ?? [];
        const concept = all.find((entry) => fold(entry.name) === fold(asked));
        if (!concept)
          return `No concept "${asked}" in the binder. ${
            all.length
              ? `The concepts: ${all
                  .map((entry) => entry.name)
                  .slice(0, 80)
                  .join(", ")}.`
              : "It follows no concepts yet: the user adds one with Track a term on the Concepts page."
          }`;
        const year = (name: string, end: boolean) => {
          const text = stringArg(args, name)?.trim() ?? "";
          if (/^-?\d{1,4}$/.test(text)) return Number(text);
          const edtf = text ? readTypedDate(text) : null;
          const date = edtf ? parseDate(edtf) : null;
          return date ? (end ? endYear(date) : startYear(date)) : null;
        };
        const from = year("from", false);
        const to = year("to", true);
        const sense = fold(stringArg(args, "sense") ?? "");
        const source = fold(stringArg(args, "source") ?? "");
        const every = concept.uses();
        const ofSource = (use: Use) => {
          const { who, title } = conceptSourceLabel(use.source.item);
          const label = fold(`${who} ${title} ${use.source.item.authors.join(" ")}`);
          return (
            fold(use.source.item.path) === source ||
            source.split(/\s+/).every((word) => label.includes(word))
          );
        };
        const uses = every.filter((use) => {
          const written = use.source.date;
          if (from !== null && (!written || endYear(written) < from)) return false;
          if (to !== null && (!written || startYear(written) > to)) return false;
          if (
            sense === "none"
              ? use.sense !== null
              : sense && fold(use.sense ?? "") !== sense
          )
            return false;
          return !source || ofSource(use);
        });
        const count = (n: number) => `${n} ${n === 1 ? "use" : "uses"}`;
        const counts = senseCounts(every);
        const parts = [`Concept: ${concept.name}`];
        if (concept.about) parts.push(`About: ${concept.about}`);
        parts.push(`Forms: ${concept.forms.join(", ") || "(none)"}`);
        parts.push(
          concept.senses.length
            ? `Senses the user tells apart:\n${concept.senses
                .map(
                  (entry) =>
                    `- ${entry.name}${entry.about ? `: ${entry.about}` : ""} (${count(counts.get(entry.name) ?? 0)})`,
                )
                .join("\n")}\n- no sense yet (${count(counts.get(null) ?? 0)})`
            : "Senses: the user tells none apart yet.",
        );
        parts.push(`The user's notes on it:\n${concept.notes.trim() || "(none)"}`);
        const when = (use: Use) =>
          use.source.date
            ? `${whenText(use.source.date)}${use.source.dated ? "" : " (published; when it was written isn't set)"}`
            : "no date";
        const name = (use: Use) => {
          const { who, title } = conceptSourceLabel(use.source.item);
          return [who, `"${title}"`].filter(Boolean).join(", ");
        };
        const bySource = new Map<string, { use: Use; count: number }>();
        for (const use of uses) {
          const entry = bySource.get(use.source.file);
          if (entry) entry.count++;
          else bySource.set(use.source.file, { use, count: 1 });
        }
        if (!uses.length) {
          parts.push(
            every.length
              ? `Uses: none of its ${every.length} uses match. Widen the years, the sense or the source.`
              : "Uses: none of the forms is in the sources you may read.",
          );
          return parts.join("\n\n");
        }
        parts.push(
          `Sources with these uses, the earliest first:\n${[...bySource.values()]
            .map(
              ({ use, count: n }) =>
                `- ${when(use)} | ${use.source.item.path} | ${name(use)} | ${count(n)}`,
            )
            .join("\n")}`,
        );
        const shown = sampleUses(uses, MOST_USES);
        const lines: string[] = [];
        let room = ROOM - parts.join("\n\n").length;
        for (const use of shown) {
          const place = hasPlace(use.page, use.source.unit)
            ? placeMark(use.source.unit, use.page)
            : "";
          const text = [
            when(use),
            `${use.source.item.path} ${name(use)}${place ? `, ${place}` : ""}`,
            use.otherWords ? "in other words" : `form: ${use.form ?? ""}`,
            `sense: ${use.sense ?? "none"}`,
            `"${use.sentence}"`,
          ].join(" | ");
          if (text.length > room) break;
          room -= text.length + 1;
          lines.push(`- ${text}`);
        }
        parts.push(
          `${
            lines.length < uses.length
              ? `Uses: ${lines.length} of ${uses.length}, spread over the sources. Narrow the years, the sense or the source to read the others.`
              : `Uses: ${uses.length}.`
          }\n${lines.join("\n")}`,
        );
        return parts.join("\n\n");
      },
      describe: (args, result) =>
        result.startsWith("No concept")
          ? t("Looked for the concept “{name}”: the binder has none by that name", {
              name: stringArg(args, "name") ?? "",
            })
          : t("Read the concept “{name}”", { name: stringArg(args, "name") ?? "" }),
    },
    {
      name: "propose_events",
      description:
        "Proposes events for the timeline from an item's source, as a card the user keeps or dismisses. Each is a passage copied word for word, which is checked against the source, with the date the passage gives in EDTF (1574-10-03, 1574-10, 1574, 1572/1574, 1566~), what happened in a few words, and the people and places it names. A passage the user highlighted already gets the date.",
      parameters: objectOf(
        {
          path: str("The item's path."),
          events: {
            type: "array",
            items: {
              type: "object",
              properties: {
                quote: str("The passage, copied exactly, 5 to 40 words."),
                passage: int("The passage's number."),
                date: str("When it happened, in EDTF, as the passage gives it."),
                event: str("What happened, in 2 to 6 words."),
                people: { type: "array", items: { type: "string" } },
                places: { type: "array", items: { type: "string" } },
              },
              required: ["quote", "date"],
            },
          },
        },
        ["path", "events"],
      ),
      kind: "propose",
      run: async (args) => {
        const item = itemAt(args);
        const all = await passagesOfItem(item);
        if (!all) return `"${item.title}" has no source text to take events from.`;
        const asked = Array.isArray(args.events)
          ? (args.events as Array<Record<string, unknown>>)
          : [];
        const marks = host.highlights(item.path);
        const known = (kind: EntityKind) => host.names?.(kind) ?? [];
        /** A name as the binder has it, when it has them under this name or another. */
        const asNamed = (kind: EntityKind, name: string) => {
          const there = known(kind).find((entry) =>
            [entry.name, ...entry.aka].some((n) => fold(n) === fold(name)),
          );
          return there?.name ?? topicName(name);
        };
        const kept: EventProposal[] = [];
        const taken = new Set<string>();
        let missed = 0;
        let undated = 0;
        for (const entry of asked) {
          const quote = typeof entry.quote === "string" ? entry.quote.trim() : "";
          const found = findQuote(all, quote, numberArg(entry, "passage") ?? undefined);
          if (!found) {
            missed++;
            continue;
          }
          const date = readTypedDate(typeof entry.date === "string" ? entry.date : "");
          if (!date) {
            undated++;
            continue;
          }
          if (taken.has(quote)) continue;
          taken.add(quote);
          const names = (kind: EntityKind, value: unknown) =>
            [
              ...new Set(
                (Array.isArray(value) ? value : [])
                  .map((n) => asNamed(kind, String(n)))
                  .filter(Boolean),
              ),
            ].slice(0, 6);
          const people = names("person", entry.people);
          const places = names("place", entry.places);
          const event =
            typeof entry.event === "string"
              ? entry.event
                  .replace(/[·“”]/g, " ")
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 80)
              : "";
          const existing = marks.find((h) => h.text === quote);
          kept.push({
            category: existing?.category ?? "event",
            page: found.page,
            text: quote,
            date,
            ...(event ? { event } : {}),
            ...(people.length ? { people } : {}),
            ...(places.length ? { places } : {}),
            ...(existing ? { existing: existing.id, topics: existing.topics } : {}),
          });
        }
        if (!kept.length)
          return missed
            ? "None of the passages is in the source word for word. Copy them exactly."
            : "None of the dates reads as a date. Give them in EDTF: 1574-10-03, 1574-10 or 1574.";
        const id = card();
        return {
          result:
            `Proposed ${kept.length} events as card ${id}.` +
            (missed
              ? ` ${missed} were left out: not in the source word for word.`
              : "") +
            (undated
              ? ` ${undated} were left out: their date doesn't read as one.`
              : ""),
          attachment: {
            type: "events",
            id,
            path: item.path,
            title: item.title,
            events: kept,
          },
        };
      },
      describe: (args) => t("Proposed events from “{title}”", { title: titleOf(args) }),
    },
    {
      name: "list_topics",
      description:
        "Lists the binder's topics, the themes of the research question: each with what it covers and how many sources and highlights are on it.",
      parameters: objectOf({}),
      kind: "read",
      run: async () => {
        const topics = host.topics();
        if (!topics.length) return "The binder has no topics yet.";
        const items = host.items().filter(host.allowed);
        return topics
          .map(({ name, about }) => {
            const on = items.filter(
              (item) =>
                item.topics.includes(name) ||
                host.highlights(item.path).some((h) => h.topics?.includes(name)),
            ).length;
            const marks = items.reduce(
              (sum, item) =>
                sum +
                host.highlights(item.path).filter((h) => h.topics?.includes(name))
                  .length,
              0,
            );
            return `${name}${about ? ` (${about})` : ""}: ${on} items, ${marks} highlights`;
          })
          .join("\n");
      },
      describe: () => t("Listed the topics"),
    },
    {
      name: "read_topic",
      description:
        "Reads a topic: what it covers, the user's notes on it, and every highlight on it by source, with the sources and notes on it as a whole. Start here for a question about a topic. The highlights are the sources' own words: check one with the quote tool before you cite it.",
      parameters: objectOf({ name: str("The topic's name, from list_topics.") }, [
        "name",
      ]),
      kind: "read",
      run: async (args) => {
        const wanted = (stringArg(args, "name") ?? "").trim().toLowerCase();
        const topic = host
          .topics()
          .find((entry) => entry.name.toLowerCase() === wanted);
        if (!topic)
          return `No topic "${stringArg(args, "name") ?? ""}". Use list_topics.`;
        const { name } = topic;
        const parts: string[] = [`Topic: ${name}`];
        if (topic.about) parts.push(`Covers: ${topic.about}`);
        parts.push(`The user's notes on it:\n${topic.notes.trim() || "(none)"}`);
        const sources: string[] = [];
        const notes: string[] = [];
        for (const item of host.items().filter(host.allowed)) {
          const marks = host
            .highlights(item.path)
            .filter((h) => h.topics?.includes(name));
          const whole = item.topics.includes(name);
          if (isOwnWriting(item.kind)) {
            if (whole) notes.push(`- ${item.path} | "${item.title}"`);
            continue;
          }
          if (!marks.length && !whole) continue;
          const head = `${item.path} | "${item.title}" | ${[authorsShort(item.authors), item.year].filter(Boolean).join(" ")}${whole ? " | on the topic as a whole" : ""}`;
          const lines = marks.map(
            (h) => `  - [${h.id}] (${h.category}${highlightPlace(item, h)}) ${h.text}`,
          );
          sources.push(
            [head, ...(lines.length ? lines : ["  (no highlights on it yet)"])].join(
              "\n",
            ),
          );
        }
        parts.push(
          sources.length ? `Sources:\n${sources.join("\n")}` : "Sources: none yet.",
        );
        if (notes.length)
          parts.push(`The user's notes and thoughts on it:\n${notes.join("\n")}`);
        const out = parts.join("\n\n");
        return out.length > ROOM ? `${out.slice(0, ROOM)}\n[cut]` : out;
      },
      describe: (args) =>
        t("Read the topic “{name}”", { name: stringArg(args, "name") ?? "" }),
    },
    {
      name: "propose_topics",
      description:
        "Proposes topics for highlights and items, as a card the user accepts or dismisses. Use the binder's topics where they fit; a new name makes a new topic. Give a highlight by its id from read_item or read_topic, or leave it out for the item as a whole.",
      parameters: objectOf(
        {
          entries: {
            type: "array",
            items: {
              type: "object",
              properties: {
                path: str("The item's path."),
                highlight: str("The highlight's id; leave it out for the whole item."),
                topics: { type: "array", items: { type: "string" } },
              },
              required: ["path", "topics"],
            },
          },
        },
        ["entries"],
      ),
      kind: "propose",
      run: async (args) => {
        const asked = Array.isArray(args.entries)
          ? (args.entries as Array<Record<string, unknown>>)
          : [];
        const entries: TopicProposal[] = [];
        let skipped = 0;
        for (const entry of asked.slice(0, 40)) {
          const path = typeof entry.path === "string" ? entry.path.trim() : "";
          const item = host.items().find((other) => other.path === path);
          if (!item || !host.allowed(item)) {
            skipped++;
            continue;
          }
          const id = typeof entry.highlight === "string" ? entry.highlight.trim() : "";
          const mark = id ? host.highlights(path).find((h) => h.id === id) : undefined;
          if (id && !mark) {
            skipped++;
            continue;
          }
          const has = mark ? (mark.topics ?? []) : item.topics;
          const names = (listArg(entry, "topics") ?? [])
            .map(topicName)
            .filter((name) => name && !has.includes(name));
          const topics = [...new Set(names)];
          if (!topics.length) continue;
          entries.push({
            path,
            title: item.title,
            highlight: mark ? { id: mark.id, text: mark.text } : null,
            topics,
          });
        }
        if (!entries.length)
          return skipped
            ? "None of these could be proposed: check the paths with list_items and the highlight ids with read_item."
            : "These are on those topics already.";
        const id = card();
        return {
          result:
            `Proposed topics for ${entries.length} highlights and items as card ${id}.` +
            (skipped ? ` ${skipped} were left out: unknown path or highlight.` : ""),
          attachment: { type: "topics", id, entries },
        };
      },
      describe: () => t("Proposed topics"),
    },
    {
      name: "read_in_background",
      description:
        "Proposes to read sources in the background, as a card the user starts: for each it proposes properties, a summary for the research question, what to read closely and highlights, next to the item. For many sources at once, such as the inbox.",
      parameters: objectOf(
        {
          paths: {
            type: "array",
            items: { type: "string" },
            description: "The items to read.",
          },
        },
        ["paths"],
      ),
      kind: "propose",
      run: async (args) => {
        const paths = listArg(args, "paths") ?? [];
        const items = host
          .items()
          .filter((item) => paths.includes(item.path) && host.canRead(item));
        if (!items.length)
          return "None of these can be read in the background: they have no source text, or the assistant is kept away.";
        const id = card();
        return {
          result: `Proposed reading ${items.length} sources as card ${id}. The user starts it.`,
          attachment: {
            type: "reading",
            id,
            paths: items.map((item) => item.path),
            titles: items.map((item) => item.title),
          },
        };
      },
      describe: () => t("Proposed reading in the background"),
    },
  ];

  if (host.searchPapers) {
    const search = host.searchPapers;
    tools.push({
      name: "find_papers",
      description:
        "Finds papers by their title, authors or topic words, through Scholarkit's server (OpenAlex). Shows them as cards the user can add to the binder.",
      parameters: objectOf({ query: str("Title words, authors or a topic.") }, [
        "query",
      ]),
      kind: "propose",
      run: async (args) => {
        const query = stringArg(args, "query") ?? "";
        const found = await search(query);
        const papers = found.works.slice(0, 5);
        if (!papers.length) return `No papers found for "${query}".`;
        const list = papers.map((paper, i) => {
          const there = host
            .items()
            .some(
              (item) =>
                (paper.doi && item.doi.toLowerCase() === paper.doi.toLowerCase()) ||
                item.title.toLowerCase() === paper.title.toLowerCase(),
            );
          return `${i + 1}. "${paper.title}" (${authorsShort(paper.author)} ${paper.year})${paper.container ? `, ${paper.container}` : ""}${paper.doi ? `, DOI ${paper.doi}` : ""}${there ? " (in the binder already)" : ""}`;
        });
        const id = card();
        return {
          result: `Shown as card ${id}, where the user can add them:\n${list.join("\n")}`,
          attachment: { type: "papers", id, papers },
        };
      },
      describe: (args) =>
        t("Searched papers for “{query}”", { query: stringArg(args, "query") ?? "" }),
    });
  }

  if (host.lookUp) {
    const lookUp = host.lookUp;
    tools.push({
      name: "look_up_work",
      description:
        "Looks an item up by its DOI, arXiv or PubMed ID through Scholarkit's server, to fill missing or wrong properties. Then propose them with propose_properties.",
      parameters: objectOf({ path: str("The item's path.") }, ["path"]),
      kind: "read",
      run: async (args) => {
        const item = itemAt(args);
        const id: ["doi" | "arxiv" | "pubmed", string] | null = item.doi
          ? ["doi", item.doi]
          : item.arxiv
            ? ["arxiv", item.arxiv]
            : item.pmid
              ? ["pubmed", item.pmid]
              : null;
        if (!id) return `"${item.title}" has no DOI, arXiv or PubMed ID to look up.`;
        const work = await lookUp(id[0], id[1]);
        if (!work) return `No work found for ${id[0]} ${id[1]}.`;
        const found = itemOfReference(work);
        return [
          `Found for ${id[0]} ${id[1]}:`,
          `Title: ${found.title}`,
          `Kind: ${found.kind}`,
          found.authors?.length ? `Authors: ${found.authors.join("; ")}` : "",
          found.year ? `Year: ${found.year}` : "",
          found.publishedIn ? `Published in: ${found.publishedIn}` : "",
          found.publisher ? `Publisher: ${found.publisher}` : "",
          found.doi ? `DOI: ${found.doi}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      },
      describe: (args) => t("Looked up “{title}”", { title: titleOf(args) }),
    });
  }

  if (host.freePdfs) {
    const freePdfs = host.freePdfs;
    tools.push({
      name: "find_free_pdf",
      description:
        "Looks for a free PDF of an item by its DOI, through Scholarkit's server (Unpaywall). Shows a card the user can save it to the item with.",
      parameters: objectOf({ path: str("The item's path.") }, ["path"]),
      kind: "propose",
      run: async (args) => {
        const item = itemAt(args);
        if (item.file) return `"${item.title}" has a file already.`;
        if (!item.doi) return `"${item.title}" has no DOI to look for a free PDF by.`;
        const links = await freePdfs(item.doi);
        if (!links.length) return `No free PDF is known for "${item.title}".`;
        const id = card();
        return {
          result: `Found a free PDF. Shown as card ${id}; the user saves it to the item.`,
          attachment: {
            type: "pdf",
            id,
            path: item.path,
            title: item.title,
            doi: item.doi,
          },
        };
      },
      describe: (args) =>
        t("Looked for a free PDF of “{title}”", { title: titleOf(args) }),
    });
  }

  return toolkit(tools);
}

/** The step running now, as the person reads it. */
export function describeStart(tool: string): string {
  switch (tool) {
    case "list_items":
      return t("Listing the items…");
    case "read_item":
      return t("Reading an item…");
    case "search_sources":
      return t("Searching your sources…");
    case "read_source":
      return t("Reading a source…");
    case "list_topics":
    case "read_topic":
      return t("Reading the topics…");
    case "list_events":
      return t("Reading the timeline…");
    case "list_responses":
      return t("Reading who responds to whom…");
    case "read_person_or_place":
      return t("Reading about them…");
    case "read_concept":
      return t("Reading the concept…");
    case "quote":
      return t("Checking a quote…");
    case "find_papers":
      return t("Searching papers…");
    case "look_up_work":
      return t("Looking it up…");
    case "find_free_pdf":
      return t("Looking for a free PDF…");
    default:
      return t("Working…");
  }
}

/** The research question as the model reads it, with what goes with it. */
function aboutBinder(about: ResearchQuestion): string {
  const parts = [
    about.question.trim() && `The research question is: "${about.question.trim()}"`,
    about.description.trim() &&
      `The user describes the project as: "${about.description.trim()}"`,
    about.subQuestions.length &&
      `The sub-questions are:\n${about.subQuestions.map((sub, n) => `${n + 1}. ${sub}`).join("\n")}`,
    about.keywords.length && `The project's keywords: ${about.keywords.join(", ")}.`,
  ].filter(Boolean);
  return parts.length ? `\n\n${parts.join("\n")}` : "";
}

/** What the assistant is and how it works in Binder. */
export function systemPrompt(about: ResearchQuestion, papers: boolean): string {
  return `You are the assistant in Binder, where a researcher keeps the sources of a research project: articles, books, web pages, with their notes and highlights.${aboutBinder(about)}

How you work:
- Answer from the user's sources. Find passages with search_sources or read_source, then check each quote with the quote tool before you use it, and cite it as [n] right after the statement it backs, with the number the tool gave. Never make up a number, and never cite a quote the tool didn't check.
- When the sources don't say something, say so. Don't fill in from what you know elsewhere, unless the user asks; then say that it isn't from their sources.
- Topics are the themes of the research question. For a question about a topic, read it with read_topic first and answer from its highlights; search the sources for more when they don't cover it.
- The timeline holds the binder's events: highlights with a date, with the people and places they name. For a question about when something happened, or about a period, use list_events; for a person or a place, read_person_or_place. To put passages on the timeline, propose_events, with only dates the passages themselves give.
- Concepts are terms the user follows through the sources over time, with the senses they tell apart. For a question about how a term is used, when a sense appears, or how its meaning changes, use read_concept: answer from the uses it lists, in the order the sources were written, and say which period or source a claim rests on. A source's date is when it was written; where that isn't set you get the year this edition was published, so don't date a use by it.
- You change nothing yourself. Properties, notes, highlights, topics, papers, free PDFs, background reading and argument maps are cards the user accepts. Propose them when they help, and say in one sentence what the card does.
- To map an argument, read the passage, then propose_argument_map. When the user asks you to check a map, answer with remarks only: a premise that doesn't support its conclusion, a missing premise, an objection the text answers. Don't propose a new map unless they ask.${papers ? "\n- To find new papers use find_papers; to fill an item's properties, look_up_work then propose_properties." : ""}
- Item paths come from list_items. Some items are kept away from you; they don't show.
- Write plainly, in short sentences, in the user's language. Keep answers short: a few sentences or a short list.`;
}

/** What the next question carries: the open item, a selection in its source, the open topic. */
export interface AskContext {
  item: Item | null;
  selection: { text: string; page: number | null } | null;
  topic?: string | null;
  /** The timeline, or a person or place, from the Ask button on its page. */
  subject?: Subject | null;
}

/** What a page's Ask button asks about: the timeline, the debate, a person, a place or a concept. */
export type Subject =
  | { kind: "timeline" }
  | { kind: "debate" }
  | { kind: EntityKind; name: string }
  | { kind: "concept"; name: string };

/** The user's question as the model reads it, with what it is about. */
export function userMessage(question: string, context: AskContext): string {
  const about: string[] = [];
  if (context.topic)
    about.push(
      `The question is about the topic "${context.topic}": read it with read_topic first.`,
    );
  if (context.subject?.kind === "timeline")
    about.push(
      "The question is about the binder's timeline: read it with list_events first.",
    );
  else if (context.subject?.kind === "debate")
    about.push(
      "The question is about who responds to whom in the user's sources: read it with list_responses first. A response the user marked says what a passage does; a name alone only says who is talked about, so read the passage before you say that someone objects or agrees.",
    );
  else if (context.subject?.kind === "concept")
    about.push(
      `The question is about the concept "${context.subject.name}", a term the user follows through the sources: read it with read_concept first.`,
    );
  else if (context.subject)
    about.push(
      `The question is about the ${context.subject.kind} "${context.subject.name}": read them with read_person_or_place first.`,
    );
  if (context.item)
    about.push(
      `The user has "${context.item.title}" open (path: ${context.item.path}).`,
    );
  if (context.selection)
    about.push(
      `They selected this in its source${context.selection.page !== null ? ` on page ${context.selection.page}` : ""}: "${context.selection.text}"`,
    );
  return about.length ? `${about.join(" ")}\n\n${question}` : question;
}
