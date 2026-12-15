import { parentOf } from "@scholarkit/editor/lib/paths";
import { authorsShort, type Item } from "./binder";
import { hasPlace, placeHref, placeMark, unitOf } from "./highlights";

/**
 * Argument maps in Binder's notes: a claim's source is a link to the
 * words in an item's source, as a quote taken into notes has.
 */

/** A place in an item's source as a link names it: "Mill 1859, ch. 2". */
export const placeLabel = (item: Item, page: number | null) =>
  [authorsShort(item.authors) || item.title, item.year].filter(Boolean).join(" ") +
  (hasPlace(page, unitOf(item.file)) ? `, ${placeMark(unitOf(item.file), page)}` : "");

/** A passage of an item's source as a claim's source: a link to its words, from the item's notes. */
export const passageSource = (
  item: Item,
  passage: { text: string; page: number | null },
) =>
  `[${placeLabel(item, passage.page)}](${placeHref(parentOf(item.path), {
    file: item.file ?? "",
    page: passage.page,
    highlight: null,
    text: passage.text.replace(/\s+/g, " ").trim(),
  }).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"))})`;

export { draftMap, writeArgdown, type DraftClaim } from "@scholarkit/argdown";
