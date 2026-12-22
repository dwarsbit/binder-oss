import { useEffect, useMemo, useState } from "react";
import {
  conceptSources,
  conceptUses,
  hasFound,
  joinVocabularies,
  matcherOf,
  summaryOf,
  usesIn,
  vocabularyOf,
  type ConceptFile,
  type ConceptSource,
  type ConceptSummary,
  type ConceptUses,
  type Matcher,
  type ProposedUse,
  type UsesFile,
  type Vocabulary,
} from "./concepts";
import type { Item } from "./binder";
import type { TextIndex } from "./text";
import type { Project } from "@scholarkit/editor/lib/paths";

const NO_SOURCES: ConceptSource[] = [];

const sameSource = (a: ConceptSource, b: ConceptSource) =>
  a.pages === b.pages &&
  a.file === b.file &&
  a.item.path === b.item.path &&
  a.item.title === b.item.title &&
  a.item.kind === b.item.kind &&
  a.item.year === b.item.year &&
  a.item.dated === b.item.dated &&
  a.item.authors.join("\n") === b.item.authors.join("\n");

/**
 * The sources concepts are followed through, the same list while none
 * of them changes: typing in a note doesn't look through them again.
 * Asked for only where concepts show: `wanted`.
 */
export function useConceptSources(
  project: Project | null,
  items: Item[],
  text: TextIndex | null,
  wanted: boolean,
): ConceptSource[] {
  const now = useMemo(
    () => (wanted && project ? conceptSources(project, items, text) : NO_SOURCES),
    [wanted, project, items, text],
  );
  const [kept, setKept] = useState(now);
  const same =
    kept === now ||
    (kept.length === now.length &&
      now.every((source, i) => sameSource(source, kept[i])));
  if (!same) setKept(now);
  return same ? kept : now;
}

/** How long Binder works on the sources' text before it lets the window draw. */
const SLICE = 12;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

/**
 * Finds the uses of some forms in the sources, in the background, a
 * source at a time, so the window stays quick in a large binder. Gives
 * how far it is; what it found is kept for `conceptUses`.
 */
export function useFound(
  sources: ConceptSource[],
  matchers: Matcher[],
): { ready: boolean; done: number; total: number } {
  const total = sources.length * matchers.length;
  const missing = useMemo(
    () =>
      matchers.flatMap((matcher) =>
        sources
          .filter((source) => !hasFound(source, matcher))
          .map((source) => [source, matcher] as const),
      ),
    [sources, matchers],
  );
  // What the work in the background has done, for the sources and forms it was started for.
  const [found, setFound] = useState<{ of: typeof missing; done: number }>({
    of: missing,
    done: 0,
  });
  useEffect(() => {
    if (!missing.length) return;
    let live = true;
    void (async () => {
      let since = performance.now();
      for (const [index, [source, matcher]] of missing.entries()) {
        usesIn(source, matcher);
        if (performance.now() - since < SLICE) continue;
        await pause();
        if (!live) return;
        setFound({ of: missing, done: index + 1 });
        since = performance.now();
      }
      if (live) setFound({ of: missing, done: missing.length });
    })();
    return () => {
      live = false;
    };
  }, [missing]);
  const done = found.of === missing ? found.done : 0;
  const ready = done >= missing.length;
  return { ready, done: total - missing.length + done, total };
}

/** The matcher of a concept's forms, the same one while they stay the same. */
export function useMatcher(forms: string[], leaveOut: string[]): Matcher {
  const key = JSON.stringify([forms, leaveOut]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => matcherOf(forms, leaveOut), [key]);
}

/**
 * The uses of a concept, with what you decided; null while Binder is
 * still looking through the sources.
 */
export function useConceptUses(
  sources: ConceptSource[],
  forms: string[],
  leaveOut: string[],
  decided: UsesFile,
  proposed?: ProposedUse[],
): { uses: ConceptUses | null; done: number; total: number } {
  const matcher = useMatcher(forms, leaveOut);
  const matchers = useMemo(() => [matcher], [matcher]);
  const { ready, done, total } = useFound(sources, matchers);
  const uses = useMemo(
    () => (ready ? conceptUses(sources, matcher, decided, proposed) : null),
    [ready, sources, matcher, decided, proposed],
  );
  return { uses, done, total };
}

/**
 * The words of all the sources, counted in the background; null until
 * they are. Asked for only where it shows: `wanted`.
 */
export function useVocabulary(
  sources: ConceptSource[],
  wanted: boolean,
): Vocabulary | null {
  // The texts, the same list while no source's text changes: other changes don't count again.
  const [texts, setTexts] = useState(() => sources.map((source) => source.pages));
  const now = sources.map((source) => source.pages);
  if (now.length !== texts.length || now.some((pages, i) => pages !== texts[i]))
    setTexts(now);
  const [counted, setCounted] = useState<{
    of: string[][];
    words: Vocabulary;
  } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void (async () => {
      let since = performance.now();
      const all: Vocabulary[] = [];
      for (const pages of texts) {
        all.push(vocabularyOf(pages));
        if (performance.now() - since < SLICE) continue;
        await pause();
        if (!live) return;
        since = performance.now();
      }
      if (live) setCounted({ of: texts, words: joinVocabularies(all) });
    })();
    return () => {
      live = false;
    };
  }, [texts, wanted]);
  return counted?.of === texts ? counted.words : null;
}

/**
 * Every concept of a binder summed up, for the list; null while Binder
 * is still looking through the sources, or when the list isn't shown.
 */
export function useConceptSummaries(
  sources: ConceptSource[],
  concepts: ConceptFile[],
  decidedOf: (concept: ConceptFile) => UsesFile,
  wanted: boolean,
): { summaries: ConceptSummary[] | null; done: number; total: number } {
  const key = JSON.stringify(concepts.map((c) => [c.forms, c.leaveOut]));
  const matchers = useMemo(
    () =>
      wanted
        ? concepts.map((concept) => matcherOf(concept.forms, concept.leaveOut))
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, wanted],
  );
  const { ready, done, total } = useFound(sources, matchers);
  const summaries = useMemo(
    () =>
      wanted && ready && matchers.length === concepts.length
        ? concepts.map((concept, i) => {
            const decided = decidedOf(concept);
            return summaryOf(
              concept,
              decided,
              conceptUses(sources, matchers[i], decided),
            );
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wanted, ready, sources, matchers, concepts],
  );
  return { summaries, done, total };
}
