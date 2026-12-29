import { KINDS, type Item, type Kind, type ResearchQuestion } from "../binder";
import {
  CATEGORIES,
  newHighlightId,
  placeMark,
  type Category,
  type Highlight,
  type Unit,
} from "../highlights";
import { normalize } from "../text";
import {
  checkEvents,
  dismissKey,
  rawEvents,
  type KnownNames,
  type NameNote,
  type RawEvent,
} from "./events";
import {
  newIn,
  withNameNotes,
  withPart,
  withProposedEvents,
  withProposedHighlights,
  type AssistantNote,
  type Proposal,
} from "./file";
import {
  findQuote,
  PassageIndex,
  passagesOf,
  quoteWords,
  type Passage,
} from "./passages";
import {
  checkResponses,
  rawResponses,
  responseKey,
  type AnsweredWork,
  type RawResponse,
  type ResponsesFound,
} from "./responses";
import type { ChatMessage, Complete } from "./transport";
import { t } from "@scholarkit/i18n";

/**
 * The assistant reads a source: it proposes the item's properties, sums
 * the source up for the research question, says what to read closely,
 * outlines a long source and proposes highlights. Every statement names
 * a passage and quotes it; Binder checks the quote against the source
 * and leaves out what it can't find.
 */

export interface ReadingInput {
  item: Item;
  /** The binder's research question and what goes with it; may be empty. */
  about: ResearchQuestion;
  /** The source's text, by page; an EPUB's by chapter. */
  pages: string[];
  /** Whether its places are numbered: a PDF's pages or an EPUB's chapters, not a web page. */
  pdf: boolean;
  /** How it counts them; pages when not given. */
  unit?: Unit;
  /** Tags the binder uses, for the proposal to prefer. */
  tags: string[];
  /** Highlights the source has already, not to propose again. */
  highlights: Highlight[];
  /** The binder's people and places, to match the names on events against. */
  known?: KnownNames;
  /** Keys of the proposals you dismissed, not to propose again. */
  dismissed?: string[];
  /** A link from the item to a place in its source. */
  linkTo: (place: { page: number | null; text: string }) => string;
  complete: Complete;
  model: string;
  /** Where the model runs, as the file names it. */
  provider: string;
  /** How much text one request may carry, in characters. */
  budget: number;
  written: string;
  signal: AbortSignal;
  /** Says what the assistant is doing, for the window. */
  progress?: (step: string) => void;
}

/** A source with at least this many pages gets an outline. */
const LONG_PAGES = 10;
/** Room in a request for what isn't the source. */
const OVERHEAD = 4000;

const SYSTEM = `You help a researcher with the sources of a research project. You read one source, given as numbered passages, and write about it.

Rules:
- Say only what the source says. Every statement rests on one passage: give the passage's number and a quote copied word for word from that passage, 5 to 25 words long.
- When the source doesn't say something, leave it out. Don't add what you know from elsewhere.
- Write plainly, in short sentences, in the language of the research question, or in English when there is none.
- Answer with one JSON object and nothing else.`;

interface Statement {
  text: string;
  passage: number;
  quote: string;
}

interface RawHighlight {
  category: Category;
  passage: number;
  quote: string;
}

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(str(value).replace(/^\D+/, ""));
  return Number.isInteger(n) ? n : 0;
};
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The JSON object in a model's answer, also with a fence or words around it. */
export function jsonOf(answer: string): Record<string, unknown> | null {
  const text = answer.replace(/<think>[\s\S]*?<\/think>/g, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value: unknown = JSON.parse(text.slice(start, end + 1));
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const statementsOf = (value: unknown, field: string): Statement[] =>
  arr(value)
    .map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      return {
        text: str(e[field] ?? e.text ?? e.sentence ?? e.line),
        passage: num(e.passage),
        quote: str(e.quote),
      };
    })
    .filter((s) => s.text && s.quote);

const highlightsOf = (value: unknown): RawHighlight[] =>
  arr(value)
    .map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      const category = str(e.category).toLowerCase() as Category;
      return { category, passage: num(e.passage), quote: str(e.quote) };
    })
    .filter((h) => h.quote && CATEGORIES.some((c) => c.id === h.category));

/** What a source is about as the model may propose it; kinds you write yourself aren't proposed. */
const PROPOSABLE: Kind[] = KINDS.map((k) => k.id).filter(
  (k) => k !== "note" && k !== "thought",
);

