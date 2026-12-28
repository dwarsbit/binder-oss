// Text with letters that stand for a number, such as t and p, which papers write in italics.

import { textTex } from "@scholarkit/plots";

// Two signs that nobody types, so that a sentence can be translated around them.
const [OPEN, CLOSE] = ["\uE000", "\uE001"];

/** Marks a letter in a text as one that stands for a number. */
export const symbol = (letters: string): string => OPEN + letters + CLOSE;

export interface Piece {
  text: string;
  italic: boolean;
}

export function piecesOf(text: string): Piece[] {
  return text
    .split(/(\uE000[^\uE001]*\uE001)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith(OPEN)
        ? { text: part.slice(1, -1), italic: true }
        : { text: part, italic: false },
    );
}

const write = (
  text: string,
  plain: (text: string) => string,
  italic: (text: string) => string,
): string =>
  piecesOf(text)
    .map((piece) => (piece.italic ? italic(piece.text) : plain(piece.text)))
    .join("");

/** Without the marks. */
export const toPlain = (text: string): string =>
  write(
    text,
    (own) => own,
    (own) => own,
  );

const marked = (text: string) => text.replace(/[\\`*_[\]<>$~|]/g, "\\$&");
/** For a page in Cursive. A bracket or a star in a name stays one. */
export const toMarkdown = (text: string): string =>
  write(text, marked, (own) => `*${own}*`);

const html = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
/** For the clipboard, which word processors read. */
export const toHtml = (text: string): string =>
  write(text, html, (own) => `<i>${html(own)}</i>`);

const SIGNS: Record<string, string> = {
  "−": "$-$",
  "²": "$^2$",
  "×": "$\\times$",
  χ: "$\\chi$",
  η: "$\\eta$",
  β: "$\\beta$",
  α: "$\\alpha$",
  ₚ: "$_p$",
  "\u202f": "\\,",
  "\u00a0": "~",
  "“": "``",
  "”": "''",
  "’": "'",
  // Older encodings print these two as other signs.
  "<": "$<$",
  ">": "$>$",
};
const signs = (text: string) =>
  text.replace(/[−²×χηβαₚ<>\u202f\u00a0“”’]/g, (sign) => SIGNS[sign] ?? sign);
const tex = (text: string) =>
  signs(
    textTex(text.replaceAll("$", "\\$").replaceAll("\\$", "\uE002")).replaceAll(
      "\uE002",
      "\\$",
    ),
  );
/** For a paper in LaTeX. */
export const toLatex = (text: string): string =>
  write(text, tex, (own) => (/[^A-Za-z]/.test(own) ? tex(own) : `\\textit{${own}}`));
