import { parentOf } from "@scholarkit/editor/lib/paths";
import type { Item } from "./binder";
import { placeHref } from "./highlights";
import { citedPlace } from "./numbering";

/**
 * Argument maps in Binder's notes: a claim's source is a link to the
 * words in an item's source, as a quote taken into notes has.
 */

/** A passage of an item's source as a claim's source: a link to its words, from the item's notes. */
export const passageSource = (
  item: Item,
  passage: { text: string; page: number | null; ref?: string },
) =>
  `[${citedPlace(item, passage)}](${placeHref(parentOf(item.path), {
    file: item.file ?? "",
    page: passage.page,
    highlight: null,
    text: passage.text.replace(/\s+/g, " ").trim(),
  }).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"))})`;

export { draftMap, writeArgdown, type DraftClaim } from "@scholarkit/argdown";
