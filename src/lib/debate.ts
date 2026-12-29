import type { Project } from "@scholarkit/editor/lib/paths";
import { linkIndex } from "@scholarkit/editor/lib/links";
import { proposedResponses, readAssistant, assistantPathOf } from "./assistant/file";
import { isOwnPage, type Authors } from "./authors";
import { isOwnWriting, type Item } from "./binder";
import { languageOf } from "./by-author";
import { sourceDate, type ConceptSource } from "./concepts";
import { dateKey, startYear, type EdtfDate } from "./dates";
import {
  findNames,
  type FoundNames,
  type NameIndex,
  type NameUse,
} from "./debate-names";
import { matchKey, type Does, type Highlight, type Response } from "./highlights";
import { highlightsBy } from "./topics";

/**
 * The debate in a binder: which works answer which, over the years. The
 * lines come from two places. A passage marked as a response says what it
 * does with another work. A name in a source's text only says that its
 * author is talked about: Binder finds those by itself.
 */

/** A source with an author, as the debate shows it. */
export interface Work {
  path: string;
  item: Item;
  /** Its authors, by the names of their pages. */
  authors: string[];
  /** Its authors in short: “James”, “Austin and Strawson”. */
  who: string;
  date: EdtfDate | null;
  year: number | null;
}

/** A passage that does something with another work. */
export interface Answer {
  /** Unique in the debate. */
  key: string;
  from: Work;
  to: Work;
  does: Does;
  highlight: Highlight;
  /** Proposed by the assistant: it isn't yours until you keep it. */
  proposed: boolean;
  /** Whether the same source also objects to the work it agrees with here. */
  inPart: boolean;
}

/** One work talking about another: what it does with it, and where it only names it. */
export interface DebateLink {
  key: string;
  from: Work;
  to: Work;
  answers: Answer[];
  /** Sentences that name the author, but for the ones that are a response already. */
  named: NameUse[];
}

export interface Debate {
  works: Work[];
  links: DebateLink[];
}

export const NO_DEBATE: Debate = { works: [], links: [] };

export const linkKey = (from: string, to: string) => `${from}\n${to}`;

/** What an author is called in short; two by one last name keep their whole name. */
export function shortNames(authors: Authors): Map<string, string> {
  const counts = new Map<string, number>();
  for (const { short } of authors.list) counts.set(short, (counts.get(short) ?? 0) + 1);
  return new Map(
    authors.list.map(({ name, short }) => [
      name,
      counts.get(short)! > 1 ? name : short,
    ]),
  );
}

const listed = (names: string[]) =>
  names.length > 3
    ? `${names[0]} et al.`
    : new Intl.ListFormat(undefined, { type: "conjunction" }).format(names);

/** Every source of the binder with an author, the oldest first. */
export function worksOf(items: Item[], authors: Authors): Work[] {
  const shorts = shortNames(authors);
  return items
    .flatMap((item): Work[] => {
      const names = authors.byItem.get(item.path);
      if (!names?.length || isOwnWriting(item.kind)) return [];
      const { date } = sourceDate(item);
      return [
        {
          path: item.path,
          item,
          authors: names,
          who: listed(names.map((name) => shorts.get(name) ?? name)),
          date,
          year: date ? startYear(date) : null,
        },
      ];
    })
    .sort(byDate);
}

const byDate = (a: Work, b: Work) =>
  (a.date ? dateKey(a.date) : Infinity) - (b.date ? dateKey(b.date) : Infinity) ||
  a.item.title.localeCompare(b.item.title);

/** Whether one work can answer another: by someone else, and not written before it. */
export const canAnswer = (from: Work, to: Work) =>
  from.path !== to.path &&
  !to.authors.some((name) => from.authors.includes(name)) &&
  (from.year === null || to.year === null || to.year <= from.year);

/**
 * The work a passage is about when it names an author: the one whose
 * title is in it, or else the one the source names most, or else the
 * latest from before it.
 */
export function workNamed(
  from: Work,
  who: string,
  works: Work[],
  titles: Map<string, number>,
  inPassage: string[] = [],
): Work | null {
  const theirs = works.filter(
    (work) => work.authors.includes(who) && canAnswer(from, work),
  );
  const here = theirs.filter((work) => inPassage.includes(work.path));
  if (here.length) return here[0];
  const earlier = (work: Work) =>
    from.year === null || work.year === null || work.year < from.year ? 1 : 0;
  return (
    [...theirs].sort(
      (a, b) =>
        (titles.get(b.path) ?? 0) - (titles.get(a.path) ?? 0) ||
        earlier(b) - earlier(a) ||
        (b.date ? dateKey(b.date) : -Infinity) - (a.date ? dateKey(a.date) : -Infinity),
    )[0] ?? null
  );
}