export function proposalOf(value: unknown, item: Item, tags: string[]): Proposal {
  const p = (value ?? {}) as Record<string, unknown>;
  const proposal: Proposal = {};
  // A work from Zotero or found by its DOI has its details from there.
  const catalogued = Boolean(item.zotero || item.doi);
  const kind = str(p.kind).toLowerCase() as Kind;
  if (!catalogued && PROPOSABLE.includes(kind)) proposal.kind = kind;
  const title = normalize(str(p.title));
  if (!catalogued && title && title.length <= 300) proposal.title = title;
  const authors = arr(p.authors)
    .map((a) => normalize(str(a)))
    .filter((a) => /\p{L}/u.test(a) && a.length <= 120)
    .slice(0, 20);
  if (!catalogued && authors.length) proposal.authors = authors;
  const year = str(p.year);
  if (!catalogued && /^\d{4}$/.test(year)) proposal.year = year;
  const known = new Map(tags.map((tag) => [tag.toLowerCase(), tag]));
  const proposedTags = arr(p.tags)
    .map((t) => str(t).replace(/^#/, "").replace(/\s+/g, " "))
    .filter((t) => t && t.length <= 40 && !/[[\]{},]/.test(t))
    .map((t) => known.get(t.toLowerCase()) ?? t.toLowerCase());
  if (proposedTags.length) proposal.tags = [...new Set(proposedTags)].slice(0, 5);
  return newIn(proposal, item);
}

/** Markdown a sentence of the model's can't break: no links, emphasis or HTML of its own. */
const escapeMarkdown = (text: string) =>
  normalize(text)
    .replace(/\s*[([](?:p\.|passage|pp\.|ch\.)?\s*\d+[)\]]\s*$/i, "")
    .replace(/([\\[\]*_`<>])/g, "\\$1");

const passageList = (passages: Passage[], unit: Unit = "page") =>
  passages
    .map((p) => `[${p.n}]${p.page ? ` (${placeMark(unit, p.page)})` : ""} ${p.text}`)
    .join("\n\n");

function aboutItem(input: ReadingInput): string {
  const { item, about } = input;
  return [
    `Research question: ${about.question.trim() || "none written down yet"}`,
    about.description.trim() ? `About the project: ${about.description.trim()}` : "",
    about.subQuestions.length
      ? `Sub-questions:\n${about.subQuestions.map((sub, n) => `${n + 1}. ${sub}`).join("\n")}`
      : "",
    about.keywords.length
      ? `Keywords of the project: ${about.keywords.join(", ")}`
      : "",
    `What the researcher has for this source: ${JSON.stringify({
      kind: item.kind,
      title: item.title,
      authors: item.authors,
      year: item.year,
      tags: item.tags,
    })}`,
    input.tags.length
      ? `Tags used in the project: ${input.tags.slice(0, 80).join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const STATEMENT = `{"sentence": "...", "passage": 12, "quote": "words copied from passage 12"}`;
const LINE = `{"line": "...", "passage": 3, "quote": "words copied from passage 3"}`;
const HIGHLIGHT = `{"category": "claim", "passage": 7, "quote": "words copied from passage 7"}`;
const EVENT = `{"date": "1574-10-03", "as_written": "3 October 1574", "event": "Relief of Leiden", "people": [{"name": "Louis de Boisot", "also": ["Boisot"]}], "places": [{"name": "Leiden", "also": ["Leyden"]}], "passage": 9, "quote": "words copied from passage 9"}`;
const EVENTS_RULE = `- events: what happened that the source dates, in its order. date is when, in EDTF: 1574-10-03, 1574-10 for a month, 1574, 1572/1574 for a span, 1566~ for about 1566, -0399 for 399 BC. as_written is the date as the passage writes it. Take only dates the passage itself gives: leave out an event whose date you would have to work out or know from elsewhere. event says what happened in 2 to 6 words. people and places are those the passage names in it, each by the name the source uses most, with the other names the source uses for them under also. Leave events out of a source that tells no history: an empty list is a good answer.`;
const PROPOSAL = `{"kind": "article", "title": "...", "authors": ["Family, Given"], "year": "2021", "tags": ["..."]}`;

function wholeTask(outline: boolean): string {
  return `Read the source and answer with this JSON object:
{
  "proposal": ${PROPOSAL},
  "summary": [${STATEMENT}],
  "readClosely": [${LINE}],${outline ? `\n  "outline": [${LINE}],` : ""}
  "highlights": [${HIGHLIGHT}],
  "events": [${EVENT}]
}
- proposal: what the source is. kind is one of ${PROPOSABLE.join(", ")}. Authors as "Family, Given". Up to 5 tags, preferring the project's tags. Leave out what the source doesn't show.
- summary: 3 to 6 sentences on what the source says, with the research question in mind.
- readClosely: 1 to 4 parts worth reading closely for the research question, each with a line on why.${outline ? `\n- outline: the parts of the source in order, each as "Name of the part: what it is about", with its first passage.` : ""}
- highlights: 3 to 8 key passages, each as a claim, definition, method, finding or quote.
${EVENTS_RULE} Up to 12.`;
}

const PART_TASK = `This is one part of a long source. Answer with this JSON object:
{
  "outline": [${LINE}],
  "points": [${STATEMENT}],
  "highlights": [${HIGHLIGHT}],
  "events": [${EVENT}]
}
- outline: the parts in this part of the source, in order, each as "Name of the part: what it is about", with its first passage.
- points: up to 6 statements of what this part says that matter most for the research question.
- highlights: up to 4 key passages, each as a claim, definition, method, finding or quote.
${EVENTS_RULE} Up to 8.`;

const EVENTS_TASK = `Find the events in this part of the source. Answer with this JSON object:
{
  "events": [${EVENT}]
}
${EVENTS_RULE} Up to 12.`;

const RESPONSE = `{"to": "W2", "does": "objects", "in_short": "...", "passage": 9, "quote": "words copied from passage 9"}`;
const RESPONSES_TASK = `Find where this source responds to one of the works in the list. Answer with this JSON object:
{
  "responses": [${RESPONSE}]
}
- to: the id of a work in the list. When the source answers an author without naming a work, take the work of theirs it speaks about.
- does: "objects" when the author of this source rejects or criticizes what the work says, "agrees" when they take its side, "builds" when they use or extend it, "discusses" when they weigh it without taking a side.
- Only what the author of this source says in their own name. Leave out where they report what someone else thinks of the work, and where they only name or describe it.
- in_short: what they say to it, in at most 12 words.
- quote: the words that show it, 5 to 40 words from one passage.
- At most 5 for each work, the clearest ones. An empty list is a good answer.`;

function closingTask(): string {
  return `You read the whole source in parts; your points from it are below, with the passages they rest on and the passages that matter most for the research question. Answer with this JSON object:
{
  "proposal": ${PROPOSAL},
  "summary": [${STATEMENT}],
  "readClosely": [${LINE}]
}
- proposal: what the source is. kind is one of ${PROPOSABLE.join(", ")}. Authors as "Family, Given". Up to 5 tags, preferring the project's tags. Leave out what the source doesn't show.
- summary: 3 to 6 sentences on what the source says, with the research question in mind.
- readClosely: 1 to 4 parts worth reading closely for the research question, each with a line on why.`;
}

/** Asks the model and reads its JSON, asking once more when it gave none. */
async function ask(
  input: ReadingInput,
  content: string,
): Promise<Record<string, unknown>> {
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM },
    { role: "user", content },
  ];
  const answer = await input.complete(messages, input.signal);
  const json = jsonOf(answer);
  if (json) return json;
  const again = await input.complete(
    [
      ...messages,
      // A provider refuses a conversation with an empty answer in it.
      ...(answer.trim() ? [{ role: "assistant" as const, content: answer }] : []),
      {
        role: "user",
        content: "That wasn't a JSON object. Answer with the JSON object only.",
      },
    ],
    input.signal,
  );
  const second = jsonOf(again);
  if (!second) throw new Error(t("The model didn't answer in a form Binder can read."));
  return second;
}

/** Passages in runs that each fit in one request. */
function partsOf(passages: Passage[], budget: number): Passage[][] {
  const runs: Passage[][] = [];
  let run: Passage[] = [];
  let size = 0;
  for (const passage of passages) {
    const length = passage.text.length + 16;
    if (run.length && size + length > budget) {
      runs.push(run);
      run = [];
      size = 0;
    }
    run.push(passage);
    size += length;
  }
  if (run.length) runs.push(run);
  return runs;
}

export interface Reading {
  note: AssistantNote;
  /** How many statements were left out because their quote isn't in the source. */
  unchecked: number;
}

/** Reads a source with the model, and gives what the assistant writes about it. */
export async function readWithAssistant(input: ReadingInput): Promise<Reading> {
  const passages = passagesOf(input.pages, input.pdf);
  if (!passages.length)
    throw new Error(t("This source has no text the assistant can read."));
  const room = Math.max(input.budget - OVERHEAD, 2000);
  const runs = partsOf(passages, room);
  const outline = runs.length > 1 || (input.pdf && input.pages.length >= LONG_PAGES);
  const about = aboutItem(input);

  let whole: Record<string, unknown>;
  let outlineLines: Statement[] = [];
  let highlights: RawHighlight[] = [];
  const events: RawEvent[] = [];
  if (runs.length === 1) {
    input.progress?.(t("Reading the source"));
    whole = await ask(
      input,
      `${about}\n\n${wholeTask(outline)}\n\nThe source:\n\n${passageList(passages, input.unit)}`,
    );
    outlineLines = statementsOf(whole.outline, "line");
    highlights = highlightsOf(whole.highlights);
    events.push(...rawEvents(whole.events));
  } else {
    const points: Statement[] = [];
    for (const [i, run] of runs.entries()) {
      input.progress?.(
        t("Reading part {part} of {parts}", { part: i + 1, parts: runs.length }),
      );
      const part = await ask(
        input,
        `${about}\n\n${PART_TASK}\n\nPart ${i + 1} of ${runs.length} of the source:\n\n${passageList(run, input.unit)}`,
      );
      outlineLines.push(...statementsOf(part.outline, "line"));
      highlights.push(...highlightsOf(part.highlights).slice(0, 4));
      events.push(...rawEvents(part.events).slice(0, 8));
      points.push(
        ...statementsOf(part.points, "sentence").filter((p) =>
          findQuote(passages, p.quote, p.passage),
        ),
      );
    }
    input.progress?.(t("Writing the summary"));
    // The beginning, the passages the points rest on, and those about the question.
    const chosen = new Map<number, Passage>();
    const add = (passage: Passage | undefined) => {
      if (passage) chosen.set(passage.n, passage);
    };
    const fits = () =>
      [...chosen.values()].reduce((sum, p) => sum + p.text.length + 16, 0) < room / 2;
    for (const passage of passages.slice(0, 6)) add(passage);
    for (const point of points) if (fits()) add(passages[point.passage - 1]);
    const index = new PassageIndex(passages);
    const { question, subQuestions, keywords } = input.about;
    const words = [question, ...subQuestions, ...keywords, input.item.title].join(" ");
    for (const passage of index.search(words, 40)) if (fits()) add(passage);
    const notes = points.map((p) => `- ${p.text} [${p.passage}]`).join("\n");
    whole = await ask(
      input,
      `${about}\n\n${closingTask()}\n\nYour points:\n${notes || "none"}\n\nPassages:\n\n${passageList(
        [...chosen.values()].sort((a, b) => a.n - b.n),
        input.unit,
      )}`,
    );
  }

  let unchecked = 0;
  /** A statement with the link to its passage, or null when its quote isn't in the source. */
  const checked = (s: { passage: number; quote: string }) => {
    const found = findQuote(passages, s.quote, s.passage);
    if (!found) {
      unchecked++;
      return null;
    }
    const label = found.page ? placeMark(input.unit ?? "page", found.page) : "passage";
    return {
      passage: found,
      link: `[${label}](${input.linkTo({ page: found.page, text: quoteWords(s.quote) })})`,
    };
  };

  const summary = statementsOf(whole.summary, "sentence")
    .map((s) => {
      const c = checked(s);
      return c ? `${escapeMarkdown(s.text)} ${c.link}` : null;
    })
    .filter(Boolean)
    .join(" ");
  const lines = (list: Statement[], sort: boolean) => {
    const done = list
      .map((s) => {
        const c = checked(s);
        return c
          ? { n: c.passage.n, line: `- ${escapeMarkdown(s.text)} ${c.link}` }
          : null;
      })
      .filter((entry): entry is { n: number; line: string } => entry !== null);
    if (sort) done.sort((a, b) => a.n - b.n);
    return [...new Set(done.map((entry) => entry.line))].join("\n");
  };

  const taken = new Set(input.highlights.map((h) => normalize(h.text).toLowerCase()));
  const ids = input.highlights.map((h) => h.id);
  const dismissed = new Set(input.dismissed ?? []);
  const proposed: Highlight[] = [];
  for (const h of highlights) {
    const found = findQuote(passages, h.quote, h.passage);
    if (!found) {
      unchecked++;
      continue;
    }
    const text = normalize(h.quote).replace(/^["']|["']$/g, "");
    const key = text.toLowerCase();
    if (taken.has(key) || /\.\.\.|…/.test(text)) continue;
    if (dismissed.has(dismissKey(text))) continue;
    taken.add(key);
    const id = newHighlightId(ids);
    ids.push(id);
    proposed.push({ id, category: h.category, page: found.page, text });
  }

  let note: AssistantNote = {
    model: input.model,
    provider: input.provider,
    written: input.written,
    proposal: proposalOf(whole.proposal, input.item, input.tags),
    parts: [],
  };
  note = withPart(note, "summary", summary);
  note = withPart(
    note,
    "read-closely",
    lines(statementsOf(whole.readClosely, "line"), false),
  );
  if (outline) note = withPart(note, "outline", lines(outlineLines, true));
  note = withProposedHighlights(note, proposed.slice(0, 12), input.unit);
  // Events are found apart from the highlights: a passage may be both.
  const found = checkEvents(events, {
    passages,
    known: input.known ?? { person: [], place: [] },
    ids,
    taken: new Set(input.highlights.map((h) => normalize(h.text).toLowerCase())),
    dismissed,
  });
  unchecked += found.unchecked;
  note = withProposedEvents(note, found.events, input.unit);
  note = withNameNotes(note, found.names);
  return { note: { ...note, eventsRead: input.written }, unchecked };
}

export interface EventsReading {
  events: Highlight[];
  names: NameNote[];
  unchecked: number;
}

/**
 * Looks for events in a source the assistant read before there were
 * events, or that came in before: only events, part by part.
 */
export async function findEvents(input: ReadingInput): Promise<EventsReading> {
  const passages = passagesOf(input.pages, input.pdf);
  if (!passages.length)
    throw new Error(t("This source has no text the assistant can read."));
  const runs = partsOf(passages, Math.max(input.budget - OVERHEAD, 2000));
  const about = aboutItem(input);
  const raw: RawEvent[] = [];
  for (const [i, run] of runs.entries()) {
    input.progress?.(
      runs.length > 1
        ? t("Looking for events in part {part} of {parts}", {
            part: i + 1,
            parts: runs.length,
          })
        : t("Looking for events"),
    );
    const answer = await ask(
      input,
      `${about}\n\n${EVENTS_TASK}\n\n${runs.length > 1 ? `Part ${i + 1} of ${runs.length} of the source` : "The source"}:\n\n${passageList(run, input.unit)}`,
    );
    raw.push(...rawEvents(answer.events));
  }
  return checkEvents(raw, {
    passages,
    known: input.known ?? { person: [], place: [] },
    ids: input.highlights.map((h) => h.id),
    taken: new Set(input.highlights.map((h) => normalize(h.text).toLowerCase())),
    dismissed: new Set(input.dismissed ?? []),
  });
}

export interface ResponsesInput extends ReadingInput {
  /** The works it may answer. */
  works: AnsweredWork[];
  /** Whether a passage names one of their authors, or a title. */
  names: (text: string) => boolean;
}

/**
 * Looks for responses to the binder's other works in a source. The model
 * gets the passages that name their authors, each with the ones around it.
 */
export async function findResponses(input: ResponsesInput): Promise<ResponsesFound> {
  const passages = passagesOf(input.pages, input.pdf);
  if (!passages.length)
    throw new Error(t("This source has no text the assistant can read."));
  const named = passages.map((passage) => input.names(passage.text));
  const read = passages.filter((_, i) => named[i - 1] || named[i] || named[i + 1]);
  if (!read.length || !input.works.length) return { responses: [], unchecked: 0 };
  const runs = partsOf(read, Math.max(input.budget - OVERHEAD, 2000));
  const works = input.works.map(({ id, label }) => `${id}: ${label}`).join("\n");
  const raw: RawResponse[] = [];
  for (const [i, run] of runs.entries()) {
    input.progress?.(
      runs.length > 1
        ? t("Looking for responses in part {part} of {parts}", {
            part: i + 1,
            parts: runs.length,
          })
        : t("Looking for responses"),
    );
    const answer = await ask(
      input,
      `${aboutItem(input)}\n\nThe works it may respond to:\n${works}\n\n${RESPONSES_TASK}\n\nThe passages of the source that name their authors, with the ones around them${runs.length > 1 ? `, part ${i + 1} of ${runs.length}` : ""}:\n\n${passageList(run, input.unit)}`,
    );
    raw.push(...rawResponses(answer.responses));
  }
  return checkResponses(raw, {
    passages,
    works: input.works,
    ids: input.highlights.map((h) => h.id),
    taken: new Set(input.highlights.filter((h) => h.response).map(responseKey)),
    dismissed: new Set(input.dismissed ?? []),
  });
}

/** How much text one request may carry: less for a model on this computer. */
export const budgetFor = (local: boolean) => (local ? 24_000 : 120_000);
