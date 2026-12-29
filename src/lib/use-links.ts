import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BinderLinksResponse } from "@scholarkit/contracts";
import type { Item } from "./binder";
import type { Elsewhere } from "./elsewhere";

/** How long an answer counts, in milliseconds: opening a linked source asks again after that. */
const KEPT = 30_000;

export interface Links {
  /** Whether others see this binder; false until the server says so. */
  shared: boolean;
  /** Your other binders the source is in; none for most sources. */
  binders: (item: Pick<Item, "linked">) => Array<{ id: string; name: string }>;
  /** Asks again, after a source went to one more binder. */
  refresh: () => void;
}

/**
 * Which sources of the binder are in your other binders too. The files say which have copies
 * (`linked`); the server says where, so it is asked again when those change.
 */
export function useLinks(
  elsewhere: Elsewhere | undefined,
  items: Item[],
  open: Item | null,
): Links {
  const [found, setFound] = useState<BinderLinksResponse | null>(null);
  const asked = useRef(0);
  const ids = useMemo(
    () =>
      items
        .map((item) => item.linked)
        .filter(Boolean)
        .sort()
        .join(" "),
    [items],
  );
  const ask = useCallback(() => {
    if (!elsewhere) return;
    asked.current = Date.now();
    elsewhere.links().then(setFound, () => {});
  }, [elsewhere]);
  useEffect(ask, [ask, ids]);
  const openId = open?.linked;
  useEffect(() => {
    if (openId && Date.now() - asked.current > KEPT) ask();
  }, [openId, ask]);

  return useMemo(
    () => ({
      shared: found?.shared ?? false,
      binders: (item) => (item.linked && found?.links[item.linked]) || [],
      refresh: ask,
    }),
    [found, ask],
  );
}
