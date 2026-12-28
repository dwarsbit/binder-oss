import { drawingIn } from "@scholarkit/molecule";
import { expect, it } from "vitest";
import { moleculeCodes, withMoleculeCode } from "./code";
import { fromSmiles, moleculeFiles } from "./files";

const codeOf = (smiles: string, name = "") =>
  moleculeFiles(fromSmiles(smiles, name)!).tex();
const paper = (...codes: string[]) =>
  [
    "\\section{Work}",
    ...codes.map((code) =>
      [
        "\\begin{figure}",
        "  \\centering",
        `  ${code.replaceAll("\n", "\n  ")}`,
        "  \\caption{A {nested} caption}",
        "\\end{figure}",
      ].join("\n"),
    ),
  ].join("\n");

it("finds the drawings in a paper, each up to the end of its code", () => {
  const text = paper(codeOf("CCO", "Ethanol"), codeOf("CC(=O)O", "Acetic acid"));
  const found = moleculeCodes(text);
  expect(found.map(({ name }) => name)).toEqual(["Ethanol", "Acetic acid"]);
  for (const { from, to, kept } of found) {
    const code = text.slice(from, to);
    expect(code).toMatch(/^% Made in Molecule: /);
    expect(code).toMatch(/\}$/);
    expect(text.slice(to)).toMatch(/^\n {2}\\caption/);
    expect(drawingIn(code)?.atoms.length).toBeGreaterThan(2);
    expect(text.slice(kept.from, kept.to)).toMatch(/^% scholarkit-molecule:\S+$/);
  }
});

it("puts new code in the place of old code, as deep as it was", () => {
  const text = paper(codeOf("CCO"), codeOf("CC(=O)O"));
  const { from, to } = moleculeCodes(text)[1];
  const change = withMoleculeCode(text, text.slice(from, to), codeOf("CCN"))!;
  expect(text.slice(0, change.from) + change.insert + text.slice(change.to)).toBe(
    paper(codeOf("CCO"), codeOf("CCN")),
  );
});

it("changes nothing when the old code is gone, and keeps to the comments without a group", () => {
  const text = paper(codeOf("CCO"));
  expect(withMoleculeCode(text, codeOf("CCN"), "x")).toBeNull();
  const comments = codeOf("CCO").split("\n").slice(0, 2).join("\n");
  const [only] = moleculeCodes(`${comments}\n\\caption{x}`);
  expect(only.to).toBe(comments.length);
});
