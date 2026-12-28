import { hasLetters } from "@scholarkit/plots";
import { expect, test } from "vitest";
import {
  altOf,
  amountsOf,
  balanceOf,
  bondFrom,
  boxOf,
  chargeOf,
  COMMON,
  comparedWith,
  commonFor,
  clickedBond,
  countsOf,
  drawingIn,
  drawingOfSmall,
  drawn,
  factsOf,
  fixed,
  flipped,
  formulaOf,
  formulaText,
  fromLink,
  graphOf,
  handedOf,
  hydrogensOf,
  identityOf,
  isEmpty,
  keptOf,
  labelAt,
  labelOf,
  laidOut,
  lostIn,
  measuredWith,
  mechanismFrom,
  mechanismOf,
  middleOf,
  mistakesOf,
  moleculesOf,
  newAtom,
  newBond,
  netsOf,
  newDrawing,
  NO_LOOK,
  pageOf,
  pairAngles,
  pairsOf,
  reactionRow,
  readDrawing,
  readMolfile,
  readNumbered,
  reactionOf,
  readSmiles,
  renumbered,
  ringOf,
  smallOf,
  stepsOf,
  stereoOf,
  texOf,
  tidied,
  toLink,
  toMolfile,
  toPdf,
  toSmiles,
  toSvg,
  turned,
  withAtom,
  withDrawing,
  without,
  withPart,
  withRing,
  wordRuns,
  expanded,
  type Drawing,
  type Net,
  type Part,
} from "./node.js";

const mol = (smiles: string, part?: Partial<Part>) => ({
  ...readSmiles(smiles)!,
  ...(part ? { part } : {}),
});
const alone = (smiles: string): Drawing =>
  withDrawing(newDrawing(), mol(smiles)).drawing;
const formula = (net: Net) => formulaOf(countsOf(net)!, chargeOf(net));
const CAFFEINE = "CN1C=NC2=C1C(=O)N(C)C(=O)N2C";
const ASPIRIN = "CC(=O)OC1=CC=CC=C1C(=O)O";
const PENICILLIN = "CC1([C@@H](N2[C@H](S1)[C@@H](C2=O)NC(=O)CC3=CC=CC=C3)C(=O)O)C";

test("knows formulas and masses", () => {
  const caffeine = factsOf(alone(CAFFEINE))!;
  expect(formulaOf(caffeine.counts)).toBe("C8H10N4O2");
  expect(caffeine.mass).toBeCloseTo(194.19, 2);
  expect(caffeine.exact).toBeCloseTo(194.0804, 4);
  expect(caffeine.shares.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1);
  expect(caffeine.shares[0]).toMatchObject({ el: "C" });
  expect(caffeine.shares[0].share).toBeCloseTo(0.4948, 3);
  const ion = factsOf(alone("CC(=O)[O-]"))!;
  expect(formulaText(ion.counts, ion.charge)).toBe("C₂H₃O₂⁻");
  expect(ion.exact).toBeCloseTo(59.0139, 4);
  // Without carbon, by name.
  expect(formula(alone("OS(=O)(=O)O"))).toBe("H2O4S");
});

test("counts hydrogens as valences ask for", () => {
  expect(hydrogensOf("C", 0, 0)).toBe(4);
  expect(hydrogensOf("N", 0, 1)).toBe(4);
  expect(hydrogensOf("O", 1, -1)).toBe(0);
  expect(hydrogensOf("S", 4, 0)).toBe(0);
  expect(hydrogensOf("Na", 0, 0)).toBe(0);
});

test("counts the atoms in groups, and not in what can be anything", () => {
  const [ring] = [ringOf(6, true)];
  const at = (el: string): Net => {
    const own = newAtom(el, { x: 0, y: -2 });
    return {
      atoms: [...ring.atoms, own],
      bonds: [...ring.bonds, newBond(ring.atoms[0].id, own.id)],
    };
  };
  expect(formula(at("OMe"))).toBe("C7H8O");
  expect(formula(at("NO2"))).toBe("C6H5NO2");
  expect(formula(at("Boc"))).toBe("C11H14O2");
  expect(chargeOf(at("NO2"))).toBe(0);
  expect(factsOf(at("R"))).toBeNull();
  expect(expanded(at("tBu")).atoms).toHaveLength(10);
});

test("reads what people type at an atom", () => {
  expect(labelOf("cl")).toBe("Cl");
  expect(labelOf("COOH")).toBe("CO2H");
  expect(labelOf("meo")).toBe("OMe");
  expect(labelOf("R1")).toBe("R1");
  expect(labelOf("Qq")).toBeNull();
  expect(labelOf("")).toBeNull();
});

