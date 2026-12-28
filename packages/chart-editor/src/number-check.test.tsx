// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NumberTab, numbersIn, useNumbers, type NumberMark } from "./number-check";

let root: Root;
let page: HTMLElement;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => root.unmount());
  page.remove();
});

const SOURCE = `Recall was better, $t(56) = 2.67$, $p = .010$.

The groups differed too, $t(38) = 1.31$, $p = .026$.`;

let marks: NumberMark[] = [];
const onMarks = (next: NumberMark[]) => {
  marks = next;
};
const onShow = vi.fn();
const found = numbersIn("main.tex", SOURCE, "latex");

function Tab() {
  return (
    <NumberTab
      numbers={useNumbers("thesis", found)}
      where="in main.tex"
      scope={{ options: [], value: "", onChange: () => {} }}
      place={({ line }) => `Go to line ${line}`}
      onShow={onShow}
      onMarks={onMarks}
    />
  );
}
const button = (name: string) =>
  [...page.querySelectorAll("button")].find((one) => one.textContent === name)!;
const cards = () => page.querySelectorAll(".number-card");

it("shows the p that doesn't match, and keeps the person's word that it is right", () => {
  act(() => root.render(<Tab />));
  expect(cards()).toHaveLength(1);
  const text = cards()[0]!.textContent.replaceAll("\u00a0", " ");
  expect(text).toContain("t(38) = 1.31, p = .026");
  expect(text).toContain(
    "These numbers give p = .198. That isn't below .05, so this would no longer be a clear result. With t = 2.31 it would match, so check if a digit is wrong.",
  );
  expect(marks).toMatchObject([{ found: { line: 3 }, tone: "bad", selected: false }]);

  act(() => button("Go to line 3").click());
  expect(onShow).toHaveBeenCalledWith(found[1]);
  expect(marks[0]!.selected).toBe(true);

  act(() => button("It is right").click());
  expect(cards()).toHaveLength(0);
  expect(marks).toEqual([]);

  // Opened again, it still holds; and it can be taken back.
  act(() => root.render(null));
  act(() => root.render(<Tab />));
  expect(cards()).toHaveLength(0);
  act(() => button("Undo").click());
  expect(cards()).toHaveLength(1);
});
