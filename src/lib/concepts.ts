import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import {
  formatProperties,
  parseProperties,
  type Property,
} from "@scholarkit/editor/lib/properties";
import { baseName, join, parentOf, type Project } from "@scholarkit/editor/lib/paths";
import {
  readExtract,
  extractPathOf,
  withExtractPages,
} from "@scholarkit/search/extract";
import { authorsShort, BINDER_FILE, fileNameFor, indexKind, type Item } from "./binder";
import {
  dateKey,
  dateLabel,
  dateText,
  parseDate,
  startYear,
  type EdtfDate,
} from "./dates";
import {
  hasPlace,
  matchKey,
  placeHref,
  placeMark,
  placeOfHref,
  unitOf,
  type Unit,
} from "./highlights";
import { isPaged, isReadable, type TextIndex } from "./text";
import { t } from "@scholarkit/i18n";

/**
 * Concepts: a term followed through every source of a binder, in the
 * order the sources were written. A concept is a file in `concepts/`
 * with the forms to look for and your notes; the uses are found again in
 * the sources' text each time, and only what you decided about them is
 * written, next to the concept. `docs/format.md` describes the files.
 */

/** The folder concepts are written to. */
export const CONCEPTS = "concepts";
/** The most senses a concept has: one color each, and no more colors can be told apart. */
export const MOST_SENSES = 8;