test("writes groups towards their bond", () => {
  const [a, b] = [newAtom("C", { x: 0, y: 0 }), newAtom("OMe", { x: 1, y: 0 })];
  const text = (net: Net) => {
    const { before, main, after } = labelAt(
      { graph: graphOf(net), ends: false },
      b.id,
    )!;
    return [...before, { text: `(${main})` }, ...after].map((run) => run.text).join("");
  };
  expect(text({ atoms: [a, b], bonds: [newBond(a.id, b.id)] })).toBe("(O)Me");
  expect(text({ atoms: [{ ...a, x: 2 }, b], bonds: [newBond(a.id, b.id)] })).toBe(
    "Me(O)",
  );
});

test("sets formulas inside words", () => {
  const shown = (text: string) =>
    wordRuns(text)
      .map(({ text: own, is }) => (is ? `${is}(${own})` : own))
      .join("");
  expect(shown("H2SO4, 80 °C")).toBe("Hsub(2)SOsub(4), 80 °C");
  expect(shown("Cr2O7^2-")).toBe("Crsub(2)Osub(7)sup(2−)");
  expect(shown("Heat for 15 min")).toBe("Heat for 15 min");
  expect(shown("2 NaOH")).toBe("2 NaOH");
});

test("tells R from S, also from behind and turned", () => {
  const sides = (net: Net) => [...handedOf(net).values()].sort().join("");
  expect(sides(alone("C[C@H](N)C(=O)O"))).toBe("S");
  expect(sides(alone("C[C@@H](N)C(=O)O"))).toBe("R");
  const penicillin = alone(PENICILLIN);
  expect(sides(penicillin)).toBe("RRS");
  const all = new Set(penicillin.atoms.map(({ id }) => id));
  expect(sides(flipped(penicillin, all, "across"))).toBe("RRS");
  expect(sides(flipped(penicillin, all, "down"))).toBe("RRS");
  expect(sides(turned(penicillin, all, 1))).toBe("RRS");
  // A stereocenter without a wedge is asked about.
  expect([...stereoOf(alone("CC(N)C(=O)O")).centers.values()]).toEqual(["?"]);
  expect([...stereoOf(alone("C/C=C/C")).doubles.values()]).toEqual(["E"]);
});

test("knows the same molecule when it is drawn another way", () => {
  const same = (a: string, b: string) => {
    const [one, other] = [identityOf(alone(a)), identityOf(alone(b))];
    return [one.exact === other.exact, one.flat === other.flat];
  };
  expect(same("OCC", "CCO")).toEqual([true, true]);
  expect(same("CC1=CC=CC=C1", "CC1=CC=CC=C1")).toEqual([true, true]);
  // The double bonds of a ring can be drawn in two ways.
  expect(same("CC1=CC=CC=C1C", "CC1=C(C)C=CC=C1")).toEqual([true, true]);
  expect(same("C[C@H](N)C(=O)O", "C[C@@H](N)C(=O)O")).toEqual([false, true]);
  expect(same("CCO", "COC")).toEqual([false, false]);
});

test("reads and writes Molfile and SMILES", () => {
  const drawing = alone(PENICILLIN);
  const again = readMolfile(toMolfile(expanded(drawing), "penicillin G"))!;
  expect(identityOf(again).exact).toBe(identityOf(drawing).exact);
  expect(identityOf(readSmiles(toSmiles(drawing)!)!).exact).toBe(
    identityOf(drawing).exact,
  );
  expect(readSmiles("not a molecule")).toBeNull();
  expect(readSmiles("C1CC")).toBeNull();
  expect(readSmiles("CC(=O")).toBeNull();
  expect(readMolfile("hello")).toBeNull();
});

test("finds an atom with too many bonds and puts it right", () => {
  const drawing = alone("CC(=O)C");
  const carbon = drawing.bonds.find(({ order }) => order === 2)!;
  const middle = graphOf(drawing).around(carbon.a).length === 3 ? carbon.a : carbon.b;
  const more = bondFrom(drawing, graphOf(drawing).atoms.get(middle)!, { x: 9, y: 9 });
  const [mistake] = mistakesOf(more);
  expect(mistake).toMatchObject({ atom: middle, el: "C", has: 5, most: 4 });
  expect(mistake.fixes).toEqual([{ is: "order", bond: carbon.id, order: 1 }]);
  expect(mistakesOf(fixed(more, mistake.fixes[0]))).toEqual([]);
  expect(mistakesOf(drawing)).toEqual([]);
});

