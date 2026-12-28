import { useCallback, useState } from "react";

interface History<T> {
  past: T[];
  now: T;
  future: T[];
  key: string | undefined;
}
const MOST_STEPS = 200;

/** A value with undo and redo. Changes with the same key in a row are one step. */
export function useHistory<T>(first: T) {
  const [{ past, now, future }, set] = useState<History<T>>({
    past: [],
    now: first,
    future: [],
    key: undefined,
  });
  const change = useCallback(
    (next: T, key?: string) =>
      set((old) => ({
        past:
          key !== undefined && key === old.key
            ? old.past
            : [...old.past, old.now].slice(-MOST_STEPS),
        now: next,
        future: [],
        key,
      })),
    [],
  );
  const undo = useCallback(
    () =>
      set((old) =>
        old.past.length
          ? {
              past: old.past.slice(0, -1),
              now: old.past.at(-1)!,
              future: [old.now, ...old.future],
              key: undefined,
            }
          : old,
      ),
    [],
  );
  const redo = useCallback(
    () =>
      set((old) =>
        old.future.length
          ? {
              past: [...old.past, old.now],
              now: old.future[0]!,
              future: old.future.slice(1),
              key: undefined,
            }
          : old,
      ),
    [],
  );
  return {
    now,
    change,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  };
}