/** A concept's name as Binder keeps it: the name of its file. Empty when nothing is left. */
export function conceptName(wanted: string): string {
  const cleaned = wanted
    .replace(/[[\]|#^*]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? fileNameFor(cleaned) : "";
}

export const conceptPathFor = (name: string) => join(CONCEPTS, `${name}.md`);
/** What you decided about a concept's uses: `<concept>.uses.md`. */
export const usesPathOf = (conceptPath: string) =>
  conceptPath.replace(/\.md$/i, "") + ".uses.md";
export const isUsesPath = (path: string) => /\.uses\.md$/i.test(path);

/** A concept's file, read. */
export interface ConceptFile {
  name: string;
  path: string;
  /** One line on what the term means. */
  about: string;
  /** The spellings, endings and translations to look for. */
  forms: string[];
  /** Phrases in which the word means something else. */
  leaveOut: string[];
  /** Your notes: the file's body. */
  markdown: string;
}

const textOf = (properties: Property[], key: string) => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  if (!found || found.kind === "raw") return "";
  return found.kind === "list" ? found.value.join(", ") : String(found.value).trim();
};

const listOf = (properties: Property[], key: string) => {
  const found = properties.find((p) => p.kind !== "raw" && p.key === key);
  if (!found || found.kind === "raw") return [];
  if (found.kind === "list") return found.value.map((v) => v.trim()).filter(Boolean);
  const one = String(found.value).trim();
  return one ? [one] : [];
};

/**
 * A form or a left-out phrase as Binder keeps it: on one line, without
 * what ends a list in the front matter. A `*` stays only at the end of a word.
 */
export function formText(wanted: string): string {
  return wanted
    .replace(/[[\],"“”]/g, " ")
    .replace(/\*+(?=[\p{L}\p{N}])/gu, "")
    .replace(/\*+/g, "*")
    .replace(/\s+\*/g, "*")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

const sameForm = (a: string, b: string) => foldPhrase(a) === foldPhrase(b);

/** Forms with each kept once, as written first. */
export function uniqueForms(forms: string[]): string[] {
  const kept: string[] = [];
  for (const form of forms.map(formText))
    if (form.replace(/\*/g, "") && !kept.some((other) => sameForm(other, form)))
      kept.push(form);
  return kept;
}

export function readConceptFile(path: string, source: string): ConceptFile {
  const page = readPage(source);
  const properties = parseProperties(page.properties);
  return {
    name: baseName(path).replace(/\.md$/i, ""),
    path,
    about: textOf(properties, "about"),
    forms: uniqueForms(listOf(properties, "forms")),
    leaveOut: uniqueForms(listOf(properties, "leave-out")),
    markdown: page.markdown,
  };
}

/** Every concept of a binder, by name. */
export function conceptFiles(project: Project): ConceptFile[] {
  return Object.entries(project.pages)
    .filter(([path, source]) => path !== BINDER_FILE && indexKind(source) === "concept")
    .map(([path, source]) => readConceptFile(path, source))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** What can change in a concept's file. */
export interface ConceptChanges {
  about?: string;
  forms?: string[];
  leaveOut?: string[];
  markdown?: string;
}

const OWN_KEYS = new Set(["kind", "about", "forms", "leave-out"]);

/** A concept's file. Lines of its front matter Binder doesn't know stay as written. */
export function writeConceptFile(
  previous: string | undefined,
  changes: ConceptChanges,
): string {
  const page = readPage(previous ?? "");
  const before = parseProperties(page.properties);
  const rest = before.filter((p) => p.kind === "raw" || !OWN_KEYS.has(p.key));
  const about = (changes.about ?? textOf(before, "about")).replace(/\s+/g, " ").trim();
  const forms = uniqueForms(changes.forms ?? listOf(before, "forms"));
  const leaveOut = uniqueForms(changes.leaveOut ?? listOf(before, "leave-out"));
  const own: Property[] = [{ kind: "text", key: "kind", value: "concept" }];
  if (about) own.push({ kind: "text", key: "about", value: about });
  if (forms.length) own.push({ kind: "list", key: "forms", value: forms });
  if (leaveOut.length) own.push({ kind: "list", key: "leave-out", value: leaveOut });
  return writePage({
    title: "",
    properties: formatProperties([...own, ...rest]),
    markdown: changes.markdown ?? page.markdown,
  });
}

// ---------- Finding uses ----------

const folded = new Map<string, string>();

/**
 * A word as forms are compared: lower case, without accents and
 * breathings, the long s as s and ligatures as their letters. “Aretē”
 * and “arete” are one word, and so are “ἀρετή” and “αρετη”.
 */
export function fold(word: string): string {
  const known = folded.get(word);
  if (known !== undefined) return known;
  const value = word
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/ς/g, "σ")
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/ß/g, "ss");
  if (folded.size > 200_000) folded.clear();
  folded.set(word, value);
  return value;
}

/** A word in a text. */
export const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;

/** A form's words as they are compared, with spaces between: its key. */
function foldPhrase(form: string): string {
  const star = form.trim().endsWith("*") ? "*" : "";
  return (form.match(WORD) ?? []).map(fold).join(" ") + star;
}

interface Pattern {
  /** The form as it is listed. */
  form: string;
  words: string[];
  /** Whether the last word takes any ending. */
  open: boolean;
}

function patternOf(form: string): Pattern | null {
  const words = (form.match(WORD) ?? []).map(fold);
  if (!words.length) return null;
  return { form, words, open: form.trim().endsWith("*") };
}

/** The forms to look for and the phrases to leave out, ready to compare. */
export interface Matcher {
  /** Changes when what is looked for does. */
  key: string;
  forms: Pattern[];
  leaveOut: Pattern[];
  /** Finds a page that may hold a form, in its folded text. */
  hint: RegExp | null;
}

export const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function matcherOf(forms: string[], leaveOut: string[] = []): Matcher {
  const patterns = (list: string[]) =>
    uniqueForms(list)
      .map(patternOf)
      .filter((p): p is Pattern => p !== null);
  const found = patterns(forms);
  const firsts = [...new Set(found.map((p) => p.words[0]))];
  return {
    key: JSON.stringify([
      found.map((p) => [p.words, p.open]),
      patterns(leaveOut).map((p) => [p.words, p.open]),
    ]),
    forms: found,
    leaveOut: patterns(leaveOut),
    hint: firsts.length
      ? new RegExp(
          `(?:^|[^\\p{L}\\p{N}])(?:${firsts.map(escapeRegExp).join("|")})`,
          "u",
        )
      : null,
  };
}

/** Words broken over a line, joined: “vir- tue”. “pre- and post-war” stays as it is. */
const unbreak = (text: string) =>
  text.replace(
    /(\p{L})[-\u00ad]\s+(?!(?:and|or|und|oder|en|of|et|ou|y|o|e)\b)(\p{Ll})/gu,
    "$1$2",
  );

/** Short words that end in a point without ending a sentence: “p. 36”, “St. Thomas”, “J. S. Mill”, “i.e.”. */
const SHORT =
  "pp? cf vol nr st mr mrs ms dr prof ch ca fig eds? vgl bzw usw etc viz sc ibid op cit"
    .split(" ")
    .map((word) => `[${word[0]}${word[0].toUpperCase()}]${word.slice(1)}`)
    .join("|");
const SENTENCE_END = new RegExp(
  `(?<=[.!?…]["”’)\\]]?)(?<!(?<![\\p{L}\\p{N}])(?:\\p{L}|${SHORT})\\.)\\s+(?=["“‘(]?[\\p{Lu}\\d])`,
  "u",
);

/** Sentences of a page: cut after . ! ? and a space before a capital, a digit or a quote. */
export function sentencesOf(text: string): string[] {
  return unbreak(text.replace(/\u00ad/g, "").replace(/\s+/g, " "))
    .trim()
    .split(SENTENCE_END)
    .filter(Boolean);
}

/** The longest sentence a use shows; a longer one is cut around the form. */
const LONGEST = 360;

export interface Token {
  word: string;
  start: number;
  end: number;
}

/** The words of a sentence as they are compared, with where they stand. */
export function tokensOf(sentence: string): Token[] {
  const tokens: Token[] = [];
  for (const match of sentence.matchAll(WORD))
    tokens.push({
      word: fold(match[0]),
      start: match.index,
      end: match.index + match[0].length,
    });
  return tokens;
}

/** How many tokens a pattern takes at `at`; 0 when it isn't there. */
function takes(pattern: Pattern, tokens: Token[], at: number): number {
  const { words, open } = pattern;
  if (at + words.length > tokens.length) return 0;
  for (let i = 0; i < words.length; i++) {
    const word = tokens[at + i].word;
    const last = i === words.length - 1;
    if (last && open ? !word.startsWith(words[i]) : word !== words[i]) return 0;
  }
  return words.length;
}

/** A use as it is found in a source's text: one sentence that holds a form. */
export interface FoundUse {
  /** The page in a PDF or chapter in an e-book, from 1; null in a web page. */
  page: number | null;
  /** The sentence, on one line; a long one is cut around the form. */
  sentence: string;
  /** The form that found it, as it is listed. */
  form: string;
  /** Where the form is in the sentence: its first and one past its last character. */
  mark: [number, number];
  /** The sentence's words but the forms, as they are compared: for the words it appears with. */
  near: string[];
}

export interface Found {
  uses: FoundUse[];
  /** How often each left-out phrase kept a form from counting, by the phrase as listed. */
  leftOut: Record<string, number>;
}

/** Cuts a long sentence to the words around the form. */
export function around(
  sentence: string,
  mark: [number, number],
): [string, [number, number]] {
  if (sentence.length <= LONGEST) return [sentence, mark];
  const room = LONGEST - (mark[1] - mark[0]);
  let from = Math.max(0, mark[0] - Math.floor(room / 2));
  const to = Math.min(sentence.length, from + LONGEST);
  from = Math.max(0, to - LONGEST);
  // Whole words only: the cut moves in to the nearest space.
  const start = from === 0 ? 0 : sentence.indexOf(" ", from) + 1;
  const end = to === sentence.length ? to : sentence.lastIndexOf(" ", to);
  const safeStart = start > mark[0] ? from : start;
  const safeEnd = end < mark[1] ? to : end;
  return [
    sentence.slice(safeStart, safeEnd),
    [mark[0] - safeStart, mark[1] - safeStart],
  ];
}

/** The uses in a source's text, by page, in the order they stand. */
export function findUses(pages: string[], paged: boolean, matcher: Matcher): Found {
  const uses: FoundUse[] = [];
  const leftOut: Record<string, number> = {};
  if (!matcher.hint) return { uses, leftOut };
  pages.forEach((text, index) => {
    if (!text || !matcher.hint!.test(foldText(text))) return;
    const seen = new Set<string>();
    for (const sentence of sentencesOf(text)) {
      const tokens = tokensOf(sentence);
      // Tokens inside a left-out phrase don't count.
      const out = new Set<number>();
      for (let at = 0; at < tokens.length; at++)
        for (const phrase of matcher.leaveOut) {
          const n = takes(phrase, tokens, at);
          if (!n) continue;
          let masks = false;
          for (let i = at; i < at + n; i++) {
            if (!masks && matcher.forms.some((form) => takes(form, tokens, i)))
              masks = true;
            out.add(i);
          }
          if (masks) leftOut[phrase.form] = (leftOut[phrase.form] ?? 0) + 1;
        }
      let first: { form: Pattern; at: number; n: number } | null = null;
      const taken = new Set<number>();
      for (let at = 0; at < tokens.length; at++) {
        if (out.has(at)) continue;
        for (const form of matcher.forms) {
          const n = takes(form, tokens, at);
          if (!n) continue;
          first ??= { form, at, n };
          for (let i = at; i < at + n; i++) taken.add(i);
          break;
        }
      }
      if (!first) continue;
      const mark: [number, number] = [
        tokens[first.at].start,
        tokens[first.at + first.n - 1].end,
      ];
      const [shown, shownMark] = around(sentence, mark);
      // The same sentence twice on a page, as in a running head, is one use.
      const key = matchKey(shown);
      if (seen.has(key)) continue;
      seen.add(key);
      uses.push({
        page: paged ? index + 1 : null,
        sentence: shown,
        form: first.form.form,
        mark: shownMark,
        near: tokens.filter((_, i) => !taken.has(i)).map((token) => token.word),
      });
    }
  });
  return { uses, leftOut };
}

/** A whole text folded at once, to see quickly whether a form may be in it. */
export const foldText = (text: string) =>
  unbreak(text)
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/ς/g, "σ")
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/ß/g, "ss");

// ---------- The sources and when they were written ----------

/** A source a concept is followed through: an item with text Binder can read. */
export interface ConceptSource {
  item: Item;
  file: string;
  /** Its text, by page. */
  pages: string[];
  paged: boolean;
  unit: Unit;
  /** When it was written: `dated`, or else the year it was published; null without either. */
  date: EdtfDate | null;
  /** Whether the date is `dated`: when the source itself was written. */
  dated: boolean;
}

/** When a source was written, as far as the item says. */
export function sourceDate(item: Item): { date: EdtfDate | null; dated: boolean } {
  const dated = parseDate(item.dated);
  if (dated) return { date: dated, dated: true };
  const year = /^\s*(-?\d{1,4})\b/.exec(item.year)?.[1];
  const published = year
    ? parseDate(
        (year.startsWith("-") ? "-" : "") + year.replace("-", "").padStart(4, "0"),
      )
    : null;
  return { date: published, dated: false };
}

const scans = new WeakMap<string[], Map<string, string[]>>();

/**
 * The sources of a binder with the text Binder keeps of them: PDFs,
 * e-books, kept web pages and scans it recognized. Notes, highlights,
 * interviews and pictures aren't sources here. Oldest first; sources
 * without a date last.
 */
export function conceptSources(
  project: Project,
  items: Item[],
  text: TextIndex | null,
): ConceptSource[] {
  const sources: ConceptSource[] = [];
  for (const item of items) {
    const file = item.file;
    if (!file || !isReadable(file)) continue;
    const own = text?.[file]?.pages;
    const extract = project.pages[extractPathOf(file)];
    let pages = own;
    if (extract) {
      // A scan read on our server has its text in a file next to it.
      const holder = own ?? NO_PAGES;
      let known = scans.get(holder);
      if (!known) scans.set(holder, (known = new Map()));
      pages = known.get(extract);
      if (!pages) {
        pages = withExtractPages(own, readExtract(extract)?.pages) ?? [];
        known.set(extract, pages);
      }
    }
    if (!pages?.some(Boolean)) continue;
    sources.push({
      item,
      file,
      pages,
      paged: isPaged(file),
      unit: unitOf(file),
      ...sourceDate(item),
    });
  }
  return sources.sort(bySourceDate);
}
const NO_PAGES: string[] = [];

const bySourceDate = (a: ConceptSource, b: ConceptSource) =>
  (a.date ? dateKey(a.date) : Infinity) - (b.date ? dateKey(b.date) : Infinity) ||
  a.item.title.localeCompare(b.item.title);

/** A source as a use cites it: “Aristotle, Nicomachean Ethics”. */
export function sourceLabel(item: Item): { who: string; title: string } {
  return { who: authorsShort(item.authors), title: item.title };
}

// ---------- What you decided: senses and sorted uses ----------

export interface Sense {
  name: string;
  /** One line on what the term means in this sense. */
  about: string;
}

/** A use you decided something about, as its line in the uses file has it. */
export interface KeptUse {
  /** The sense you gave it; null for a passage you kept without one. */
  sense: string | null;
  /** The source's file, as a path in the binder. */
  file: string;
  page: number | null;
  sentence: string;
  /** A passage on the same idea that holds none of the forms. */
  otherWords?: boolean;
}

/** What a concept means for one author, and the words only they have for it. */
export interface AuthorNote {
  /** The author, by the name of their page. */
  name: string;
  /** Your line on what the term means for them. */
  means: string;
  /** Forms that count in their sources alone. */
  forms: string[];
}

export interface UsesFile {
  senses: Sense[];
  authors: AuthorNote[];
  /** Uses with a sense, and passages in other words you kept. */
  uses: KeptUse[];
  /** Uses you left out: they don't count. */
  leftOut: KeptUse[];
  /** Keys of the assistant's proposals you dismissed, so they aren't proposed again. */
  dismissed: string[];
  /** Lines Binder doesn't know, kept as written. */
  other: string[];
}

export const EMPTY_USES: UsesFile = {
  senses: [],
  authors: [],
  uses: [],
  leftOut: [],
  dismissed: [],
  other: [],
};

/** A sense's name as Binder keeps it: on one line, without what ends it in the file. */
export function senseName(wanted: string): string {
  return wanted
    .replace(/[·*[\]“”]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

const USE_LINE =
  /^[-*] (?:\*\*(.+?)\*\* · )?\[([^\]]*)\]\(([^()\s]+)\)( · other words)? · “(.*)”\s*$/;
const SENSE_LINE = /^[-*] \*\*(.+?)\*\*(?: · (.*))?$/;
/** Under an author's line: “  - forms: indépendance, indépendant*”. */
const FORMS_LINE = /^\s+[-*] forms: (.+)$/;

export function readUseLine(line: string, dir: string): KeptUse | null {
  const found = USE_LINE.exec(line);
  if (!found) return null;
  const place = placeOfHref(dir, found[3]);
  if (!place) return null;
  return {
    sense: found[1] ? senseName(found[1]) : null,
    file: place.file,
    page: place.page,
    sentence: found[5],
    ...(found[4] ? { otherWords: true } : {}),
  };
}

/** A use's line: its sense, a link to its place in the source and its sentence. */
export function useLine(use: KeptUse, dir: string): string {
  const unit = unitOf(use.file);
  const label = hasPlace(use.page, unit) ? placeMark(unit, use.page) : "passage";
  const href = placeHref(dir, { file: use.file, page: use.page, highlight: null });
  return `- ${use.sense ? `**${use.sense}** · ` : ""}[${label}](${href})${use.otherWords ? " · other words" : ""} · “${oneLine(use.sentence)}”`;
}

type Section = "senses" | "authors" | "uses" | "left-out" | null;
const SECTIONS: Record<string, Section> = {
  senses: "senses",
  authors: "authors",
  uses: "uses",
  "left out": "left-out",
};

/** Reads the uses file of a concept at `conceptPath`. */
export function readUses(source: string | undefined, conceptPath: string): UsesFile {
  if (!source) return EMPTY_USES;
  const page = readPage(source);
  const dir = parentOf(conceptPath);
  const file: UsesFile = {
    senses: [],
    authors: [],
    uses: [],
    leftOut: [],
    dismissed: listOf(parseProperties(page.properties), "dismissed"),
    other: [],
  };
  let section: Section = null;
  for (const line of page.markdown.split("\n")) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      section = SECTIONS[heading[1].toLowerCase()] ?? null;
      if (!section) file.other.push(line);
      continue;
    }
    if (!line.trim()) continue;
    if (section === "senses") {
      const sense = SENSE_LINE.exec(line);
      const name = sense ? senseName(sense[1]) : "";
      if (name && !file.senses.some((other) => other.name === name)) {
        file.senses.push({ name, about: oneLine(sense![2] ?? "") });
        continue;
      }
    } else if (section === "authors") {
      const forms = FORMS_LINE.exec(line);
      const last = file.authors[file.authors.length - 1];
      if (forms && last) {
        last.forms = uniqueForms([...last.forms, ...forms[1].split(",")]);
        continue;
      }
      const author = SENSE_LINE.exec(line);
      const name = author ? conceptName(author[1]) : "";
      if (name && !file.authors.some((other) => other.name === name)) {
        file.authors.push({ name, means: oneLine(author![2] ?? ""), forms: [] });
        continue;
      }
    } else if (section) {
      const use = readUseLine(line, dir);
      if (use) {
        (section === "uses" ? file.uses : file.leftOut).push(use);
        continue;
      }
    }
    file.other.push(line);
  }
  // A use names a sense that is listed, or none.
  const names = new Set(file.senses.map((sense) => sense.name));
  file.uses = file.uses.map((use) =>
    use.sense && !names.has(use.sense) ? { ...use, sense: null } : use,
  );
  return file;
}