test("offers a charge for nitrogen with four bonds", () => {
  const n = newAtom("N", { x: 0, y: 0 });
  let drawing = newDrawing("", { atoms: [n] });
  for (const [x, y] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ])
    drawing = bondFrom(drawing, n, { x, y });
  const [{ fixes }] = mistakesOf(drawing);
  expect(fixes[0]).toEqual({ is: "charge", atom: n.id, charge: 1 });
  expect(mistakesOf(fixed(drawing, fixes[0]))).toEqual([]);
});

const aspirin = (
  own: Partial<Record<"acid" | "anhydride" | "aspirin", Partial<Part>>> = {},
) =>
  newDrawing(
    "Aspirin",
    reactionRow(
      [mol("OC(=O)C1=CC=CC=C1O", own.acid), mol("CC(=O)OC(C)=O", own.anhydride)],
      [mol(ASPIRIN, own.aspirin), mol("CC(=O)O")],
      { above: "H2SO4", below: "80 °C, 15 min" },
    ),
  );

test("reads a reaction and sees that it is balanced", () => {
  const drawing = aspirin();
  const steps = stepsOf(drawing);
  expect(steps).toHaveLength(1);
  const [step] = steps;
  expect([step.before.length, step.after.length, step.beside.length]).toEqual([
    2, 2, 0,
  ]);
  const balance = balanceOf(step);
  expect(balance.is === "balanced" && formulaOf(balance.counts)).toBe("C11H12O6");
  expect(altOf(drawing)).toBe(
    "Aspirin: C7H6O3 + C4H6O3 → (H2SO4, 80 °C, 15 min) C9H8O4 + C2H4O2",
  );
});

test("says what a reaction lacks", () => {
  const off = (before: string[], after: string[]) => {
    const row = reactionRow(
      before.map((one) => mol(one)),
      after.map((one) => mol(one)),
    );
    const balance = balanceOf(stepsOf(newDrawing("", row))[0]);
    if (balance.is !== "off") throw new Error(balance.is);
    return balance;
  };
  // An ester forms, and the water was forgotten.
  expect(off(["CC(=O)O", "CCO"], ["CC(=O)OCC"]).missing).toEqual({
    formula: "H2O",
    side: "after",
  });
  expect(off(["[H][H]", "O=O"], ["O"]).numbers).toEqual([2, 1, 2]);
  expect(off(["CCC", "O=O"], ["O=C=O", "O"]).numbers).toEqual([1, 5, 3, 4]);
  expect(off(["C"], ["N"]).numbers).toBeNull();
});

test("follows more than one step", () => {
  const first = reactionRow([mol("C=C")], [mol("CCO")]);
  const more = reactionRow([], [mol("CC=O")]);
  const { drawing } = withDrawing(newDrawing("", first), more);
  const steps = stepsOf(drawing);
  expect(steps).toHaveLength(2);
  expect(steps[1].before.map(formula)).toEqual(["C2H6O"]);
  expect(steps[1].after.map(formula)).toEqual(["C2H4O"]);
});

test("fills in the table of amounts", () => {
  const drawing = aspirin({
    acid: { measured: { mass: 2 } },
    anhydride: { measured: { volume: 5, density: 1.08 } },
    aspirin: { measured: { mass: 2.1 } },
  });
  const { rows, limiting } = amountsOf(stepsOf(drawing)[0]);
  const [acid, anhydride, product, rest] = rows;
  expect(limiting).toBe(acid.molecule);
  expect(acid.moles).toBeCloseTo(14.48, 2);
  expect(anhydride.mass).toBeCloseTo(5.4);
  expect(anhydride.equivalents).toBeCloseTo(3.65, 2);
  expect(product.most).toBeCloseTo(2.609, 3);
  expect(product.yield).toBeCloseTo(0.805, 3);
  expect(rest.yield).toBeNull();
});

test("keeps only what was typed last of an amount", () => {
  expect(measuredWith({ mass: 2 }, "moles", 10)).toEqual({ moles: 10 });
  expect(measuredWith({ volume: 5 }, "density", 1.1)).toEqual({
    volume: 5,
    density: 1.1,
  });
  expect(measuredWith({ mass: 2 }, "mass", null)).toEqual({});
});

