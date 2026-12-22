// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ContextMenuHost } from "@scholarkit/menu";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NO_QUESTION } from "@/lib/binder";
import { Sidebar, type SidebarProps } from "./Sidebar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function show(props: Partial<SidebarProps> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <>
        <Sidebar
          binderName="Thesis"
          about={NO_QUESTION}
          view={{ kind: "inbox" }}
          onView={() => {}}
          counts={{ inbox: 0, reading: 0, notes: 0 }}
          concepts={0}
          tags={[
            { tag: "methods", count: 1 },
            { tag: "recall", count: 3 },
          ]}
          lists={["First", "Second", "Third"].map((name) => ({ name, count: 0 }))}
          topics={[
            { name: "Recall", count: 0, group: "Memory" },
            { name: "Screens", count: 0, group: "Memory" },
            { name: "Cost", count: 0, group: "" },
          ]}
          onSearch={() => {}}
          onSettings={() => {}}
          width={248}
          onResize={() => {}}
          {...props}
        />
        <ContextMenuHost />
      </>,
    ),
  );
}

function hide() {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
}

afterEach(() => {
  hide();
  localStorage.clear();
  vi.restoreAllMocks();
});

const group = (name: string) => host!.querySelector(`nav[aria-label="${name}"]`)!;
const rows = (name: string) =>
  [...group(name).querySelectorAll(".row")].map((row) => row.textContent);
const click = (element: Element) =>
  act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

/** Lays the rows of a group out 29px apart, and drags one of them down by so much. */
async function drag(name: string, index: number, by: number, end = "pointerup") {
  const places = [...group(name).querySelectorAll("[data-row]")];
  places.forEach((place, at) => {
    const box = () => new DOMRect(0, at * 29, 240, 28);
    vi.spyOn(place, "getBoundingClientRect").mockImplementation(box);
    vi.spyOn(place.firstElementChild!, "getBoundingClientRect").mockImplementation(box);
  });
  const at = (y: number) => ({ bubbles: true, pointerId: 1, clientX: 20, clientY: y });
  const start = index * 29 + 14;
  await act(async () => {
    places[index].firstElementChild!.dispatchEvent(
      new PointerEvent("pointerdown", at(start)),
    );
    window.dispatchEvent(new PointerEvent("pointermove", at(start + by)));
  });
  const lifted = document.querySelector("body > .popover")?.textContent;
  await act(async () => {
    window.dispatchEvent(
      end === "Escape"
        ? new KeyboardEvent("keydown", { key: "Escape" })
        : new PointerEvent(end, at(start + by)),
    );
  });
  return lifted;
}

describe("the sidebar's groups", () => {
  it("close, and stay closed", async () => {
    await show();
    await click(group("Tags").querySelector("h2 button")!);
    expect(rows("Tags")).toEqual([]);
    expect(rows("Saved lists")).toHaveLength(3);
    hide();
    await show();
    expect(rows("Tags")).toEqual([]);
    await click(group("Tags").querySelector("h2 button")!);
    expect(rows("Tags")).toHaveLength(2);
  });

  it("sort tags by use, and remember it", async () => {
    await show();
    expect(rows("Tags")).toEqual(["methods1", "recall3"]);
    await click(group("Tags").querySelector('[aria-label="Sort tags"]')!);
    const items = [...document.querySelectorAll('.sk-menu [role^="menuitem"]')];
    await click(items.find((item) => item.textContent?.includes("Most used"))!);
    expect(rows("Tags")).toEqual(["recall3", "methods1"]);
    hide();
    await show();
    expect(rows("Tags")).toEqual(["recall3", "methods1"]);
  });

  it("show the dragged list, and put it where it is dropped", async () => {
    const onOrderLists = vi.fn();
    await show({ onOrderLists });
    expect(await drag("Saved lists", 0, 58)).toBe("First");
    expect(onOrderLists).toHaveBeenCalledWith(["Second", "Third", "First"]);
    expect(document.querySelector("body > .popover")).toBeNull();
  });

  it("leave the order on Escape, and in a binder that can't be changed", async () => {
    const onOrderLists = vi.fn();
    await show({ onOrderLists });
    expect(await drag("Saved lists", 0, 58, "Escape")).toBe("First");
    expect(onOrderLists).not.toHaveBeenCalled();
    hide();
    await show();
    expect(await drag("Saved lists", 0, 58)).toBeUndefined();
  });

  it("keep a topic in its own group", async () => {
    const onOrderTopics = vi.fn();
    await show({ onOrderTopics });
    await drag("Topics", 0, 500);
    expect(onOrderTopics).toHaveBeenCalledWith(["Screens", "Recall", "Cost"]);
  });
});