/** Whether nothing is decided: the file can go. */
export const noUses = (file: UsesFile) =>
  !file.senses.length &&
  !file.authors.length &&
  !file.uses.length &&
  !file.leftOut.length &&
  !file.dismissed.length &&
  !file.other.length;

/** Writes the uses file of a concept at `conceptPath`. */
export function writeUses(
  file: UsesFile,
  conceptPath: string,
  previous?: string,
): string {
  const dir = parentOf(conceptPath);
  const before = parseProperties(readPage(previous ?? "").properties).filter(
    (p) => p.kind === "raw" || (p.key !== "dismissed" && p.key !== "concept"),
  );
  const properties: Property[] = [
    {
      kind: "text",
      key: "concept",
      value: baseName(conceptPath).replace(/\.md$/i, ""),
    },
    ...(file.dismissed.length
      ? [
          {
            kind: "list" as const,
            key: "dismissed",
            value: file.dismissed.slice(-2000),
          },
        ]
      : []),
    ...before,
  ];
  const parts: string[] = [];
  if (file.senses.length)
    parts.push(
      "## Senses",
      file.senses
        .map(
          (sense) =>
            `- **${sense.name}**${sense.about ? ` · ${oneLine(sense.about)}` : ""}`,
        )
        .join("\n"),
    );
  if (file.authors.length)
    parts.push(
      "## Authors",
      file.authors
        .map((author) =>
          [
            `- **${author.name}**${author.means ? ` · ${oneLine(author.means)}` : ""}`,
            ...(author.forms.length ? [`  - forms: ${author.forms.join(", ")}`] : []),
          ].join("\n"),
        )
        .join("\n"),
    );
  // Kept uses with a sense that isn't listed any more lose it; ones kept only for a sense go.
  const names = new Set(file.senses.map((sense) => sense.name));
  const uses = file.uses
    .map((use) => (use.sense && !names.has(use.sense) ? { ...use, sense: null } : use))
    .filter((use) => use.sense || use.otherWords);
  if (uses.length)
    parts.push("## Uses", uses.map((use) => useLine(use, dir)).join("\n"));
  if (file.leftOut.length)
    parts.push(
      "## Left out",
      file.leftOut.map((use) => useLine({ ...use, sense: null }, dir)).join("\n"),
    );
  if (file.other.length) parts.push(file.other.join("\n"));
  return writePage({
    title: "",
    properties: formatProperties(properties),
    markdown: parts.length ? `${parts.join("\n\n")}\n` : "",
  });
}