/** Hydroxide takes the place of bromine, from behind. */
function swap(product: string): Drawing {
  const drawing = newDrawing(
    "",
    reactionRow([mol("[OH-]"), mol("C[C@H](Br)CC")], [mol(product), mol("[Br-]")]),
  );
  const oxygen = drawing.atoms.find(({ el }) => el === "O")!;
  const bromine = drawing.atoms.find(({ el }) => el === "Br")!;
  const [{ atom: carbon, bond }] = graphOf(drawing).around(bromine.id);
  return {
    ...drawing,
    curves: [
      { id: "1", from: { atom: oxygen.id }, to: { atom: carbon.id }, bend: 1 },
      { id: "2", from: { bond: bond.id }, to: { atom: bromine.id }, bend: 1 },
    ],
  };
}

test("follows the curved arrows of a mechanism", () => {
  const drawing = swap("C[C@@H](O)CC");
  const own = mechanismOf(drawing, stepsOf(drawing)[0]);
  if (own.is !== "right") throw new Error(own.is);
  expect(own.problems).toEqual([]);
  expect(own.moves.map(({ is }) => is)).toEqual(["forms", "breaks"]);
  expect(own.turned).toMatchObject([{ from: "S", to: "R" }]);
  const other = swap("CCOCC");
  expect(mechanismOf(other, stepsOf(other)[0])).toMatchObject({
    is: "wrong",
    wrong: [{}],
  });
});

test("says when a curved arrow can't be right", () => {
  const drawing = swap("C[C@@H](O)CC");
  // Only the first arrow: carbon gets a fifth bond.
  const first = { ...drawing, curves: drawing.curves.slice(0, 1) };
  expect(mechanismOf(first, stepsOf(first)[0])).toMatchObject({
    is: "open",
    problems: [{ is: "too-many", has: 5, most: 4 }],
  });
  const [curve] = drawing.curves;
  const back = { ...drawing, curves: [{ ...curve, from: curve.to, to: curve.from }] };
  expect(mechanismOf(back, stepsOf(back)[0])).toMatchObject({
    problems: [{ is: "no-pair" }],
  });
  const none = { ...drawing, curves: [] };
  expect(mechanismOf(none, stepsOf(none)[0])).toEqual({ is: "none" });
});

test("reads an arrow from a double bond by what is drawn after it", () => {
  const to = (product: string) => {
    const drawing = newDrawing(
      "",
      reactionRow([mol("CC=C"), readNumbered("[H:1][Br:2]")!.net], [mol(product)]),
    );
    const double = drawing.bonds.find(({ order }) => order === 2)!;
    const hydrogen = drawing.atoms.find(({ el }) => el === "H")!;
    const [{ atom: bromine, bond }] = graphOf(drawing).around(hydrogen.id);
    const curves = [
      { id: "1", from: { bond: double.id }, to: { atom: hydrogen.id }, bend: 1 },
      { id: "2", from: { bond: bond.id }, to: { atom: bromine.id }, bend: 1 },
    ];
    return mechanismOf({ ...drawing, curves }, stepsOf(drawing)[0]).is;
  };
  expect(["C[CH+]C", "CC[CH2+]", "CCC"].map(to)).toEqual(["right", "right", "wrong"]);
});

test("makes a step of a mechanism from numbered SMILES", () => {
  const curves = [
    { from: "1", to: "2" },
    { from: "2-3", to: "3-4" },
    { from: "4-5", to: "5" },
  ];
  const drawing = mechanismFrom("[OH-:1].[H:2][CH2:3][C:4](C)(C)[Br:5]", curves)!;
  const [step] = stepsOf(drawing);
  expect(step.after.map(formula)).toEqual(["H2O", "C4H8", "Br−"]);
  expect(mechanismOf(drawing, step)).toMatchObject({ is: "right" });
  // The electrons of an enolate go on from its far end, which has room.
  const enolate = mechanismFrom("C[CH2:4][Br:5].[CH2:3]=[C:2](C)[O-:1]", [
    { from: "1", to: "1-2" },
    { from: "2-3", to: "4" },
    { from: "4-5", to: "5" },
  ])!;
  expect(stepsOf(enolate)[0].after.map(formula)).toEqual(["C5H10O", "Br−"]);
  expect(mechanismFrom("[OH-:1].[CH3:2][Br:3]", [{ from: "1", to: "2" }])).toBeNull();
  expect(mechanismFrom("[OH-:1].[CH3:2][Br:3]", [{ from: "1", to: "9" }])).toBeNull();
});