const kept = new WeakMap<string[], { key: string; found: FoundNames }>();

const keyOf = (source: ConceptSource, index: NameIndex) =>
  `${source.item.authorPages}\n${source.paged}\n${source.item.language}\n${index.key}`;

/** Whether the names in a source were looked for already. */
export const hasNames = (source: ConceptSource, index: NameIndex) =>
  kept.get(source.pages)?.key === keyOf(source, index);

/** The names in a source, on the pages its author wrote; kept until the text or the names change. */
export function namesIn(source: ConceptSource, index: NameIndex): FoundNames {
  const key = keyOf(source, index);
  const known = kept.get(source.pages);
  if (known?.key === key) return known.found;
  const found = findNames(
    source.pages,
    source.paged,
    index,
    (page) => isOwnPage(source.item, page),
    /^(?:de|nl|da|sv|nb|no)\b/.test(languageOf(source)),
  );
  kept.set(source.pages, { key, found });
  return found;
}

/** Finds the page a link names, as links do elsewhere in the binder. */
export function workFinder(
  project: Project,
  works: Work[],
): (name: string) => Work | null {
  const byPath = new Map(works.map((work) => [work.path, work]));
  // Files beside an item have no title of their own, but their names could be taken for one.
  const pages: Record<string, string> = {};
  for (const { path } of works)
    if (project.pages[path] !== undefined) pages[path] = project.pages[path];
  const index = linkIndex(pages);
  return (name) => byPath.get(index.resolve(name) ?? "") ?? null;
}

/** The name a link gives a work: its path without `.md`. */
export const linkTo = (path: string) => path.replace(/\.md$/i, "");

/** The debate of a binder: the passages marked, those proposed, and who names whom in `sources`. */
export function debateOf(
  project: Project,
  items: Item[],
  authors: Authors,
  sources: ConceptSource[],
  index: NameIndex,
): Debate {
  const works = worksOf(items, authors);
  const byPath = new Map(works.map((work) => [work.path, work]));
  const find = workFinder(project, works);
  const links = new Map<string, DebateLink>();
  const linkOf = (from: Work, to: Work) => {
    const key = linkKey(from.path, to.path);
    let link = links.get(key);
    if (!link) links.set(key, (link = { key, from, to, answers: [], named: [] }));
    return link;
  };

  const marks = highlightsBy(project, items);
  const passages = new Map<string, Array<{ page: number | null; key: string }>>();
  const add = (from: Work, highlight: Highlight, proposed: boolean) => {
    const { response } = highlight;
    if (!response) return;
    const seen = passages.get(from.path) ?? [];
    seen.push({ page: highlight.page, key: matchKey(highlight.text) });
    passages.set(from.path, seen);
    const to = response.to ? find(response.to) : null;
    if (!to || to.path === from.path) return;
    linkOf(from, to).answers.push({
      key: `${from.path}#${proposed ? "proposed:" : ""}${highlight.id}`,
      from,
      to,
      does: response.does,
      highlight,
      proposed,
      inPart: false,
    });
  };
  for (const work of works) {
    for (const highlight of marks.get(work.path) ?? []) add(work, highlight, false);
    const written = project.pages[assistantPathOf(work.path)];
    if (written !== undefined && work.item.assistant)
      for (const highlight of proposedResponses(readAssistant(written)))
        add(work, highlight, true);
  }

  for (const source of sources) {
    const from = byPath.get(source.item.path);
    if (!from) continue;
    const { uses, titles } = namesIn(source, index);
    const done = passages.get(from.path) ?? [];
    for (const use of uses) {
      if (from.authors.includes(use.who)) continue;
      const to = workNamed(from, use.who, works, titles, use.works);
      if (!to) continue;
      if (done.length) {
        const key = matchKey(use.sentence);
        if (
          done.some(
            (mark) =>
              mark.page === use.page &&
              (mark.key.includes(key) || key.includes(mark.key)),
          )
        )
          continue;
      }
      linkOf(from, to).named.push(use);
    }
  }

  for (const link of links.values()) {
    const objects = link.answers.some((answer) => answer.does === "objects");
    link.answers = link.answers
      .map((answer) => ({ ...answer, inPart: objects && answer.does === "agrees" }))
      .sort(byPlace);
  }
  return {
    works,
    links: [...links.values()].sort(
      (a, b) => byDate(a.from, b.from) || byDate(a.to, b.to),
    ),
  };
}