/** A short key for a sentence in a file: how a decision finds its use again. */
export function keyOfUse(file: string, sentence: string): string {
  let hash = 0x811c9dc5;
  for (const char of `${file}\n${matchKey(sentence)}`) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(7, "0");
}

// ---------- The uses of a concept, with what you decided ----------

/** One use on a concept's page. */
export interface Use {
  /** Unique on the page. */
  id: string;
  /** Its sentence in its file: what a decision is kept by. */
  key: string;
  source: ConceptSource;
  page: number | null;
  sentence: string;
  /** The form that found it; null for a passage in other words. */
  form: string | null;
  mark: [number, number] | null;
  near: string[];
  /** The sense you gave it. */
  sense: string | null;
  /** A passage on the same idea in other words, kept. */
  otherWords: boolean;
  /** Kept, but not in the source's text as it is now. */
  missing: boolean;
  /** What the assistant proposes for it, until you keep or dismiss it. */
  proposed?: { sense: string | null };
}

export interface ConceptUses {
  uses: Use[];
  /** How many uses each form found, by the form as listed. */
  forms: Record<string, number>;
  /** How often each left-out phrase kept a form from counting. */
  leftOut: Record<string, number>;
  /** The uses you left out one by one. */
  hidden: Use[];
  /** The sources, with how many uses each has; all of them, also those with none. */
  sources: Array<{ source: ConceptSource; uses: number }>;
}

const found = new WeakMap<string[], Map<string, Found>>();

/** Whether a source's uses are worked out already. */
export const hasFound = (source: ConceptSource, matcher: Matcher) =>
  Boolean(found.get(source.pages)?.has(matcher.key));

