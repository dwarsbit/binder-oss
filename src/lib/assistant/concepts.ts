import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import {
  formatProperties,
  parseProperties,
  type Property,
} from "@scholarkit/editor/lib/properties";
import { baseName, parentOf } from "@scholarkit/editor/lib/paths";
import {
  keyOfUse,
  matcherOf,
  findUses,
  readUseLine,
  senseName,
  sourceLabel,
  useLine,
  whenText,
  type ConceptFile,
  type KeptUse,
  type ProposedUse,
  type Sense,
  type Use,
} from "../concepts";
import { hasPlace, placeHref, placeMark, placeOfHref } from "../highlights";
import { comparable, quoteWords } from "./passages";
import { jsonOf } from "./reading";
import type { ChatMessage, Complete } from "./transport";
import { t } from "@scholarkit/i18n";

/**
 * The assistant on a concept: it suggests forms to look for, proposes
 * senses from a sample of the uses, sorts uses by the senses you have,
 * picks passages on the same idea in other words, and writes a note on
 * how the use changes. Whatever it says rests on sentences of the
 * sources: Binder checks each against the text and leaves out the rest.
 * Nothing counts until you keep it.
 */

// ---------- The assistant's file for a concept ----------

/** A sense the assistant proposes, with the uses it quotes for it. */
export interface ProposedSense extends Sense {
  examples: KeptUse[];
}

/** A sentence of the note on how the use changes, with the use it rests on. */
export interface ChangeSentence {
  text: string;
  /** Who it cites, as the link shows it: “Aristotle, p. 36”. */
  label: string;
  file: string;
  page: number | null;
  /** The words of the use the link carries. */
  quote: string;
}

export interface ConceptNote {
  model: string;
  provider: string;
  written: string;
  senses: ProposedSense[];
  uses: ProposedUse[];
  change: ChangeSentence[];
  /** The note on how the authors differ, as the one on how the use changes. */
  differ: ChangeSentence[];
  /** Lines Binder doesn't know, kept as written. */
  other: string[];
}

export const emptyConceptNote = (
  model: string,
  provider: string,
  written: string,
): ConceptNote => ({
  model,
  provider,
  written,
  senses: [],
  uses: [],
  change: [],
  differ: [],
  other: [],
});

/** Whether nothing is left to keep or dismiss: the file can go. */
export const noConceptNote = (note: ConceptNote) =>
  !note.senses.length &&
  !note.uses.length &&
  !note.change.length &&
  !note.differ.length &&
  !note.other.length;

const SENSE_LINE = /^[-*] \*\*(.+?)\*\*(?: · (.*))?$/;
const CITED = /^(.*?)\s*\[([^\]]+)\]\(([^()\s]+)\)\s*$/;
type NoteSection = "senses" | "uses" | "change" | "differ";
const HEADINGS: Record<string, NoteSection> = {
  "proposed senses": "senses",
  "proposed uses": "uses",
  "how its use changes": "change",
  "how they differ": "differ",
};

const textOf = (properties: Property[], key: string) => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  return found && found.kind === "text" ? found.value : "";
};

/** Reads what the assistant proposes for the concept at `conceptPath`. */
export function readConceptNote(source: string, conceptPath: string): ConceptNote {
  const page = readPage(source);
  const properties = parseProperties(page.properties);
  const dir = parentOf(conceptPath);
  const note = emptyConceptNote(
    textOf(properties, "model"),
    textOf(properties, "provider"),
    textOf(properties, "written"),
  );
  let section: NoteSection | null = null;
  for (const line of page.markdown.split("\n")) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      section = HEADINGS[heading[1].toLowerCase()] ?? null;
      if (!section) note.other.push(line);
      continue;
    }
    if (!line.trim()) continue;
    if (section === "senses") {
      if (/^\s+[-*] /.test(line)) {
        const example = readUseLine(line.trim(), dir);
        const last = note.senses[note.senses.length - 1];
        if (example && last) {
          last.examples.push({ ...example, sense: null });
          continue;
        }
      } else {
        const sense = SENSE_LINE.exec(line);
        const name = sense ? senseName(sense[1]) : "";
        if (name) {
          note.senses.push({ name, about: (sense![2] ?? "").trim(), examples: [] });
          continue;
        }
      }
    } else if (section === "uses") {
      const use = readUseLine(line, dir);
      if (use) {
        note.uses.push(use);
        continue;
      }
    } else if (section === "change" || section === "differ") {
      // A sentence a line, each ending in the link to its use.
      const cited = CITED.exec(line.trim());
      const place = cited ? placeOfHref(dir, cited[3]) : null;
      if (cited && place) {
        note[section].push({
          text: cited[1].trim(),
          label: cited[2],
          file: place.file,
          page: place.page,
          quote: place.text ?? "",
        });
        continue;
      }
    }
    note.other.push(line);
  }
  return note;
}

