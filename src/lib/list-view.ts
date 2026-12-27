/** What the items of a list are counted by. */
export const ASPECTS = [
  "year",
  "topic",
  "tag",
  "kind",
  "status",
  "author",
  "publishedIn",
] as const;
export type Aspect = (typeof ASPECTS)[number];

/** What a chart of a list shows. */
export interface ListView {
  across: Aspect;
  color: Aspect | null;
  /** Each color as its part of 100% in place of the number of items. */
  shares: boolean;
}

export const FIRST_VIEW: ListView = { across: "year", color: "topic", shares: false };
