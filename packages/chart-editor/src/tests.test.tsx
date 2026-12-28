// @vitest-environment happy-dom
import { NO_CHOICE, readTable, type Chart, type Design } from "@scholarkit/chart";
import { ContextMenuHost } from "@scholarkit/menu";
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ChartView } from "./ChartView";
import { PeopleNeeded } from "./PeopleNeeded";
import { newChart } from "./read";

let root: Root;
let page: HTMLElement;
let now: Chart;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.assign(HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
  page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => root.unmount());
  page.remove();
});

function View({ first, onNow }: { first: Chart; onNow: (chart: Chart) => void }) {
  const [chart, setChart] = useState(first);
  const change = (next: Chart) => {
    setChart(next);
    onNow(next);
  };
  return <ChartView chart={chart} onChange={change} />;
}
const render = (what: ReactNode) =>
  act(() =>
    root.render(
      <>
        {what}
        <ContextMenuHost />
      </>,
    ),
  );

const TABLE = [
  "Student\tGroup\tScore\tHours",
  ...[12, 14, 11, 15, 13, 16, 12, 14].map(
    (n, i) => `a${i}\tA\t${n}\t${n / 2 + (i % 3)}`,
  ),
  ...[9, 10, 8, 12, 11, 9, 10, 7].map((n, i) => `b${i}\tB\t${n}\t${n / 2 + (i % 2)}`),
].join("\n");

/** Shows a chart of the table, with columns by their names. */
function show(design: Partial<Design>) {
  const chart = newChart("", readTable(TABLE)!.columns);
  const id = (name: string | null | undefined) =>
    chart.columns.find((column) => column.name === name)?.id ?? null;
  const { x, y, color, ...rest } = design;
  now = {
    ...chart,
    design: { ...chart.design, ...rest, x: id(x), y: id(y), color: id(color) },
  };
  render(<View first={now} onNow={(next) => (now = next)} />);
}
const click = (name: string | RegExp, within = "button") =>
  act(() => {
    const found = [...document.querySelectorAll<HTMLElement>(within)].find((one) => {
      const text = one.getAttribute("aria-label") ?? one.textContent;
      return typeof name === "string" ? text === name : name.test(text);
    });
    if (!found) throw new Error(`no ${String(name)}`);
    found.click();
  });
const said = (what: string) => page.querySelector(what)?.textContent ?? null;
const tested = () => said(".cht-test h3");

it("answers beside the chart, and remembers a choice while it is closed", () => {
  show({ kind: "box", x: "Group", y: "Score" });
  expect(tested()).toBeNull();
  click("Do the groups differ?");
  expect(tested()).toMatch(/^Score is [\d.]+ higher for A than for B\.$/);
  expect(now.test).toEqual(NO_CHOICE);
  expect(page.textContent).not.toMatch(/undefined|NaN|\{\w+\}|[\uE000\uE001]/);

  click(/^Test: /);
  click(/Mann-Whitney/, "[role^=menuitem]");
  expect(now.test).toMatchObject({ ranks: true });
  expect(said(".cht-paper")).toMatch(/U\s=\s/);

  click("Close the test");
  expect(tested()).toBeNull();
  expect(now.test).toBeUndefined();
  click("Do the groups differ?");
  expect(now.test).toMatchObject({ ranks: true });
});

it("explains p with shuffles of the table's own rows", () => {
  show({ kind: "box", x: "Group", y: "Score" });
  click("Do the groups differ?");
  click("What does this mean?");
  expect(said("dialog h3")).toMatch(/^What does p\s[=<]\s\.\d+ mean\?$/);
  expect(said("dialog")).toContain("10,000");
  click("Close", "dialog button");
  expect(page.querySelector("dialog")).toBeNull();
});

it("starts over when the columns ask something else, and counts what was tested", () => {
  show({ kind: "box", x: "Group", y: "Score" });
  click("Do the groups differ?");
  click("Close the test");
  expect(said(".cht-tried")).toBeNull();

  click(/^Up: /);
  click("Hours", "[role^=menuitem]");
  expect(now.test).toBeUndefined();
  click("Do the groups differ?");
  click("Scatter");
  click(/^Across: /);
  click("Score", "[role^=menuitem]");
  expect(tested()).toContain("go");
  expect(now.tried).toHaveLength(3);
  expect(said(".cht-tried")).toContain("You have tested 3 things in this table.");
  click("See all 3");
  expect(page.querySelectorAll(".cht-tried li")).toHaveLength(3);
});

it("says how many people a study needs", () => {
  render(<PeopleNeeded onBack={() => {}} />);
  const answer = () => said("[role=status]");
  expect(answer()).toContain("You need 64 people in each group, so 128 in total.");
  expect(answer()).toContain("With 30 in each group");
  expect(answer()).toContain("48%");
  expect(said(".cht-paper p")).toMatch(/effect of d\s=\s0\.5 with 80% power/);

  click(/^Your question: /);
  click("Do three or more groups differ?", "[role^=menuitem]");
  click(/^Groups: /);
  click("4", "[role^=menuitem]");
  expect(answer()).toContain("You need 45 people in each group, so 180 in total.");

  click(/^Your question: /);
  click("Do two things go together?", "[role^=menuitem]");
  expect(answer()).toContain("You need 85 people.");
  expect(said(".cht-paper p")).toMatch(/correlation of r\s=\s\.3 with/);
});