test("keeps drawn hydrogens at their atom", () => {
  // The engine moves hydrogens behind the other atoms, so its numbers aren't ours.
  const { net, numbered } = readNumbered("[H:1][O:2][C@H](F)Cl")!;
  const own = tidied(net);
  const graph = graphOf(newDrawing("", own));
  expect(graph.around(numbered.get(1)!).map(({ atom }) => atom.id)).toEqual([
    numbered.get(2),
  ]);
  for (const { a, b } of own.bonds) {
    const [from, to] = [graph.atoms.get(a)!, graph.atoms.get(b)!];
    expect(Math.hypot(from.x - to.x, from.y - to.y)).toBeCloseTo(1, 1);
  }
  expect([...stereoOf(own).centers.values()]).toEqual([
    ...stereoOf(mol("O[C@H](F)Cl")).centers.values(),
  ]);
});

/** Everything on its own from left to right, as it is drawn: where it starts and ends. */
const edges = (drawing: Drawing) =>
  [
    ...moleculesOf(drawing).map(({ atoms, bonds, part }) => ({
      atoms,
      bonds,
      parts: [part],
    })),
    ...drawing.arrows.map((arrow) => ({ arrows: [arrow] })),
    ...drawing.notes.map((note) => ({ notes: [note] })),
  ]
    .map((own) => {
      const { box, unit } = drawn(newDrawing("", own), { names: true });
      return {
        left: box.x / unit,
        right: (box.x + box.width) / unit,
        top: box.y / unit,
        bottom: (box.y + box.height) / unit,
      };
    })
    .sort((one, other) => one.left - other.left);
const gaps = (drawing: Drawing) =>
  edges(drawing)
    .slice(1)
    .map(({ left }, n) => left - edges(drawing)[n].right);

test("keeps the distances in a reaction when its molecules are laid out again", () => {
  const drawing = aspirin({
    acid: { name: "salicylic acid", count: 2 },
    aspirin: { name: "aspirin" },
  });
  // The second time nothing is left to do.
  for (const own of [laidOut(drawing), laidOut(laidOut(drawing))]) {
    expect(own.arrows).toEqual(drawing.arrows);
    gaps(own).forEach((gap, n) => expect(gap).toBeCloseTo(gaps(drawing)[n], 1));
  }
  const widths = (own: Drawing) =>
    edges(own).map(({ left, right }) => Math.round((right - left) * 10));
  expect(widths(laidOut(drawing))).not.toEqual(widths(drawing));
});

test("makes room for one molecule, also beside an arrow with a long text", () => {
  const drawing = aspirin();
  const [arrow] = drawing.arrows;
  const long = {
    ...drawing,
    arrows: [{ ...arrow, below: "85 °C, 15 min, then water and ice" }],
  };
  const { id } = moleculesOf(long)[2].atoms[0];
  const own = laidOut(long, new Set([id]));
  expect(moleculesOf(own).slice(0, 2)).toEqual(moleculesOf(long).slice(0, 2));
  gaps(own).forEach((gap, n) => expect(gap).toBeCloseTo(gaps(long)[n], 1));
});

test("keeps what is over an arrow, and other rows, out of the way", () => {
  // Drawn flat and on its side, so that laying it out makes it higher.
  const [{ from, to }] = aspirin().arrows;
  const flat = mol(ASPIRIN);
  const middle = (from.x + to.x) / 2;
  const over = withDrawing(
    aspirin(),
    { ...flat, atoms: flat.atoms.map((atom) => ({ ...atom, y: atom.y / 4 })) },
    { x: middle, y: -2.2 },
  ).drawing;
  const drawing = withDrawing(over, aspirin(), { x: middle, y: 5 }).drawing;
  const own = laidOut(drawing);
  const boxes = edges(own);
  boxes.forEach((one, n) =>
    boxes
      .slice(n + 1)
      .forEach((other) =>
        expect(
          one.right <= other.left || one.bottom <= other.top || other.bottom <= one.top,
        ).toBe(true),
      ),
  );
  expect(own.arrows[0]).toEqual(drawing.arrows[0]);
});

test("leaves a molecule on its own at its place", () => {
  let drawing = newDrawing("", mol(ASPIRIN));
  const middle = middleOf(boxOf(drawing)!);
  // However often it is laid out.
  for (let n = 0; n < 4; n++) {
    drawing = laidOut(drawing);
    const { x, y } = middleOf(boxOf(drawing)!);
    expect(x).toBeCloseTo(middle.x, 2);
    expect(y).toBeCloseTo(middle.y, 2);
  }
  expect(laidOut(newDrawing())).toMatchObject({ atoms: [], arrows: [] });
});