/** Writes what the assistant proposes for the concept at `conceptPath`. */
export function writeConceptNote(note: ConceptNote, conceptPath: string): string {
  const dir = parentOf(conceptPath);
  const properties: Property[] = [
    { kind: "text", key: "assistant-of", value: baseName(conceptPath) },
    ...(note.model ? [{ kind: "text" as const, key: "model", value: note.model }] : []),
    ...(note.provider
      ? [{ kind: "text" as const, key: "provider", value: note.provider }]
      : []),
    ...(note.written
      ? [{ kind: "text" as const, key: "written", value: note.written }]
      : []),
  ];
  const parts: string[] = [];
  if (note.senses.length)
    parts.push(
      "## Proposed senses",
      note.senses
        .map((sense) =>
          [
            `- **${sense.name}**${sense.about ? ` · ${sense.about}` : ""}`,
            ...sense.examples.map(
              (example) => `  ${useLine({ ...example, sense: null }, dir)}`,
            ),
          ].join("\n"),
        )
        .join("\n"),
    );
  if (note.uses.length)
    parts.push(
      "## Proposed uses",
      note.uses.map((use) => useLine(use, dir)).join("\n"),
    );
  for (const [heading, sentences] of [
    ["## How its use changes", note.change],
    ["## How they differ", note.differ],
  ] as const) {
    if (!sentences.length) continue;
    parts.push(
      heading,
      sentences
        .map(
          (sentence) =>
            `${sentence.text} [${sentence.label}](${placeHref(dir, {
              file: sentence.file,
              page: sentence.page,
              highlight: null,
              text: sentence.quote,
            })})`,
        )
        .join("\n"),
    );
  }
  if (note.other.length) parts.push(note.other.join("\n"));
  return writePage({
    title: "",
    properties: formatProperties(properties),
    markdown: parts.length ? `${parts.join("\n\n")}\n` : "",
  });
}

/** A note of the assistant's as Markdown for your notes: a paragraph with its links. */
export function noteMarkdown(sentences: ChangeSentence[], conceptPath: string): string {
  const dir = parentOf(conceptPath);
  return sentences
    .map(
      (sentence) =>
        `${sentence.text} ([${sentence.label}](${placeHref(dir, {
          file: sentence.file,
          page: sentence.page,
          highlight: null,
          text: sentence.quote,
        })}))`,
    )
    .join(" ");
}

// ---------- Asking the model ----------

export interface ConceptAsk {
  concept: ConceptFile;
  senses: Sense[];
  complete: Complete;
  signal: AbortSignal;
  /** How much text one request may carry, in characters. */
  budget: number;
  progress?: (step: string) => void;
}

const SYSTEM = `You help a researcher follow one term through the sources of a research project. You are given sentences from the sources in which the term is used, each with a number, its author and when it was written.

Rules:
- Judge each sentence by what it says. Don't add what you know of the author from elsewhere.
- Refer to a sentence by its number only. Never write a sentence out yourself.
- When you are not sure, leave it out.
- Write plainly, in short sentences, in English unless told otherwise.
- Answer with one JSON object and nothing else.`;

