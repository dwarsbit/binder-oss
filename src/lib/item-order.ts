import { parseProperties, type Property } from "@scholarkit/editor/lib/properties";
import type { Item, Status } from "./binder";
import { READING, type View } from "./items";
import { readEntries, writeEntries } from "./lists";

/** What has an order of its own: a saved list, or a status on the reading list. */
export type OrderKey = `list:${string}` | `status:${Status}`;

export interface ItemOrder {
  /** The items in their order, by name: see `itemName`. */
  items: string[];
  /** False while the list shows its newest items first and keeps this order for later. */
  byHand: boolean;
  /** Lines this Binder doesn't know, kept as written. */
  unknown: Property[];
}

export type ItemOrders = Map<string, ItemOrder>;

const ORDER = "item-order";
const KNOWN = new Set(["list", "status", "items", "by-hand"]);

/** An item as an order names it: its file without `.md`, from the `items` folder. */
export const itemName = (path: string) => {
  const name = path.replace(/\.md$/i, "");
  return name.startsWith("items/") ? name.slice("items/".length) : `./${name}`;
};

/** The orders in `binder.md`, by what they are the order of. */
export function readItemOrders(source: string | undefined): ItemOrders {
  const orders: ItemOrders = new Map();
  for (const entry of readEntries(source, ORDER) ?? []) {
    const properties = parseProperties(entry.join("\n"));
    const get = (key: string) => {
      const found = properties.find((p) => p.kind !== "raw" && p.key === key);
      return found && found.kind !== "raw" ? found : undefined;
    };
    const of = (["list", "status"] as const).find((key) => get(key));
    if (!of) continue;
    const key = `${of}:${String(get(of)?.value).trim()}`;
    const items = get("items");
    if (orders.has(key)) continue;
    orders.set(key, {
      items:
        items?.kind === "list"
          ? items.value
          : items
            ? [String(items.value).trim()].filter(Boolean)
            : [],
      byHand: get("by-hand")?.value !== false,
      unknown: properties.filter((p) => p.kind === "raw" || !KNOWN.has(p.key)),
    });
  }
  return orders;
}

/** `binder.md` with these orders. Its other lines stay as written. */
function writeItemOrders(source: string | undefined, orders: ItemOrders): string {
  if (orders.size === 0 && !readEntries(source, ORDER)) return source ?? "";
  return writeEntries(
    source,
    ORDER,
    [...orders].map(([key, order]) => {
      const at = key.indexOf(":");
      return [
        { kind: "text", key: key.slice(0, at), value: key.slice(at + 1) },
        { kind: "list", key: "items", value: order.items },
        ...(order.byHand
          ? []
          : [{ kind: "boolean" as const, key: "by-hand", value: false }]),
        ...order.unknown,
      ];
    }),
  );
}

/** The orders a view shows its items in: a saved list has one, the reading list one for each status. */
export const orderKeys = (view: View): OrderKey[] =>
  view.kind === "list"
    ? [`list:${view.name}`]
    : view.kind === "reading"
      ? READING.map((status): OrderKey => `status:${status}`)
      : [];

/** The order an item has its place in, in a view. */
export const orderKeyOf = (view: View, item: Item): OrderKey | null =>
  view.kind === "list"
    ? `list:${view.name}`
    : view.kind === "reading" && item.status
      ? `status:${item.status}`
      : null;

/** Whether a view shows its items in an order of your own. */
export const isByHand = (orders: ItemOrders, view: View) =>
  orderKeys(view).some((key) => orders.get(key)?.byHand);

/** Items, newest first, put in their order. The ones without a place in it come first. */
export function inOrder(items: Item[], order: ItemOrder | undefined): Item[] {
  if (!order?.byHand) return items;
  const places = new Map(order.items.map((name, at) => [name, at]));
  const place = (item: Item) => places.get(itemName(item.path)) ?? -1;
  return [...items].sort((a, b) => place(a) - place(b));
}

