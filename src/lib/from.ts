/**
 * Where a saved list looks: this binder, your other binders, and Zotero. Kept in `binder.md` as
 * `from`, each place with its name after it, for who reads the file (docs/format.md, "Lists").
 */
export type From =
  | { kind: "here" }
  | { kind: "binder"; id: string; name: string }
  | {
      kind: "zotero";
      /** `local`, `users/123` or `groups/456`. */
      library: string;
      /** One collection of the library; null for all of it. */
      collection: string | null;
      name: string;
    }
  /** What this Binder doesn't know, kept as written. */
  | { kind: "other"; text: string };

const HERE = "this-binder";
const BINDER = /^binder:([A-Za-z0-9_-]{1,64})(?:\s+(.*))?$/;
const ZOTERO =
  /^zotero:(local|(?:users|groups)\/\d+)(?:\/collections\/([A-Za-z0-9]+))?(?:\s+(.*))?$/;

function readOne(text: string): From {
  if (text === HERE) return { kind: "here" };
  const binder = BINDER.exec(text);
  if (binder) return { kind: "binder", id: binder[1], name: (binder[2] ?? "").trim() };
  const zotero = ZOTERO.exec(text);
  if (zotero)
    return {
      kind: "zotero",
      library: zotero[1],
      collection: zotero[2] ?? null,
      name: (zotero[3] ?? "").trim(),
    };
  return { kind: "other", text };
}

/** A name on one line, so that it reads back as it was written. */
const line = (name: string) => name.replace(/\s+/g, " ").trim();

function writeOne(from: From): string {
  switch (from.kind) {
    case "here":
      return HERE;
    case "binder":
      return `binder:${from.id} ${line(from.name)}`.trim();
    case "zotero":
      return `zotero:${from.library}${
        from.collection ? `/collections/${from.collection}` : ""
      } ${line(from.name)}`.trim();
    case "other":
      return from.text;
  }
}

/** The places of a list; undefined for a list that looks in this binder only. */
export function readFrom(words: string[] | undefined): From[] | undefined {
  const places = (words ?? []).map((word) => readOne(word.trim()));
  return places.length === 0 || (places.length === 1 && places[0].kind === "here")
    ? undefined
    : places;
}

export const writeFrom = (from: From[] | undefined): string[] =>
  (readFrom((from ?? []).map(writeOne)) ?? []).map(writeOne);

/** Whether a place is this binder, for a list without any too. */
export const looksHere = (from: From[] | undefined) =>
  !from || from.some((place) => place.kind === "here");

export const samePlace = (a: From, b: From) =>
  a.kind === b.kind &&
  (a.kind === "binder"
    ? a.id === (b as typeof a).id
    : a.kind === "zotero"
      ? a.library === (b as typeof a).library &&
        a.collection === (b as typeof a).collection
      : a.kind !== "other" || a.text === (b as typeof a).text);

/** The places with one more, or without it. This binder comes first; the last one stays. */
export function togglePlace(from: From[] | undefined, place: From): From[] | undefined {
  const now = from ?? [{ kind: "here" }];
  const next = now.some((other) => samePlace(other, place))
    ? now.filter((other) => !samePlace(other, place))
    : place.kind === "here"
      ? [place, ...now]
      : [...now, place];
  if (next.length === 0) return undefined;
  return readFrom(next.map(writeOne));
}