async function ask(
  input: ConceptAsk,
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

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** The first whole number in what the model gave: 4, "4" or "[4]". */
const num = (value: unknown) => {
  if (typeof value === "number") return Number.isInteger(value) ? value : 0;
  const found = /\d+/.exec(str(value));
  return found ? Number(found[0]) : 0;
};
const record = (value: unknown) => (value ?? {}) as Record<string, unknown>;

const about = (input: ConceptAsk) =>
  `The term: ${input.concept.name}${input.concept.about ? ` (${input.concept.about})` : ""}\nForms looked for: ${input.concept.forms.join(", ")}`;

/** A use as the model reads it: “[12] Aristotle, c. 340 BC: Virtue, then, is …”. */
const line = (use: Use, n: number) =>
  `[${n}] ${sourceLabel(use.source.item).who || use.source.item.title}${use.source.date ? `, ${whenText(use.source.date)}` : ""}: ${use.sentence}`;

const kept = (use: Use, sense: string | null): KeptUse => ({
  sense,
  file: use.source.file,
  page: use.page,
  sentence: use.sentence,
  ...(use.otherWords ? { otherWords: true } : {}),
});

/** The most uses the assistant reads to propose senses or to write its note. */
export const SAMPLE = 150;

/**
 * A sample of uses spread over the sources: every source gives some,
 * in turn, in the order they stand, so that no long source crowds out
 * the others. In the order the sources were written.
 */
export function sampleUses(uses: Use[], most = SAMPLE): Use[] {
  if (uses.length <= most) return uses;
  const lists = new Map<string, Use[]>();
  for (const use of uses) {
    const list = lists.get(use.source.file) ?? [];
    if (!list.length) lists.set(use.source.file, list);
    list.push(use);
  }
  // A place for each source in turn, until the places are given out.
  const places = new Map<Use[], number>();
  for (let left = most; left > 0;) {
    const before = left;
    for (const list of lists.values()) {
      const has = places.get(list) ?? 0;
      if (has >= list.length || left <= 0) continue;
      places.set(list, has + 1);
      left--;
    }
    if (left === before) break;
  }
  // Within a source, its uses at even steps.
  const picked = new Set<Use>();
  for (const [list, count] of places)
    for (let i = 0; i < count; i++)
      picked.add(list[Math.floor((i * list.length) / count)]);
  return uses.filter((use) => picked.has(use));
}

/** Lists of uses that each fit in one request. */
function batches(uses: Use[], budget: number, most: number): Use[][] {
  const runs: Use[][] = [];
  let run: Use[] = [];
  let size = 0;
  for (const use of uses) {
    const length = use.sentence.length + 60;
    if (run.length && (size + length > budget || run.length >= most)) {
      runs.push(run);
      run = [];
      size = 0;
    }
    run.push(use);
    size += length;
  }
  if (run.length) runs.push(run);
  return runs;
}

// ---------- Forms ----------

/**
 * Forms the assistant suggests for a term: other spellings, endings and
 * translations. Binder keeps only the ones that find a use in the
 * sources: `counts` says how many each finds.
 */
export async function suggestForms(
  input: ConceptAsk & {
    /** Words of the sources near the term in spelling, to judge. */
    near: string[];
    counts: (form: string) => number;
  },
): Promise<Array<{ form: string; count: number }>> {
  input.progress?.(t("Thinking of other forms"));
  const answer = await ask(
    input,
    `${about(input)}${input.near.length ? `\nWords in the sources spelled almost the same: ${input.near.join(", ")}` : ""}\n\nSuggest other forms of the term that old or foreign sources may use: older spellings, inflected forms, and the word for the same concept in Greek, Latin, German, French, Italian, Spanish and Dutch, in the original script and in transliteration. End a form with * when any ending counts. Leave out words that mean something else.\n\nJSON: {"forms": ["…"]}`,
  );
  const have = new Set(input.concept.forms.map((form) => form.toLowerCase()));
  const seen = new Set<string>();
  const found: Array<{ form: string; count: number }> = [];
  for (const entry of arr(answer.forms)) {
    const form = str(entry).replace(/\s+/g, " ").slice(0, 60);
    const key = form.toLowerCase();
    if (!form || have.has(key) || seen.has(key)) continue;
    seen.add(key);
    const count = input.counts(form);
    if (count > 0) found.push({ form, count });
  }
  return found.sort((a, b) => b.count - a.count).slice(0, 12);
}

/** How many uses a form alone finds in some texts: what `suggestForms` checks with. */
export const countForm = (
  texts: Array<{ pages: string[]; paged: boolean }>,
  form: string,
) =>
  texts.reduce(
    (sum, text) =>
      sum + findUses(text.pages, text.paged, matcherOf([form])).uses.length,
    0,
  );

// ---------- Senses ----------

/**
 * Senses the assistant tells apart in a sample of the uses, each with
 * the uses it quotes for it. A sense without a use of the sample is
 * left out, and so is one you have already.
 */
export async function proposeSenses(
  input: ConceptAsk & { uses: Use[] },
): Promise<{ senses: ProposedSense[]; read: number }> {
  const sample = sampleUses(input.uses);
  if (sample.length < 2)
    throw new Error(t("There are too few uses to tell senses apart."));
  input.progress?.(t("Reading {count} uses", { count: sample.length }));
  const have = input.senses.length
    ? `\nSenses the researcher has already (don't repeat them): ${input.senses.map((sense) => sense.name).join("; ")}`
    : "";
  const answer = await ask(
    input,
    `${about(input)}${have}\n\nTell apart the senses in which the term is used in these sentences: 2 to 6 senses, fewer when the uses don't differ. Give each a short name (2 to 5 words), one line on what the term means in that sense, and the numbers of 1 to 4 sentences that show it most clearly.\n\nJSON: {"senses": [{"name": "…", "about": "…", "examples": [1, 2]}]}\n\nThe sentences:\n\n${sample.map((use, i) => line(use, i + 1)).join("\n")}`,
  );
  const taken = new Set(input.senses.map((sense) => sense.name.toLowerCase()));
  const senses: ProposedSense[] = [];
  for (const entry of arr(answer.senses)) {
    const e = record(entry);
    const name = senseName(str(e.name));
    if (!name || taken.has(name.toLowerCase())) continue;
    const examples = [...new Set(arr(e.examples).map(num))]
      .map((n) => sample[n - 1])
      .filter((use): use is Use => Boolean(use))
      .slice(0, 4)
      .map((use) => kept(use, null));
    if (!examples.length) continue;
    taken.add(name.toLowerCase());
    senses.push({
      name,
      about: str(e.about).replace(/\s+/g, " ").slice(0, 200),
      examples,
    });
    if (input.senses.length + senses.length >= 8) break;
  }
  return { senses, read: sample.length };
}

// ---------- Sorting ----------

/** How many uses one request sorts. */
const SORT_BATCH = 60;

/**
 * Sorts uses by the senses you have: for each use the sense it has, or
 * none. Proposals: they count once you keep them.
 */
export async function sortUses(
  input: ConceptAsk & {
    uses: Use[];
    /** Keys of the proposals you dismissed, not to propose again. */
    dismissed: string[];
  },
): Promise<{ uses: ProposedUse[]; read: number }> {
  if (!input.senses.length) throw new Error(t("Write the senses first."));
  const out = new Set(input.dismissed);
  const todo = input.uses.filter(
    (use) => use.sense === null && !use.missing && !out.has(use.key),
  );
  const runs = batches(todo, Math.max(input.budget - 4000, 2000), SORT_BATCH);
  const names = new Map(
    input.senses.map((sense) => [sense.name.toLowerCase(), sense.name]),
  );
  const senses = input.senses
    .map(
      (sense, i) => `${i + 1}. ${sense.name}${sense.about ? `: ${sense.about}` : ""}`,
    )
    .join("\n");
  const proposed: ProposedUse[] = [];
  for (const [i, run] of runs.entries()) {
    input.progress?.(
      runs.length > 1
        ? t("Sorting uses, part {part} of {parts}", { part: i + 1, parts: runs.length })
        : t("Sorting {count} uses", { count: run.length }),
    );
    const answer = await ask(
      input,
      `${about(input)}\n\nThe senses:\n${senses}\n\nFor each sentence, say in which of these senses the term is used: the sense's number, or 0 when none fits or you can't tell from the sentence.\n\nJSON: {"uses": [{"n": 1, "sense": 2}]}\n\nThe sentences:\n\n${run.map((use, n) => line(use, n + 1)).join("\n")}`,
    );
    const seen = new Set<number>();
    for (const entry of arr(answer.uses)) {
      const e = record(entry);
      const n = num(e.n);
      const use = run[n - 1];
      if (!use || seen.has(n)) continue;
      seen.add(n);
      const at = num(e.sense);
      const sense =
        (at >= 1 ? input.senses[at - 1]?.name : undefined) ??
        names.get(str(e.sense).toLowerCase());
      if (sense) proposed.push({ ...kept(use, sense), sense });
    }
  }
  return { uses: proposed, read: todo.length };
}

// ---------- The same idea in other words ----------

/** A passage search by meaning found, in a source's file. */
export interface FoundPassage {
  file: string;
  page: number | null;
  text: string;
  who: string;
}

/** The most passages the assistant reads for other words. */
export const MOST_PASSAGES = 24;

/**
 * Passages on the same idea that don't use the term: from what search
 * by meaning found, the assistant picks the ones that are about the
 * concept and quotes one sentence of each. Binder checks the quote
 * against the passage. Proposals, as the sorted uses are.
 */
export async function otherWords(
  input: ConceptAsk & {
    passages: FoundPassage[];
    dismissed: string[];
    /** Keys of the uses there are already. */
    known: Set<string>;
  },
): Promise<{ uses: ProposedUse[]; read: number; unchecked: number }> {
  const matcher = matcherOf(input.concept.forms);
  // Only passages that hold none of the forms: the others are uses already.
  const passages = input.passages
    .filter((passage) => !findUses([passage.text], false, matcher).uses.length)
    .slice(0, MOST_PASSAGES);
  if (!passages.length) return { uses: [], read: 0, unchecked: 0 };
  input.progress?.(t("Reading {count} passages", { count: passages.length }));
  const senses = input.senses.length
    ? `\n\nThe senses:\n${input.senses.map((sense, i) => `${i + 1}. ${sense.name}${sense.about ? `: ${sense.about}` : ""}`).join("\n")}`
    : "";
  const answer = await ask(
    input,
    `${about(input)}${senses}\n\nThese passages don't use the term. Pick the ones that are plainly about the same concept in other words. For each, give the passage's number, one sentence of it copied word for word${input.senses.length ? ", and the number of the sense it shows, or 0" : ""}. Leave out passages that only touch on it.\n\nJSON: {"passages": [{"n": 1, "quote": "…"${input.senses.length ? ', "sense": 0' : ""}}]}\n\nThe passages:\n\n${passages.map((passage, i) => `[${i + 1}] ${passage.who}: ${passage.text}`).join("\n\n")}`,
  );
  const out = new Set(input.dismissed);
  const uses: ProposedUse[] = [];
  let unchecked = 0;
  for (const entry of arr(answer.passages)) {
    const e = record(entry);
    const passage = passages[num(e.n) - 1];
    const quote = str(e.quote).replace(/^["“]|["”]$/g, "");
    if (!passage || quote.length < 12) continue;
    // The quote must be in the passage, as the source writes it.
    const at = comparable(passage.text).indexOf(comparable(quote));
    if (at < 0) {
      unchecked++;
      continue;
    }
    const sentence = quote.replace(/\s+/g, " ").trim();
    const key = keyOfUse(passage.file, sentence);
    if (
      out.has(key) ||
      input.known.has(key) ||
      uses.some((use) => keyOfUse(use.file, use.sentence) === key)
    )
      continue;
    uses.push({
      sense: input.senses[num(e.sense) - 1]?.name ?? null,
      file: passage.file,
      page: passage.page,
      sentence,
      otherWords: true,
    });
  }
  return { uses, read: passages.length, unchecked };
}

// ---------- How its use changes ----------

/**
 * A short note on how the use of the term changes over the sources, in
 * the order they were written. Each sentence rests on one use, by its
 * number; a sentence without one is left out.
 */
export async function changeNote(
  input: ConceptAsk & { uses: Use[] },
): Promise<{ change: ChangeSentence[]; read: number; unchecked: number }> {
  const sample = sampleUses(
    input.uses.filter((use) => !use.missing && use.source.date),
    Math.min(SAMPLE, Math.max(20, Math.floor((input.budget - 4000) / 260))),
  );
  if (sample.length < 2)
    throw new Error(t("There are too few dated uses to say how the use changes."));
  input.progress?.(t("Reading {count} uses", { count: sample.length }));
  const answer = await ask(
    input,
    `${about(input)}\n\nWrite a short note on how the use of the term changes from the oldest sources to the newest: 4 to 7 sentences, in the order of time. Each sentence says one thing about one author or period and rests on one sentence of the list: give its number. Say what the sentences show, not what you know of the authors.\n\nJSON: {"note": [{"text": "…", "use": 1}]}\n\nThe sentences, oldest first${input.senses.length ? ", with the sense the researcher gave where there is one" : ""}:\n\n${sample.map((use, i) => `${line(use, i + 1)}${use.sense ? ` {${use.sense}}` : ""}`).join("\n")}`,
  );
  return { ...checkedNote(answer.note, sample), read: sample.length };
}

/** The sentences of a note that rest on a use the assistant read; the others are counted and left out. */
function checkedNote(
  written: unknown,
  sample: Use[],
): { change: ChangeSentence[]; unchecked: number } {
  const change: ChangeSentence[] = [];
  let unchecked = 0;
  for (const entry of arr(written)) {
    const e = record(entry);
    const text = str(e.text ?? e.sentence)
      .replace(/\s*\[\d+\]\s*/g, " ")
      .replace(/\s+([.,;:!?])/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    const use = sample[num(e.use ?? e.n) - 1];
    if (!use) {
      unchecked++;
      continue;
    }
    const who = sourceLabel(use.source.item).who || use.source.item.title;
    change.push({
      text,
      label: hasPlace(use.page, use.source.unit)
        ? `${who}, ${placeMark(use.source.unit, use.page)}`
        : who,
      file: use.source.file,
      page: use.page,
      quote: quoteWords(use.sentence),
    });
    if (change.length >= 8) break;
  }
  if (!change.length)
    throw new Error(
      t("The assistant's note didn't rest on the uses, so Binder left it out."),
    );
  return { change, unchecked };
}

// ---------- How its authors differ ----------

/** What one author's own sources say, for the note that compares them. */
export interface ComparedAuthor {
  name: string;
  /** Your line on what the term means for them. */
  means: string;
  /** Their own uses, the original and the translations. */
  uses: Use[];
}

/**
 * A short note on how the authors that stand side by side differ in
 * their use of the term. Each author gives about as many sentences, so
 * a long book doesn't outweigh a short one; each sentence of the note
 * rests on one of them.
 */
export async function differNote(
  input: ConceptAsk & { authors: ComparedAuthor[] },
): Promise<{ change: ChangeSentence[]; read: number; unchecked: number }> {
  const authors = input.authors
    .map((author) => ({ ...author, uses: author.uses.filter((use) => !use.missing) }))
    .filter((author) => author.uses.length > 0);
  if (authors.length < 2)
    throw new Error(t("It takes two authors who use the term to say how they differ."));
  const room = Math.min(SAMPLE, Math.max(20, Math.floor((input.budget - 4000) / 260)));
  const each = Math.floor(room / authors.length);
  const sample: Use[] = [];
  const parts = authors.map((author) => {
    const from = sample.length;
    sample.push(...sampleUses(author.uses, each));
    const lines = sample
      .slice(from)
      .map(
        (use, i) => `${line(use, from + i + 1)}${use.sense ? ` {${use.sense}}` : ""}`,
      );
    return `${author.name}${author.means ? ` (the researcher's own line: ${author.means})` : ""}:\n${lines.join("\n")}`;
  });
  input.progress?.(t("Reading {count} uses", { count: sample.length }));
  const answer = await ask(
    input,
    `${about(input)}\n\nWrite a short note on how these authors differ in what they mean by the term, and where they agree: ${authors.map((author) => author.name).join(", ")}. 3 to 7 sentences. Name the author in each sentence. Each sentence rests on one sentence of the list: give its number. Some sentences are translations: compare what is said, not the choice of an English word. Say what the sentences show, not what you know of the authors.\n\nJSON: {"note": [{"text": "…", "use": 1}]}\n\nThe sentences by author${input.senses.length ? ", with the sense the researcher gave where there is one" : ""}:\n\n${parts.join("\n\n")}`,
  );
  return { ...checkedNote(answer.note, sample), read: sample.length };
}

// ---------- Keeping and dismissing ----------

const same = (a: KeptUse, key: string) => keyOfUse(a.file, a.sentence) === key;

/** The assistant's file without a proposed use: kept or dismissed. */
export const withoutProposedUse = (note: ConceptNote, key: string): ConceptNote => ({
  ...note,
  uses: note.uses.filter((use) => !same(use, key)),
});

/** The assistant's file without a proposed sense. */
export const withoutProposedSense = (note: ConceptNote, name: string): ConceptNote => ({
  ...note,
  senses: note.senses.filter((sense) => sense.name !== name),
});

/** The key a proposal is kept or dismissed by. */
export const proposalKey = (use: KeptUse) => keyOfUse(use.file, use.sentence);
