import {
  citePassage,
  isScheme,
  readPassage,
  schemeOf,
  SCHEMES,
  type SchemeId,
} from "@scholarkit/passages";
import { knownWork, rangeOf } from "@scholarkit/passages/works";
import {
  isPrinted,
  readAnchor,
  type Anchor,
  type PrintedScheme,
  type ReadOptions,
} from "@scholarkit/passages/margins";
import { msg, t } from "@scholarkit/i18n";
import { authorsShort, type Item } from "./binder";
import { hasPlace, placeMark, unitOf, type Highlight } from "./highlights";

/**
 * The numbers a work is cited by, whatever the edition: Stephanus pages for Plato, Bekker's
 * for Aristotle. An item has the numbering it says, or else the one its author and title
 * are known to have.
 */

/** What an item says when it is cited by the pages of its own edition. */
export const PAGES = "pages";

const LABELS: Record<SchemeId, string> = {
  stephanus: msg("Stephanus (Plato, Plutarch)"),
  bekker: msg("Bekker (Aristotle)"),
  akademie: msg("Akademie (Kant)"),
  ab: msg("A/B (Kant, first Critique)"),
  at: msg("Adam–Tannery (Descartes)"),
  dk: msg("Diels–Kranz (Presocratics)"),
  section: msg("Sections"),
  decimal: msg("Decimal propositions (Tractatus)"),
  book: msg("Book, chapter and section"),
  summa: msg("Part, question and article (Summa)"),
  act: msg("Act, scene and line"),
  verse: msg("Chapter and verse"),
};

/** Every numbering to choose from, with a passage in it; page numbers first. */
export const numberingOptions = () => [
  {
    value: PAGES,
    label: t("Page numbers only"),
    note: t("p. {n}", { n: 223 }),
  },
  ...SCHEMES.map((scheme) => ({
    value: scheme.id as string,
    label: t(LABELS[scheme.id]),
    note: scheme.example,
  })),
];

const NUMBERS: Record<PrintedScheme, string> = {
  stephanus: msg("Stephanus numbers"),
  bekker: msg("Bekker numbers"),
  akademie: msg("Akademie pages"),
  ab: msg("A and B pages"),
  at: msg("Adam–Tannery pages"),
};

/** What the numbers of a scheme are called: “Stephanus numbers”. */
export const numbersLabel = (scheme: PrintedScheme) => t(NUMBERS[scheme]);

/** What an item says when its file has no numbers to read, or you don't want them. */
export const NO_NUMBERS = "none";

export interface Numbering {
  scheme: SchemeId;
  /** What citations call the work: `Rep.` Empty when it has no short title. */
  cite: string;
  /** What reading its numbers needs to know: its volume, and where it starts and ends. */
  options: Pick<ReadOptions, "volume" | "range">;
  /** Whether the item says so itself, or its author and title do. */
  own: boolean;
}

type Numbered = Pick<Item, "authors" | "title" | "numbering" | "citeAs">;

/** The numbering an item's passages have; null when it is cited by its pages. */
export function numberingOf(item: Numbered): Numbering | null {
  if (item.numbering === PAGES) return null;
  const known = knownWork(item.authors, item.title);
  const scheme = isScheme(item.numbering) ? item.numbering : known?.scheme;
  if (!scheme) return null;
  const same = known?.scheme === scheme ? known : null;
  return {
    scheme,
    cite: item.citeAs || (same?.short ?? ""),
    options: { volume: same?.volume, range: same ? rangeOf(same) : null },
    own: isScheme(item.numbering),
  };
}

/** The scheme Binder can read from the pages of the item's file; null when it can't. */
export function printedScheme(item: Numbered): PrintedScheme | null {
  const scheme = numberingOf(item)?.scheme;
  return scheme && isPrinted(scheme) ? scheme : null;
}

/** The numbers of the item's file you checked, filled in or corrected. */
export const anchorsOf = (item: Pick<Item, "numbers">): Anchor[] =>
  item.numbers.map(readAnchor).filter((anchor) => anchor !== null);

/** From the first to the last number checked: “327a–621d”. */
export function numbersFound(item: Pick<Item, "numbers">): string {
  const texts = anchorsOf(item)
    .sort((a, b) => a.page - b.page || a.at - b.at)
    .map((anchor) => anchor.text);
  const ends = [...new Set([texts[0], texts[texts.length - 1]])];
  return ends.filter(Boolean).join("–");
}

/** A passage someone typed, written the scheme's way; as typed when it isn't one. */
export function tidyPassage(numbering: Numbering, text: string): string {
  const typed = text.replace(/[·“”]/g, " ").replace(/\s+/g, " ").trim();
  const cite = numbering.cite;
  const bare =
    cite && typed.toLowerCase().startsWith(`${cite.toLowerCase()} `)
      ? typed.slice(cite.length).trim()
      : typed;
  return readPassage(numbering.scheme, bare, numbering.options)?.text ?? bare;
}

/** Whether a passage is one in the item's numbering. */
export const isPassage = (numbering: Numbering, text: string) =>
  readPassage(numbering.scheme, text, numbering.options) !== null;

export const exampleOf = (numbering: Numbering) => schemeOf(numbering.scheme).example;

/**
 * A place in an item's source, as notes and lists name it: “Plato, Rep. 514a” by the work's
 * own numbers, “Vermeulen 2014, p. 168” by the edition's pages.
 */
export function citedPlace(
  item: Item,
  place: Pick<Highlight, "page"> & { ref?: string },
): string {
  const author = authorsShort(item.authors);
  if (place.ref) {
    const numbering = numberingOf(item);
    const cited =
      numbering &&
      citePassage({ numbering: numbering.scheme, shorthand: numbering.cite }, place.ref)
        ?.short;
    if (cited)
      // The Bible and the Qur'an are cited without an author.
      return numbering.scheme === "verse" || !author ? cited : `${author}, ${cited}`;
  }
  const who = [author || item.title, item.year].filter(Boolean).join(" ");
  const unit = unitOf(item.file);
  if (place.ref) return `${who}, ${place.ref}`;
  return hasPlace(place.page, unit) ? `${who}, ${placeMark(unit, place.page)}` : who;
}

/** Whether two items are the same work, in two editions or translations. */
export function sameNumberedWork(a: Numbered, b: Numbered): boolean {
  const one = numberingOf(a);
  const two = numberingOf(b);
  return Boolean(
    one &&
    two &&
    one.scheme === two.scheme &&
    one.cite &&
    one.cite === two.cite &&
    // “Med.” is Descartes' and Marcus Aurelius'.
    one.options.volume === two.options.volume,
  );
}
