// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newItemSource, readItem, type Item, type Status } from "@/lib/binder";
import { Board } from "./ItemList";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (title: string, status: Status) => ({
  ...readItem(
    `items/${title}.md`,
    newItemSource({ title, kind: "article" }, "2026-12-22"),
  ),
  status,
});
const items = [item("First", "to-read"), item("Second", "reading")];

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function show(
  onStatus?: (path: string, status: Status) => void,
  arrange?: (items: Item[]) => Item[],
) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <Board items={items} onOpen={() => {}} onStatus={onStatus} arrange={arrange} />,
    ),
  );
  // The columns side by side, 200px each with 12px between them.
  host.querySelectorAll("[data-status]").forEach((column, at) => {
    vi.spyOn(column, "getBoundingClientRect").mockReturnValue(
      new DOMRect(at * 212, 0, 200, 120),
    );
  });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.restoreAllMocks();
});

/** Drags the first card to `x`, and says what shows before it is let go. */
async function drag(x: number, end = "pointerup", onBoard = true) {
  document.elementFromPoint = () =>
    onBoard ? host!.querySelector(".board") : document.body;
  const at = (clientX: number) => ({
    bubbles: true,
    pointerId: 1,
    clientX,
    clientY: 400,
  });
  await act(async () => {
    host!
      .querySelector(".board-card")!
      .dispatchEvent(new PointerEvent("pointerdown", at(20)));
    window.dispatchEvent(new PointerEvent("pointermove", at(x)));
  });
  const lifted = document.querySelector("body > .board-card-lifted")?.textContent;
  const slot = host!
    .querySelector(".border-dashed")
    ?.closest<HTMLElement>("[data-status]")?.dataset.status;
  await act(async () => {
    window.dispatchEvent(
      end === "Escape"
        ? new KeyboardEvent("keydown", { key: "Escape" })
        : new PointerEvent(end, at(x)),
    );
  });
  expect(document.querySelector("body > .board-card-lifted")).toBeNull();
  return { lifted, slot };
}

describe("the board", () => {
  it("shows the dragged card and its slot, and changes the status on a drop", async () => {
    const onStatus = vi.fn();
    await show(onStatus);
    const { lifted, slot } = await drag(300);
    expect(lifted).toContain("First");
    expect(slot).toBe("reading");
    expect(onStatus).toHaveBeenCalledWith("items/First.md", "reading");
  });

  it("shows the slot where the card lands among the others", async () => {
    const seen: string[][] = [];
    const last = (list: Item[]) => {
      const placed = [...list].sort((a, b) => b.title.localeCompare(a.title));
      seen.push(placed.map((entry) => `${entry.title}: ${entry.status}`));
      return placed;
    };
    await show(vi.fn(), last);
    await drag(300);
    expect(seen[0]).toEqual(["Second: reading", "First: reading"]);
  });

  it("leaves the status on Escape, and outside the board", async () => {
    const onStatus = vi.fn();
    await show(onStatus);
    expect((await drag(300, "Escape")).slot).toBe("reading");
    expect((await drag(300, "pointerup", false)).slot).toBe("to-read");
    expect(onStatus).not.toHaveBeenCalled();
  });

  it("holds its cards in a binder that can't be changed", async () => {
    await show();
    expect((await drag(300)).lifted).toBeUndefined();
  });
});
