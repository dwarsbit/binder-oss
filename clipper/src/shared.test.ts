import { describe, expect, it } from "vitest";
import { binderOf, binderPage, binderPages } from "./shared";

describe("Binder's pages for the clipper", () => {
  it("finds Binder on its own host from any of the server's hosts", () => {
    expect(binderPage("https://api.scholarkit.app", "/projects/a")).toBe(
      "https://binder.scholarkit.app/projects/a",
    );
    expect(binderPages("https://app.scholarkit.app")).toBe(
      "https://binder.scholarkit.app/*",
    );
  });

  it("keeps /binder on a server of one's own", () => {
    expect(binderPage("https://scholarkit.example.com", "/projects")).toBe(
      "https://scholarkit.example.com/binder/projects",
    );
    expect(binderPages("https://scholarkit.example.com")).toBe(
      "https://scholarkit.example.com/binder/*",
    );
  });

  it("reads the binder from its page's address", () => {
    expect(binderOf("https://binder.scholarkit.app/projects/AbC_1?item=x")).toBe(
      "AbC_1",
    );
    expect(binderOf("https://scholarkit.example.com/binder/projects/AbC_1")).toBe(
      "AbC_1",
    );
    expect(binderOf("https://binder.scholarkit.app/projects")).toBeNull();
    expect(binderOf("https://example.com/projects/AbC_1")).toBeNull();
    expect(binderOf("not an address")).toBeNull();
  });
});