/** The uses in one source, kept while its text and the forms stay the same. */
export function usesIn(source: ConceptSource, matcher: Matcher): Found {
  let known = found.get(source.pages);
  if (!known) found.set(source.pages, (known = new Map()));
  let result = known.get(matcher.key);
  if (!result) {
    if (known.size > 40) known.clear();
    result = findUses(source.pages, source.paged, matcher);
    known.set(matcher.key, result);
  }
  return result;
}

/**
 * What to look for in each source: the concept's forms, and in an
 * author's sources also the ones only they have. `authorsOf` gives the
 * authors of a source; without it every source is looked through for the same.
 */
export function matchersOf(
  concept: Pick<ConceptFile, "forms" | "leaveOut">,
  notes: AuthorNote[],
  authorsOf?: (source: ConceptSource) => string[],
): (source: ConceptSource) => Matcher {
  const made = new Map<string, Matcher>();
  const get = (forms: string[]) => {
    const key = forms.join("\n");
    let matcher = made.get(key);
    if (!matcher)
      made.set(
        key,
        (matcher = matcherOf([...concept.forms, ...forms], concept.leaveOut)),
      );
    return matcher;
  };
  const own = new Map(
    notes.filter((n) => n.forms.length).map((n) => [n.name, n.forms]),
  );
  if (!authorsOf || !own.size) return () => get([]);
  return (source) => get(authorsOf(source).flatMap((name) => own.get(name) ?? []));
}

/** Looks through each source for what `matchers` gives for it. */
export const findsWith =
  (matchers: (source: ConceptSource) => Matcher) => (source: ConceptSource) =>
    usesIn(source, matchers(source));

/** A proposal of the assistant's for a use or a passage, as its file has it. */
export interface ProposedUse extends KeptUse {
  sense: string | null;
}

/**
 * The uses of a concept: what the sources' text holds, with the senses
 * you gave, the passages you kept and the uses you left out. `finds`
 * gives the uses of a source; `proposed` what the assistant proposes.
 */
export function conceptUses(
  sources: ConceptSource[],
  matcher: Matcher,
  decided: UsesFile,
  proposed: ProposedUse[] = [],
  finds: (source: ConceptSource, matcher: Matcher) => Found = usesIn,
): ConceptUses {
  const kept = new Map(
    decided.uses.map((use) => [keyOfUse(use.file, use.sentence), use]),
  );
  const out = new Set(decided.leftOut.map((use) => keyOfUse(use.file, use.sentence)));
  const offered = new Map(
    proposed.map((use) => [keyOfUse(use.file, use.sentence), use]),
  );
  const names = new Set(decided.senses.map((sense) => sense.name));
  const result: ConceptUses = {
    uses: [],
    forms: {},
    leftOut: {},
    hidden: [],
    sources: [],
  };
  for (const form of matcher.forms) result.forms[form.form] = 0;
  for (const phrase of matcher.leaveOut) result.leftOut[phrase.form] = 0;
  for (const source of sources) {
    const here = finds(source, matcher);
    for (const [phrase, n] of Object.entries(here.leftOut))
      result.leftOut[phrase] = (result.leftOut[phrase] ?? 0) + n;
    const seen = new Set<string>();
    let count = 0;
    const add = (use: Omit<Use, "id" | "source">) => {
      const id = `${source.item.path}#${use.key}:${use.page ?? 0}`;
      const entry = { ...use, id, source };
      if (out.has(use.key)) result.hidden.push(entry);
      else {
        result.uses.push(entry);
        count++;
        if (use.form) result.forms[use.form] = (result.forms[use.form] ?? 0) + 1;
      }
    };
    for (const use of here.uses) {
      const key = keyOfUse(source.file, use.sentence);
      seen.add(key);
      const mine = kept.get(key);
      const offer = offered.get(key);
      add({
        key,
        page: use.page,
        sentence: use.sentence,
        form: use.form,
        mark: use.mark,
        near: use.near,
        sense: mine?.sense ?? null,
        otherWords: false,
        missing: false,
        ...(offer && !mine?.sense && (!offer.sense || names.has(offer.sense))
          ? { proposed: { sense: offer.sense } }
          : {}),
      });
    }
    // What you kept that the text doesn't hold as a use: passages in other words, and
    // sentences from a file that was replaced.
    const text = lazy(() => matchKey(source.pages.join("\n")));
    const extra = (use: KeptUse, proposal: boolean) => {
      if (use.file !== source.file) return;
      const key = keyOfUse(use.file, use.sentence);
      if (seen.has(key)) return;
      seen.add(key);
      const there = text().includes(matchKey(use.sentence));
      // A proposal the text doesn't hold is nothing to keep.
      if (proposal && !there) return;
      add({
        key,
        page: use.page,
        sentence: use.sentence,
        form: null,
        mark: null,
        near: [],
        sense: proposal ? null : use.sense,
        otherWords: Boolean(use.otherWords),
        missing: !there,
        ...(proposal ? { proposed: { sense: use.sense } } : {}),
      });
    };
    for (const use of decided.uses) extra(use, false);
    for (const use of proposed) if (use.otherWords) extra(use, true);
    result.sources.push({ source, uses: count });
  }
  return result;
}

function lazy<T>(make: () => T): () => T {
  let value: T | undefined;
  let made = false;
  return () => {
    if (!made) {
      value = make();
      made = true;
    }
    return value as T;
  };
}

/** How many uses each sense has; `null` counts the ones not sorted. */
export function senseCounts(uses: Use[]): Map<string | null, number> {
  const counts = new Map<string | null, number>();
  for (const use of uses) counts.set(use.sense, (counts.get(use.sense) ?? 0) + 1);
  return counts;
}

// ---------- The chart: uses over time ----------

export interface Period {
  /**
   * Which decade or century: 0 holds the years 1 to 9 or 99, 17 the 1700s in centuries,
   * and -4 the years 400 to 301 BC.
   */
  index: number;
  /** Uses by what the chart stacks: a sense's or a form's name; "" for the rest. */
  counts: Record<string, number>;
  total: number;
}

export interface Chart {
  /** 10 for decades, 100 for centuries. */
  size: number;
  periods: Period[];
  /** The most uses in one period. */
  most: number;
  /** Uses of sources without a date: they aren't in the chart. */
  undated: number;
}

/** The decade or century a year is in. Years count as dates do: 0 is 1 BC. */
export const periodOf = (year: number, size: number) =>
  Math.floor((year > 0 ? year : year - 1) / size);

