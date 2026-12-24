// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ToAdd } from "@/lib/phone-add";
import { PhoneSave } from "./PhoneSave";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const LINK: ToAdd = {
  kind: "link",
  url: "https://example.org/a",
  title: "Cooling the city",
};

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

function open(prepare: (text: string) => Promise<ToAdd>) {
  const onSave = vi.fn(async () => {});
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <PhoneSave
        shared={{ kind: "text", text: "A page\nhttps://example.org/a" }}
        binders={[{ id: "b", name: "Thesis" }]}
        binder="b"
        prepare={prepare}
        freePdf={async () => null}
        onSave={onSave}
        onClose={() => {}}
      />,
    ),
  );
  const press = async (label: string) => {
    const button = [...host!.querySelectorAll("button")].find(
      (one) => one.textContent === label,
    )!;
    await act(async () => {
      button.click();
      await tick();
    });
  };
  return { onSave, press };
}

describe("Save to Binder", () => {
  it("shows what was shared and looks nothing up before a tap", async () => {
    const prepare = vi.fn(async () => LINK);
    const { press } = open(prepare);
    await act(tick);
    expect(prepare).not.toHaveBeenCalled();
    expect(host!.textContent).toContain("A page");
    await press("Look it up");
    expect(prepare).toHaveBeenCalledExactlyOnceWith("A page\nhttps://example.org/a");
    expect(host!.textContent).toContain("Cooling the city");
  });

  it("looks it up when saving, and saves what it found", async () => {
    const prepare = vi.fn(async () => LINK);
    const { onSave, press } = open(prepare);
    await press("Save");
    expect(prepare).toHaveBeenCalledOnce();
    expect(onSave).toHaveBeenCalledExactlyOnceWith("b", LINK, {
      status: "inbox",
      note: "",
    });
  });

  it("saves nothing when the lookup failed, and offers to try again", async () => {
    const prepare = vi.fn(() => Promise.reject(new Error("No connection")));
    const { onSave, press } = open(prepare);
    await press("Save");
    expect(onSave).not.toHaveBeenCalled();
    expect(host!.textContent).toContain("No connection");
    await press("Try again");
    expect(prepare).toHaveBeenCalledTimes(2);
  });
});
