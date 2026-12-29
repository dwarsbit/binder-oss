import { describe, expect, it } from "vitest";
import {
  languageCode,
  languageName,
  languageOfPages,
  languageOfText,
} from "./text-language";

const EN =
  "Man is born free; and everywhere he is in chains. One thinks himself the master of others, and still remains a greater slave than they. How did this change come about? I do not know. What can make it legitimate? That question I think I can answer. If I took into account only force, and the effects derived from it, I should say that as long as a people is compelled to obey, it does well.";
const FR =
  "L’homme est né libre, et partout il est dans les fers. Tel se croit le maître des autres, qui ne laisse pas d’être plus esclave qu’eux. Comment ce changement s’est-il fait ? Je l’ignore. Qu’est-ce qui peut le rendre légitime ? Je crois pouvoir résoudre cette question. Si je ne considérais que la force et l’effet qui en dérive, je dirais que tant qu’un peuple est contraint d’obéir.";
const DE =
  "Der Wille ist eine Art von Causalität lebender Wesen, sofern sie vernünftig sind, und Freiheit würde diejenige Eigenschaft dieser Causalität sein, da sie unabhängig von fremden sie bestimmenden Ursachen wirkend sein kann; so wie Naturnothwendigkeit die Eigenschaft der Causalität aller vernunftlosen Wesen ist, durch den Einfluß fremder Ursachen zur Thätigkeit bestimmt zu werden.";

describe("the language of a text", () => {
  it("is read from its small words", () => {
    expect(languageOfText(EN)).toBe("en");
    expect(languageOfText(FR)).toBe("fr");
    expect(languageOfText(DE)).toBe("de");
  });

  it("is read from its script, with old Greek apart", () => {
    expect(languageOfText("ἔστιν ἄρα ἡ ἀρετὴ ἕξις προαιρετική, ἐν μεσότητι οὖσα")).toBe(
      "grc",
    );
    expect(languageOfText("Η αρετή είναι συνήθεια που γίνεται με επιλογή")).toBe("el");
    expect(languageOfText("Свобода есть осознанная необходимость")).toBe("ru");
  });

  it("stays empty when there is too little to tell", () => {
    expect(languageOfText("Freedom")).toBe("");
    expect(languageOfText("1762 1785 1837")).toBe("");
    expect(languageOfPages([])).toBe("");
  });

  it("goes by most of the pages", () => {
    expect(languageOfPages([EN, FR, FR, FR])).toBe("fr");
  });
});

describe("a language's code and name", () => {
  it("takes what a library or a person types", () => {
    expect(languageCode("de")).toBe("de");
    expect(languageCode("de-DE")).toBe("de");
    expect(languageCode("ger")).toBe("de");
    expect(languageCode("German")).toBe("de");
    expect(languageCode("")).toBe("");
  });

  it("shows its name, or the code when nobody knows it", () => {
    expect(languageName("fr")).toBe("French");
    expect(languageName("grc")).toBe("Ancient Greek");
  });
});
