import type { ZoteroCollection } from "@scholarkit/editor/references/zotero";

/** A collection with how deep it sits, for a list that reads as a tree. */
export interface Shelf extends ZoteroCollection {
  depth: number;
}

/** Collections in tree order: each under the one it sits in. */
export function shelves(collections: ZoteroCollection[]): Shelf[] {
  const keys = new Set(collections.map((c) => c.key));
  const out: Shelf[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const collection of collections) {
      const top = collection.parent === null || !keys.has(collection.parent);
      if (parent === null ? top : collection.parent === parent) {
        out.push({ ...collection, depth });
        walk(collection.key, depth + 1);
      }
    }
  };
  walk(null, 0);
  return out;
}
