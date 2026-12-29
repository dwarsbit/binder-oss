import type { BinderSource } from "@scholarkit/contracts";
import type { ZoteroItem, ZoteroLibrary } from "@scholarkit/editor/references/zotero";
import { describe, expect, it } from "vitest";
import { newItemSource, readItem, type Item } from "./binder";
import { readFrom, togglePlace, writeFrom, type From } from "./from";
import { readLists, writeLists, type Filters, type SavedList } from "./lists";
import {
  fromLabel,
  itemOfBinderSource,
  itemOfZotero,
  lookOutside,
  readPlace,
  type Held,
} from "./outside";
import { sourceKeys } from "./same-source";

const HERE: From = { kind: "here" };
const LIBRARY: From = { kind: "binder", id: "lib1", name: "Reading library" };
const SEMINAR: From = { kind: "binder", id: "sem2", name: "Seminar" };
const ZOTERO: From = {
  kind: "zotero",
  library: "users/12",
  collection: null,
  name: "My library",
};

const source = (title: string, changes: Partial<BinderSource> = {}): BinderSource => ({
  path: `items/${title}.md`,
  title,
  kind: "article",
  status: "to-read",
  authors: ["Okafor, Nkem"],
  year: "2021",
  publishedIn: "",
  doi: "",
  isbn: "",
  arxiv: "",
  pmid: "",
  url: "",
  tags: [],
  topics: [],
  added: "2026-12-01",
  file: "",
  linked: "",
  ...changes,
});

const own = (title: string, details: Record<string, unknown> = {}): Item => ({
  ...readItem(
    `items/${title}.md`,
    newItemSource({ title, kind: "article" }, "2026-12-10"),
  ),
  ...details,
});

const list = (from: From[] | undefined, filters: Filters = {}): SavedList => ({
  name: "On memory",
  from,
  filters,
  unknown: [],
});

const held = (from: From, name: string, sources: BinderSource[]): Held => ({
  from,
  name,
  items: sources.map((one) =>
    itemOfBinderSource(from.kind === "binder" ? from.id : "", one),
  ),
});

const zoteroLibrary = { id: "users/12", group: "" } as unknown as ZoteroLibrary;
const work = {
  key: "ABCD2345",
  version: 3,
  itemType: "journalArticle",
  title: "Spacing in the first year",
  creators: [{ creatorType: "author", lastName: "Adeyemi", firstName: "Tola" }],
  date: "2022",
  tags: [{ tag: "memory" }],
  dateAdded: "2026-12-05T08:24:00Z",
} as unknown as ZoteroItem;

describe("where a list looks", () => {
  it("reads back as it is written, with names for who reads the file", () => {
    const from: From[] = [
      HERE,
      LIBRARY,
      { ...ZOTERO, collection: "QWER7788", name: "Memory" },
      { kind: "other", text: "mendeley:library" },
    ];
    const lines = writeFrom(from);
    expect(lines).toEqual([
      "this-binder",
      "binder:lib1 Reading library",
      "zotero:users/12/collections/QWER7788 Memory",
      "mendeley:library",
    ]);
    expect(readFrom(lines)).toEqual(from);
  });

  it("is left out for this binder only", () => {
    expect(writeFrom(undefined)).toEqual([]);
    expect(writeFrom([HERE])).toEqual([]);
    expect(readFrom(["this-binder"])).toBeUndefined();
  });

  it("is a line of the list in binder.md", () => {
    const written = writeLists("---\nname: Thesis\n---\n", [
      list([HERE, SEMINAR], { tags: ["recall"] }),
      list(undefined),
    ]);
    expect(written).toContain("from: [this-binder, binder:sem2 Seminar]");
    expect(written.match(/from:/g)).toHaveLength(1);
    expect(readLists(written)[0].from).toEqual([HERE, SEMINAR]);
  });

  it("keeps a name with marks that mean something in the file", () => {
    const name = 'Memory: "recall", reading [2026] # old';
    const from: From[] = [HERE, { kind: "binder", id: "lib1", name }];
    const written = writeLists(undefined, [list(from), list(undefined)]);
    expect(readLists(written)[0].from).toEqual(from);
  });

  it("changes one place at a time, and always has one", () => {
    const two = togglePlace(undefined, LIBRARY);
    expect(two).toEqual([HERE, LIBRARY]);
    const only = togglePlace(two, HERE);
    expect(only).toEqual([LIBRARY]);
    expect(togglePlace(only, HERE)).toEqual([HERE, LIBRARY]);
    expect(togglePlace(only, LIBRARY)).toBeUndefined();
  });

  it("says where in a few words", () => {
    const name = (from: From) =>
      from.kind === "here" ? "This binder" : "name" in from ? from.name : "";
    expect(fromLabel(undefined, name)).toBe("This binder");
    expect(fromLabel([SEMINAR], name)).toBe("Seminar");
    expect(fromLabel([HERE, SEMINAR, LIBRARY, ZOTERO], name)).toBe(
      "This binder and 3 more",
    );
  });
});

