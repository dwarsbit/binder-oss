import { currentLanguage } from "@scholarkit/i18n";

/**
 * The language a source is in: what its item says, or what Binder reads
 * from the text itself, by its script and its most common small words.
 */

/** The languages a source can be set to, as codes. Any other code an item has is shown too. */
export const LANGUAGES = [
  "ar",
  "ca",
  "cs",
  "da",
  "de",
  "el",
  "en",
  "es",
  "fr",
  "grc",
  "he",
  "hu",
  "it",
  "ja",
  "la",
  "nl",
  "no",
  "pl",
  "pt",
  "ru",
  "sa",
  "sv",
  "tr",
  "zh",
];

/**
 * Small words that are frequent in one language and rare in the others
 * here. Words that several share, such as “de” and “in”, tell nothing.
 */
const SMALL: Record<string, string[]> = Object.fromEntries(
  Object.entries({
    en: "the and of that which with is for not it be as his by they this from are was have but would shall",
    de: "der und die das nicht ist den mit sich von dem des ein auch auf eine wird oder werden daß dass nur wenn zu",
    fr: "le les et des est que dans qui une pas pour il sur du par ce ne plus au nous cette sont avec",
    nl: "het een van dat niet zijn wordt voor ook maar door deze zij hij en aan naar worden heeft geen",
    es: "el los y las del por con una para como más pero sus este esta son lo es muy también ser",
    it: "il di che non per una della con sono del gli dei nel alla più anche delle questo essere è ma",
    pt: "o os do da não uma dos ao pela pelo das mais como são também seu sua à é isso ser",
    la: "et est non quae quod sed enim autem ut cum ad qui esse sunt atque ex nec quam aut si hoc",
    da: "og det er ikke til af som den på med har de en han var fra blev kan denne eller",
    sv: "och det är inte till av som den på med har att en han var från eller detta kan jag",
    pl: "i w nie na się że jest do to jak z który przez ale są tym jego oraz być o",
    cs: "a se je že na v není který jako to by ale jsou pro tak však nebo jeho které si",
    ca: "el els i les amb per una que és no del dels aquest aquesta però més són seva com o",
    hu: "a az és hogy nem egy is ez azt mint csak meg volt ha vagy már de van még el",
    tr: "ve bir bu için de da ile olarak olan daha gibi ne çok ama değil kadar sonra ya her ki",
  }).map(([code, words]) => [code, words.split(" ")]),
);

const LISTS = Object.entries(SMALL).map(
  ([code, words]) => [code, new Set(words)] as const,
);

/** Scripts one language here is written in. */
const SCRIPTS: Array<[code: string, script: RegExp]> = [
  ["el", /\p{Script=Greek}/gu],
  ["ru", /\p{Script=Cyrillic}/gu],
  ["he", /\p{Script=Hebrew}/gu],
  ["ar", /\p{Script=Arabic}/gu],
  ["sa", /\p{Script=Devanagari}/gu],
  ["ja", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  ["zh", /\p{Script=Han}/gu],
];
/** Breathings and other marks modern Greek dropped. */
const POLYTONIC = /[\u1f00-\u1fff]/gu;

/** The words needed before the counts say something. */
const ENOUGH = 40;

/** The language of a piece of text, or empty when it is too short or in none Binder knows. */
export function languageOfText(text: string): string {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (!letters) return "";
  for (const [code, script] of SCRIPTS) {
    const n = text.match(script)?.length ?? 0;
    // Japanese mixes its own letters with Chinese characters.
    if (n < letters * (code === "ja" ? 0.15 : 0.5)) continue;
    if (code !== "el") return code;
    return (text.match(POLYTONIC)?.length ?? 0) > n * 0.02 ? "grc" : "el";
  }
  const words =
    text
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{M}]+/gu) ?? [];
  if (words.length < ENOUGH) return "";
  let best = "";
  let most = 0;
  let second = 0;
  for (const [code, small] of LISTS) {
    let n = 0;
    for (const word of words) if (small.has(word)) n++;
    if (n > most) {
      second = most;
      most = n;
      best = code;
    } else if (n > second) second = n;
  }
  // A page of names or numbers has few small words; two languages that tie tell nothing.
  return most >= words.length * 0.08 && most > second ? best : "";
}

/** The most characters read of a source. */
const SAMPLE = 60_000;
/** The pages a sample is taken from, spread over the source. */
const PLACES = 30;

const known = new WeakMap<string[], string>();

/** The language most of a source's text is in, from a sample of its pages. */
export function languageOfPages(pages: string[]): string {
  const before = known.get(pages);
  if (before !== undefined) return before;
  const counts = new Map<string, number>();
  const full = pages.filter((page) => page.length > 100);
  const from = full.length ? full : [pages.join("\n")];
  const step = Math.max(1, from.length / PLACES);
  for (let at = 0; at < from.length; at += step) {
    const code = languageOfText(from[Math.floor(at)].slice(0, SAMPLE / PLACES));
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const language = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  known.set(pages, language);
  return language;
}

const names = new Map<string, Intl.DisplayNames>();
const namesIn = (language: string) => {
  let found = names.get(language);
  if (!found)
    names.set(
      language,
      (found = new Intl.DisplayNames([language], {
        type: "language",
        fallback: "none",
      })),
    );
  return found;
};

const nameIn = (code: string, language: string) => {
  try {
    return namesIn(language).of(code);
  } catch {
    // Not a code: a word typed by hand.
    return undefined;
  }
};

/** A language by its name in the interface's language: “German”. A code nobody knows as it is. */
export const languageName = (code: string) => nameIn(code, currentLanguage()) ?? code;

/** Three-letter codes libraries use beside the two-letter ones. */
const LIBRARY: Record<string, string> = {
  eng: "en",
  ger: "de",
  deu: "de",
  fre: "fr",
  fra: "fr",
  dut: "nl",
  nld: "nl",
  spa: "es",
  ita: "it",
  por: "pt",
  lat: "la",
  gre: "el",
  ell: "el",
  dan: "da",
  swe: "sv",
  nor: "no",
  pol: "pl",
  cze: "cs",
  ces: "cs",
  cat: "ca",
  hun: "hu",
  tur: "tr",
  rus: "ru",
  heb: "he",
  ara: "ar",
  jpn: "ja",
  chi: "zh",
  zho: "zh",
  san: "sa",
};

/** A language as Zotero or someone's own file gives it, as a code: “German”, “de-DE” and “ger” are `de`. */
export function languageCode(typed: string): string {
  const text = typed.trim().toLowerCase();
  if (!text) return "";
  const base = text.split(/[-_]/)[0];
  if (LIBRARY[base]) return LIBRARY[base];
  if (/^[a-z]{2,3}$/.test(base) && nameIn(base, "en")) return base;
  for (const language of ["en", currentLanguage()]) {
    const found = LANGUAGES.find(
      (code) => nameIn(code, language)?.toLowerCase() === text,
    );
    if (found) return found;
  }
  // By its own name: “Deutsch”, “français”.
  return LANGUAGES.find((code) => nameIn(code, code)?.toLowerCase() === text) ?? "";
}
