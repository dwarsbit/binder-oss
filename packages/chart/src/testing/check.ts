// Reading the results of tests in a text, in Markdown or LaTeX, and working out each p again from
// its test and degrees of freedom. A result matches when its p is right for any value that rounds
// to the one in the text, so a report that rounds as papers do never counts as wrong.

import { chiAbove, fAbove, normalBeyond, tBeyond } from "./distributions.js";
import { LEVEL } from "./result.js";

/** The letter in the text: H (Kruskal-Wallis) follows the same curve as χ². */
export type Letter = "t" | "F" | "r" | "χ²" | "H" | "z";
type Sign = "=" | "<" | ">";

/** A number as someone wrote it: its value, and what it could have been before rounding. */
interface Written {
  text: string;
  value: number;
  half: number;
}

export interface FoundTest {
  /** Where it stands in the source: [from, to), and its line, from 1. */
  from: number;
  to: number;
  line: number;
  /** The result as a reader sees it: "t(38) = 1.31, p = .026". */
  said: string;
  /** How many results that read the same come before it in the text. */
  nth: number;
  letter: Letter;
  df: Written[];
  sign: Sign;
  stat: Written;
  p: { sign: Sign; number: Written };
}

export interface CheckedTest {
  matches: boolean;
  /** The p that belongs to the test, as the text writes its numbers: ".198" or "< .001". */
  right: string;
  /** What the right p makes of the result, when the text's p is on the other side of .05. */
  turns: "clear" | "unclear" | null;
  /** The value of the test that gives the text's p with one digit changed, if there is only one. */
  slip: string | null;
  /** The text's p is right for a one-sided test, and nothing in the text says that it is one. */
  half: boolean;
  /** The text speaks of a correction, and its p is higher than the test's own. */
  corrected: boolean;
}

// Reading ---------------------------------------------------------------------------------------

const COMMANDS: Record<string, string> = {
  chi: "χ",
  eta: "η",
  omega: "ω",
  rho: "ρ",
  varepsilon: "ε",
  epsilon: "ε",
  phi: "φ",
  lt: "<",
  le: "≤",
  leq: "≤",
  leqslant: "≤",
  gt: ">",
  ge: "≥",
  geq: "≥",
  geqslant: "≥",
  approx: "≈",
  textless: "<",
  textgreater: ">",
  times: "×",
  cdot: "×",
  textminus: "-",
  quad: " ",
  qquad: " ",
  nobreakspace: " ",
};
const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const TAG = /^<\/?(?:i|em|b|strong|sup|sub|span)(?:\s[^>\n]*)?>/i;
const ENTITY = /^&(lt|gt|nbsp|minus|chi);/;
const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  nbsp: " ",
  minus: "-",
  chi: "χ",
};
const LATEX_CODE = /^\\begin\{(verbatim\*?|lstlisting|minted|comment)\}/;

export type Markup = "markdown" | "latex";

/** The source without its markup, and where each character that is left came from. */
function plainOf(source: string, markup: Markup): { text: string; at: number[] } {
  let text = "";
  let last = "\n";
  const at: number[] = [];
  const add = (piece: string, from: number) => {
    // Runs of spaces are one, so that the same result always reads the same.
    if (piece === " " && /\s/.test(last)) return;
    text += piece;
    last = piece;
    for (let i = 0; i < piece.length; i++) at.push(from);
  };
  let math = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    const lineStart = i === 0 || source[i - 1] === "\n";
    if (markup === "markdown" && lineStart && /[`~]/.test(ch)) {
      const fence = /^(`{3,}|~{3,})[^\n]*/.exec(source.slice(i, i + 200))?.[1];
      if (fence) {
        const end = source.indexOf(`\n${fence}`, i + fence.length);
        i = end === -1 ? source.length : end + fence.length;
        add("\n", Math.min(i, source.length - 1));
        continue;
      }
    }
    if (ch === "\n") {
      const gap = /^\n[ \t\r]*\n\s*/.exec(source.slice(i, i + 400));
      if (gap) {
        add("\n", i);
        math = false;
        i += gap[0].length - 1;
      } else add(" ", i);
    } else if (ch === "\\") {
      const code = markup === "latex" && LATEX_CODE.exec(source.slice(i, i + 40));
      if (code) {
        const end = source.indexOf(`\\end{${code[1]}}`, i);
        i = end === -1 ? source.length : end + code[1]!.length + 5;
        continue;
      }
      const name = /^[A-Za-z]+/.exec(source.slice(i + 1, i + 40))?.[0];
      if (name) {
        const means = COMMANDS[name];
        if (means) add(means, i);
        i += name.length;
        // LaTeX leaves out the space that only ends a command.
        if (source[i + 1] === " ") i++;
      } else {
        const next = source[i + 1] ?? "";
        if (/[,;:! \\/]/.test(next)) add(" ", i);
        else if (markup === "latex" && /[()[\]]/.test(next)) math = !math;
        else if (/\S/.test(next)) add(next, i);
        i++;
      }
    } else if (ch === "%" && markup === "latex") {
      while (i + 1 < source.length && source[i + 1] !== "\n") i++;
    } else if (ch === "$") {
      if (source[i + 1] === "$") i++;
      math = !math;
    } else if (/[{}^*]/.test(ch)) continue;
    else if (ch === "_" && markup === "markdown" && !math) continue;
    else if (ch === "~" || /\s/.test(ch)) add(" ", i);
    else if (ch === "<" && TAG.test(source.slice(i, i + 80)))
      i += TAG.exec(source.slice(i, i + 80))![0].length - 1;
    else if (ch === "&" && ENTITY.test(source.slice(i, i + 8))) {
      const entity = ENTITY.exec(source.slice(i, i + 8))!;
      add(ENTITIES[entity[1]!]!, i);
      i += entity[0].length - 1;
    } else if (RAISED.includes(ch)) add(String(RAISED.indexOf(ch)), i);
    else if (/[−–⁻]/.test(ch)) add("-", i);
    else add(ch, i);
  }
  return { text, at };
}

