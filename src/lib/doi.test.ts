import { describe, expect, it } from "vitest";
import { doisIn, sameDoi } from "./doi";

describe("doisIn", () => {
  it("finds a DOI in a link and in plain text", () => {
    expect(doisIn("To cite: https://doi.org/10.1080/13562517.2018.1543267")).toEqual([
      "10.1080/13562517.2018.1543267",
    ]);
    expect(doisIn("DOI: 10.1177/0956797614524581.")).toEqual([
      "10.1177/0956797614524581",
    ]);
  });

  it("leaves out the punctuation around it, not brackets of its own", () => {
    expect(doisIn("(see 10.1016/S0140-6736(20)30183-5), and")).toEqual([
      "10.1016/S0140-6736(20)30183-5",
    ]);
    expect(doisIn("“doi:10.1000/xyz123”;")).toEqual(["10.1000/xyz123"]);
  });

  it("joins a DOI broken after its slash", () => {
    expect(doisIn("https://doi.org/10.1080/\n13562517.2018.1543267")).toEqual([
      "10.1080/13562517.2018.1543267",
    ]);
  });

  it("gives each DOI once, in order", () => {
    expect(doisIn("10.1000/A then 10.1000/b and 10.1000/a")).toEqual([
      "10.1000/A",
      "10.1000/b",
    ]);
    expect(doisIn("no DOI, only 10.1000/ and 10.12/x")).toEqual([]);
  });

  it("compares DOIs without case", () => {
    expect(sameDoi("10.1000/ABC", "10.1000/abc")).toBe(true);
  });
});
