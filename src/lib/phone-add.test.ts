import { afterEach, describe, expect, it, vi } from "vitest";
import type { Project } from "@scholarkit/editor/lib/paths";
import { setWorkLookup, type LookedUpWork } from "@scholarkit/editor/references/lookup";
import { itemsOf, newItemSource } from "./binder";
import { binderAdder, linkIn } from "./phone-add";
import type { BinderStore } from "./store";

const WORK: LookedUpWork = {
  type: "article",
  author: ["Okafor, Ada", "Lindqvist, Sven"],
  editor: [],
  title: "Cooling the city",
  year: "2023",
  container: "Urban Climate",
  publisher: "",
  place: "",
  volume: "",
  issue: "",
  pages: "",
  doi: "10.1016/j.uclim.2023.1",
  url: "",
  isbn: "",
  arxiv: "",
  pmid: "",
};

function binder(pages: Record<string, string> = {}) {
  let project: Project = { name: "Thesis", folders: ["items"], pages, files: [] };
  const written: Record<string, string> = {};
  const files: string[] = [];
  const store = {
    place: "account",
    writePage: vi.fn(async (path: string, source: string) => {
      written[path] = source;
    }),
    writeFile: vi.fn(async (path: string) => {
      files.push(path);
    }),
    download: vi.fn(async (_url: string, path: string) => {
      files.push(path);
    }),
    openAccessPdfs: vi.fn(async () => ["https://example.org/a.pdf"]),
    fetchWeb: vi.fn(async (url: string) =>
      url.endsWith(".pdf")
        ? { url, contentType: "application/pdf", html: "" }
        : { url, contentType: "text/html", html: "" },
    ),
  } as unknown as BinderStore;
  const adder = binderAdder({
    store,
    project: () => project,
    commit: (next) => {
      project = next;
    },
    addedBy: () => "Sam",
  });
  return { adder, store, written, files, project: () => project };
}

afterEach(() => setWorkLookup(null));

describe("binderAdder", () => {
  it("looks a DOI up, adds the work to the inbox and saves its free PDF next to it", async () => {
    setWorkLookup(async (kind, id) =>
      kind === "doi" && id === WORK.doi ? WORK : null,
    );
    const { adder, files, project } = binder();
    const what = await adder.prepare(`https://doi.org/${WORK.doi}`);
    expect(what.kind).toBe("work");
    const path = await adder.add(what, { note: "For chapter 2" });
    await vi.waitFor(() => expect(files).toEqual(["items/Cooling the city.pdf"]));
    const [item] = itemsOf(project());
    expect(item).toMatchObject({
      path,
      title: "Cooling the city",
      status: "inbox",
      doi: WORK.doi,
      file: "items/Cooling the city.pdf",
      addedBy: "Sam",
    });
    expect(item.markdown).toContain("For chapter 2");
  });

  it("says when the work is in the binder already", async () => {
    setWorkLookup(async () => WORK);
    const { adder } = binder({
      "items/Cooling the city.md": newItemSource({
        title: "Cooling the city",
        kind: "article",
        doi: WORK.doi,
      }),
    });
    await expect(adder.prepare(WORK.doi)).rejects.toThrow(/in the binder already/);
  });

  it("takes the link from shared text, with the page's title before it", async () => {
    expect(linkIn("Heat and health https://who.int/heat")).toBe("https://who.int/heat");
    const { adder } = binder();
    expect(await adder.prepare("Heat and health https://who.int/heat")).toEqual({
      kind: "link",
      url: "https://who.int/heat",
      title: "Heat and health",
    });
    expect(await adder.prepare("A thought about roofs")).toEqual({
      kind: "thought",
      text: "A thought about roofs",
    });
  });

  it("adds a note with its first line as the title, with the status chosen", async () => {
    const { adder, project, written } = binder();
    const path = await adder.add(
      {
        kind: "thought",
        text: "Roofs and heat\nGreen roofs cool streets less than trees.",
      },
      { status: "to-read" },
    );
    expect(written[path]).toBeDefined();
    expect(itemsOf(project())[0]).toMatchObject({
      title: "Roofs and heat",
      kind: "thought",
      status: "to-read",
    });
  });
});
