import type { Project } from "@scholarkit/editor/lib/paths";
import { useEffect, useMemo, useState } from "react";
import type { Authors } from "./authors";
import type { Item } from "./binder";
import type { ConceptSource } from "./concepts";
import { debateOf, hasNames, namesIn, NO_DEBATE, type Debate } from "./debate";
import { nameIndexOf, type NameIndex } from "./debate-names";

/** How long Binder works on the sources' text before it lets the window draw. */
const SLICE = 12;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

export interface DebateNow {
  debate: Debate;
  index: NameIndex;
  /** The sources with text to look through. */
  sources: ConceptSource[];
  /** Whether every source has been looked through. */
  ready: boolean;
}

/**
 * The debate of a binder, while `wanted`. The names are looked for in the
 * background, a source at a time; until then it shows what is marked.
 * `others` are people the binder knows who wrote none of its sources.
 */
export function useDebate(
  project: Project | null,
  items: Item[],
  authors: Authors,
  others: string[],
  sources: ConceptSource[],
  wanted: boolean,
): DebateNow {
  const next = useMemo(
    () => (wanted ? nameIndexOf(authors, others) : null),
    [wanted, authors, others],
  );
  // The same index while no name or title changes, so typing in a note looks for nothing again.
  const [kept, setKept] = useState<NameIndex>(() => nameIndexOf(authors));
  if (next && next.key !== kept.key) setKept(next);
  const index = next && next.key !== kept.key ? next : kept;

  const written = useMemo(
    () =>
      wanted ? sources.filter((source) => authors.byItem.has(source.item.path)) : [],
    [wanted, sources, authors],
  );
  const missing = useMemo(
    () => written.filter((source) => !hasNames(source, index)),
    [written, index],
  );
  const [found, setFound] = useState<{ of: ConceptSource[]; done: number }>({
    of: missing,
    done: 0,
  });
  useEffect(() => {
    if (!missing.length) return;
    let live = true;
    void (async () => {
      let since = performance.now();
      for (const [i, source] of missing.entries()) {
        namesIn(source, index);
        if (performance.now() - since < SLICE) continue;
        await pause();
        if (!live) return;
        setFound({ of: missing, done: i + 1 });
        since = performance.now();
      }
      if (live) setFound({ of: missing, done: missing.length });
    })();
    return () => {
      live = false;
    };
  }, [missing, index]);
  const done = found.of === missing ? found.done : 0;
  const ready = done >= missing.length;
  const debate = useMemo(
    () =>
      wanted && project
        ? debateOf(
            project,
            items,
            authors,
            ready ? written : written.filter((source) => !missing.includes(source)),
            index,
          )
        : NO_DEBATE,
    [wanted, project, items, authors, ready, written, missing, index],
  );
  return {
    debate,
    index,
    sources: written,
    ready,
  };
}
