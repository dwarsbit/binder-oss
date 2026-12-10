import { describe, expect, it } from "vitest";
import { webAddresses } from "./web-address";

const at = webAddresses("/");

describe("webAddresses", () => {
  it("puts the list and each binder under /projects", () => {
    expect(at.list).toBe("/projects");
    expect(at.of("AbC_123-x")).toBe("/projects/AbC_123-x");
  });

  it("reads the binder from an address", () => {
    expect(at.idIn("/projects/AbC_123-x")).toBe("AbC_123-x");
    expect(at.idIn("/projects/AbC_123-x/")).toBe("AbC_123-x");
    expect(at.idIn("/projects/a%20b")).toBe("a b");
  });

  it("finds none on the list or elsewhere", () => {
    expect(at.idIn("/projects")).toBeNull();
    expect(at.idIn("/projects/")).toBeNull();
    expect(at.idIn("/")).toBeNull();
    expect(at.idIn("/AbC_123-x")).toBeNull();
    expect(at.idIn("/projects/%E0%A4%A")).toBeNull();
  });

  it("leaves a right address alone", () => {
    expect(at.better("/projects")).toBeNull();
    expect(at.better("/projects/AbC_123-x")).toBeNull();
  });

  it("sends everything else to the list", () => {
    expect(at.better("/")).toBe("/projects");
    expect(at.better("/projects/")).toBe("/projects");
    expect(at.better("/AbC_123-x")).toBe("/projects");
    expect(at.better("/some/where")).toBe("/projects");
  });
});
