import { t, tn } from "@scholarkit/i18n";
import { isOwnPage, shortName, type Author, type Authors } from "./authors";
import {
  joinVocabularies,
  senseCounts,
  vocabularyOf,
  wordsNear,
  type AuthorNote,
  type ConceptSource,
  type ConceptUses,
  type NearWord,
  type Use,
} from "./concepts";
import { startYear } from "./dates";
import { languageName, languageOfPages } from "./text-language";

/**
 * A concept by author: the same uses as over time, set side by side for
 * the people who wrote the sources. Only the pages an author wrote count
 * for them, so a translator's introduction doesn't.
 */

/** The language of a source: what its item says, or what its text shows. */
export const languageOf = (source: ConceptSource) =>
  source.item.language || languageOfPages(source.pages);

/** A use on a page the author wrote, in a source that has any language. */
export const isOwnUse = (use: Use) => isOwnPage(use.source.item, use.page);

/** An author's sources in one language: the original, or one translation. */
export interface Wording {
  language: string;
  /** Who translated them; empty for the original, or when the item doesn't say. */
  translators: string[];
  /** Whether it is the original: known once another text says who translated it. */
  original: boolean;
  /** The forms found in them with how often, the most used first. */
  forms: Array<{ form: string; count: number }>;
  sources: ConceptSource[];
  uses: Use[];
}

/** What a concept is for one author. */
export interface AuthorColumn {
  author: Author;
  /** Your line on what the term means for them, and the forms only they have. */
  note: AuthorNote | null;
  /** Their sources with text, also those without the term. */
  sources: ConceptSource[];
  /** Their own uses, the oldest source first. */
  uses: Use[];
  /** Uses in their sources on pages someone else wrote. */
  outside: number;
  /** The first and last year their sources with the term were written. */
  first: number | null;
  last: number | null;
  /** The original first, then the translations, the most uses first. */
  wordings: Wording[];
  /** How many uses each sense has; `null` counts the ones not sorted. */
  senses: Map<string | null, number>;
}

const wordingKey = (source: ConceptSource) =>
  JSON.stringify([languageOf(source), source.item.translators]);

function wordingsOf(sources: ConceptSource[], uses: Use[]): Wording[] {
  const wordings = new Map<string, Wording>();
  for (const source of sources) {
    const key = wordingKey(source);
    const known = wordings.get(key);
    if (known) known.sources.push(source);
    else
      wordings.set(key, {
        language: languageOf(source),
        translators: source.item.translators,
        original: false,
        forms: [],
        sources: [source],
        uses: [],
      });
  }
  // An item without a translator may be a translation nobody filled in: two of them
  // in two languages can't both be the original.
  const plain = [...wordings.values()].filter((wording) => !wording.translators.length);
  if (plain.length === 1 && wordings.size > 1) plain[0].original = true;
  const byPath = new Map<string, Wording>();
  for (const wording of wordings.values())
    for (const source of wording.sources) byPath.set(source.item.path, wording);
  for (const use of uses) {
    const wording = byPath.get(use.source.item.path);
    if (!wording) continue;
    wording.uses.push(use);
    if (use.form === null) continue;
    const form = wording.forms.find((entry) => entry.form === use.form);
    if (form) form.count++;
    else wording.forms.push({ form: use.form, count: 1 });
  }
  for (const wording of wordings.values())
    wording.forms.sort((a, b) => b.count - a.count || a.form.localeCompare(b.form));
  return [...wordings.values()].sort(
    (a, b) =>
      Number(a.translators.length > 0) - Number(b.translators.length > 0) ||
      b.uses.length - a.uses.length ||
      a.language.localeCompare(b.language),
  );
}

/**
 * The uses of a concept by author, for everyone with at least one, the
 * oldest first; authors without a date last. A source by two authors
 * counts for both.
 */
export function columnsOf(
  found: ConceptUses,
  authors: Authors,
  notes: AuthorNote[],
): AuthorColumn[] {
  const sources = new Map<string, ConceptSource[]>();
  for (const { source } of found.sources)
    for (const name of authors.byItem.get(source.item.path) ?? []) {
      const list = sources.get(name);
      if (list) list.push(source);
      else sources.set(name, [source]);
    }
  const uses = new Map<string, Use[]>();
  const outside = new Map<string, number>();
  for (const use of found.uses)
    for (const name of authors.byItem.get(use.source.item.path) ?? []) {
      if (!isOwnUse(use)) {
        outside.set(name, (outside.get(name) ?? 0) + 1);
        continue;
      }
      const list = uses.get(name);
      if (list) list.push(use);
      else uses.set(name, [use]);
    }
  const columns: AuthorColumn[] = [];
  for (const author of authors.list) {
    const own = uses.get(author.name);
    if (!own) continue;
    const mine = sources.get(author.name) ?? [];
    const years = own.flatMap((use) =>
      use.source.date ? [startYear(use.source.date)] : [],
    );
    columns.push({
      author,
      note: notes.find((note) => note.name === author.name) ?? null,
      sources: mine,
      uses: own,
      outside: outside.get(author.name) ?? 0,
      first: years.length ? Math.min(...years) : null,
      last: years.length ? Math.max(...years) : null,
      wordings: wordingsOf(mine, own),
      senses: senseCounts(own),
    });
  }
  return columns.sort(
    (a, b) =>
      (a.first ?? Infinity) - (b.first ?? Infinity) ||
      a.author.short.localeCompare(b.author.short),
  );
}

