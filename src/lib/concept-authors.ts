import { isShown } from "@scholarkit/features";

/**
 * Whether authors have their own pages, and a concept can be compared between them
 * (docs/feature-flags.md). Decided once, as the app loads.
 */
export const hasConceptAuthors = __CONCEPT_AUTHORS__ && isShown("concept-authors");