const byPlace = (a: Answer, b: Answer) =>
  (a.highlight.page ?? 0) - (b.highlight.page ?? 0) || a.key.localeCompare(b.key);

/** What the Debate tab shows: everything, or one author, topic or period. */
export interface DebateFilter {
  /** An author, by the name of their page. */
  author?: string | null;
  topic?: string | null;
  /** The years the answers were written in, both included. */
  from?: number | null;
  to?: number | null;
}

const isOn = (link: DebateLink, topic: string) =>
  [link.from.item, link.to.item].some((item) => item.topics.includes(topic));

export function filterDebate(debate: Debate, filter: DebateFilter): Debate {
  const { author, topic, from, to } = filter;
  if (!author && !topic && from == null && to == null) return debate;
  const links = debate.links.flatMap((link): DebateLink[] => {
    if (
      author &&
      !link.from.authors.includes(author) &&
      !link.to.authors.includes(author)
    )
      return [];
    const { year } = link.from;
    if (from != null && (year === null || year < from)) return [];
    if (to != null && (year === null || year > to)) return [];
    if (!topic || isOn(link, topic)) return [link];
    // A source that isn't on the topic can have a response that is.
    const answers = link.answers.filter((a) => a.highlight.topics?.includes(topic));
    return answers.length ? [{ ...link, answers, named: [] }] : [];
  });
  return { ...debate, links };
}

/** The works that take part, each once, the oldest first. */
export function worksIn(links: DebateLink[]): Work[] {
  const found = new Map<string, Work>();
  for (const { from, to } of links) {
    found.set(from.path, from);
    found.set(to.path, to);
  }
  return [...found.values()].sort(byDate);
}

/** The authors of some works, each once, the one who wrote first on top. */
export const authorsIn = (works: Work[]) => [
  ...new Set(works.flatMap((work) => work.authors)),
];

export function yearsOf(works: Work[]): { first: number; last: number } | null {
  const years = works.flatMap((work) => (work.year === null ? [] : [work.year]));
  return years.length ? { first: Math.min(...years), last: Math.max(...years) } : null;
}

/** “1877–1909”, or one year. */
export const spanText = (span: { first: number; last: number } | null) =>
  !span
    ? ""
    : span.first === span.last
      ? String(span.first)
      : `${span.first}–${span.last}`;

/** Periods to pick from: decades, or centuries where the debate runs longer. */
export function periodsOf(works: Work[]): Array<{ from: number; to: number }> {
  const span = yearsOf(works);
  if (!span) return [];
  const step = span.last - span.first > 150 ? 100 : 10;
  const starts = new Set(
    works.flatMap((work) =>
      work.year === null ? [] : [Math.floor(work.year / step) * step],
    ),
  );
  return [...starts]
    .sort((a, b) => a - b)
    .map((from) => ({ from, to: from + step - 1 }));
}

/** What a link does, for its line: its most frequent answer, an objection before the others. */
export function mainAnswer(link: DebateLink): Answer | null {
  const order: Does[] = ["objects", "agrees", "builds", "discusses"];
  const counts = new Map<Does, number>();
  for (const { does } of link.answers) counts.set(does, (counts.get(does) ?? 0) + 1);
  const most = [...counts].sort(
    (a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]),
  )[0]?.[0];
  const own = link.answers.filter((answer) => answer.does === most);
  return own.find((answer) => !answer.proposed) ?? own[0] ?? null;
}

// ---------- Answers: the debate as a conversation ----------

/** A line in a conversation: an answer, or a link with only names. */
export interface Reply {
  key: string;
  link: DebateLink;
  /** Null where the work only names the other. */
  answer: Answer | null;
  /** The answers to the work this one is in. */
  replies: Reply[];
  /** The work has its own answers further down, under its own heading. */
  below: number;
}

export interface Thread {
  work: Work;
  replies: Reply[];
  /** How many answers it has, and by how many authors. */
  answers: number;
  authors: number;
}

/** A work with answers from at least this many authors has its own heading. */
const OWN_HEADING = 3;
/** How far answers to answers step in, before a work gets its own heading. */
const DEEPEST = 4;

/** Where the answers to a work stand: beneath the link that says most about what it answers. */
const saysMore = (a: DebateLink, b: DebateLink) =>
  a.answers.length - b.answers.length ||
  a.named.length - b.named.length ||
  byDate(a.to, b.to);

/**
 * The debate as conversations: each work with its answers beneath it, and
 * the answers to those one step further in. Every answer is there once.
 */