/** The most authors that stand side by side. */
export const MOST_COLUMNS = 4;

/**
 * The columns that show: the authors you picked, or the ones with the
 * most uses, in the order they wrote.
 */
export function shownColumns(
  columns: AuthorColumn[],
  picked: string[] | null,
): AuthorColumn[] {
  if (picked) {
    const mine = columns.filter((column) => picked.includes(column.author.name));
    if (mine.length) return mine.slice(0, MOST_COLUMNS);
  }
  if (columns.length <= MOST_COLUMNS) return columns;
  const most = new Set(
    [...columns]
      .sort((a, b) => b.uses.length - a.uses.length)
      .slice(0, MOST_COLUMNS - 1),
  );
  return columns.filter((column) => most.has(column));
}

/** “French, original”, “English, tr. Cole”; only the language where the item says no more. */
export function wordingLabel(wording: Wording): string {
  const language = wording.language ? languageName(wording.language) : t("Text");
  if (wording.translators.length)
    return t("{language}, tr. {names}", {
      language,
      names: wording.translators.map(shortName).join(", "),
    });
  return wording.original ? t("{language}, original", { language }) : language;
}

/**
 * The words that lean to the term in an author's own sentences, by
 * language, against the rest of their text in it. Counting the words
 * of a book takes a moment: the page has them counted first.
 */
export function wordsBy(
  column: AuthorColumn,
  limit = 5,
): Array<{
  wording: Wording;
  words: NearWord[];
}> {
  return column.wordings
    .map((wording) => ({
      wording,
      words: wordsNear(
        wording.uses,
        joinVocabularies(wording.sources.map((source) => vocabularyOf(source.pages))),
        limit,
      ),
    }))
    .filter((entry) => entry.words.length > 0);
}

/** An author on the Authors page. */
export interface AuthorSummary {
  author: Author;
  /** The first and last year they wrote in, by their sources' dates. */
  first: number | null;
  last: number | null;
  /** The languages of their sources, the most first, as codes. */
  languages: string[];
  /** The concepts with a use in their own text, the most used first. */
  concepts: Array<{ name: string; uses: number }>;
}

/** The authors with what their sources hold. `found` has the uses of each concept, by name. */
export function authorSummaries(
  authors: Authors,
  sources: ConceptSource[],
  yearOf: (author: Author) => number[],
  found: Array<{ name: string; uses: ConceptUses }>,
): AuthorSummary[] {
  const texts = new Map(sources.map((source) => [source.item.path, source]));
  const counts = new Map<string, Map<string, number>>();
  for (const concept of found)
    for (const use of concept.uses.uses) {
      if (!isOwnUse(use)) continue;
      for (const name of authors.byItem.get(use.source.item.path) ?? []) {
        let mine = counts.get(name);
        if (!mine) counts.set(name, (mine = new Map()));
        mine.set(concept.name, (mine.get(concept.name) ?? 0) + 1);
      }
    }
  return authors.list.map((author) => {
    const years = yearOf(author);
    const languages = new Map<string, number>();
    for (const item of author.items) {
      const source = texts.get(item.path);
      const language = item.language || (source ? languageOf(source) : "");
      if (language) languages.set(language, (languages.get(language) ?? 0) + 1);
    }
    return {
      author,
      first: years.length ? Math.min(...years) : null,
      last: years.length ? Math.max(...years) : null,
      languages: [...languages].sort((a, b) => b[1] - a[1]).map(([code]) => code),
      concepts: [...(counts.get(author.name) ?? [])]
        .map(([name, uses]) => ({ name, uses }))
        .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name)),
    };
  });
}

/** “Its author wrote pages 7 to 244; 27 uses are on other pages.” */
export const outsideText = (count: number, short: string) =>
  tn(
    count,
    "{count} use is on pages {name} didn't write, such as an introduction. It doesn't count for {name}.",
    "{count} uses are on pages {name} didn't write, such as an introduction. They don't count for {name}.",
    { name: short },
  );

/** An author in a concept's Markdown export: how much they use it, your line and their words. */
export function authorLine(column: AuthorColumn): string {
  const means = column.note?.means ? `: ${column.note.means}` : "";
  const words = column.wordings
    .filter((wording) => wording.forms.length)
    .map(
      (wording) =>
        `  - ${wordingLabel(wording)}: ${wording.forms
          .map(({ form, count }) => `${form} (${count})`)
          .join(", ")}`,
    );
  return [`**${column.author.name}** (${column.uses.length})${means}`, ...words].join(
    "\n",
  );
}

/** What a concept's CSV says beside each use where it is compared by author; headings in English. */
export const AUTHOR_CELLS: Array<{ heading: string; cell: (use: Use) => string }> = [
  { heading: "language", cell: (use) => languageOf(use.source) },
  { heading: "translator", cell: (use) => use.source.item.translators.join("; ") },
  { heading: "by the author", cell: (use) => (isOwnUse(use) ? "yes" : "no") },
];