/** A span of sources longer than this many years is counted per century. */
const CENTURIES_FROM = 300;

/**
 * Uses per decade, or per century when the sources span more than about
 * three hundred years. Every period between the first and the last is
 * there, also the empty ones: a gap in the binder shows.
 */
export function chartOf(uses: Use[], by: (use: Use) => string): Chart {
  const dated = uses.filter((use) => use.source.date);
  const years = dated.map((use) => startYear(use.source.date!));
  const chart: Chart = {
    size: 10,
    periods: [],
    most: 0,
    undated: uses.length - dated.length,
  };
  if (!years.length) return chart;
  const first = Math.min(...years);
  const last = Math.max(...years);
  chart.size = last - first > CENTURIES_FROM ? 100 : 10;
  const periods = new Map<number, Period>();
  for (
    let index = periodOf(first, chart.size);
    index <= periodOf(last, chart.size);
    index++
  )
    periods.set(index, { index, counts: {}, total: 0 });
  dated.forEach((use, i) => {
    const period = periods.get(periodOf(years[i], chart.size))!;
    const key = by(use);
    period.counts[key] = (period.counts[key] ?? 0) + 1;
    period.total++;
  });
  chart.periods = [...periods.values()];
  chart.most = Math.max(...chart.periods.map((period) => period.total));
  return chart;
}

// ---------- Words it appears with ----------

/** How often each word is in a text, as words are compared, with one way it is written. */
export interface Vocabulary {
  counts: Map<string, number>;
  written: Map<string, string>;
  total: number;
}

const vocabularies = new WeakMap<string[], Vocabulary>();

/** The words of a source's text, counted once and kept while the text stays. */
export function vocabularyOf(pages: string[]): Vocabulary {
  const known = vocabularies.get(pages);
  if (known) return known;
  const vocabulary: Vocabulary = { counts: new Map(), written: new Map(), total: 0 };
  for (const page of pages) {
    if (!page) continue;
    for (const match of unbreak(page).matchAll(WORD)) {
      const word = match[0];
      if (word.length < 3 || /^\p{N}/u.test(word)) continue;
      const key = fold(word);
      vocabulary.counts.set(key, (vocabulary.counts.get(key) ?? 0) + 1);
      vocabulary.total++;
      // As the text writes it most plainly: in lower case when it ever is.
      const had = vocabulary.written.get(key);
      const lower = word === word.toLowerCase();
      if (had === undefined || (lower && had !== had.toLowerCase()))
        vocabulary.written.set(key, word);
    }
  }
  vocabularies.set(pages, vocabulary);
  return vocabulary;
}

/** The words of several sources, counted together. */
export function joinVocabularies(list: Vocabulary[]): Vocabulary {
  const all: Vocabulary = { counts: new Map(), written: new Map(), total: 0 };
  for (const one of list) {
    all.total += one.total;
    for (const [word, n] of one.counts)
      all.counts.set(word, (all.counts.get(word) ?? 0) + n);
    for (const [word, written] of one.written) {
      const had = all.written.get(word);
      if (
        had === undefined ||
        (written === written.toLowerCase() && had !== had.toLowerCase())
      )
        all.written.set(word, written);
    }
  }
  return all;
}

const levenshtein = (a: string, b: string, most: number): number => {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      least = Math.min(least, row[j]);
    }
    if (least > most) return most + 1;
    previous = row;
  }
  return previous[b.length];
};

/** u for v and i for j, as older printing has them. */
const oldLetters = (word: string) => word.replace(/v/g, "u").replace(/j/g, "i");

export interface NearSpelling {
  /** The word as the sources write it. */
  word: string;
  count: number;
}

/**
 * Words in the sources spelled almost like a form: the same letters with
 * u for v or i for j, another ending, or one letter different. The most
 * used first. None of them is found by the forms as they are.
 */
export function nearSpellings(
  vocabulary: Vocabulary,
  forms: string[],
  limit = 10,
): NearSpelling[] {
  const patterns = uniqueForms(forms)
    .map(patternOf)
    .filter((p): p is Pattern => p !== null && p.words.length === 1);
  if (!patterns.length) return [];
  const stems = patterns.map((p) => p.words[0]).filter((stem) => stem.length >= 4);
  const near: NearSpelling[] = [];
  for (const [word, count] of vocabulary.counts) {
    if (word.length < 4) continue;
    if (
      patterns.some((p) => (p.open ? word.startsWith(p.words[0]) : word === p.words[0]))
    )
      continue;
    const close = stems.some((stem) => {
      if (oldLetters(stem) === oldLetters(word)) return true;
      // Another ending: the same beginning, all but the last letter or two of a long form.
      const shared = stem.slice(
        0,
        Math.max(4, stem.length - (stem.length > 6 ? 2 : 1)),
      );
      if (word.startsWith(shared) && word.length <= stem.length + 5) return true;
      if (word[0] !== stem[0]) return false;
      const most = stem.length >= 9 ? 2 : 1;
      return stem.length >= 5 && levenshtein(stem, word, most) <= most;
    });
    if (close) near.push({ word: vocabulary.written.get(word) ?? word, count });
  }
  return near
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit);
}

/** Words too common to say anything, in the languages Binder's interface has. */
const COMMON = new Set(
  (
    "the and that this with from have has had not but for are was were which their they them " +
    "its his her him she you your our who whom what when where how why all any can may will " +
    "would should could been being into than then there these those also such only more most " +
    "some one two other upon one's does did do done make makes made every each both either " +
    "neither nor yet without within very much many must shall might well thus hence so too " +
    "itself himself herself themselves ourselves own same about above after again against " +
    "because before between by in is it of on or to we as at be if an no he me my us up out " +
    "der die das und den dem des ein eine einer eines einem einen nicht ist sind war mit von " +
    "auf für sich auch als wie aber oder nur noch nach bei aus dass daß wird werden ich du er " +
    "sie es wir ihr mich dich ihn uns euch mein dein sein seine seiner seinen welcher welche " +
    "welches hat hast habe haben bin bist so zu zum zur im am um wenn denn doch über durch " +
    "het een van dat niet zijn met voor ook maar door naar deze die dit als bij uit ik je hij " +
    "zij wij op te en of om aan er nog wel dan " +
    "les des une que qui dans pour pas est sont par sur avec plus mais comme ont cette ces " +
    "le la un et en du au aux ne se ce il elle nous vous ils elles je tu son sa ses leur ou où " +
    "los las del que por con una para como más pero sus este esta son el la un y en de se lo " +
    "es no al su le sin ni muy ya " +
    "che non per una con del della delle dei gli come sono più anche il lo la le un di da in " +
    "su se si ma ed e senza sanza nel nella suo sua loro questo questa quello quella " +
    "est sunt non cum quae qui quod sed aut enim autem etiam quam per et in ad ex ab de si ut " +
    "nec neque atque ac hic haec hoc ille illa illud esse sine"
  )
    .split(" ")
    .map(fold),
);

