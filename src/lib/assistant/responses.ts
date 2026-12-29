import { newHighlightId, shortText, type Does, type Highlight } from "../highlights";
import { normalize } from "../text";
import { dismissKey } from "./events";
import { findQuote, type Passage } from "./passages";

/**
 * Responses the assistant finds in a source: passages that object to
 * another work of the binder, agree with it, build on it or discuss it.
 * Each rests on words that are in the source, and names a work Binder gave.
 */

/** A work of the binder a source may answer, as the model gets it. */
export interface AnsweredWork {
  /** What the model calls it: `W1`. */
  id: string;
  /** What the file calls it: `items/Pragmatism`. */
  link: string;
  /** “William James, Pragmatism, 1907”. */
  label: string;
}

export interface RawResponse {
  to: string;
  does: string;
  short: string;
  passage: number;
  quote: string;
}

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(str(value).replace(/^\D+/, ""));
  return Number.isInteger(n) ? n : 0;
};

export const rawResponses = (value: unknown): RawResponse[] =>
  (Array.isArray(value) ? value : [])
    .map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      return {
        to: str(e.to).toUpperCase(),
        does: str(e.does).toLowerCase(),
        short: str(e.in_short ?? e.inShort ?? e.short),
        passage: num(e.passage),
        quote: str(e.quote),
      };
    })
    .filter((e) => e.quote);

/** What the model says a passage does, also in other words for the same. */
function doesOf(text: string): Does | null {
  if (/^(object|disagree|reject|critici)/.test(text)) return "objects";
  if (/^agree/.test(text)) return "agrees";
  if (/^(build|extend)/.test(text)) return "builds";
  if (/^discuss/.test(text)) return "discusses";
  return null;
}

/** The key of a response you dismissed: the same words can still answer another work. */
export const responseKey = (h: Pick<Highlight, "text" | "response">) =>
  dismissKey(`${h.text} → ${h.response?.to ?? ""}`);

export interface ResponseContext {
  passages: Passage[];
  works: AnsweredWork[];
  /** Ids taken already, in the highlights file and among the proposals. */
  ids: string[];
  /** Keys of the responses that are marked or proposed already. */
  taken: Set<string>;
  /** Keys of what you dismissed. */
  dismissed: Set<string>;
}

export interface ResponsesFound {
  responses: Highlight[];
  /** How many were left out: the quote isn't in the source, or the work isn't one of the binder's. */
  unchecked: number;
}

/** How many responses to one work a source may propose. */
export const MOST_RESPONSES = 5;

/** The responses the model found that hold. */
export function checkResponses(
  raw: RawResponse[],
  context: ResponseContext,
): ResponsesFound {
  const responses: Highlight[] = [];
  const counts = new Map<string, number>();
  let unchecked = 0;
  for (const entry of raw) {
    const work = context.works.find((other) => other.id === entry.to);
    const does = doesOf(entry.does);
    const found = findQuote(context.passages, entry.quote, entry.passage);
    if (!work || !does || !found) {
      unchecked++;
      continue;
    }
    const text = normalize(entry.quote).replace(/^["'“]|["'”]$/g, "");
    // A highlight's words stand in one piece in its source.
    if (/\.\.\.|…/.test(text)) continue;
    const count = counts.get(work.id) ?? 0;
    if (count >= MOST_RESPONSES) continue;
    const short = shortText(entry.short).replace(/\.$/, "").slice(0, 120);
    const response = { does, to: work.link, ...(short ? { short } : {}) };
    const key = responseKey({ text, response });
    if (context.taken.has(key) || context.dismissed.has(key)) continue;
    context.taken.add(key);
    counts.set(work.id, count + 1);
    const id = newHighlightId(context.ids);
    context.ids.push(id);
    responses.push({ id, category: "response", page: found.page, text, response });
  }
  return { responses, unchecked };
}
