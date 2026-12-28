import {
  altOf,
  commonFor,
  drawingIn,
  keptOf,
  lostIn,
  moleculesOf,
  newDrawing,
  pageOf,
  reactionRow,
  stepsOf,
  toCode,
  toPdf,
  toSvg,
  withDrawing,
  withPart,
  type Common,
  type Drawing,
} from "@scholarkit/molecule";
import {
  commonNameOf,
  handedOf,
  readMolfile,
  readSmiles,
  toSmiles,
} from "@scholarkit/molecule/chemistry";
import { t } from "@scholarkit/i18n";

/** A drawing as files for a document. */
export interface MoleculeFiles {
  name: string;
  /** What is in it, for people who can't see it. */
  alt: string;
  /** In CSS pixels. */
  width: number;
  /** Holds the drawing, so that it can be changed again. */
  svg: string;
  pdf: () => Uint8Array;
  /** As LaTeX code, with the drawing in a comment for changing it again. */
  tex: () => string;
  /** Letters that the PDF can't show. */
  lost: string[];
}

/** How much larger than on paper a picture is on a page, where the text is larger too. */
const ON_PAGE = 1.25;

export function moleculeFiles(drawing: Drawing, scale = ON_PAGE): MoleculeFiles {
  const handed = handedOf(drawing);
  const page = pageOf(drawing, handed);
  const alt = altOf(drawing);
  return {
    name: nameOf(drawing),
    alt,
    width: page.width * scale,
    svg: toSvg(page, alt, keptOf(drawing), scale),
    pdf: () => toPdf(page),
    tex: () => toCode(drawing, handed, nameOf(drawing)).trim(),
    lost: lostIn(page),
  };
}

/** What someone called it, or the names of what is in it. */
export const nameOf = (drawing: Drawing): string =>
  drawing.name.trim() ||
  moleculesOf(drawing)
    .map(({ part }) => part.name.replaceAll("\n", " ").trim())
    .filter(Boolean)
    .join(", ")
    .slice(0, 120) ||
  t("Molecule");

/** A molecule from its name, structure or both. */
export function fromSmiles(smiles: string, name = ""): Drawing | null {
  const net = readSmiles(smiles);
  if (!net) return null;
  const drawing = newDrawing(name, net);
  // A salt is several molecules: the name is of all of them together, so none gets it.
  return name
    ? moleculesOf(drawing).length === 1
      ? withPart(drawing, drawing.atoms[0].id, { name })
      : drawing
    : withCommonNames(drawing);
}
/** With the names of the common molecules in it. */
const withCommonNames = (drawing: Drawing): Drawing =>
  moleculesOf(drawing).reduce((next, molecule) => {
    const name = commonNameOf(molecule);
    return name ? withPart(next, molecule.atoms[0].id, { name }) : next;
  }, drawing);
export const fromCommon = ({ name, smiles }: Common): Drawing =>
  fromSmiles(smiles, name)!;

/** SMILES of a reaction: what is before, over and after the arrow, with > between them. */
function fromReaction(text: string): Drawing | null {
  const sides = text.trim().split(">");
  if (sides.length !== 3 || !sides[0] || !sides[2]) return null;
  // Each on its own, so that each lies the way it is usually drawn.
  const nets = (side: string) => {
    const all = side.split(".").map((one) => {
      const net = readSmiles(one);
      const name = net && commonNameOf(net);
      return net && { ...net, ...(name ? { part: { name } } : {}) };
    });
    return all.includes(null) ? null : all.filter((net) => net !== null);
  };
  const [before, after] = [nets(sides[0]), nets(sides[2])];
  if (!before || !after) return null;
  // What is over the arrow has room as a formula or a name, not as a drawing.
  return newDrawing("", reactionRow(before, after));
}

/** SMILES someone typed or pasted. Words that could be read as it, such as “cocoon”, aren't. */
export function smilesIn(text: string): Drawing | null {
  const own = text.trim();
  if (!/[A-Z\d[]/.test(own) || /\s/.test(own)) return null;
  return own.includes(">") ? fromReaction(own) : fromSmiles(own);
}

const MOST_MOLECULES = 12;

/** One of our own files, a Molfile, an SD file or SMILES. */
export function drawingFrom(file: string | Uint8Array): Drawing | null {
  const own = drawingIn(file);
  if (own) return own;
  const text = typeof file === "string" ? file : new TextDecoder().decode(file);
  if (/^M {2}END/m.test(text)) {
    let all: Drawing | null = null;
    // An SD file has a molecule after each line of dollar signs.
    for (const part of text.split(/^\$\$\$\$\r?\n?/m).slice(0, MOST_MOLECULES)) {
      const net = part.trim() ? readMolfile(part) : null;
      if (!net) continue;
      const title = part.split(/\r?\n/, 1)[0].trim().slice(0, 120);
      const next = newDrawing(title, net);
      const named =
        title && moleculesOf(next).length === 1
          ? withPart(next, next.atoms[0].id, { name: title })
          : next;
      all = all ? { ...withDrawing(all, named).drawing, name: "" } : named;
    }
    return all;
  }
  const [line = ""] = text.trim().split(/\r?\n/, 1);
  // In a file of SMILES, a name can follow.
  const [smiles, ...name] = line.split(/\s+/);
  return (
    smilesIn(smiles) &&
    (name.length ? fromSmiles(smiles, name.join(" ")) : smilesIn(smiles))
  );
}

export const FILE_END = /\.(mol|sdf|sd|smi|smiles|svg|pdf|tex|txt)$/i;
export const FILES = ".mol,.sdf,.sd,.smi,.smiles,.svg,.pdf,.tex,.txt";

export async function readFile(file: File): Promise<Drawing | null> {
  if (file.size > 5_000_000) return null;
  const drawing = drawingFrom(new Uint8Array(await file.arrayBuffer()));
  return (
    drawing && { ...drawing, name: drawing.name || file.name.replace(/\.[^.]+$/, "") }
  );
}

/** All of a drawing as SMILES, or null when SMILES can't hold it. One reaction is written as one. */
export function smilesOf(drawing: Drawing): string | null {
  if (!drawing.atoms.length) return null;
  const [step, ...more] = stepsOf(drawing);
  if (!step || more.length || !step.before.length || !step.after.length)
    return toSmiles(drawing);
  const sides = [step.before, step.beside, step.after].map((side) =>
    side.map((molecule) => toSmiles(molecule)),
  );
  // Molecules that are no part of it would be lost.
  const all = sides.flat();
  return all.includes(null) || all.length < moleculesOf(drawing).length
    ? null
    : sides.map((side) => side.join(".")).join(">");
}

/** What a typed name or structure is: SMILES, or names it may become. */
export function matches(text: string): { common: Common[]; own: Drawing | null } {
  const common = commonFor(text);
  return { common, own: common.length ? null : smilesIn(text) };
}
