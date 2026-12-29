import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ZoteroItem, ZoteroLibrary } from "@scholarkit/editor/references/zotero";
import { t } from "@scholarkit/i18n";
import type { Item } from "./binder";
import type { Elsewhere, HeldWorks, OtherBinder } from "./elsewhere";
import type { From } from "./from";
import type { SavedList } from "./lists";
import {
  itemOfBinderSource,
  itemOfZotero,
  lookOutside,
  readPlace,
  type Held,
  type Looked,
} from "./outside";

/** How long a place's answer counts, in milliseconds, before a list you open asks again. */
const KEPT = 60_000;

/** One place as it was when it was last asked. */
interface Answer {
  items: Item[];
  /** When it was asked; null when only what was kept before is there. */
  at: number | null;
  /** Why there is nothing, or nothing new. */
  problem: string | null;
  works?: HeldWorks;
}

/** What the line under a list that looks outside says about it. */
export interface Checked {
  asking: boolean;
  /** When the oldest answer came. */
  at: number | null;
  /** The places that couldn't be asked: what they held before shows. */
  behind: string[];
  /** Those of them of which nothing was kept, so their sources are missing. */
  missing: string[];
  /** What is wrong with a place, in a sentence. */
  problem: string | null;
}

export interface Outside {
  /** The account's other binders, to choose from; null while they are being read. */
  binders: OtherBinder[] | null;
  /** What a list shows; null for one that looks in this binder only. */
  look: (list: SavedList) => Looked | null;
  /** The items of the places a list looks in, for the tags and topics to choose from. */
  itemsOf: (list: SavedList) => Item[];
  checked: (list: SavedList) => Checked;
  /** How many sources a place holds, where that is known. */
  countOf: (from: From) => number | null;
  /** What a place is called, as it is named now. */
  nameOf: (from: From) => string;
  /** A work of Zotero by its item's path, to add it. */
  workOf: (path: string) => { library: ZoteroLibrary; work: ZoteroItem } | null;
}

const keyOf = (from: From) =>
  from.kind === "binder"
    ? `binder:${from.id}`
    : from.kind === "zotero"
      ? `zotero:${from.library}/${from.collection ?? ""}`
      : null;

const placesOf = (list: SavedList): From[] =>
  (list.from ?? []).filter((from) => keyOf(from) !== null);

/**
 * What the lists show that look in your other binders and in Zotero. Each place is asked when the
 * binder opens, when you open a list that looks there, and when you come back to the window.
 * Undefined where lists look in this binder only: without an account, and in a shared binder.
 */
