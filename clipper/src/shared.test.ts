import { describe, expect, it } from "vitest";
import { binderPage, clipUrlKey, newHighlightId, newHighlights } from "./shared";

describe("the clipper's shared helpers", () => {
  it("finds Binder on its own host from the server's address", () => {
    expect(binderPage("https://api.scholarkit.app", "abc")).toBe(
      "https://binder.scholarkit.app/projects/abc",
    );
    expect(binderPage("https://api.scholarkit.app", "")).toBe(
      "https://binder.scholarkit.app/projects",
    );
    expect(binderPage("https://api.scholarkit.app", "abc", "items/A & B.md")).toBe(
      "https://binder.scholarkit.app/projects/abc?item=items%2FA+%26+B.md",
    );
  });

  it("keeps a page's highlights under its address without fragment or trailing slash", () => {
    expect(clipUrlKey("https://Example.org/a/#x")).toBe("https://example.org/a");
    expect(clipUrlKey("https://example.org/a?b=1")).toBe("https://example.org/a?b=1");
  });

  it("makes ids Binder takes", () => {
    expect(newHighlightId()).toMatch(/^[a-z0-9]{6}$/);
  });

  it("tells which highlights a saved item doesn't have yet", () => {
    const saved = [{ id: "a", category: "claim" as const, text: "We skim." }];
    const local = [
      { id: "b", category: "quote" as const, text: "We  skim. " },
      { id: "c", category: "finding" as const, text: "Paper wins." },
    ];
    expect(newHighlights(local, saved).map((h) => h.id)).toEqual(["c"]);
  });
});
