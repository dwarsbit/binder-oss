import { describe, expect, it, vi } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { newItemSource } from "./binder";
import { writeHighlights } from "./highlights";
import { defaultLists } from "./lists";
import {
  fullByline,
  itemsInTab,
  lastRead,
  libraryChips,
  listByline,
  noteLastRead,
  noteLink,
  opensOnPhone,
  phoneItems,
  readingPlace,
  searchItems,
} from "./phone";

const project: Project = {
  name: "Thesis",
  folders: [],
  files: [],
  pages: {
    "binder.md": "---\nbinder: 5\n---\n",
    "items/Urban heat.md": newItemSource(
      {
        kind: "article",
        status: "reading",
        title: "Urban heat islands and vulnerable neighbourhoods",
        authors: ["Okafor, Ada", "Lindqvist, Erik"],
        year: "2021",
        publishedIn: "Urban Climate",
        volume: "38",
        pages: "100903",
        markdown: "Strong case for low-income blocks.\n",
      },
      "2026-12-01",
    ),
    "items/Urban heat.highlights.md": writeHighlights("items/Urban heat.md", [
      { id: "h1", category: "claim", page: 4, text: "The hottest blocks were warmer." },
    ]),
    "items/Green roofs.md": newItemSource(
      {
        kind: "article",
        status: "inbox",
        title: "Cooling the city: green roofs in Rotterdam",
        authors: ["de Vries, Anna", "Jansen, Piet", "Bakker, Sem"],
        year: "2023",
      },
      "2026-12-10",
    ),
    "items/Idea.md": newItemSource(
      { kind: "thought", status: "inbox", title: "Compare with Rotterdam" },
      "2026-12-05",
    ),
  },
};

describe("the phone's views of a binder", () => {
  const items = phoneItems(project);

  it("shows the inbox, everything, and the notes, newest first", () => {
    const titles = (tab: Parameters<typeof itemsInTab>[1]) =>
      itemsInTab(items, tab).map((item) => item.title);
    expect(titles("inbox")).toEqual([
      "Cooling the city: green roofs in Rotterdam",
      "Compare with Rotterdam",
    ]);
    expect(titles("library")).toHaveLength(3);
    expect(titles("notes")).toEqual(["Compare with Rotterdam"]);
  });

  it("filters the Library by status and by saved list", () => {
    const lists = defaultLists();
    const chips = libraryChips(items, lists).map((chip) => chip.id);
    expect(chips.slice(0, 2)).toEqual(["all", "status:reading"]);
    expect(chips).toContain("list:Added this week");
    expect(
      itemsInTab(items, "library", "status:reading").map((item) => item.title),
    ).toEqual(["Urban heat islands and vulnerable neighbourhoods"]);
    expect(itemsInTab(items, "library", "list:Gone", lists)).toEqual([]);
  });

  it("shows a saved list in the order made by hand", () => {
    const list = { name: "All", filters: {}, unknown: [] };
    const order = { items: ["Idea", "Urban heat"], byHand: true, unknown: [] };
    expect(
      itemsInTab(
        items,
        "library",
        "list:All",
        [list],
        new Map([["list:All", order]]),
      ).map((item) => item.path),
    ).toEqual(["items/Green roofs.md", "items/Idea.md", "items/Urban heat.md"]);
  });

  it("finds items by any word, in notes and highlights too, without accents", () => {
    const found = (query: string) =>
      searchItems(project, items, query).map((item) => item.path);
    expect(found("rotterdam")).toEqual(["items/Green roofs.md", "items/Idea.md"]);
    expect(found("hottest okafor")).toEqual(["items/Urban heat.md"]);
    expect(found("low-income")).toEqual(["items/Urban heat.md"]);
    expect(found("rötterdam roofs")).toEqual(["items/Green roofs.md"]);
    expect(found("  ")).toHaveLength(3);
  });

  it("writes the lines under a title", () => {
    const [roofs, , heat] = items;
    expect(listByline(roofs)).toBe("de Vries et al. · 2023 · Article");
    expect(listByline(heat)).toBe("Okafor, Lindqvist · 2021 · Urban Climate");
    expect(fullByline(heat)).toBe(
      "Okafor, Ada; Lindqvist, Erik · 2021 · Urban Climate 38, 100903",
    );
  });
});

describe("Continue reading", () => {
  it("goes on with the source last read on the phone, at its page", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
    expect(lastRead()).toBeNull();
    noteLastRead("b1", { path: "items/Urban heat.md", page: 12 }, "Urban heat", 1_000);
    const last = lastRead();
    expect(last).toMatchObject({ project: "b1", title: "Urban heat", at: 1_000 });
    expect(readingPlace(last?.place)).toEqual({
      path: "items/Urban heat.md",
      page: 12,
    });
    expect(readingPlace("items/Urban heat.md")).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("a link in an item's notes", () => {
  const recording = "items/Recording 22 dec, 20 40.md";
  const transcript = "items/Recording 22 dec, 20 40.transcript.md";
  const binder: Project = {
    name: "Thesis",
    folders: [],
    files: ["items/Urban heat.pdf", "items/Data.xlsx"],
    pages: {
      ...project.pages,
      [recording]: `---\ntitle: Recording\nkind: interview\nfile: "Recording 22 dec, 20 40.transcript.md"\n---\n\n`,
      [transcript]: "[00:02] Hallo, wat is dit?\n",
      "items/Paper.md":
        "---\ntitle: Paper\nkind: article\nfile: Urban heat.pdf\n---\n\nNotes.\n",
    },
  };

  it("leads to the moment in a transcript a mark was made at", () => {
    expect(
      noteLink(
        binder,
        recording,
        "Recording%2022%20dec%2C%2020%2040.transcript.md#t=00:02&highlight=64cpkz",
      ),
    ).toEqual({
      to: "place",
      item: recording,
      place: { file: transcript, page: 2, highlight: "64cpkz", text: null },
    });
  });

  it("leads to a page of another item's source", () => {
    expect(noteLink(binder, recording, "Urban%20heat.pdf#page=4")).toMatchObject({
      to: "place",
      item: "items/Paper.md",
      place: { page: 4 },
    });
  });

  it("leads to another item, and out to the web", () => {
    expect(noteLink(binder, recording, "Paper.md")).toEqual({
      to: "item",
      item: "items/Paper.md",
    });
    expect(noteLink(binder, recording, "https://example.org/a")).toEqual({
      to: "web",
      url: "https://example.org/a",
    });
  });

  it("leads nowhere for what the phone can't open", () => {
    for (const href of [
      "Gone.pdf#page=2",
      "Data.xlsx",
      "Gone.md",
      "javascript:alert(1)",
      "../../outside.pdf",
    ])
      expect(noteLink(binder, recording, href)).toBeNull();
  });

  it("opens a transcript the binder has, and no other Markdown", () => {
    expect(opensOnPhone(binder, transcript)).toBe(true);
    expect(opensOnPhone(binder, "items/Gone.transcript.md")).toBe(false);
    expect(opensOnPhone(binder, "items/Paper.md")).toBe(false);
  });
});
