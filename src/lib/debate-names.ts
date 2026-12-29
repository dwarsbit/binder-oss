import type { Author, Authors } from "./authors";
import { naturalName } from "./authors";
import {
  around,
  escapeRegExp,
  fold,
  foldText,
  sentencesOf,
  tokensOf,
  WORD,
  type Token,
} from "./concepts";

/**
 * Who names whom: the authors of a binder looked for in the text of each
 * other's sources. One pass over a text finds them all, so it stays
 * quick with many authors. A name says who is talked about, not what is
 * said: that is a response, which you mark or the assistant proposes.
 */

/** Words to find in a row: an author's name, a work's title, or a name to pass over. */
interface Pattern {
  words: string[];
  /** The author they name; null for someone else, whose name is passed over. */
  who: string | null;
  /** Only the last name: the words around it can tell it's someone else. */
  bare: boolean;
}

interface TitlePattern {
  words: string[];
  /** The item's path. */
  work: string;
}

/** The names and titles to look for, ready to compare. */
export interface NameIndex {
  /** Changes when what is looked for does. */
  key: string;
  names: Map<string, Pattern[]>;
  titles: Map<string, TitlePattern[]>;
  /** The given names of each author, as they are compared. */
  given: Map<string, string[]>;
  /** Finds a page that may hold a name or a title, in its folded text. */
  hint: RegExp | null;
}

const wordsOf = (text: string) => (text.match(WORD) ?? []).map(fold);

/** Given names that are last names too, or stand before one: they tell William James from Henry James. */
const GIVEN = new Set(
  "adam alan albert alexander alfred alice allen andrew anna anne anthony arthur benjamin bernard bertrand carl charles christian clive daniel david dorothy douglas edmund edward elizabeth emma ernst francis frank franz frederick friedrich gabriel george gilbert gordon grace hans harold harry helen henri henry herbert hermann howard hugh immanuel iris isaac jacob jacques jakob james jane jean johann john jonathan joseph josiah karl keith kurt lawrence leo lewis louis ludwig marcus margaret maria marie mark martha martin mary max michael moritz nelson nicholas oliver oscar otto patrick paul peter philip philippa pierre ralph raymond rené richard robert roger rudolf samuel sarah scott sidney simon simone stanley stephen susan theodor theodore thomas vincent walter wilfrid wilhelm willard william".split(
    " ",
  ),
);