/** The log-likelihood from which a word's lean to the term is unlikely to be chance. */
const SURE = 3.84;

export interface NearWord {
  word: string;
  /** How often it stands in a sentence with the term. */
  count: number;
}

/**
 * The words that stand in a sentence with the term more often than
 * elsewhere in the sources: the ones whose count near the term is well
 * above what their count in all the text would give, the surest first.
 */
export function wordsNear(uses: Use[], all: Vocabulary, limit = 6): NearWord[] {
  const near = new Map<string, number>();
  let total = 0;
  for (const use of uses)
    for (const word of use.near) {
      if (word.length < 3 || /^\p{N}/u.test(word) || COMMON.has(word)) continue;
      near.set(word, (near.get(word) ?? 0) + 1);
      total++;
    }
  if (!total || all.total <= total) return [];
  const scored: Array<NearWord & { score: number }> = [];
  for (const [word, n1] of near) {
    const n = Math.max(all.counts.get(word) ?? n1, n1);
    const expected = (total * n) / all.total;
    if (n1 < 3 || n1 < expected * 1.5) continue;
    // Dunning's log-likelihood: how surely the word leans to the term's sentences.
    const n2 = n - n1;
    const expected2 = ((all.total - total) * n) / all.total;
    const score =
      2 * (n1 * Math.log(n1 / expected) + (n2 ? n2 * Math.log(n2 / expected2) : 0));
    // Below this the lean may well be chance (p > 0.05).
    if (score < SURE) continue;
    scored.push({ word: all.written.get(word) ?? word, count: n1, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, limit)
    .map(({ word, count }) => ({ word, count }));
}

/** A stretch of years the sources fall in: uses from `from` up to, not including, `to`. */
export interface Stretch {
  from: number | null;
  to: number | null;
}

/**
 * The years of the sources cut into up to three stretches with about as
 * many sources each, each cut at a round year between two sources. One
 * stretch when the sources lie within a few decades.
 */
export function stretchesOf(years: number[]): Stretch[] {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  const parts = Math.min(3, sorted.length);
  if (parts < 2 || sorted[sorted.length - 1] - sorted[0] < 40)
    return [{ from: null, to: null }];
  const cuts: number[] = [];
  for (let part = 1; part < parts; part++) {
    const at = Math.round((sorted.length * part) / parts);
    const before = sorted[at - 1];
    const after = sorted[at];
    // The roundest year between the two: a multiple of 500, 100, 50 or 10.
    let cut = after;
    for (const step of [500, 100, 50, 10]) {
      const round = Math.floor(after / step) * step;
      if (round > before) {
        cut = round;
        break;
      }
    }
    if (cut !== cuts[cuts.length - 1]) cuts.push(cut);
  }
  return [
    { from: null, to: cuts[0] },
    ...cuts.slice(1).map((cut, i) => ({ from: cuts[i], to: cut })),
    { from: cuts[cuts.length - 1], to: null },
  ];
}

export const inStretch = (year: number, stretch: Stretch) =>
  (stretch.from === null || year >= stretch.from) &&
  (stretch.to === null || year < stretch.to);

// ---------- Changing what you decided ----------

type UseAt = Pick<Use, "key" | "page" | "sentence" | "otherWords"> & { file: string };

const not = (key: string) => (kept: KeptUse) =>
  keyOfUse(kept.file, kept.sentence) !== key;

/**
 * Gives a use a sense, or takes its sense off: `null`. A passage in
 * other words stays kept without one.
 */
export function withSense(file: UsesFile, use: UseAt, sense: string | null): UsesFile {
  const others = file.uses.filter(not(use.key));
  const kept: KeptUse = {
    sense,
    file: use.file,
    page: use.page,
    sentence: use.sentence,
    ...(use.otherWords ? { otherWords: true } : {}),
  };
  return {
    ...file,
    uses: sense !== null || use.otherWords ? [...others, kept] : others,
    leftOut: file.leftOut.filter(not(use.key)),
  };
}

/** Leaves a use out of the count, or puts it back. A use left out has no sense any more. */
export function withLeftOut(file: UsesFile, use: UseAt, out: boolean): UsesFile {
  const others = file.leftOut.filter(not(use.key));
  return {
    ...file,
    uses: out ? file.uses.filter(not(use.key)) : file.uses,
    leftOut: out
      ? [
          ...others,
          { sense: null, file: use.file, page: use.page, sentence: use.sentence },
        ]
      : others,
  };
}

/** Changes what is kept on one author; an author with nothing left goes. */
export function withAuthor(
  file: UsesFile,
  name: string,
  changes: Partial<Omit<AuthorNote, "name">>,
): UsesFile {
  const before = file.authors.find((author) => author.name === name);
  const next: AuthorNote = {
    name,
    means: oneLine(changes.means ?? before?.means ?? ""),
    forms: uniqueForms(changes.forms ?? before?.forms ?? []),
  };
  const empty = !next.means && !next.forms.length;
  return {
    ...file,
    authors: before
      ? file.authors.flatMap((author) =>
          author !== before ? [author] : empty ? [] : [next],
        )
      : empty
        ? file.authors
        : [...file.authors, next],
  };
}

/** An author under another name, or joined with one who is there already. */
export function renamedAuthor(file: UsesFile, from: string, to: string): UsesFile {
  const gone = file.authors.find((author) => author.name === from);
  if (!gone || from === to) return file;
  const into = file.authors.find((author) => author.name === to);
  if (!into)
    return {
      ...file,
      authors: file.authors.map((author) =>
        author === gone ? { ...gone, name: to } : author,
      ),
    };
  return withAuthor(
    { ...file, authors: file.authors.filter((author) => author !== gone) },
    to,
    {
      means: [into.means, gone.means].filter(Boolean).join(" "),
      forms: [...into.forms, ...gone.forms],
    },
  );
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Adds a sense, at the end. One by that name, or a ninth, is left out. */
export function addSense(file: UsesFile, wanted: string, about = ""): UsesFile {
  const name = senseName(wanted);
  if (
    !name ||
    file.senses.length >= MOST_SENSES ||
    file.senses.some((sense) => sameName(sense.name, name))
  )
    return file;
  return { ...file, senses: [...file.senses, { name, about: oneLine(about) }] };
}

/** Gives a sense another name or line; its uses follow the name. */
export function changeSense(
  file: UsesFile,
  from: string,
  changes: Partial<Sense>,
): UsesFile {
  const name = changes.name === undefined ? from : senseName(changes.name);
  if (
    !name ||
    file.senses.some(
      (sense) => !sameName(sense.name, from) && sameName(sense.name, name),
    )
  )
    return file;
  return {
    ...file,
    senses: file.senses.map((sense) =>
      sameName(sense.name, from)
        ? {
            name,
            about: changes.about === undefined ? sense.about : oneLine(changes.about),
          }
        : sense,
    ),
    uses: file.uses.map((use) =>
      use.sense !== null && sameName(use.sense, from) ? { ...use, sense: name } : use,
    ),
  };
}

/** Takes a sense away: its uses are not sorted any more. */
export function removeSense(file: UsesFile, name: string): UsesFile {
  return {
    ...file,
    senses: file.senses.filter((sense) => !sameName(sense.name, name)),
    uses: file.uses
      .map((use) =>
        use.sense !== null && sameName(use.sense, name) ? { ...use, sense: null } : use,
      )
      .filter((use) => use.sense !== null || use.otherWords),
  };
}

// ---------- A concept as a file to take elsewhere ----------

/** When a source was written, on one line: “c. 340 BC”, “1513”. */
export function whenText(date: EdtfDate): string {
  const label = dateLabel(date);
  return label.sub === t("about")
    ? t("c. {date}", { date: label.main })
    : dateText(date);
}

/** Where a use is in its source: “p. 36”; nothing for a web page. */
const placeOf = (use: Use) =>
  hasPlace(use.page, use.source.unit) ? placeMark(use.source.unit, use.page) : "";

const sourceLine = (source: ConceptSource) => {
  const { who, title } = sourceLabel(source.item);
  return [who, title].filter(Boolean).join(", ");
};

/**
 * A concept as Markdown, to paste into a draft: its senses, and every
 * use by source in the order they were written, each with its page and
 * sense.
 */
export function conceptMarkdown(
  concept: ConceptFile,
  decided: UsesFile,
  found: ConceptUses,
  /** A line on each author, where the concept is compared by author. */
  authors: string[] = [],
): string {
  const counts = senseCounts(found.uses);
  const lines = [`# ${concept.name}`, ""];
  if (concept.about) lines.push(concept.about, "");
  lines.push(`${t("Forms")}: ${concept.forms.join(", ")}`, "");
  if (concept.leaveOut.length)
    lines.push(
      `${t("Left out")}: ${concept.leaveOut.map((phrase) => `“${phrase}”`).join(", ")}`,
      "",
    );
  if (decided.senses.length) {
    lines.push(`## ${t("Senses")}`, "");
    for (const sense of decided.senses)
      lines.push(
        `- **${sense.name}** (${counts.get(sense.name) ?? 0})${sense.about ? `: ${sense.about}` : ""}`,
      );
    lines.push("");
  }
  if (authors.length)
    lines.push(`## ${t("Authors")}`, "", ...authors.map((line) => `- ${line}`), "");
  if (concept.markdown.trim())
    lines.push(`## ${t("Notes")}`, "", concept.markdown.trim(), "");
  lines.push(`## ${t("Uses")}`, "");
  let last: ConceptSource | null = null;
  for (const use of found.uses) {
    if (use.source !== last) {
      if (last) lines.push("");
      last = use.source;
      const when = use.source.date ? whenText(use.source.date) : t("No date");
      lines.push(`### ${sourceLine(use.source)} (${when})`, "");
    }
    const place = placeOf(use);
    lines.push(
      `- “${use.sentence}”${place ? ` (${place})` : ""}${use.sense ? ` · ${use.sense}` : ""}`,
    );
  }
  return lines.join("\n").replace(/\n+$/, "") + "\n";
}

const cell = (value: string) =>
  /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/**
 * A concept's uses as CSV, for a spreadsheet or a statistics tool: one
 * row a use, with the first year its source may have been written. The
 * headings are in English, as the binder's files are.
 */
export function conceptCsv(
  found: ConceptUses,
  /** More columns, after the sentence. */
  more: Array<{ heading: string; cell: (use: Use) => string }> = [],
): string {
  const rows = [
    [
      "written",
      "year",
      "dated",
      "author",
      "source",
      "page",
      "form",
      "sense",
      "sentence",
      ...more.map((column) => column.heading),
    ],
  ];
  for (const use of found.uses) {
    const { source } = use;
    rows.push([
      source.date ? (source.dated ? source.item.dated : source.item.year).trim() : "",
      source.date ? String(startYear(source.date)) : "",
      source.dated ? "yes" : "no",
      source.item.authors.join("; "),
      source.item.title,
      placeOf(use),
      use.form ?? "",
      use.sense ?? "",
      use.sentence,
      ...more.map((column) => column.cell(use)),
    ]);
  }
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

// ---------- A list of concepts ----------

/** A concept in the list: what it looks for and what it found. */
export interface ConceptSummary {
  concept: ConceptFile;
  senses: Sense[];
  uses: number;
  /** Sources with at least one use. */
  sources: number;
  /** The years of its first and last use; null without dated uses. */
  first: number | null;
  last: number | null;
  /** Uses by sense, in the senses' order, then the ones not sorted. */
  bySense: Array<{ sense: string | null; count: number }>;
  /** The year of each dated use, for a small chart. */
  years: number[];
}

export function summaryOf(
  concept: ConceptFile,
  decided: UsesFile,
  found: ConceptUses,
): ConceptSummary {
  const counts = senseCounts(found.uses);
  const years = found.uses
    .filter((use) => use.source.date)
    .map((use) => startYear(use.source.date!));
  return {
    concept,
    senses: decided.senses,
    uses: found.uses.length,
    sources: found.sources.filter((entry) => entry.uses > 0).length,
    first: years.length ? Math.min(...years) : null,
    last: years.length ? Math.max(...years) : null,
    bySense: [
      ...decided.senses.map((sense) => ({
        sense: sense.name as string | null,
        count: counts.get(sense.name) ?? 0,
      })),
      { sense: null, count: counts.get(null) ?? 0 },
    ].filter((entry) => entry.count > 0),
    years,
  };
}
