// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchQuestion } from "@/lib/binder";
import { QuestionDialog, uniqueKeywords } from "./QuestionDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ABOUT: ResearchQuestion = {
  question: "Do students read less on screen?",
  description: "A thesis.",
  subQuestions: ["How much do they finish?"],
  keywords: ["reading"],
};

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

const field = (name: string) =>
  [
    ...host.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>("textarea, input"),
  ].find(
    (one) =>
      one.getAttribute("aria-label") === name || one.labels?.[0]?.textContent === name,
  )!;
const type = (name: string, value: string) =>
  act(() => {
    const element = field(name);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(
      element,
      value,
    );
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
const save = () =>
  act(() =>
    host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );

describe("the research question dialog", () => {
  it("saves only what changed", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    act(() =>
      root.render(<QuestionDialog about={ABOUT} onSave={onSave} onClose={onClose} />),
    );
    type("Description", "A thesis on the first term.");
    save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      description: "A thesis on the first term.",
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("saves nothing when nothing changed, and leaves out empty sub-questions", () => {
    const onSave = vi.fn();
    act(() =>
      root.render(<QuestionDialog about={ABOUT} onSave={onSave} onClose={() => {}} />),
    );
    save();
    expect(onSave).not.toHaveBeenCalled();
    type("Sub-question 1", "  ");
    save();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ subQuestions: [] });
  });

  it("only shows it where the binder can't be changed", () => {
    act(() => root.render(<QuestionDialog about={ABOUT} onClose={() => {}} />));
    expect(host.querySelector("textarea, input")).toBeNull();
    expect(host.textContent).toContain("How much do they finish?");
  });

  it("keeps each keyword once", () => {
    expect(uniqueKeywords([" Reading ", "reading", "", "screen  use"])).toEqual([
      "Reading",
      "screen use",
    ]);
  });
});