export function useOutside(
  elsewhere: Elsewhere | undefined,
  lists: SavedList[],
  open: SavedList | null,
  own: Item[],
): Outside | undefined {
  const [binders, setBinders] = useState<OtherBinder[] | null>(null);
  const [answers, setAnswers] = useState<Map<string, Answer>>(new Map());
  const [asking, setAsking] = useState<ReadonlySet<string>>(new Set());
  const asked = useRef(new Map<string, number>());

  const ask = useCallback(
    async (from: From) => {
      const key = keyOf(from);
      if (!elsewhere || !key) return;
      if (Date.now() - (asked.current.get(key) ?? 0) < KEPT) return;
      asked.current.set(key, Date.now());
      setAsking((before) => new Set(before).add(key));
      const answer = (next: (before: Answer | undefined) => Answer) =>
        setAnswers((before) => new Map(before).set(key, next(before.get(key))));
      try {
        if (from.kind === "binder") {
          const held = await elsewhere.sources(from.id);
          answer((before) => ({
            // The same version of the binder: the same items, so nothing is read again.
            items:
              before && before.items.length === held.sources.length && !held.changed
                ? before.items
                : held.sources.map((source) => itemOfBinderSource(from.id, source)),
            at: held.fresh ? Date.now() : (before?.at ?? null),
            problem: null,
          }));
          if (!held.fresh) asked.current.delete(key);
        } else if (from.kind === "zotero") {
          const works = await elsewhere.zotero(from.library, from.collection);
          const { library } = works;
          answer((before) => ({
            items: library
              ? works.works.map((work) => itemOfZotero(library, work))
              : [],
            at: works.fresh ? Date.now() : (before?.at ?? null),
            problem: library
              ? null
              : t(
                  "This device has no Zotero library set up, so its works don't show here. Turn one on in Settings.",
                ),
            works,
          }));
          if (!works.fresh) asked.current.delete(key);
        }
      } catch (error) {
        asked.current.delete(key);
        answer((before) => ({
          items: before?.items ?? [],
          at: before?.at ?? null,
          problem: error instanceof Error ? error.message : String(error),
        }));
      } finally {
        setAsking((before) => {
          const next = new Set(before);
          next.delete(key);
          return next;
        });
      }
    },
    [elsewhere],
  );

  useEffect(() => {
    if (!elsewhere) return;
    let live = true;
    elsewhere.binders().then(
      (found) => live && setBinders(found),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [elsewhere]);

  // One place after another: a binder may have many lists, and an account many binders.
  const wanted = useMemo(() => {
    const all = new Map<string, From>();
    for (const list of [...(open ? [open] : []), ...lists])
      for (const from of placesOf(list)) all.set(keyOf(from)!, from);
    return all;
  }, [lists, open]);
  const keys = [...wanted.keys()].join(" ");
  const askAll = useRef(() => {});
  useEffect(() => {
    askAll.current = () => {
      void (async () => {
        for (const from of wanted.values()) await ask(from);
      })();
    };
  });
  useEffect(() => askAll.current(), [elsewhere, keys, open?.name]);
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === "visible") askAll.current();
    };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  const names = useMemo(
    () => new Map(binders?.map((binder) => [binder.id, binder.name])),
    [binders],
  );

  return useMemo(() => {
    if (!elsewhere) return undefined;
    const nameOf = (from: From): string =>
      from.kind === "here"
        ? t("This binder")
        : from.kind === "binder"
          ? (names.get(from.id) ?? (from.name || t("Another binder")))
          : from.kind === "zotero"
            ? // Your own library has no name to tell it by.
              ((from.collection || from.library.startsWith("groups/")) && from.name) ||
              "Zotero"
            : from.text;
    const heldBy = (list: SavedList): Held[] =>
      placesOf(list).map((from) => ({
        from,
        name: from.kind === "zotero" ? "Zotero" : nameOf(from),
        items: answers.get(keyOf(from)!)?.items ?? [],
      }));
    const looked = new Map<SavedList, Looked>();
    return {
      binders,
      nameOf,
      countOf: (from) =>
        answers.get(keyOf(from) ?? "")?.items.length ??
        (from.kind === "binder"
          ? (binders?.find((binder) => binder.id === from.id)?.works ?? null)
          : null),
      look(list) {
        if (!list.from) return null;
        const before = looked.get(list);
        if (before) return before;
        const now = lookOutside(list, own, heldBy(list));
        looked.set(list, now);
        return now;
      },
      itemsOf: (list) => heldBy(list).flatMap(({ items }) => items),
      checked(list) {
        const places = placesOf(list).map((from) => ({
          from,
          key: keyOf(from)!,
          answer: answers.get(keyOf(from)!),
        }));
        // Asked, without an answer now.
        const silent = places.filter(
          ({ key, answer }) => answer && answer.at === null && !asking.has(key),
        );
        const times = places.map(({ answer }) => answer?.at ?? null);
        return {
          asking: places.some(({ key, answer }) => asking.has(key) || !answer),
          at: times.includes(null) ? null : Math.min(...(times as number[])),
          behind: silent
            .filter(({ answer }) => answer!.items.length > 0)
            .map(({ from }) => nameOf(from)),
          missing: silent
            .filter(({ answer }) => answer!.items.length === 0 && !answer!.works)
            .map(({ from }) => nameOf(from)),
          problem:
            places.find(({ answer }) => answer?.problem)?.answer?.problem ?? null,
        };
      },
      workOf(path) {
        const place = readPlace(path);
        if (place?.kind !== "zotero") return null;
        for (const { works } of answers.values()) {
          const work = works?.works.find((entry) => entry.key === place.key);
          if (work && works?.library?.id === place.library)
            return { library: works.library, work };
        }
        return null;
      },
    };
  }, [elsewhere, names, binders, answers, asking, own]);
}