test("writes a reaction from SMILES", () => {
  const drawing = reactionOf("CCBr", "", { above: "NaOH" })!;
  expect(drawing.arrows[0].above).toBe("NaOH");
  expect(drawing.notes.map(({ text }) => text)).toEqual(["?"]);
  expect(stepsOf(reactionOf("CCBr.[OH-]", "CCO.[Br-]")!)[0]).toMatchObject({
    before: [{}, {}],
    after: [{}, {}],
  });
  expect(reactionOf("not smiles", "")).toBeNull();
  expect(netsOf("CC.xx")).toBeNull();
});

test("keeps a drawing whole when it is made small", () => {
  const drawing = reactionOf("C[C@H](Br)CC", "", { above: "NaOH" })!;
  const small = smallOf(drawing);
  const again = drawingOfSmall(small);
  expect(smallOf(again)).toEqual(small);
  expect([...stereoOf(again).centers.values()]).toEqual(["S"]);
});

test("compares a molecule with the right one", () => {
  const right = alone("C[C@@H](O)CC");
  const point = (smiles: string, sides = true) => {
    const { verdict, differences } = comparedWith(alone(smiles), right, sides);
    return [verdict, ...differences];
  };
  expect(point("CC[C@@H](C)O")).toMatchObject(["right", {}, { given: "R" }]);
  const center = { what: "center", el: "C", near: "O", needs: "R" };
  expect(point("CC[C@H](C)O")).toEqual([
    "partly",
    { what: "joined", right: true },
    { ...center, right: false, given: "S" },
  ]);
  expect(point("CCC(C)O")).toContainEqual({ ...center, right: false, given: "" });
  expect(point("CCC(C)O", false)).toEqual(["right", { what: "joined", right: true }]);
  expect(point("CCCCO")).toEqual([
    "wrong",
    { what: "atoms", right: true, more: "", fewer: "" },
    { what: "joined", right: false },
  ]);
  expect(point("CCC(C)Br")).toContainEqual({
    what: "atoms",
    right: false,
    more: "Br",
    fewer: "O",
  });
  expect(point("CCC(C)=O")).toContainEqual({ what: "hydrogens", more: 0, fewer: 2 });
  expect(point("CC[C@@H](C)O.[Na+].[Br-]")[0]).toBe("right");
  expect(point("CC[C@@H](C)O.CC")).toContainEqual({ what: "extra", count: 1 });
});

test("counts lone pairs", () => {
  const water = alone("O");
  expect(pairsOf(graphOf(water), water.atoms[0].id)).toBe(2);
  const ammonium = alone("[NH4+]");
  expect(pairsOf(graphOf(ammonium), ammonium.atoms[0].id)).toBe(0);
});

test("draws a chain as a zigzag", () => {
  let drawing = bondFrom(newDrawing(), { x: 0, y: 0 }, { x: 0.866, y: -0.5 });
  expect(formula(drawing)).toBe("C2H6");
  // Dropping the end on an atom that is there closes the way to it.
  const [a, b] = drawing.atoms;
  drawing = bondFrom(drawing, b, { x: a.x + 0.1, y: a.y }, { order: 2 });
  expect(drawing.atoms).toHaveLength(2);
  expect(drawing.bonds).toMatchObject([{ order: 2 }]);
});

test("changes a bond with a click", () => {
  const drawing = alone("CC");
  const [{ id }] = drawing.bonds;
  const twice = clickedBond(drawing, id, { order: 1 });
  expect(twice.bonds[0].order).toBe(2);
  const wedge = clickedBond(twice, id, { order: 1, wedge: "up" });
  expect(wedge.bonds[0]).toMatchObject({
    order: 1,
    wedge: "up",
    a: drawing.bonds[0].a,
  });
  expect(clickedBond(wedge, id, { order: 1, wedge: "up" }).bonds[0].a).toBe(
    drawing.bonds[0].b,
  );
  expect(clickedBond(wedge, id, { order: 1 }).bonds[0]).not.toHaveProperty("wedge");
});