const NUMBER = String.raw`-? ?(?:\d+(?:[.,]\d+)?|[.,]\d+)`;
const TINY = String.raw`(?: ?[×x] ?10 ?- ?\d+|[eE]-\d+)`;
const DF = String.raw`\d+(?:[.,]\d+)?`;
const SIGN = "[=<>≤≥≈]";
/** The letter of a test, on its own, with its degrees of freedom and its value. */
const TEST = new RegExp(
  String.raw`(?<![\p{L}\p{N}_])(t|F|r(?:_?s)?|ρ|[χΧXx] ?2|H|[zZ])` +
    // t(38) = 1.31, F(2, 57) = 4.11, χ²(1, N = 60) = 2.45, F_{2,57} = 4.11, z = 1.96
    String.raw`(?: ?\( ?(?:df ?= ?)?(${DF})(?: ?[,;] ?(${DF}))?(?: ?[,;] ?[Nn] ?= ?\d[\d.,]*)? ?\)| ?_ ?(${DF})(?: ?[,;] ?(${DF}))?)?` +
    ` ?(${SIGN}) ?(${NUMBER})` +
    // t = 1.31, df = 38
    String.raw`(?: ?[,;(] ?df ?= ?(${DF})(?: ?[,;] ?(${DF})(?= ?[,;)]))? ?\)?)?`,
  "gu",
);
/** What may stand between a test and its p: the other numbers of the same report. */
const BETWEEN = new RegExp(
  String.raw` ?[,;(]? ?(?:\d+ ?% ?[\p{L} ]{0,24}:? ?[[(][^\])\n]{1,40}[\])]|(?!(?:[tFrHzZpP]|[χΧXx] ?2) ?[=<>(])[\p{L}][^\d=<>,;()\n]{0,24}\d? ?[=≈<] ?${NUMBER} ?%?) ?\)?`,
  "uy",
);
const CHANCE = new RegExp(
  String.raw` ?[,;(]{0,2} ?(?:(?:and|with) )?(?:[pP](?:[ -]values?)? ?(${SIGN}) ?(${NUMBER}${TINY}?)(?!\d)|(n\.? ?s\.?)(?!\p{L}))`,
  "uy",
);
const MOST_BETWEEN = 12;

/** The p that goes with a test that ends here, or null when something else comes first. */
function chanceAfter(text: string, from: number): RegExpExecArray | null {
  let at = from;
  for (let n = 0; n <= MOST_BETWEEN; n++) {
    CHANCE.lastIndex = at;
    const chance = CHANCE.exec(text);
    if (chance) return chance;
    BETWEEN.lastIndex = at;
    const other = BETWEEN.exec(text);
    if (!other) return null;
    at += other[0].length;
  }
  return null;
}

