// @vitest-environment happy-dom
import type { BinderSource } from "@scholarkit/contracts";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newItemSource, readItem } from "@/lib/binder";
import type { Elsewhere } from "@/lib/elsewhere";
import type { From } from "@/lib/from";
import type { BinderStore } from "@/lib/store";
import type { Outside } from "@/lib/use-outside";
import { BindersPanel } from "./BindersPanel";
import { FromChip } from "./FromChip";
import { AlsoUseDialog, ShareQuestion, StaysElsewhere } from "./LinkedSource";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (node: React.ReactNode) => act(async () => root.render(node));
const buttons = () => [
  ...document.querySelectorAll<HTMLButtonElement>("button, [role=option]"),
];
const button = (text: string) =>
  buttons().find((one) => one.textContent?.includes(text))!;
const press = (text: string) => act(async () => button(text).click());

const source = (title: string, changes: Partial<BinderSource> = {}): BinderSource => ({
  path: `items/${title}.md`,
  title,
  kind: "article",
  status: null,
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

/** Two binders: a library of your own, and one that others see. */
function elsewhere(changes: Partial<Elsewhere> = {}): Elsewhere {
  const held: Record<string, BinderSource[]> = {
    lib: [source("Recall", { file: "Recall.pdf" }), source("Skimming")],
    lab: [source("Recall"), source("Sleep")],
  };
  return {
    here: "thesis",
    open: vi.fn(),
    binders: async () => [
      { id: "lib", name: "Reading library", works: 2 },
      { id: "lab", name: "Lab readings", sharedBy: "Sofie", works: 2 },
    ],
    sources: async (id) => ({
      version: "1",
      sources: held[id],
      shared: id === "lab",
      fresh: true,
      changed: true,
    }),
    zotero: async () => ({ library: null, works: [], fresh: true }),
    links: async () => ({ links: {}, shared: false }),
    isShared: async () => false,
    copies: async () => [],
    read: async () => ({ source: "", file: null }),
    bytes: async () => null,
    add: vi.fn(async (_from: string, paths: string[]) => ({
      items: paths.map((path) => ({ from: path, state: "added" as const, path })),
      inStep: true,
    })),
    ...changes,
  };
}

const item = readItem(
  "items/Recall.md",
  newItemSource({ title: "Recall", kind: "article", authors: ["Okafor, Nkem"] }),
);

describe("Your binders in Add to binder", () => {
  const panel = (from: Elsewhere, shared = false) => (
    <BindersPanel
      elsewhere={from}
      inBinder={(one) => one.title === "Skimming"}
      shared={shared}
      people={shared ? ["Noor", "Sofie"] : []}
      binderName="Thesis"
      onAdded={onAdded}
      onClose={onClose}
    />
  );
  const onAdded = vi.fn();
  const onClose = vi.fn();
  beforeEach(() => vi.clearAllMocks());

  it("adds what you choose, and not what is here already", async () => {
    const from = elsewhere();
    await render(panel(from));
    expect(button("Skimming").disabled).toBe(true);
    expect(button("Add sources").disabled).toBe(true);
    await press("Recall");
    await press("Add 1 source");
    expect(from.add).toHaveBeenCalledWith("lib", ["items/Recall.md"], {
      highlights: false,
    });
    expect(onAdded).toHaveBeenCalledWith(["items/Recall.md"]);
    expect(onClose).toHaveBeenCalled();
  });

  it("says that a shared binder gets copies of its own, and who sees them", async () => {
    await render(panel(elsewhere(), true));
    expect(host.textContent).toContain(
      "Noor and Sofie will see these sources and their PDFs.",
    );
    expect(host.textContent).toContain("Bring your highlights too");
  });

  it("says so too for a source from a binder others see", async () => {
    await render(panel(elsewhere()));
    expect(host.textContent).toContain("stay the same in both binders");
    await press("Lab readings");
    expect(host.textContent).toContain("Others see Lab readings too");
  });

  it("keeps the dialog open with the reason when adding fails", async () => {
    const add = vi.fn(async () => {
      throw new Error("Your storage is full.");
    });
    await render(panel(elsewhere({ add })));
    await press("Recall");
    await press("Add 1 source");
    expect(host.querySelector("[role=alert]")!.textContent).toBe(
      "Your storage is full.",
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("Also use in another binder", () => {
  it("leaves out the binders that have the source", async () => {
    const from = elsewhere();
    const targets = async () => [
      { id: "lib", name: "Reading library", updatedAt: "" },
      { id: "sem", name: "Seminar", updatedAt: "" },
    ];
    from.sources = async (id) => ({
      version: "1",
      sources: id === "lib" ? [source("Recall", { linked: "k1" })] : [],
      shared: false,
      fresh: true,
      changed: true,
    });
    await render(
      <AlsoUseDialog
        item={{ ...item, linked: "k1" }}
        elsewhere={from}
        mover={{ targets } as never}
        shared={false}
        onClose={() => {}}
      />,
    );
    expect(button("Reading library").disabled).toBe(true);
    await press("Seminar");
    await press("Add to Seminar");
    expect(from.add).toHaveBeenCalledWith("thesis", ["items/Recall.md"], {
      to: "sem",
      highlights: false,
    });
    await press("Open Seminar");
    expect(from.open).toHaveBeenCalledWith("sem", "items/Recall.md");
  });
});

describe("the questions before deleting and sharing", () => {
  it("says which binders keep a source", async () => {
    await render(
      <StaysElsewhere
        here="Thesis"
        file
        notes
        binders={[
          { id: "a", name: "Seminar" },
          { id: "b", name: "Reading library" },
        ]}
      />,
    );
    expect(host.textContent).toContain("It stays in Seminar and Reading library.");
    expect(host.textContent).toContain(
      "Your notes in Thesis aren't in Seminar and Reading library.",
    );
  });

  const question = (from: Elsewhere, lists: string, onContinue: () => void) => (
    <ShareQuestion
      elsewhere={from}
      store={
        {
          load: async () => ({
            name: "Thesis",
            folders: [],
            pages: { "binder.md": lists },
          }),
        } as unknown as BinderStore
      }
      name="Thesis"
      onContinue={onContinue}
      onCancel={() => {}}
    />
  );

  it("goes on at once when nothing changes by sharing", async () => {
    const onContinue = vi.fn();
    await render(question(elsewhere(), "", onContinue));
    expect(onContinue).toHaveBeenCalledOnce();
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("says what sharing changes for linked sources and for lists", async () => {
    const onContinue = vi.fn();
    const links = async () => ({
      links: { k1: [{ id: "lib", name: "Reading library" }] },
      shared: false,
    });
    const lists =
      '---\nlists:\n  - name: On memory\n    from: [this-binder, "binder:lib Reading library"]\n---\n';
    await render(question(elsewhere({ links }), lists, onContinue));
    expect(onContinue).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      "1 source in this binder is also in your other binders.",
    );
    expect(document.body.textContent).toContain(
      "The list “On memory” looks outside this binder.",
    );
    await press("Continue to sharing");
    expect(onContinue).toHaveBeenCalledOnce();
  });
});

describe("From in a list's filter bar", () => {
  const outside = {
    binders: [{ id: "lib", name: "Reading library", works: 412 }],
    nameOf: (from: From) =>
      from.kind === "here" ? "This binder" : "name" in from ? from.name : "",
    countOf: () => 412,
  } as unknown as Outside;

  it("adds a binder, and takes out one that is gone", async () => {
    const onChange = vi.fn();
    const old: From = { kind: "binder", id: "old", name: "Old thesis" };
    await render(
      <FromChip
        from={[{ kind: "here" }, old]}
        here={14}
        outside={outside}
        open
        onOpen={() => {}}
        onChange={onChange}
      />,
    );
    expect(button("From").textContent).toBe("FromThis binder and 1 more");
    await press("Reading library");
    expect(onChange).toHaveBeenLastCalledWith([
      { kind: "here" },
      old,
      { kind: "binder", id: "lib", name: "Reading library" },
    ]);
    await press("Old thesis, no longer in your account");
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});