test("puts rings on bonds, on atoms and in the open", () => {
  const open = withRing(newDrawing(), 6, true, null, { x: 3, y: 3 });
  expect(formula(open.drawing)).toBe("C6H6");
  const [benzene] = [open.drawing];
  for (const { id } of benzene.bonds) {
    const naphthalene = withRing(
      benzene,
      6,
      true,
      { bond: id },
      { x: 0, y: 0 },
    ).drawing;
    expect(formula(naphthalene)).toBe("C10H8");
    expect(mistakesOf(naphthalene)).toEqual([]);
  }
  // A ring at the end of a chain takes its last atom; in a chain it gets a bond.
  const chain = alone("CCC");
  const end = chain.atoms.find(({ id }) => graphOf(chain).around(id).length === 1)!;
  const middle = chain.atoms.find(({ id }) => graphOf(chain).around(id).length === 2)!;
  const at = (atom: string) =>
    withRing(chain, 6, true, { atom }, { x: 0, y: 0 }).drawing;
  expect(formula(at(end.id))).toBe("C8H10");
  expect(formula(at(middle.id))).toBe("C9H12");
  for (const size of [3, 4, 5, 7, 8]) {
    const ring = withRing(newDrawing(), size, false, null, { x: 0, y: 0 }).drawing;
    expect(ring.bonds.every(({ a, b }) => a !== b)).toBe(true);
    expect(formula(ring)).toBe(`C${size}H${2 * size}`);
  }
});

test("takes things out with what hangs on them", () => {
  const drawing = withPart(swap("C[C@@H](O)CC"), "none", { name: "x" });
  const bromine = drawing.atoms.find(({ el }) => el === "Br")!;
  const less = without(drawing, new Set([bromine.id]));
  // The arrow that went to it is gone as well, and so is the bond.
  expect(less.curves).toHaveLength(1);
  expect(less.bonds.some(({ a, b }) => a === bromine.id || b === bromine.id)).toBe(
    false,
  );
  // Taking the only bond of two corners leaves nothing.
  const ethane = alone("CC");
  expect(isEmpty(without(ethane, new Set([ethane.bonds[0].id])))).toBe(true);
});

test("keeps the name of a molecule while it changes", () => {
  let drawing = alone("CCO");
  drawing = withPart(drawing, drawing.atoms[0].id, { name: "ethanol" });
  const holder = drawing.parts[0].atom;
  drawing = without(drawing, new Set([holder]));
  expect(moleculesOf(drawing)[0].part.name).toBe("ethanol");
  drawing = withPart(drawing, drawing.atoms[0].id, { name: "" });
  expect(drawing.parts).toEqual([]);
});

test("keeps a drawing in its files and links", () => {
  const drawing = {
    ...aspirin({ acid: { name: "salicylic acid" } }),
    look: { ...NO_LOOK, colors: true },
  };
  const kept = keptOf(drawing);
  const page = pageOf(drawing, handedOf(drawing));
  const same = (found: Drawing | null) =>
    expect(renumbered(found!)).toEqual(renumbered(drawing));
  same(drawingIn(toSvg(page, altOf(drawing), kept)));
  same(drawingIn(toPdf(page, kept)));
  same(drawingIn(`% ${kept}\n${texOf(drawing)}`));
  same(fromLink(toLink(drawing)));
  expect(drawingIn(toSvg(page, ""))).toBeNull();
  expect(fromLink(toLink(drawing).slice(0, 80))).toBeNull();
  expect(lostIn(page)).toEqual([]);
  expect(hasLetters("⇌")).toBe(false);
});

test("trusts nothing in a drawing from outside", () => {
  expect(readDrawing(null)).toBeNull();
  expect(readDrawing({ atoms: "no" })).toBeNull();
  const found = readDrawing({
    name: 5,
    atoms: [
      { id: "a", el: "C", x: 0, y: 0, charge: 99 },
      { id: "a", el: "C", x: 1, y: 0 },
      { id: "b", el: "<script>", x: 1, y: 0 },
      { id: "c", el: "cl", x: 1, y: 0, charge: 0 },
      { id: "d", el: "C", x: Infinity, y: 0 },
    ],
    bonds: [
      { id: "1", a: "a", b: "c", order: 9, wedge: "side" },
      { id: "2", a: "c", b: "a", order: 1 },
      { id: "3", a: "a", b: "zz", order: 1 },
    ],
    curves: [{ id: "x", from: { atom: "zz" }, to: { atom: "a" } }],
    parts: [{ atom: "a", name: "n", count: -3, measured: { mass: "2", moles: 4 } }],
    look: { style: "huge", colors: 1 },
  })!;
  expect(found.name).toBe("");
  expect(found.atoms).toEqual([
    { id: "a", el: "C", x: 0, y: 0, charge: 4 },
    { id: "c", el: "Cl", x: 1, y: 0, charge: 0 },
  ]);
  expect(found.bonds).toEqual([{ id: "1", a: "a", b: "c", order: 1 }]);
  expect(found.curves).toEqual([]);
  expect(found.parts).toEqual([
    { atom: "a", name: "n", count: 1, measured: { moles: 4 } },
  ]);
  expect(found.look).toEqual(NO_LOOK);
});

