import { useEffect, useMemo, useState } from "react";
import {
  conceptSources,
  conceptUses,
  hasFound,
  joinVocabularies,
  findsWith,
  matcherOf,
  matchersOf,
  readUses,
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
import type { Authors } from "./authors";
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
  a.item.language === b.item.language &&
  a.item.authorPages === b.item.authorPages &&
  a.item.translators.join("\n") === b.item.translators.join("\n") &&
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

/** What is looked for in each source: one concept's forms. */
type Matchers = (source: ConceptSource) => Matcher;

/**
 * Finds the uses of some concepts in the sources, in the background, a
 * source at a time, so the window stays quick in a large binder. Gives
 * how far it is; what it found is kept for `conceptUses`.
 */
export function useFound(
  sources: ConceptSource[],
  concepts: Matchers[],
): { ready: boolean; done: number; total: number } {
  const total = sources.length * concepts.length;
  const missing = useMemo(
    () =>
      concepts.flatMap((matchers) =>
        sources
          .map((source) => [source, matchers(source)] as const)
          .filter(([source, matcher]) => !hasFound(source, matcher)),
      ),
    [sources, concepts],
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

/** The authors of a source, by the names of their pages. */
export type AuthorsOfSource = (source: ConceptSource) => string[];

/** Gives a source's authors, by the same function while no source changes hands. */
export function useAuthorsOfSource(authors: Authors): AuthorsOfSource {
  const key = JSON.stringify([...authors.byItem]);
  return useMemo(() => {
    const byItem = new Map(JSON.parse(key) as Array<[string, string[]]>);
    return (source) => byItem.get(source.item.path) ?? [];
  }, [key]);
}

/** The forms only one author has, with whose they are: what changes what is looked for. */
const ownForms = (decided: UsesFile, authorsOf: AuthorsOfSource | undefined) =>
  authorsOf ? decided.authors.map((author) => [author.name, author.forms]) : [];

/**
 * The uses of a concept, with what you decided; null while Binder is
 * still looking through the sources. With `authorsOf`, an author's own
 * forms count in their sources.
 */
export function useConceptUses(
  sources: ConceptSource[],
  forms: string[],
  leaveOut: string[],
  decided: UsesFile,
  proposed?: ProposedUse[],
  authorsOf?: AuthorsOfSource,
): { uses: ConceptUses | null; done: number; total: number } {
  const key = JSON.stringify([forms, leaveOut, ownForms(decided, authorsOf)]);
  const matcher = useMemo(
    () => matcherOf(forms, leaveOut),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const matchers = useMemo(
    () => [matchersOf({ forms, leaveOut }, decided.authors, authorsOf)],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, authorsOf],
  );
  const { ready, done, total } = useFound(sources, matchers);
  const uses = useMemo(
    () =>
      ready
        ? conceptUses(sources, matcher, decided, proposed, findsWith(matchers[0]))
        : null,
    [ready, sources, matcher, matchers, decided, proposed],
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

/** One concept with its uses: for the lists that show them all. */
export interface FoundConcept {
  concept: ConceptFile;
  decided: UsesFile;
  uses: ConceptUses;
}

/**
 * The uses of every concept of a binder, in the order of `concepts`;
 * null while Binder is still looking through the sources, or when no
 * page shows them.
 */
export function useAllConcepts(
  sources: ConceptSource[],
  concepts: ConceptFile[],
  /** What you decided on a concept, as its file has it. */
  usesOf: (concept: ConceptFile) => string | undefined,
  wanted: boolean,
  authorsOf?: AuthorsOfSource,
): { found: FoundConcept[] | null; done: number; total: number } {
  // The same list while no concept changes: typing in a note doesn't count them all again.
  const written = wanted
    ? concepts.map((concept) => ({ ...concept, markdown: "", kept: usesOf(concept) }))
    : [];
  const writtenKey = JSON.stringify(written);
  const all = useMemo(
    () =>
      written.map(({ kept, ...concept }) => ({
        concept,
        decided: readUses(kept, concept.path),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [writtenKey],
  );
  const key = JSON.stringify(
    all.map(({ concept, decided }) => [
      concept.forms,
      concept.leaveOut,
      ownForms(decided, authorsOf),
    ]),
  );
  const matchers = useMemo(
    () =>
      all.map(({ concept, decided }) =>
        matchersOf(concept, decided.authors, authorsOf),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, authorsOf],
  );
  const { ready, done, total } = useFound(sources, matchers);
  const found = useMemo(
    () =>
      wanted && ready && matchers.length === all.length
        ? all.map((entry, i) => ({
            ...entry,
            uses: conceptUses(
              sources,
              matcherOf(entry.concept.forms, entry.concept.leaveOut),
              entry.decided,
              [],
              findsWith(matchers[i]),
            ),
          }))
        : null,
    [wanted, ready, sources, matchers, all],
  );
  return { found, done, total };
}

/**
 * Every concept of a binder summed up, for the list; null while Binder
 * is still looking through the sources, or when the list isn't shown.
 */
export function useConceptSummaries(
  found: FoundConcept[] | null,
): ConceptSummary[] | null {
  return useMemo(
    () =>
      found?.map(({ concept, decided, uses }) => summaryOf(concept, decided, uses)) ??
      null,
    [found],
  );
}
