import { moleculesOf, stepsOf, toMolfile } from "@scholarkit/molecule";
import { expect, it } from "vitest";
import {
  drawingFrom,
  fromSmiles,
  matches,
  moleculeFiles,
  nameOf,
  smilesIn,
  smilesOf,
} from "./files";

it("finds a common molecule by a part of its name, and leaves words alone", () => {
  expect(matches("ibu").common.map(({ name }) => name)).toContain("(S)-Ibuprofen");
  expect(matches("CC(=O)O").own?.atoms).toHaveLength(4);
  expect(smilesIn("cocoon")).toBeNull();
  expect(smilesIn("two words")).toBeNull();
}, 30_000); // The first search reads every common molecule: slow on a busy CI runner.

it("reads a reaction, names what is common, and writes it again", () => {
  const own = smilesIn("CC(=O)O.OCC>>CC(=O)OCC.O")!;
  const [step] = stepsOf(own);
  expect(step.before.map(({ part }) => part.name)).toEqual(["Acetic acid", "Ethanol"]);
  expect(step.after.map(({ part }) => part.name)).toEqual(["Ethyl acetate", "Water"]);
  expect(smilesOf(own)).toMatch(/^\S+\.\S+>>\S+\.O$/);
  expect(nameOf(own)).toBe("Acetic acid, Ethanol, Ethyl acetate, Water");
});

it("opens Molfiles, files with several, and its own files", () => {
  const alanine = fromSmiles("C[C@H](N)C(=O)O", "Alanine")!;
  const molfile = toMolfile(alanine, "Alanine");
  expect(nameOf(drawingFrom(molfile)!)).toBe("Alanine");
  const several = `${molfile}\n$$$$\n${toMolfile(fromSmiles("CCO")!, "")}\n$$$$\n`;
  expect(moleculesOf(drawingFrom(several)!)).toHaveLength(2);
  const files = moleculeFiles(alanine);
  expect(drawingFrom(files.svg)?.atoms).toHaveLength(6);
  expect(drawingFrom("CCO alcohol")?.name).toBe("alcohol");
  expect(drawingFrom("just some words")).toBeNull();
});