export function threadsOf(debate: Debate): Thread[] {
  const to = new Map<string, DebateLink[]>();
  /** The link each answering work has its own answers under. */
  const from = new Map<string, DebateLink>();
  for (const link of debate.links) {
    to.set(link.to.path, [...(to.get(link.to.path) ?? []), link]);
    const known = from.get(link.from.path);
    if (!known || saysMore(link, known) > 0) from.set(link.from.path, link);
  }
  const answered = worksIn(debate.links).filter((work) => to.has(work.path));
  const answering = (path: string) =>
    new Set((to.get(path) ?? []).flatMap((link) => link.from.authors)).size;
  const roots = new Set(
    answered
      .filter((work) => !from.has(work.path) || answering(work.path) >= OWN_HEADING)
      .map((work) => work.path),
  );
  const shown = new Set<string>();
  const countOf = (path: string) =>
    (to.get(path) ?? []).reduce((sum, link) => sum + (link.answers.length || 1), 0);
  const repliesTo = (path: string, depth: number): Reply[] => {
    shown.add(path);
    return (to.get(path) ?? []).flatMap((link) => {
      const next = link.from.path;
      const lines: Reply[] = (link.answers.length ? link.answers : [null]).map(
        (answer) => ({
          key: answer?.key ?? link.key,
          link,
          answer,
          replies: [],
          below: 0,
        }),
      );
      const last = lines[lines.length - 1];
      if (to.has(next)) {
        if (
          from.get(next) === link &&
          !roots.has(next) &&
          !shown.has(next) &&
          depth < DEEPEST
        )
          last.replies = repliesTo(next, depth + 1);
        else last.below = countOf(next);
      }
      return lines;
    });
  };
  const threads: Thread[] = [];
  const thread = (work: Work) =>
    threads.push({
      work,
      replies: repliesTo(work.path, 1),
      answers: countOf(work.path),
      authors: answering(work.path),
    });
  for (const work of answered) if (roots.has(work.path)) thread(work);
  // Works that only answer each other, or stand too deep, have no place yet.
  for (const work of answered) if (!shown.has(work.path)) thread(work);
  return threads.sort((a, b) => byDate(a.work, b.work));
}

// ---------- Two authors ----------

/** A turn in the exchange of two authors: a claim of one, or an answer to the other. */
export interface Turn {
  key: string;
  work: Work;
  /** The author whose turn it is. */
  who: string;
  highlight: Highlight;
  answer: Answer | null;
}

export interface Exchange {
  turns: Turn[];
  /** Where they only name each other. */
  named: Array<{ link: DebateLink; use: NameUse }>;
  links: DebateLink[];
}

/** How many claims of an answered work open the exchange. */
const CLAIMS = 3;

/**
 * What two authors say to each other, from start to end. The claims you
 * highlighted in the works that are answered come first in their year.
 */
export function exchangeOf(
  debate: Debate,
  a: string,
  b: string,
  highlights: (path: string) => Highlight[],
): Exchange {
  const between = (from: Work, to: Work) =>
    (from.authors.includes(a) && to.authors.includes(b)) ||
    (from.authors.includes(b) && to.authors.includes(a));
  const links = debate.links.filter((link) => between(link.from, link.to));
  const whose = (work: Work) => (work.authors.includes(a) ? a : b);
  const turns: Turn[] = [];
  const answered = new Map(
    links.filter((link) => link.answers.length).map((link) => [link.to.path, link.to]),
  );
  for (const work of answered.values()) {
    const claims = highlights(work.path)
      .filter((h) => h.category === "claim")
      .sort((x, y) => (x.page ?? 0) - (y.page ?? 0))
      .slice(0, CLAIMS);
    for (const highlight of claims)
      turns.push({
        key: `claim:${work.path}#${highlight.id}`,
        work,
        who: whose(work),
        highlight,
        answer: null,
      });
  }
  for (const link of links)
    for (const answer of link.answers)
      turns.push({
        key: answer.key,
        work: link.from,
        who: whose(link.from),
        highlight: answer.highlight,
        answer,
      });
  turns.sort(
    (x, y) =>
      byDate(x.work, y.work) ||
      Number(x.answer !== null) - Number(y.answer !== null) ||
      (x.highlight.page ?? 0) - (y.highlight.page ?? 0),
  );
  return {
    turns,
    named: links.flatMap((link) => link.named.map((use) => ({ link, use }))),
    links,
  };
}

