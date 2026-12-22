import { isDesktop } from "@scholarkit/editor/lib/platform";
import { WritingChecks, WritingStore, type SendGrammar } from "@scholarkit/writing";
import { loadDictionary } from "@scholarkit/writing/dictionaries";

/**
 * Binder's writing settings on this device. Grammar is on in the browser, where the binder is on
 * our server already; in the desktop app you turn it on, because it sends text there.
 */
const store = new WritingStore("binder", !isDesktop);

/** The checks of one binder; grammar only with `send`, for an account. */
export const writingChecks = (binder: string, send?: SendGrammar) =>
  new WritingChecks(store, binder, loadDictionary, send);
