import { isShown } from "@scholarkit/features";

/**
 * Whether Authors has a Debate tab, and a highlight can be a response to another work
 * (docs/feature-flags.md). Decided once, as the app loads.
 */
export const hasDebate = __DEBATE__ && isShown("debate");
