import { describe, expect, it } from "vitest";
import { readItem, type Item } from "./binder";
import {
  copyOrderedList,
  inOrder,
  isByHand,
  itemName,
  mergeOrder,
  orderedIn,
  placeItems,
  readItemOrders,
  renameOrderedItem,
  renameOrderedList,
  setByHand,
} from "./item-order";
import { readLists } from "./lists";

const item = (name: string, status = "to-read"): Item =>
  readItem(
    `items/${name}.md`,
    `---\ntitle: ${name}\nkind: book\nstatus: ${status}\n---\n`,
  );
const [a, b, c, d] = ["A", "B", "C", "D"].map((name) => item(name));
const paths = (...items: Item[]) => items.map((entry) => entry.path);
const names = (items: Item[]) => items.map((entry) => entry.title);

const LIST = { kind: "list", name: "Books: all, new" } as const;
const KEY = "list:Books: all, new" as const;
const READING = { kind: "reading" } as const;

const BINDER = `---
binder: 3
lists:
  - name: "Books: all, new"
    kind: [book]
topics: [Recall]
---

How do they read?
`;

describe("the order of items", () => {
  it("is written to binder.md apart from the lists, and read back", () => {
    const written = placeItems(BINDER, LIST, KEY, paths(c, a, b), [a, b, c]);
    expect(written).toBe(`---
binder: 3
lists:
  - name: "Books: all, new"
    kind: [book]
topics: [Recall]
item-order:
  - list: "Books: all, new"
    items: [C, A, B]
---

How do they read?
`);
    expect(readItemOrders(written).get(KEY)).toEqual({
      items: ["C", "A", "B"],
      byHand: true,
      unknown: [],
    });
    // An older Binder shows a list with a property it doesn't know empty.
    expect(readLists(written)[0].unknown).toEqual([]);
  });

  it("keeps names with commas, quotes and folders", () => {
    const odd = item('Yes, "no": 1984');
    const root = readItem("Loose.md", "---\ntitle: Loose\n---\n");
    const written = placeItems(BINDER, LIST, KEY, paths(root, odd), [odd, root]);
    expect(readItemOrders(written).get(KEY)?.items).toEqual([
      "./Loose",
      'Yes, "no": 1984',
    ]);
    expect(itemName("items/Term 1/A.md")).toBe("Term 1/A");
  });

  it("reads an order written by hand, and keeps lines it doesn't know", () => {
    const source = `---
binder: 3
item-order:
- list: One
  items: A
  color: red
- items: [B]
- status: reading
  items: [B]
  by-hand: false
---
`;
    const orders = readItemOrders(source);
    expect([...orders.keys()]).toEqual(["list:One", "status:reading"]);
    expect(orders.get("list:One")?.items).toEqual(["A"]);
    expect(orders.get("status:reading")?.byHand).toBe(false);
    expect(renameOrderedList(source, "One", "Two")).toContain(
      "  - list: Two\n    items: [A]\n    color: red\n",
    );
  });

  it("puts items without a place first, as they were", () => {
    const order = { items: ["C", "A"], byHand: true, unknown: [] };
    expect(names(inOrder([a, b, c, d], order))).toEqual(["B", "D", "C", "A"]);
    expect(names(inOrder([a, b, c], { ...order, byHand: false }))).toEqual([
      "A",
      "B",
      "C",
    ]);
    expect(names(inOrder([a, b], undefined))).toEqual(["A", "B"]);
  });

  it("keeps the place of an item that is out of the list for now", () => {
    expect(mergeOrder(["A", "B", "C"], ["C", "A"])).toEqual(["C", "A", "B"]);
    expect(mergeOrder(["B", "A", "C"], ["C", "A"])).toEqual(["B", "C", "A"]);
    expect(mergeOrder(["A", "B", "D", "C"], ["A", "C"])).toEqual(["A", "B", "D", "C"]);
    expect(mergeOrder([], ["C", "A"])).toEqual(["C", "A"]);
  });

  it("forgets an item that left the binder", () => {
    const before = placeItems(BINDER, LIST, KEY, paths(a, b, c), [a, b, c]);
    const after = placeItems(before, LIST, KEY, paths(c, a), [a, c]);
    expect(readItemOrders(after).get(KEY)?.items).toEqual(["C", "A"]);
  });

  it("goes back to the newest first without losing the order", () => {
    const placed = placeItems(BINDER, LIST, KEY, paths(c, a), [a, c]);
    const newest = setByHand(placed, LIST, false, [c, a]);
    expect(newest).toContain("    items: [C, A]\n    by-hand: false\n");
    expect(isByHand(readItemOrders(newest), LIST)).toBe(false);
    expect(names(orderedIn(LIST, [a, c], readItemOrders(newest)))).toEqual(["A", "C"]);
    expect(setByHand(newest, LIST, true, [a, c])).toBe(placed);
  });

  it("starts from the order shown when there is none yet", () => {
    const orders = readItemOrders(setByHand(BINDER, LIST, true, [b, a]));
    expect(orders.get(KEY)?.items).toEqual(["B", "A"]);
    expect(setByHand(BINDER, LIST, false, [b, a])).toBe(BINDER);
  });

  it("orders the reading list within each status", () => {
    const [x, y] = [item("X", "reading"), item("Y", "reading")];
    const all = [a, x, b, y];
    const placed = placeItems(BINDER, READING, "status:reading", paths(y, x), all);
    expect(names(orderedIn(READING, all, readItemOrders(placed)))).toEqual([
      "A",
      "B",
      "Y",
      "X",
    ]);
    const orders = readItemOrders(setByHand(placed, READING, true, [a, b, y, x]));
    expect(orders.get("status:to-read")?.items).toEqual(["A", "B"]);
    expect(orders.get("status:reading")?.items).toEqual(["Y", "X"]);
    expect(orders.has("status:processed")).toBe(false);
  });

  it("brings back the other statuses' orders with the one you change", () => {
    const x = item("X", "reading");
    const all = [a, b, x];
    let source = placeItems(BINDER, READING, "status:to-read", paths(b, a), all);
    source = setByHand(source, READING, false, all);
    source = placeItems(source, READING, "status:reading", paths(x), all);
    expect(readItemOrders(source).get("status:to-read")).toMatchObject({
      items: ["B", "A"],
      byHand: true,
    });
  });

  it("follows an item and a list to another name", () => {
    const placed = placeItems(BINDER, LIST, KEY, paths(c, a), [a, c]);
    const moved = renameOrderedItem(placed, "items/C.md", "items/See.md");
    expect(readItemOrders(moved).get(KEY)?.items).toEqual(["See", "A"]);
    expect(renameOrderedItem(placed, "items/Q.md", "items/R.md")).toBe(placed);

    const renamed = readItemOrders(renameOrderedList(placed, LIST.name, "Books"));
    expect([...renamed.keys()]).toEqual(["list:Books"]);
    const copied = readItemOrders(copyOrderedList(placed, LIST.name, "Copy"));
    expect(copied.get("list:Copy")?.items).toEqual(["C", "A"]);
    expect(readItemOrders(renameOrderedList(placed, LIST.name, null)).size).toBe(0);
  });

  it("leaves a binder without orders as it is", () => {
    expect(renameOrderedList(BINDER, "Books", "More")).toBe(BINDER);
    expect(copyOrderedList(BINDER, "Books", "More")).toBe(BINDER);
  });
});
