import type { SourceDetails } from "@scholarkit/contracts";
import { describe, expect, it } from "vitest";
import { newItemSource, readItem, setProperties } from "./binder";
import {
  isOpenRights,
  itemOfSource,
  rightsOf,
  sourceDate,
  sourceIdOf,
} from "./sources";
import { timelineEntries } from "./timeline";

const APOLOGIE: SourceDetails = {
  id: "ia:bub_gb_U3s55mnLboUC",
  collection: "internet-archive",
  type: "book",
  title: "Apologie ou defense de tresillustre prince Guillaume",
  authors: ["William I, Prince of Orange"],
  year: "1581",
  dated: "1581",
  publisher: "Charles Sylvius",
  language: "fr",
  heldBy: "National Central Library of Rome",
  volume: "",
  rights: "public-domain",
  url: "https://archive.org/details/bub_gb_U3s55mnLboUC",
  image: null,
  pages: 177,
  scan: null,
  noScan: "no-file",
  readAt: { name: "Internet Archive", url: "https://archive.org/details/x" },
};

describe("sources from open collections", () => {
  it("become an item with who holds them, where they were found and their rights", () => {
    const text = newItemSource(itemOfSource(APOLOGIE), "2026-12-22");
    expect(text).toContain(
      [
        "kind: book",
        "status: inbox",
        'dated: "1581"',
        'authors: ["William I, Prince of Orange"]',
        "year: 1581",
        "publisher: Charles Sylvius",
        'url: "https://archive.org/details/bub_gb_U3s55mnLboUC"',
        "held-by: National Central Library of Rome",
        "collection: Internet Archive",
        "rights: Public domain",
        "added: 2026-12-22",
      ].join("\n"),
    );
    const item = readItem("items/Apologie.md", text);
    expect(item).toMatchObject({
      heldBy: "National Central Library of Rome",
      collection: "Internet Archive",
      rights: "Public domain",
      dated: "1581",
    });
    // The rows can be emptied, as any other.
    expect(setProperties(text, { "held-by": null })).not.toContain("held-by");
    // Its own date puts it on the timeline.
    const project = { name: "B", folders: [], pages: { "items/Apologie.md": text } };
    expect(timelineEntries(project, [item]).map((entry) => entry.edtf)).toEqual([
      "1581",
    ]);
  });

  it("are files when they aren't books", () => {
    expect(itemOfSource({ ...APOLOGIE, type: "newspaper" }).kind).toBe("file");
    expect(itemOfSource({ ...APOLOGIE, type: "picture" }).kind).toBe("file");
  });

  it("are known again by their address", () => {
    expect(sourceIdOf(APOLOGIE.url)).toBe(APOLOGIE.id);
    expect(sourceIdOf("https://www.europeana.eu/item/90402/RP_P_1")).toBe(
      "europeana:/90402/RP_P_1",
    );
    expect(sourceIdOf("https://www.europeana.eu/nl/item/90402/RP_P_1?q=x")).toBe(
      "europeana:/90402/RP_P_1",
    );
    expect(sourceIdOf("https://archive.org/web/")).toBeNull();
    expect(sourceIdOf("https://example.org/details/x")).toBeNull();
  });

  it("reads rights and dates", () => {
    expect(rightsOf("public domain")).toBe("public-domain");
    expect(rightsOf("Ask the archive")).toBeNull();
    expect(isOpenRights("cc-by-sa")).toBe(true);
    expect(isOpenRights("cc-nc")).toBe(false);
    expect(isOpenRights(null)).toBe(false);
    expect(sourceDate({ dated: "1852-07-24", year: "1852" })).toMatch(/1852/);
    expect(sourceDate({ dated: "", year: "" })).toBe("");
  });
});