/** A view's items, newest first, as the view shows them: the reading list status by status. */
export function orderedIn(view: View, items: Item[], orders: ItemOrders): Item[] {
  if (view.kind === "list") return inOrder(items, orders.get(`list:${view.name}`));
  if (view.kind !== "reading") return items;
  return READING.flatMap((status) =>
    inOrder(
      items.filter((item) => item.status === status),
      orders.get(`status:${status}`),
    ),
  );
}

/**
 * `shown` with the names among `before` that aren't in it, each after the name
 * it came after. So an item that is out of a list for now keeps its place.
 */
export function mergeOrder(before: string[], shown: string[]): string[] {
  const merged = [...shown];
  const present = new Set(shown);
  before.forEach((name, at) => {
    if (present.has(name)) return;
    present.add(name);
    merged.splice(at === 0 ? 0 : merged.indexOf(before[at - 1]) + 1, 0, name);
  });
  return merged;
}

/**
 * `binder.md` with the items of one order as `shown`, by their paths, and the
 * view that shows it in the order made by hand. `all` are the binder's items:
 * ones that are gone lose their place.
 */
export function placeItems(
  source: string | undefined,
  view: View,
  key: OrderKey,
  shown: string[],
  all: Item[],
): string {
  const orders = readItemOrders(source);
  const known = new Set(all.map((item) => itemName(item.path)));
  const before = orders.get(key);
  for (const other of orderKeys(view)) {
    const order = orders.get(other);
    if (order) orders.set(other, { ...order, byHand: true });
  }
  orders.set(key, {
    items: mergeOrder(
      (before?.items ?? []).filter((name) => known.has(name)),
      shown.map(itemName),
    ),
    byHand: true,
    unknown: before?.unknown ?? [],
  });
  return writeItemOrders(source, orders);
}

/**
 * `binder.md` with a view's items in the order made by hand, or with the newest
 * first. An order made before comes back; without one, the items keep the places
 * they have now.
 */
export function setByHand(
  source: string | undefined,
  view: View,
  byHand: boolean,
  shown: Item[],
): string {
  const orders = readItemOrders(source);
  for (const key of orderKeys(view)) {
    const order = orders.get(key);
    if (order) {
      orders.set(key, { ...order, byHand });
    } else if (byHand) {
      const items = shown
        .filter((item) => orderKeyOf(view, item) === key)
        .map((item) => itemName(item.path));
      if (items.length) orders.set(key, { items, byHand, unknown: [] });
    }
  }
  return writeItemOrders(source, orders);
}

/** `binder.md` after an item's file got another name: it keeps its places. */
export function renameOrderedItem(
  source: string | undefined,
  from: string,
  to: string,
): string {
  const [before, after] = [itemName(from), itemName(to)];
  const orders = readItemOrders(source);
  let changed = false;
  for (const [key, order] of orders) {
    if (!order.items.includes(before)) continue;
    changed = true;
    orders.set(key, {
      ...order,
      items: order.items
        .filter((name) => name !== after)
        .map((name) => (name === before ? after : name)),
    });
  }
  return changed ? writeItemOrders(source, orders) : (source ?? "");
}

/** `binder.md` after a list got another name, or with null after it was deleted. */
export function renameOrderedList(
  source: string | undefined,
  from: string,
  to: string | null,
): string {
  const orders = readItemOrders(source);
  // An order left by a list that is gone isn't the new one's.
  const next: ItemOrders = new Map();
  for (const [key, order] of orders) {
    if (key === `list:${from}`) {
      if (to !== null) next.set(`list:${to}`, order);
    } else if (to === null || key !== `list:${to}`) {
      next.set(key, order);
    }
  }
  return writeItemOrders(source, next);
}

/** `binder.md` with a copy of a list's order for its duplicate. */
export function copyOrderedList(
  source: string | undefined,
  from: string,
  to: string,
): string {
  const orders = readItemOrders(source);
  const order = orders.get(`list:${from}`);
  if (order) orders.set(`list:${to}`, order);
  else orders.delete(`list:${to}`);
  return writeItemOrders(source, orders);
}