describe("a list that looks outside its binder", () => {
  it("shows a source once, with every binder it is in", () => {
    const found = lookOutside(
      list([HERE, LIBRARY, SEMINAR]),
      [own("Mine", { doi: "10.1/mine" })],
      [
        held(LIBRARY, "Reading library", [
          source("Recall", { doi: "10.1/recall" }),
          source("Mine there", { doi: "https://doi.org/10.1/MINE" }),
        ]),
        held(SEMINAR, "Seminar", [source("Recall again", { doi: "10.1/recall" })]),
      ],
    );
    expect(found.items.map((item) => item.title)).toEqual(["Mine", "Recall"]);
    expect(found.here).toBe(1);
    expect([...found.where.values()]).toEqual([["Reading library", "Seminar"]]);
    expect(readPlace(found.items[1].path)).toEqual({
      kind: "binder",
      id: "lib1",
      path: "items/Recall.md",
    });
    expect(readPlace("items/Mine.md")).toBeNull();
  });

  it("judges a source where it is", () => {
    const there = [
      source("Read", { status: "processed", doi: "10.1/a" }),
      source("Unread", { status: "to-read", doi: "10.1/b" }),
    ];
    const found = lookOutside(
      list([LIBRARY], { status: ["processed"] }),
      [],
      [held(LIBRARY, "Reading library", there)],
    );
    expect(found.items.map((item) => item.title)).toEqual(["Read"]);
  });

  it("finds a source here by a tag it has only elsewhere, and by its own status", () => {
    const mine = own("Linked", { linked: "k1", status: "reading" });
    const other = held(LIBRARY, "Reading library", [
      source("Linked", { linked: "k1", tags: ["memory"], status: "processed" }),
    ]);
    const look = (filters: Filters) =>
      lookOutside(list([HERE, LIBRARY], filters), [mine], [other]).items;
    expect(look({ tags: ["memory"] })).toEqual([mine]);
    expect(look({ tags: ["memory"], status: ["reading"] })).toEqual([mine]);
    expect(look({ status: ["processed"] })).toEqual([]);
  });

  it("leaves this binder out when the list doesn't look here", () => {
    const found = lookOutside(
      list([LIBRARY]),
      [own("Mine", { doi: "10.1/mine" })],
      [
        held(LIBRARY, "Reading library", [
          source("Mine", { doi: "10.1/mine" }),
          source("Theirs"),
        ]),
      ],
    );
    expect(found.here).toBe(0);
    expect(found.items.map((item) => item.title).sort()).toEqual(["Mine", "Theirs"]);
  });

  it("takes works of Zotero, but not when it asks for a file", () => {
    const spacing = itemOfZotero(zoteroLibrary, work);
    expect(spacing).toMatchObject({
      title: "Spacing in the first year",
      authors: ["Adeyemi, Tola"],
      year: "2022",
      tags: ["memory"],
      added: "2026-12-05",
      zotero: "zotero://select/library/items/ABCD2345",
      status: null,
    });
    expect(readPlace(spacing.path)).toEqual({
      kind: "zotero",
      library: "users/12",
      key: "ABCD2345",
    });
    const zotero: Held = { from: ZOTERO, name: "Zotero", items: [spacing] };
    const look = (filters: Filters, mine: Item[] = []) =>
      lookOutside(list([HERE, ZOTERO], filters), mine, [zotero]);
    expect(look({ tags: ["memory"] }).items).toEqual([spacing]);
    expect(look({ hasFile: false }).items).toEqual([]);
    expect(look({ hasFile: true }).items).toEqual([]);
    // Added from Zotero before: it is the one here.
    const added = own("Another title", { zotero: spacing.zotero });
    expect(look({}, [added])).toMatchObject({ items: [added], here: 1 });
  });

  it("keeps up with a large library", () => {
    const many = Array.from({ length: 5000 }, (_, at) =>
      source(`Work ${at}`, { doi: `10.1/${at % 4000}`, tags: ["recall"] }),
    );
    const places = [held(LIBRARY, "Reading library", many)];
    const found = lookOutside(list([HERE, LIBRARY], { tags: ["recall"] }), [], places);
    // Works that share a DOI show once.
    expect(found.items).toHaveLength(4000);
  });
});

describe("whether two sources are the same work", () => {
  const same = (a: BinderSource, b: BinderSource) =>
    sourceKeys(a).some((key) => sourceKeys(b).includes(key));
  it("goes by an ID, else by title, first author and year", () => {
    expect(
      same(source("A", { doi: "10.1/x" }), source("B", { doi: "doi.org/10.1/x" })),
    ).toBe(false);
    expect(
      same(
        source("A", { doi: "10.1/X" }),
        source("B", { doi: "https://doi.org/10.1/x" }),
      ),
    ).toBe(true);
    expect(same(source("Skimming: a study"), source("Skimming, a study"))).toBe(true);
    expect(same(source("Skimming"), source("Skimming", { year: "2020" }))).toBe(false);
  });
  it("doesn't take two chapters of a book for one", () => {
    const isbn = "978-0-13-468599-1";
    expect(same(source("Chapter 1", { isbn }), source("Chapter 2", { isbn }))).toBe(
      false,
    );
  });
});