test("draws at the sizes that journals ask for", () => {
  const { unit, box, marks } = drawn(alone("CC"));
  expect(unit).toBeCloseTo(19.2);
  expect(box.width).toBeGreaterThan(16);
  expect(marks).toMatchObject([{ is: "line", width: expect.closeTo(0.8) }]);
  // CH3 at both ends when asked.
  const ends = { ...alone("CC"), look: { ...NO_LOOK, ends: true } };
  expect(drawn(ends).marks.filter(({ is }) => is === "text")).toHaveLength(6);
});

test("writes chemfig", () => {
  const code = (drawing: Drawing) => texOf(drawing, { handed: handedOf(drawing) });
  const benzene = withRing(newDrawing(), 6, true, null, { x: 0, y: 0 }).drawing;
  expect(code(benzene)).toMatch(/\\chemfig\{\?\[r1\]/);
  expect(code(benzene).match(/=[_^]/g)).toHaveLength(3);
  expect(code(alone("CC(=O)[O-]"))).toContain("^{-}");
  expect(code(alone("C[C@H](N)C(=O)O"))).toMatch(/<:?\[/);
  const reaction = code(aspirin({ acid: { name: "salicylic acid & more" } }));
  expect(reaction).toContain("\\schemestart");
  // Names have room beside them, and stay out of where the arrow starts.
  expect(reaction).toMatch(/\\hspace\{\d+pt\}\\chemname\{.*more\}\\hspace\{/);
  expect(reaction).toContain(
    "\\arrow(.mid east--.mid west){->[{H$_{2}$SO$_{4}$}][{80 $^\\circ$C, 15 min}]}",
  );
  expect(reaction).toContain("{salicylic acid \\& more}");
  // One alone has its name in the text around it.
  const ethanol = alone("CCO");
  const named = withPart(ethanol, ethanol.atoms[0].id, { name: "Ethanol" });
  expect(named.parts).toMatchObject([{ name: "Ethanol" }]);
  expect(code(named)).not.toContain("Ethanol");
  const mechanism = code(swap("C[C@@H](O)CC"));
  expect(mechanism).toMatch(/\\chemmove\{\n {2}\\draw\[->/);
  expect(mechanism).toContain("@{m1}");
});

test("sees where an element was typed", () => {
  const drawing = alone("CCC");
  const [{ id }] = drawing.atoms;
  expect(formula(withAtom(drawing, id, { el: "O" }))).toBe("C2H6O");
});

test("knows common molecules by name", () => {
  for (const { smiles, formula: own } of COMMON)
    expect(formula(alone(smiles))).toBe(own);
  const found = (text: string) => commonFor(text).map(({ name }) => name);
  expect(found("ibup")).toEqual(["(S)-Ibuprofen", "(R)-Ibuprofen"]);
  expect(found("aspirin")[0]).toBe("Aspirin");
  expect(found("dmf")[0]).toBe("Dimethylformamide");
  expect(found("1,4-dioxane")[0]).toBe("Dioxane");
  expect(found("e")).toEqual([]);
  // Names have no stereocenter left open.
  for (const { smiles, name } of COMMON)
    if (!["Glycerol"].includes(name))
      expect([...stereoOf(alone(smiles)).centers.values()], name).not.toContain("?");
});

test("a larger picture fills the whole of its page", () => {
  const page = pageOf(alone("CCO"));
  const [, width] = /width="([\d.]+)"/.exec(toSvg(page, "", undefined, 2))!;
  expect(Number(width)).toBe(page.width * 2);
  expect(toSvg(page, "", undefined, 2)).toContain(
    `viewBox="0 0 ${page.width} ${page.height}"`,
  );
});

test("sets three or four lone pairs at the sides of the letters", () => {
  const sides = (taken: number[], count: number) =>
    pairAngles(taken, count).map((angle) => Math.round((angle * 180) / Math.PI));
  // Hydroxide has its hydrogen at the left and its charge at the top right.
  expect(sides([Math.PI, -Math.PI / 4], 3)).toEqual([-90, 0, 90]);
  expect(sides([-Math.PI / 4], 4)).toEqual([-90, 0, 90, 180]);
});
