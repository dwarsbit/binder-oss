import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import type { Project } from "@scholarkit/editor/lib/paths";
import { applyChanges, type PageChange } from "@scholarkit/editor/lib/project-doc";
import type { BinderStore } from "./store";

/**
 * A binder, open: loaded from the store, with what changes elsewhere coming in, and what is
 * written here going out. The phone's screens read it; the desktop and browser app keep their
 * own in `App.tsx`.
 */
export function useBinder(store: BinderStore): {
  /** Null until it is loaded. */
  project: Project | null;
  /** Why it didn't load, or why the last change wasn't saved. */
  problem: string | null;
  /** Writes a page: shown at once, saved in the store. */
  write: (path: string, source: string) => void;
  /** The binder now, with what was written a moment ago. */
  current: () => Project | null;
  /** Shows the binder as it now is, after something saved it in the store. */
  show: (next: Project) => void;
} {
  const [project, setProject] = useState<Project | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef<Project | null>(null);
  const early = useRef<PageChange[]>([]);

  const commit = useCallback((next: Project) => {
    latest.current = next;
    setProject(next);
  }, []);
  const current = useCallback(() => latest.current, []);
  const persist = useCallback(
    (work: Promise<void>) =>
      void work.then(
        () => setProblem(null),
        (error: unknown) => setProblem(messageOf(error)),
      ),
    [],
  );

  useEffect(() => {
    let current = true;
    latest.current = null;
    early.current = [];
    // Changes that arrive while it loads are applied once it has.
    const stopPages = store.subscribe?.((changes) => {
      if (!current) return;
      if (!latest.current) {
        early.current.push(...changes);
        return;
      }
      const { project: next, writes } = applyChanges(latest.current, changes);
      commit(next);
      for (const [path, source] of writes) persist(store.writePage(path, source));
    });
    const stopFiles = store.onFiles?.((files) => {
      if (current && latest.current) commit({ ...latest.current, files });
    });
    store.load().then(
      (loaded) => {
        if (!current) return;
        commit(applyChanges(loaded, early.current).project);
        early.current = [];
      },
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
      stopPages?.();
      stopFiles?.();
    };
  }, [store, persist, commit]);

  const write = useCallback(
    (path: string, source: string) => {
      const now = latest.current;
      if (!now || now.pages[path] === source) return;
      commit({ ...now, pages: { ...now.pages, [path]: source } });
      persist(store.writePage(path, source));
    },
    [store, persist, commit],
  );

  return { project, problem, write, current, show: commit };
}
