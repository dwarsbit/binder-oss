// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newItemSource, readItem } from "@/lib/binder";
import type { Work } from "@/lib/debate";
import { ResponseDialog } from "./ResponseDialog";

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

const work = (who: string, title: string, year: number): Work => ({
  path: `items/${title}.md`,
  item: readItem(`items/${title}.md`, newItemSource({ title, kind: "book" }))!,
  authors: [who],
  who,
  date: null,
  year,
});
const JAMES = work("James", "Pragmatism", 1907);
const RUSSELL = work("Russell", "Essays", 1908);

const show = async (more: Partial<Parameters<typeof ResponseDialog>[0]> = {}) => {
  const onSave = vi.fn();
  await act(async () =>
    root.render(
      <ResponseDialog
        anchor={host}
        from={RUSSELL}
        text="It is to be condemned."
        citation="Russell 1908, p. 3"
        response={null}
        topics={[]}
        works={[JAMES, RUSSELL]}
        allTopics={[]}
        suggestion={null}
        onSave={onSave}
        onClose={() => {}}
        {...more}
      />,
    ),
  );
  return onSave;
};
const button = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (one) => one.textContent?.trim() === text,
  )!;
const press = (text: string) => act(async () => button(text).click());

describe("the box for a response", () => {
  it("saves nothing before you said what the passage does", async () => {
    const onSave = await show({ suggestion: { to: JAMES } as never });
    expect(button("Save").disabled).toBe(true);
    await press("Objects to");
    await press("Save");
    expect(onSave).toHaveBeenCalledWith({
      response: { does: "objects", to: "items/Pragmatism" },
      topics: [],
    });
  });

  it("keeps the name of a work that isn't in the binder", async () => {
    const onSave = await show({
      response: { does: "agrees", to: "items/Lost book", short: "In part" },
    });
    await press("Builds on");
    await press("Save");
    expect(onSave).toHaveBeenCalledWith({
      response: { does: "builds", to: "items/Lost book", short: "In part" },
      topics: [],
    });
  });
});