/** Whom an author answers and who answers them, the most first. */
export interface Partner {
  name: string;
  /** What passes between them in this direction, by what it does. */
  does: Array<{ does: Does; count: number }>;
  named: number;
}

export function partnersOf(
  debate: Debate,
  name: string,
): { answers: Partner[]; answeredBy: Partner[] } {
  const side = (mine: "from" | "to") => {
    const theirs = mine === "from" ? "to" : "from";
    const found = new Map<string, { counts: Map<Does, number>; named: number }>();
    for (const link of debate.links) {
      if (!link[mine].authors.includes(name)) continue;
      const kept = link.answers.filter((answer) => !answer.proposed);
      for (const other of link[theirs].authors) {
        if (other === name) continue;
        const entry = found.get(other) ?? { counts: new Map(), named: 0 };
        for (const { does } of kept)
          entry.counts.set(does, (entry.counts.get(does) ?? 0) + 1);
        entry.named += link.named.length + (link.answers.length - kept.length);
        found.set(other, entry);
      }
    }
    const total = (partner: Partner) =>
      partner.does.reduce((sum, { count }) => sum + count, 0);
    return [...found]
      .map(([other, { counts, named }]): Partner => ({
        name: other,
        does: [...counts]
          .map(([does, count]) => ({ does, count }))
          .sort((x, y) => y.count - x.count),
        named,
      }))
      .sort(
        (x, y) =>
          total(y) - total(x) || y.named - x.named || x.name.localeCompare(y.name),
      );
  };
  return { answers: side("from"), answeredBy: side("to") };
}

// ---------- Marking a response ----------

/** A highlight that says what it does with another work, with its other details kept. */
export function asResponse(
  highlight: Highlight,
  { response, topics }: { response: Response; topics: string[] },
): Highlight {
  const { topics: _topics, ...rest } = highlight;
  void _topics;
  return {
    ...rest,
    category: "response",
    ...(topics.length ? { topics } : {}),
    response,
  };
}

/** The words of a sentence as they stand on their page, with its breaks; the sentence when not found. */
export function asWritten(page: string | undefined, sentence: string): string {
  if (!page) return sentence;
  const letters = (text: string) => {
    const found: Array<[string, number]> = [];
    for (let i = 0; i < text.length; i++)
      if (!/[\s\u00ad-]/.test(text[i])) found.push([text[i].toLowerCase(), i]);
    return found;
  };
  const all = letters(page);
  const wanted = letters(sentence);
  if (!wanted.length) return sentence;
  const at = all
    .map(([letter]) => letter)
    .join("")
    .indexOf(wanted.map(([letter]) => letter).join(""));
  if (at < 0) return sentence;
  return page
    .slice(all[at][1], all[at + wanted.length - 1][1] + 1)
    .replace(/\s+/g, " ")
    .trim();
}

/** The works a source may answer: those of the authors it names, and the ones whose title it has. */
export function worksAnswered(
  from: Work,
  works: Work[],
  index: NameIndex,
  pages: string[],
): Work[] {
  const { uses, titles } = findNames(pages, false, index);
  const named = new Set(uses.map((use) => use.who));
  return works.filter(
    (work) =>
      canAnswer(from, work) &&
      (titles.has(work.path) || work.authors.some((name) => named.has(name))),
  );
}

/** The work a new response most likely answers, and why. */
export interface Suggestion {
  to: Work;
  why: "passage" | "source";
}

/** Suggests the work a passage of a source answers, from the names in the passage and the source. */
export function suggestWork(
  source: ConceptSource | null,
  from: Work,
  works: Work[],
  index: NameIndex,
  text: string,
): Suggestion | null {
  const whole = source ? namesIn(source, index) : null;
  const titles = whole?.titles ?? new Map<string, number>();
  const here = findNames([text], false, index);
  for (const use of here.uses) {
    const to = workNamed(from, use.who, works, titles, use.works);
    if (to && !from.authors.includes(use.who)) return { to, why: "passage" };
  }
  for (const path of here.titles.keys()) {
    const to = works.find((work) => work.path === path);
    if (to && canAnswer(from, to)) return { to, why: "passage" };
  }
  const counts = new Map<string, { to: Work; count: number }>();
  for (const use of whole?.uses ?? []) {
    if (from.authors.includes(use.who)) continue;
    const to = workNamed(from, use.who, works, titles, use.works);
    if (!to) continue;
    const entry = counts.get(to.path) ?? { to, count: 0 };
    entry.count++;
    counts.set(to.path, entry);
  }
  const most = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return most ? { to: most.to, why: "source" } : null;
}
