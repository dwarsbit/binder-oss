import { describe, expect, it } from "vitest";
import { readItem } from "./binder";
import {
  anchorsOf,
  citedPlace,
  numberingOf,
  numbersFound,
  printedScheme,
  sameNumberedWork,
  tidyPassage,
} from "./numbering";

const item = (properties: string) =>
  readItem("items/A.md", `---\nkind: book\n${properties}\n---\n`);
const republic = item("title: Republic\nauthors: [Plato]\nyear: 1892\nfile: A.pdf");

describe("an item's numbering", () => {
  it("follows from who wrote what", () => {
    expect(numberingOf(republic)).toMatchObject({
      scheme: "stephanus",
      cite: "Rep.",
      own: false,
    });
    expect(printedScheme(republic)).toBe("stephanus");
    expect(numberingOf(item("title: White Teeth\nauthors: [Zadie Smith]"))).toBeNull();
  });

  it("is what the item says, when it does", () => {
    const own = item("title: Ethics\nauthors: [Spinoza]\nnumbering: book\ncite-as: E");
    expect(numberingOf(own)).toMatchObject({ scheme: "book", cite: "E", own: true });
    expect(printedScheme(own)).toBeNull();
    expect(
      numberingOf(item("title: Republic\nauthors: [Plato]\nnumbering: pages")),
    ).toBeNull();
    // Not a numbering Binder knows: as if it said nothing.
    expect(
      numberingOf(item("title: Republic\nauthors: [Plato]\nnumbering: spine")),
    ).toMatchObject({ scheme: "stephanus" });
  });

  it("writes a typed passage one way", () => {
    const numbering = numberingOf(republic)!;
    expect(tidyPassage(numbering, "514A-C")).toBe("514a–c");
    expect(tidyPassage(numbering, "Rep. 514a")).toBe("514a");
    expect(tidyPassage(numbering, " the “cave” ")).toBe("the cave");
  });

  it("shows from where to where the numbers were checked", () => {
    const checked = item('numbers: ["621d @ 338:0.5", 514a @ 223:0.1, 327a @ 1:0.2]');
    expect(numbersFound(checked)).toBe("327a–621d");
    expect(anchorsOf(checked)).toHaveLength(3);
    expect(numbersFound(item("numbers: none"))).toBe("");
  });

  it("knows two editions of a work", () => {
    const shorey = item('title: The Republic of Plato\nauthors: ["Shorey, Paul"]');
    expect(sameNumberedWork(republic, shorey)).toBe(true);
    const aurelius = item("title: Meditations\nauthors: [Marcus Aurelius]");
    const descartes = item('title: Meditations\nauthors: ["Descartes, René"]');
    expect(sameNumberedWork(aurelius, descartes)).toBe(false);
    expect(sameNumberedWork(republic, aurelius)).toBe(false);
  });
});

describe("where a quote is from", () => {
  it("is the passage, as the work is cited", () => {
    expect(citedPlace(republic, { page: 223, ref: "514a" })).toBe("Plato, Rep. 514a");
    expect(citedPlace(republic, { page: 223 })).toBe("Plato 1892, p. 223");
    const bible = item("title: The Holy Bible\nyear: 1989\nfile: A.pdf");
    expect(citedPlace(bible, { page: 9, ref: "John 13:34" })).toBe("John 13:34");
  });

  it("is the passage after the year, for a work without a short title", () => {
    const five = item(
      "title: Five Dialogues\nauthors: [Plato]\nyear: 2002\nfile: A.pdf",
    );
    expect(citedPlace(five, { page: 3, ref: "17a" })).toBe("Plato 2002, 17a");
  });
});
