// Where drawings are in the LaTeX code of a paper. Small, as apps look for them while someone types.

/** Code that Molecule wrote: a comment with the drawing's name, one with the drawing, and a group. */
const OURS =
  /^([ \t]*)% Made in Molecule: ?(.*)\r?\n([ \t]*)(% scholarkit-molecule:[A-Za-z0-9+/=]+)[ \t]*$/gm;

export interface MoleculeCode {
  from: number;
  to: number;
  name: string;
  /** What each line of it starts with. */
  indent: string;
  /** The comment that holds the drawing: long, and nothing to read. */
  kept: { from: number; to: number };
}

/** The end of the group in braces that starts at `at`, past spaces; null when nothing closes it. */
function groupEnd(text: string, at: number): number | null {
  let start = at;
  while (/\s/.test(text[start] ?? "")) start++;
  if (text[start] !== "{") return null;
  let depth = 0;
  for (let n = start; n < text.length; n++) {
    const one = text[n];
    if (one === "\\") n++;
    else if (one === "{") depth++;
    else if (one === "}" && !--depth) return n + 1;
  }
  return null;
}

/** The drawings in LaTeX code, in order. */
export function moleculeCodes(text: string): MoleculeCode[] {
  if (!text.includes("% scholarkit-molecule:")) return [];
  return [...text.matchAll(OURS)].map((found) => {
    const [whole, indent, name, inner, kept] = found;
    const end = found.index + whole.length;
    const keptFrom = text.indexOf(
      kept,
      end - whole.length + indent.length + inner.length,
    );
    return {
      from: found.index + indent.length,
      to: groupEnd(text, end) ?? end,
      name: name.trim(),
      indent,
      kept: { from: keptFrom, to: keptFrom + kept.length },
    };
  });
}

/** `code` in the place of `old`, or null when `old` isn't in the text any more. */
export function withMoleculeCode(
  text: string,
  old: string,
  code: string,
): { from: number; to: number; insert: string } | null {
  const place = moleculeCodes(text).find(
    ({ from, to }) => text.slice(from, to) === old,
  );
  return place
    ? {
        from: place.from,
        to: place.to,
        insert: code.trim().replaceAll("\n", `\n${place.indent}`),
      }
    : null;
}