/** A title without what follows a colon, and without its first article: what others call the work. */
function titleWords(title: string): string[] {
  const main = title.split(/[:;(]|\s[–—-]\s/)[0] ?? "";
  const words = wordsOf(main);
  const article = new Set(
    "the a an de het een der die das ein eine le la les un une el los las il lo gli".split(
      " ",
    ),
  );
  const kept = words.length > 1 && article.has(words[0]) ? words.slice(1) : words;
  // “On” or “Essays” alone would be found everywhere.
  return kept.length > 1 || (kept[0]?.length ?? 0) >= 6 ? kept : [];
}

/** The ways a full name is written: “John Stuart Mill”, “John Mill”, “J. S. Mill”, “J. Mill”. */
function fullNames(name: string, family: string[]): string[][] {
  const words = wordsOf(naturalName(name));
  const given = words.slice(0, words.length - family.length);
  if (!given.length || words.slice(given.length).join(" ") !== family.join(" "))
    return words.length > 1 ? [words] : [];
  const initials = given.map((word) => word[0]);
  return [
    words,
    [given[0], ...family],
    [...initials, ...family],
    [initials[0], ...family],
  ];
}

/** The authors of a binder and the titles of their works, to look for. `people` are others it names. */
export function nameIndexOf(authors: Authors, people: string[] = []): NameIndex {
  const patterns: Pattern[] = [];
  const familyOf = (author: Author) => wordsOf(author.short);
  const shared = new Map<string, number>();
  for (const author of authors.list) {
    const key = familyOf(author).join(" ");
    shared.set(key, (shared.get(key) ?? 0) + 1);
  }
  const given = new Map<string, string[]>();
  for (const author of authors.list) {
    const family = familyOf(author);
    if (!family.length) continue;
    const own = [author.name, ...author.spellings];
    given.set(author.name, [
      ...new Set(
        own.flatMap((name) => {
          const words = wordsOf(naturalName(name));
          return words.slice(0, Math.max(0, words.length - family.length));
        }),
      ),
    ]);
    // Two authors by one last name: only a fuller name tells which.
    if (shared.get(family.join(" ")) === 1)
      patterns.push({ words: family, who: author.name, bare: true });
    for (const name of own)
      for (const words of fullNames(name, family))
        patterns.push({ words, who: author.name, bare: false });
    for (const name of author.file?.aka ?? []) {
      const words = wordsOf(naturalName(name));
      if (words.length && words.slice(-family.length).join(" ") !== family.join(" "))
        patterns.push({ words, who: author.name, bare: false });
    }
  }
  // Others with an author's name in theirs: Henry James isn't William.
  const known = new Set(
    authors.list.flatMap((author) => [
      author.name,
      ...author.spellings,
      ...(author.file?.aka ?? []),
    ]),
  );
  for (const name of people) {
    const words = wordsOf(naturalName(name));
    if (words.length > 1 && !known.has(name))
      patterns.push({ words, who: null, bare: false });
  }

  const names = new Map<string, Pattern[]>();
  const owners = new Map<string, Set<string | null>>();
  for (const { words, who } of patterns) {
    const key = words.join(" ");
    owners.set(key, (owners.get(key) ?? new Set()).add(who));
  }
  const kept = new Set<string>();
  for (const pattern of patterns) {
    const key = pattern.words.join(" ");
    // A name that is two people's names neither of them.
    if (owners.get(key)!.size > 1 || kept.has(key)) continue;
    kept.add(key);
    const list = names.get(pattern.words[0]);
    if (list) list.push(pattern);
    else names.set(pattern.words[0], [pattern]);
  }
  for (const list of names.values())
    list.sort((a, b) => b.words.length - a.words.length);

  const titles = new Map<string, TitlePattern[]>();
  const written = new Map(
    authors.list.flatMap((author) => author.items).map((item) => [item.path, item]),
  );
  for (const item of written.values()) {
    const words = titleWords(item.title);
    if (!words.length) continue;
    const list = titles.get(words[0]);
    if (list) list.push({ words, work: item.path });
    else titles.set(words[0], [{ words, work: item.path }]);
  }
  const firsts = [...new Set([...names.keys(), ...titles.keys()])];
  return {
    key: JSON.stringify([
      [...names.values()].flat().map((p) => [p.words, p.who]),
      [...titles.values()].flat().map((p) => [p.words, p.work]),
    ]),
    names,
    titles,
    given,
    hint: firsts.length
      ? new RegExp(
          `(?:^|[^\\p{L}\\p{N}])(?:${firsts.map(escapeRegExp).join("|")})`,
          "u",
        )
      : null,
  };
}

/** A sentence that names an author. */
export interface NameUse {
  /** The author, by the name of their page. */
  who: string;
  /** The page in a PDF or chapter in an e-book, from 1; null in a web page. */
  page: number | null;
  sentence: string;
  /** Where the name is in the sentence. */
  mark: [number, number];
  /** Works whose title is in the sentence, by path. */
  works: string[];
}

export interface FoundNames {
  uses: NameUse[];
  /** How often each work's title is in the text, by path. */
  titles: Map<string, number>;
}

/** Whether a word stands in the text as a name does: with a capital, or in a script without them. */
const isName = (sentence: string, token: Token) => {
  const first = sentence.charAt(token.start);
  return first === first.toUpperCase();
};

/** Whether tokens hold these words from `at`; `ending` lets the last one take an s: “Kants”. */
function stands(words: string[], tokens: Token[], at: number, ending: boolean) {
  if (at + words.length > tokens.length) return false;
  return words.every((word, i) => {
    const found = tokens[at + i].word;
    return found === word || (ending && i === words.length - 1 && found === `${word}s`);
  });
}

const isShouted = (sentence: string, token: Token | undefined) => {
  if (!token || token.end - token.start < 2) return false;
  const word = sentence.slice(token.start, token.end);
  return word === word.toUpperCase() && word !== word.toLowerCase();
};

/** The head of a page that a scan has in the middle of a sentence: “JAMES’ CONCEPTION OF TRUTH”. */
const isHead = (sentence: string, tokens: Token[], at: number, length: number) =>
  isShouted(sentence, tokens[at]) &&
  (isShouted(sentence, tokens[at - 1]) || isShouted(sentence, tokens[at + length]));

/** A line of an index or a list of references: more numbers than a sentence has. */
function isList(tokens: Token[]) {
  if (tokens.length < 5) return false;
  const numbers = tokens.filter((token) => /^\d+$/.test(token.word)).length;
  return numbers >= 3 && numbers / tokens.length > 0.25;
}

/** Whether a last name on its own is someone else's: “Henry James”, “H. James”, “James Ward”. */
function isOther(
  sentence: string,
  tokens: Token[],
  at: number,
  length: number,
  given: string[],
): boolean {
  const before = tokens[at - 1];
  if (before) {
    const between = sentence.slice(before.end, tokens[at].start);
    const initial = before.word.length === 1 && /^\.\s*$/.test(between);
    const capital = isName(sentence, before);
    if (capital && (initial || (between === " " && GIVEN.has(before.word)))) {
      const theirs = given.some(
        (name) => name === before.word || name[0] === before.word,
      );
      if (given.length && !theirs) return true;
    }
  }
  const last = tokens[at + length - 1];
  const after = tokens[at + length];
  if (!after || !GIVEN.has(tokens[at].word)) return false;
  const next = sentence.slice(after.start, after.end);
  return sentence.slice(last.end, after.start) === " " && /^\p{Lu}\p{Ll}/u.test(next);
}

/**
 * The sentences of a text that name an author, by page, on the pages that
 * `own` lets through. `ending` is for a language that writes “Kants”.
 */
export function findNames(
  pages: string[],
  paged: boolean,
  index: NameIndex,
  own: (page: number | null) => boolean = () => true,
  ending = false,
): FoundNames {
  const uses: NameUse[] = [];
  const titles = new Map<string, number>();
  if (!index.hint) return { uses, titles };
  pages.forEach((text, i) => {
    const page = paged ? i + 1 : null;
    if (!text || !own(page) || !index.hint!.test(foldText(text))) return;
    const seen = new Set<string>();
    for (const sentence of sentencesOf(text)) {
      const tokens = tokensOf(sentence);
      if (isList(tokens)) continue;
      const works: string[] = [];
      for (let at = 0; at < tokens.length; at++)
        for (const title of index.titles.get(tokens[at].word) ?? []) {
          if (!stands(title.words, tokens, at, false)) continue;
          if (!isName(sentence, tokens[at])) continue;
          // One word that opens a sentence has its capital from that.
          if (title.words.length === 1 && at === 0) continue;
          if (!works.includes(title.work)) works.push(title.work);
          titles.set(title.work, (titles.get(title.work) ?? 0) + 1);
        }
      const named = new Map<string, [number, number]>();
      for (let at = 0; at < tokens.length; at++) {
        const word = tokens[at].word;
        const list =
          index.names.get(word) ??
          (ending && word.endsWith("s")
            ? index.names.get(word.slice(0, -1))
            : undefined);
        const found = list?.find((name) => stands(name.words, tokens, at, ending));
        if (!found || !isName(sentence, tokens[at])) continue;
        const { length } = found.words;
        if (
          found.who !== null &&
          !isHead(sentence, tokens, at, length) &&
          !(
            found.bare &&
            isOther(sentence, tokens, at, length, index.given.get(found.who) ?? [])
          ) &&
          !named.has(found.who)
        )
          named.set(found.who, [tokens[at].start, tokens[at + length - 1].end]);
        at += length - 1;
      }
      for (const [who, mark] of named) {
        const [shown, shownMark] = around(sentence, mark);
        const key = `${who}\n${shown}`;
        if (seen.has(key)) continue;
        seen.add(key);
        uses.push({ who, page, sentence: shown, mark: shownMark, works });
      }
    }
  });
  return { uses, titles };
}
