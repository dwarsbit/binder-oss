import { newClaim, newMap, writeArgdown, type Claim } from "@scholarkit/argdown";
import { passageSource } from "./arguments";
import {
  threadsOf,
  type Answer,
  type Debate,
  type DebateLink,
  type Exchange,
  type Reply,
  type Work,
} from "./debate";
import {
  DOES,
  hasPlace,
  placeMark,
  unitOf,
  type Does,
  type Highlight,
} from "./highlights";
import { citedPlace } from "./numbering";
import { cell } from "./timeline";

/** The debate as files: a table, a text, and a map of the arguments of two authors. */

const fileDoes = (does: Does) => DOES.find((entry) => entry.id === does)!.file;

const placeOf = (work: Work, page: number | null, ref?: string) => {
  const unit = unitOf(work.item.file);
  return ref ?? (hasPlace(page, unit) ? placeMark(unit, page) : "");
};

/**
 * The debate as CSV, for a spreadsheet: a row a response, and a row for
 * each work that names another without one. The headings are in English,
 * as the binder's files are.
 */
export function debateCsv(debate: Debate): string {
  const rows = [
    [
      "year",
      "author",
      "source",
      "page",
      "does",
      "answered author",
      "answered source",
      "answered year",
      "in short",
      "passage",
      "topics",
      "times named",
    ],
  ];
  for (const { from, to, answers, named } of debate.links) {
    const row = (does: string, h: Highlight | null) => [
      String(from.year ?? ""),
      from.authors.join("; "),
      from.item.title,
      h ? placeOf(from, h.page, h.ref) : "",
      does,
      to.authors.join("; "),
      to.item.title,
      String(to.year ?? ""),
      h?.response?.short ?? "",
      h?.text ?? "",
      (h?.topics ?? []).join("; "),
      String(named.length),
    ];
    const kept = answers.filter((answer) => !answer.proposed);
    for (const { does, highlight } of kept) rows.push(row(fileDoes(does), highlight));
    if (!kept.length && named.length) rows.push(row("names", null));
  }
  return `${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

/** The headings and words of the Markdown export, in the reader's language. */
export interface DebateWords {
  title: string;
  /** “Objects to James”. */
  does: (answer: Answer) => string;
  /** “Names James 16 times”. */
  named: (link: DebateLink) => string;
}

/** The debate as Markdown: each work with the answers to it beneath. */
export function debateMarkdown(debate: Debate, words: DebateWords): string {
  const kept: Debate = {
    ...debate,
    links: debate.links.flatMap((link) => {
      const answers = link.answers.filter((answer) => !answer.proposed);
      return answers.length || link.named.length ? [{ ...link, answers }] : [];
    }),
  };
  const lines = [`# ${words.title}`];
  const label = (work: Work) => [work.who, work.year].filter(Boolean).join(" ");
  const write = (replies: Reply[], depth: number) => {
    for (const { link, answer, replies: next } of replies) {
      const indent = "  ".repeat(depth);
      if (answer) {
        const { highlight } = answer;
        const short = highlight.response?.short;
        lines.push(
          `${indent}- **${label(link.from)}** ${words.does(answer)}${short ? `: ${short}` : ""}. “${highlight.text}” (${citedPlace(link.from.item, { page: highlight.page, ref: highlight.ref })})`,
        );
      } else lines.push(`${indent}- **${label(link.from)}** ${words.named(link)}`);
      write(next, depth + 1);
    }
  };
  for (const { work, replies } of threadsOf(kept)) {
    lines.push(
      "",
      `## ${[work.who, `*${work.item.title}*`, work.year].filter(Boolean).join(", ")}`,
      "",
    );
    write(replies, 0);
  }
  return `${lines.join("\n")}\n`;
}

/**
 * What two authors say to each other as argument maps, in the Markdown of
 * a note: a map for each work that is answered but answers nothing of the
 * other itself. An objection stays one; agreeing and building on it are
 * reasons. Passages that only discuss have no place in an argument.
 */
export function exchangeMaps(exchange: Exchange): string {
  const claims = new Map<string, Highlight>();
  for (const { answer, highlight, work } of exchange.turns)
    if (!answer && !claims.has(work.path)) claims.set(work.path, highlight);
  const links = exchange.links
    .map((link) => ({
      ...link,
      answers: link.answers.filter(
        (answer) => !answer.proposed && answer.does !== "discusses",
      ),
    }))
    .filter((link) => link.answers.length);
  const answering = new Set(links.map((link) => link.from.path));
  const used = new Set<string>();
  const repliesTo = (work: Work): Claim[] =>
    links
      .filter((link) => link.to.path === work.path && !used.has(link.key))
      .flatMap((link) => {
        used.add(link.key);
        const list = link.answers.map(({ does, highlight }): Claim => ({
          ...newClaim(
            does === "objects" ? "objection" : "reason",
            highlight.response?.short || highlight.text,
          ),
          source: passageSource(link.from.item, highlight),
        }));
        list[list.length - 1].children = repliesTo(link.from);
        return list;
      });
  const works = [...new Map(links.map((link) => [link.to.path, link.to])).values()];
  const mapOf = (work: Work) => {
    const claim = claims.get(work.path);
    const map = newMap(claim?.text ?? work.item.title);
    if (!map.root) return "";
    if (claim) map.root.source = passageSource(work.item, claim);
    map.root.children = repliesTo(work);
    if (!map.root.children.length) return "";
    const title = [work.who, work.item.title, work.year].filter(Boolean).join(", ");
    return `## ${title}\n\n\`\`\`argdown\n${writeArgdown(map).trim()}\n\`\`\`\n`;
  };
  const roots = works.filter((work) => !answering.has(work.path));
  // Works of one year can answer each other: then none of them comes first.
  return [...roots, ...works.filter((work) => answering.has(work.path))]
    .map(mapOf)
    .filter(Boolean)
    .join("\n");
}