/** 1,024 is a thousand and more where people are counted; anywhere else a comma is a point. */
function written(text: string, counts = false): Written {
  const bare = text.replace(/\s/g, "");
  const [, base = bare, power] = /^(.*?)(?:[×x]10-|[eE]-)(\d+)$/.exec(bare) ?? [];
  const plain =
    counts && /^\d{1,3}(?:,\d{3})+$/.test(base)
      ? base.replaceAll(",", "")
      : base.replace(",", ".");
  const decimals = plain.split(".")[1]?.length ?? 0;
  const scale = 10 ** -Number(power ?? 0);
  return {
    text: bare,
    value: Number(plain) * scale,
    half: (10 ** -decimals / 2) * scale,
  };
}

const signOf = (sign: string): Sign =>
  /[<≤]/.test(sign) ? "<" : /[>≥]/.test(sign) ? ">" : "=";

function letterOf(name: string): Letter {
  if (/^[χΧXx]/.test(name)) return "χ²";
  if (/^[rρ]/.test(name)) return "r";
  if (/^[zZ]/.test(name)) return "z";
  return name as Letter;
}

/** Every result of a test with its p, in the order of the text. */
export function testsIn(source: string, markup: Markup): FoundTest[] {
  // Most pages have no p at all, and then the text isn't read letter by letter.
  if (!/p|n\.?\s?s\b/i.test(source)) return [];
  const { text, at } = plainOf(source, markup);
  const seen = new Map<string, number>();
  const found: FoundTest[] = [];
  let line = 1;
  let counted = 0;
  for (const match of text.matchAll(TEST)) {
    const [head, name, a, b, c, d, sign, stat, e, f] = match;
    const tail = chanceAfter(text, match.index + head.length);
    if (!tail) continue;
    const [, pSign, p, notClear] = tail;
    const whole = text.slice(match.index, tail.index + tail[0].length);
    const letter = letterOf(name!);
    const freedom = [a ?? c ?? e, b ?? d ?? f].filter((one) => one !== undefined);
    // The comma of F(1,56) stands between two numbers.
    const df = (
      letter === "F" && freedom.length === 1 ? freedom[0]!.split(",") : freedom
    ).map((one) => written(one, true));
    if (df.length !== (letter === "F" ? 2 : letter === "z" ? 0 : 1)) continue;
    if (df.some(({ value }) => !(value > 0))) continue;
    const value = written(stat!);
    if (letter === "r" ? Math.abs(value.value) >= 1 : !Number.isFinite(value.value))
      continue;
    if (/[FHχ]/.test(letter) && value.value < 0) continue;
    const chance = notClear ? written(String(LEVEL)) : written(p!);
    if (!(chance.value >= 0 && chance.value <= 1)) continue;

    const from = at[match.index]!;
    const last = at[match.index + whole.length - 1]!;
    // Markup that closes after the last character goes with it: "$p = .026$".
    const to =
      last +
      1 +
      (/^(?:\}|\$|\*|_(?!\w))*/.exec(source.slice(last + 1))?.[0].length ?? 0);
    // And markup that opens before the first: "$t(38)", "\textit{t}", "*t*".
    const before = /(?:\\[A-Za-z]+\s*\{|\$|\*|\\\(|(?<!\w)_)*$/.exec(
      source.slice(Math.max(0, from - 40), from),
    )![0].length;
    for (; counted < from; counted++) if (source[counted] === "\n") line++;
    const said = whole
      .replace(/^[χΧXx]\s?2/, "χ²")
      .replace(/\s?([=<>≤≥≈])\s?/g, " $1 ")
      .replace(/([\p{L}])2(?= =)/gu, "$1²")
      .replace(/_/g, "")
      .trim();
    const nth = seen.get(said) ?? 0;
    seen.set(said, nth + 1);
    found.push({
      from: from - before,
      to,
      line,
      said,
      nth,
      letter,
      df,
      sign: signOf(sign!),
      stat: value,
      p: { sign: notClear ? ">" : signOf(pSign!), number: chance },
    });
  }
  return found;
}

// Working out -----------------------------------------------------------------------------------

function chanceOf(letter: Letter, value: number, df: readonly number[]): number {
  const size = Math.abs(value);
  const [first = 1, second = 1] = df;
  switch (letter) {
    case "t":
      return tBeyond(size, first);
    case "F":
      return fAbove(size, first, second);
    case "r":
      return size >= 1
        ? 0
        : tBeyond(size * Math.sqrt(first / (1 - size * size)), first);
    case "z":
      return normalBeyond(size);
    default:
      return chiAbove(size, first);
  }
}

/** The lowest and the highest p for the numbers in the text, given that they are rounded. */
function rangeOf(
  { letter, df, sign }: FoundTest,
  stat: Written,
): { low: number; high: number } {
  const size = Math.abs(stat.value);
  // Welch's degrees of freedom are often rounded to a whole number. And some write the number of
  // people after r, where the degrees of freedom are two fewer.
  const last = df.length - 1;
  const ways = [-1, 0, 1].map((way) =>
    df.map(({ value, half }, i) =>
      i === last && (letter === "t" || letter === "F") && value >= 5
        ? value + way * half
        : i === last && letter === "r" && value > 3
          ? value - (way === 0 ? 0 : 2)
          : value,
    ),
  );
  const all = ways.flatMap((way) => [
    chanceOf(letter, size + stat.half, way),
    chanceOf(letter, Math.max(0, size - stat.half), way),
  ]);
  return {
    low: sign === ">" ? 0 : Math.min(...all),
    high: sign === "<" ? 1 : Math.max(...all),
  };
}

const NEAR = 1e-9;

function fits(
  { low, high }: { low: number; high: number },
  { sign, number }: FoundTest["p"],
): boolean {
  if (sign === "<") return low < number.value + NEAR;
  if (sign === ">") return high > number.value - NEAR;
  return (
    low <= number.value + number.half + NEAR &&
    high >= number.value - number.half - NEAR
  );
}

/** The values with one digit of this one changed, or two digits next to each other swapped. */
function slipsOf(text: string): string[] {
  const slips = new Set<string>();
  for (let i = 0; i < text.length; i++) {
    if (!/\d/.test(text[i]!)) continue;
    for (let digit = 0; digit <= 9; digit++)
      slips.add(`${text.slice(0, i)}${digit}${text.slice(i + 1)}`);
    if (/\d/.test(text[i + 1] ?? ""))
      slips.add(`${text.slice(0, i)}${text[i + 1]}${text[i]}${text.slice(i + 2)}`);
  }
  slips.delete(text);
  return [...slips];
}

/** Words that say a test looked at one side only, in the languages people write their theses in. */
const ONE_SIDED =
  /\b(?:one|1)[- ]?(?:tailed|sided)|\bone tail|\bdirectional test|\beinseitig|\beenzijdig|\bunilat[eé]ral/i;
const CORRECTED =
  /\bbonferroni|\bholm\b|\btukey|\bgames[- –]?howell|\bdunn|\bgreenhouse|\bhuynh|\bbenjamini|\b(?:adjusted|corrected) p|\bp[- ]?(?:adj|corr)/i;

export function checkTest(found: FoundTest, source: string): CheckedTest {
  const range = rangeOf(found, found.stat);
  const { p } = found;
  const sided = /[trz]/.test(found.letter);
  const halved = { low: range.low / 2, high: range.high / 2 };
  const half = sided && !fits(range, p) && fits(halved, p);
  const matches = fits(range, p) || (half && ONE_SIDED.test(source));

  const exact = chanceOf(
    found.letter,
    found.stat.value,
    found.df.map(({ value }) => value),
  );
  // As the text writes its numbers: with or without the zero, and with its comma.
  const decimals = Math.max(
    3,
    Math.min(4, p.number.text.split(/[.,]/)[1]?.length ?? 0),
  );
  const comma = (p.number.text + found.stat.text).includes(",");
  const style = (text: string) => {
    const bare = /^[.,]/.test(p.number.text) ? text.replace(/^0/, "") : text;
    return comma ? bare.replace(".", ",") : bare;
  };
  const rounded = exact.toFixed(decimals);
  const right =
    Number(rounded) === 0
      ? `< ${style((10 ** -decimals).toFixed(decimals))}`
      : style(rounded);

  const { value } = p.number;
  const clearInText =
    p.sign === "=" ? value < LEVEL : p.sign === "<" ? value <= LEVEL : false;
  const clearHere = range.high < LEVEL ? true : range.low >= LEVEL ? false : null;
  // "p > .01" says nothing about .05.
  const says =
    p.sign !== ">" || value >= LEVEL ? p.sign !== "<" || value <= LEVEL : false;
  const slips =
    matches || half || p.sign !== "=" || found.sign !== "="
      ? []
      : slipsOf(found.stat.text).filter((text) => {
          const stat = written(text);
          return (
            (found.letter !== "r" || Math.abs(stat.value) < 1) &&
            fits(rangeOf(found, stat), p)
          );
        });
  return {
    matches,
    right,
    turns:
      matches || !says || clearHere === null || clearHere === clearInText
        ? null
        : clearHere
          ? "clear"
          : "unclear",
    slip: slips.length === 1 ? slips[0]! : null,
    half: !matches && half,
    corrected:
      !matches && value > range.high && p.sign !== "<" && CORRECTED.test(source),
  };
}
