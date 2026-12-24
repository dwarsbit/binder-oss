// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ContextMenuHost } from "@scholarkit/menu";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Item } from "@/lib/binder";
import { FileCard, splitName } from "./FileCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function show(props: Partial<ComponentProps<typeof FileCard>> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <>
        <FileCard
          item={{ kind: "book" } as Item}
          file="items/Gödel, Escher, Bach.pdf"
          highlights={0}
          onOpen={() => {}}
          {...props}
        />
        <ContextMenuHost />
      </>,
    ),
  );
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

const click = (element: Element | null | undefined) =>
  act(() => element?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const button = (label: string) =>
  host!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

describe("splitName", () => {
  it("keeps the end of the name and its extension together", () => {
    expect(splitName("An Eternal Golden Braid.pdf")).toEqual([
      "An Eternal Golden ",
      "Braid.pdf",
    ]);
    expect(splitName("a.pdf")).toEqual(["", "a.pdf"]);
    expect(splitName("No extension here")).toEqual(["No extension", " here"]);
  });

  it("never cuts between a letter and its accent", () => {
    // As macOS writes it: the accent is a character of its own.
    expect(splitName("Caf\u00e9 \u00e9tude.pdf".normalize("NFD"))).toEqual([
      "Caf\u00e9 ",
      "\u00e9tude.pdf",
    ]);
  });
});

describe("FileCard", () => {
  it("shows the file, its kind and its highlights", () => {
    show({ highlights: 12 });
    expect(host!.textContent).toContain("Gödel, Escher, Bach.pdf");
    expect(host!.textContent).toContain("PDF · 12 highlights");
  });

  it("names a kept web page and an interview's transcript", () => {
    show({ file: "items/Survey.html" });
    expect(host!.textContent).toContain("Web page");
    act(() => root!.unmount());
    host!.remove();
    show({ item: { kind: "interview" } as Item, file: "P03.transcript.md" });
    expect(host!.textContent).toContain("Transcript");
    expect(button("Open")).toBeNull();
  });

  it("opens the file, and replaces or removes it from the menu", () => {
    const [onOpen, onReplace, onRemove] = [vi.fn(), vi.fn(), vi.fn()];
    show({ onOpen, onReplace, onRemove });
    click(button("Open"));
    expect(onOpen).toHaveBeenCalledOnce();
    for (const [label, action] of [
      ["Replace…", onReplace],
      ["Remove…", onRemove],
    ] as const) {
      click(button("More for this file"));
      click(
        [...document.querySelectorAll(".sk-menu [role^=menuitem]")].find(
          (entry) => entry.textContent === label,
        ),
      );
      expect(action).toHaveBeenCalledOnce();
    }
  });

  it("shows a picture made in Automata, and opens it there", () => {
    const [onOpen, onOpenWork] = [vi.fn(), vi.fn()];
    const file = "items/Ends in 01.automata.svg";
    show({ file, picture: "blob:1", onOpen, onOpenWork });
    expect(host!.querySelector("img")?.getAttribute("src")).toBe("blob:1");
    expect(host!.textContent).toContain("Made in Automata");
    click(button("Open in Automata"));
    expect(onOpenWork).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("opens such a picture as a file where Automata can't read the binder", () => {
    const onOpen = vi.fn();
    show({ file: "items/Ends in 01.automata.svg", picture: "blob:1", onOpen });
    click(button("Open"));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("has no menu where the file can't change", () => {
    show();
    expect(button("Open")).not.toBeNull();
    expect(button("More for this file")).toBeNull();
  });
});
