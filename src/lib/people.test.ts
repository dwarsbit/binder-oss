import { describe, expect, it } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { itemsOf } from "./binder";
import { readHighlights } from "./highlights";
import {
  entitiesIn,
  entityContents,
  entityWrites,
  mergedEntityFile,
  readEntityFile,
  writeEntityFile,
} from "./people";
import { filterEntries, timelineCsv, timelineEntries, yearCounts } from "./timeline";

const project: Project = {
  name: "Revolt",
  folders: ["items", "people", "places"],
  pages: {
    "binder.md": "---\nbinder: 5\n---\n",
    "items/Towns in revolt.md":
      '---\ntitle: Towns in revolt\nkind: book\nauthors: ["Vermeulen, Hendrik"]\nyear: 2014\nfile: Towns in revolt.pdf\n---\n',
    "items/Towns in revolt.highlights.md":
      "---\nhighlights-of: Towns in revolt.md\n---\n\n" +
      "- **Event** · p. 168 · 1574-10-03 · Relief of Leiden · “Boisot’s ships reached the town” · [[Sieges]] [[people/Louis de Boisot]] [[places/Leiden]] ^a1\n" +
      "- **Event** · p. 112 · 1573-07-13 · Haarlem surrenders · “Haarlem opened its gates” · [[places/Haarlem]] ^a2\n" +
      "- **Claim** · p. 3 · “The towns chose Orange” · [[people/William of Orange]] ^a3\n",
    "items/Letter.md":
      "---\ntitle: Letter from the magistrates of Leiden\nkind: file\ndated: 1574-08\npeople: [William of Orange]\nplaces: [Leiden]\n---\n",
    "people/William of Orange.md":
      "---\nkind: person\nabout: Prince of Orange\nalso-known-as: [Orange, the Prince]\nlived: 1533/1584\n---\n\nMy notes.\n",
    "places/Leiden.md": "---\nkind: place\n---\n",
  },
};

describe("people and places", () => {
  const items = itemsOf(project);

  it("are not items", () => {
    expect(items.map((item) => item.path).sort()).toEqual([
      "items/Letter.md",
      "items/Towns in revolt.md",
    ]);
  });

  it("reads and writes their files, keeping lines Binder doesn't know", () => {
    const file = readEntityFile(
      "person",
      "people/William of Orange.md",
      project.pages["people/William of Orange.md"],
    );
    expect(file).toMatchObject({
      name: "William of Orange",
      about: "Prince of Orange",
      aka: ["Orange", "the Prince"],
      lived: "1533/1584",
      markdown: "My notes.\n",
    });
    const written = writeEntityFile("place", "---\nwikidata: Q43631\n---\n", {
      about: "Town in Holland",
      aka: ["Leyden", "Leyden"],
    });
    expect(written).toBe(
      "---\nkind: place\nabout: Town in Holland\nalso-known-as: [Leyden]\nwikidata: Q43631\n---\n\n",
    );
  });

  it("lists everyone named, with their events and sources", () => {
    expect(
      entitiesIn(project, items, "person").map(({ name, path, events, sources }) => ({
        name,
        path,
        events,
        sources,
      })),
    ).toEqual([
      { name: "Louis de Boisot", path: null, events: 1, sources: 1 },
      {
        name: "William of Orange",
        path: "people/William of Orange.md",
        events: 1,
        sources: 2,
      },
    ]);
    const leiden = entityContents(project, items, "place", "Leiden");
    expect(
      leiden.sources.map((s) => [s.item.title, s.highlights.length, s.onItem]),
    ).toEqual([
      ["Towns in revolt", 1, false],
      ["Letter from the magistrates of Leiden", 0, true],
    ]);
  });

  it("follow a new name everywhere, and go everywhere when deleted", () => {
    const renamed = Object.fromEntries(
      entityWrites(project, items, "place", "Leiden", "Leyden"),
    );
    expect(renamed["items/Letter.md"]).toContain("places: [Leyden]");
    expect(
      readHighlights(renamed["items/Towns in revolt.highlights.md"]).highlights[0],
    ).toMatchObject({
      places: ["Leyden"],
      topics: ["Sieges"],
      date: "1574-10-03",
    });
    const gone = Object.fromEntries(
      entityWrites(project, items, "person", "William of Orange", null),
    );
    expect(gone["items/Letter.md"]).not.toContain("people:");
    expect(
      readHighlights(gone["items/Towns in revolt.highlights.md"]).highlights[2].people,
    ).toBeUndefined();
  });

  it("merge into one, which keeps the other's names and notes", () => {
    const merged = mergedEntityFile(
      "person",
      project.pages["people/William of Orange.md"],
      "William of Orange",
      "---\nkind: person\nalso-known-as: [Willem]\n---\n\nFrom the letter.\n",
      "The Prince of Orange",
    );
    expect(readEntityFile("person", "x.md", merged)).toMatchObject({
      aka: ["Orange", "the Prince", "The Prince of Orange", "Willem"],
      markdown: "My notes.\n\nFrom the letter.\n",
    });
  });
});

describe("the timeline", () => {
  const items = itemsOf(project);
  const entries = timelineEntries(project, items);

  it("puts dated highlights and dated items in order", () => {
    expect(entries.map((entry) => [entry.edtf, entry.title])).toEqual([
      ["1573-07-13", "Haarlem surrenders"],
      ["1574-08", "Letter from the magistrates of Leiden"],
      ["1574-10-03", "Relief of Leiden"],
    ]);
    expect(yearCounts(entries)).toMatchObject({ first: 1573, last: 1574 });
  });

  it("filters by person, place and years", () => {
    expect(filterEntries(entries, { place: "Leiden" }).map((e) => e.title)).toEqual([
      "Letter from the magistrates of Leiden",
      "Relief of Leiden",
    ]);
    expect(
      filterEntries(entries, { person: "Louis de Boisot", from: 1574 }),
    ).toHaveLength(1);
    expect(filterEntries(entries, { to: 1573 })).toHaveLength(1);
  });

  it("exports as CSV with the first and last day", () => {
    const [head, first] = timelineCsv(entries).split("\r\n");
    expect(head).toBe("date,start,end,event,passage,source,page,people,places,topics");
    expect(first).toBe(
      "1573-07-13,1573-07-13,1573-07-13,Haarlem surrenders,Haarlem opened its gates,Towns in revolt,p. 112,,Haarlem,",
    );
  });
});
