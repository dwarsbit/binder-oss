import { describe, expect, it } from "vitest";
import cases from "./cases.json";
import type { SearchEntry, SearchResults } from "./engine.js";
import { MemorySearch } from "./memory.js";
import { ServerSearch } from "./server.js";

const entries = cases.entries as SearchEntry[];

describe("ServerSearch", () => {
  it("answers with the server's results and the app's own labels", async () => {
    const memory = new MemorySearch();
    await memory.set(entries.map((entry) => ({ ...entry, meta: "From the server" })));
    const engine = new ServerSearch((query) => memory.search(query));
    await engine.set(entries);
    const results = await engine.search({ text: "argument" });
    const paper = results.groups.find(
      (group) => group.item === "items/Screen or paper.md",
    );
    expect(paper?.meta).toBe("Okafor and Brandt · 2021 · Article");
  });

  it("searches in memory while the server is away, and asks again a minute later", async () => {
    let clock = 0;
    let up = false;
    let asked = 0;
    const engine = new ServerSearch(
      () => {
        asked++;
        return up
          ? Promise.resolve<SearchResults>({ groups: [], scopes: {}, total: 0 })
          : Promise.reject(new Error("away"));
      },
      () => clock,
    );
    await engine.set(entries);
    expect((await engine.search({ text: "students" })).groups.length).toBeGreaterThan(
      0,
    );
    expect(engine.failed).toBe(true);
    await engine.search({ text: "paper" });
    expect(asked).toBe(1);
    up = true;
    clock += 61_000;
    expect((await engine.search({ text: "students" })).groups).toEqual([]);
    expect(asked).toBe(2);
  });
});
