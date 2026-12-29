import { isShown } from "@scholarkit/features";

/**
 * Whether sources can be in several binders, and lists can look outside their binder
 * (docs/feature-flags.md). Decided once, as the app loads.
 */
export const hasLinkedSources = __LINKED_SOURCES__ && isShown("linked-sources");
