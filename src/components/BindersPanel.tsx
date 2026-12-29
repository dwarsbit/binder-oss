import { Check, ChevronDown, Eye, FolderClosed, Link2, ListFilter } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { BinderSource } from "@scholarkit/contracts";
import {
  BUTTON,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatList, t, tn } from "@scholarkit/i18n";
import { authorsShort, extensionOf, type Kind } from "@/lib/binder";
import type { Elsewhere, HeldSources, OtherBinder } from "@/lib/elsewhere";
import { sourceKeys } from "@/lib/same-source";
import { Option, Popover } from "./FilterBar";
import { KindIcon } from "./KindIcon";

/** How many sources are drawn at once; a search finds the others. */
const DRAWN = 200;

/** A source of one of the binders, as the list shows it. */
interface Found {
  binder: OtherBinder;
  source: BinderSource;
}

const keyOf = ({ binder, source }: Found) => `${binder.id}/${source.path}`;

const plain = (text: string) =>
  text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** Whether a source has every word of a search in its title, authors or year. */
export function matches(source: BinderSource, query: string): boolean {
  const text = plain([source.title, ...source.authors, source.year].join(" "));
  return plain(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}

/** The newest first; those added on one day by title. */
const newestFirst = (a: Found, b: Found) =>
  b.source.added.localeCompare(a.source.added) ||
  a.source.title.localeCompare(b.source.title);

/** Each work once, the first binder's. */
function onceEach(found: Found[]): Found[] {
  const seen = new Set<string>();
  return found.filter(({ source }) => {
    const keys = [source.linked && `linked:${source.linked}`, ...sourceKeys(source)];
    const known = keys.some((key) => key && seen.has(key));
    for (const key of keys) if (key) seen.add(key);
    return !known;
  });
}

/** Under a title: "Okafor and Brandt · 2021 · PDF". */
const aboutSource = (source: BinderSource) =>
  [
    authorsShort(source.authors),
    source.year,
    source.file && extensionOf(source.file).slice(1).toUpperCase(),
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * Your binders, a tab of Add to binder: sources of the account's other binders, chosen from one
 * of them or found in all.
 */
export function BindersPanel({
  elsewhere,
  inBinder,
  shared,
  people,
  binderName,
  onAdded,
  onClose,
}: {
  elsewhere: Elsewhere;
  /** Whether a source is in this binder already. */
  inBinder: (source: BinderSource) => boolean;
  /** Whether others see this binder. */
  shared: boolean;
  /** Their names. */
  people: string[];
  binderName: string;
  /** The sources are in this binder, or on their way to it: their paths here. */
  onAdded: (paths: string[]) => void;
  onClose: () => void;
}) {
  const [binders, setBinders] = useState<OtherBinder[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [held, setHeld] = useState<Map<string, HeldSources>>(new Map());
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [choosingTag, setChoosingTag] = useState(false);
  const [chosen, setChosen] = useState<Map<string, Found>>(new Map());
  const [highlights, setHighlights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const searching = query.trim() !== "";

  useEffect(() => {
    let live = true;
    elsewhere.binders().then(
      (found) => {
        if (!live) return;
        setBinders(found);
        setOpen(found[0]?.id ?? null);
      },
      (error: unknown) => {
        if (!live) return;
        setBinders([]);
        setProblem(messageOf(error));
      },
    );
    return () => {
      live = false;
    };
  }, [elsewhere]);

  // The open binder is read when you open it, and all of them when you search.
  useEffect(() => {
    const wanted = searching ? (binders ?? []).map((binder) => binder.id) : [open];
    let live = true;
    void (async () => {
      for (const id of wanted) {
        if (!live || !id) return;
        try {
          const found = await elsewhere.sources(id);
          if (live) setHeld((before) => new Map(before).set(id, found));
        } catch (error) {
          if (live) setProblem(messageOf(error));
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [elsewhere, binders, open, searching]);

  const looksIn = useMemo(
    () => (binders ?? []).filter((binder) => searching || binder.id === open),
    [binders, searching, open],
  );
  const all = useMemo(
    () =>
      looksIn.flatMap((binder) =>
        (held.get(binder.id)?.sources ?? []).map((source) => ({ binder, source })),
      ),
    [looksIn, held],
  );
  const tags = useMemo(
    () =>
      [...new Set(all.flatMap(({ source }) => source.tags))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [all],
  );
  const shown = useMemo(() => {
    const passing = all.filter(
      ({ source }) =>
        (!searching || matches(source, query)) &&
        (tag === null || source.tags.includes(tag)),
    );
    return (searching ? onceEach(passing) : passing).sort(newestFirst);
  }, [all, searching, query, tag]);
  const free = useMemo(
    () => shown.filter(({ source }) => !inBinder(source)),
    [shown, inBinder],
  );
  const loading = looksIn.some((binder) => !held.has(binder.id)) && !problem;

  const toggle = (found: Found) =>
    setChosen((before) => {
      const next = new Map(before);
      if (!next.delete(keyOf(found))) next.set(keyOf(found), found);
      return next;
    });
  const allOn = free.length > 0 && free.every((found) => chosen.has(keyOf(found)));
  const someOn = !allOn && free.some((found) => chosen.has(keyOf(found)));
  const toggleAll = () =>
    setChosen((before) => {
      const next = new Map(before);
      for (const found of free)
        if (allOn) next.delete(keyOf(found));
        else next.set(keyOf(found), found);
      return next;
    });

  // From or to a binder that others see, a source comes as a copy of its own.
  const apart = [
    ...new Map(
      [...chosen.values()]
        .filter(({ binder }) => held.get(binder.id)?.shared)
        .map(({ binder }) => [binder.id, binder.name]),
    ).values(),
  ];
  const openBinder = binders?.find((binder) => binder.id === open);
  if (!apart.length && !chosen.size && openBinder && held.get(openBinder.id)?.shared)
    apart.push(openBinder.name);

  const add = async () => {
    setBusy(true);
    setProblem(null);
    const paths: string[] = [];
    try {
      const from = new Map<string, Found[]>();
      for (const found of chosen.values())
        from.set(found.binder.id, [...(from.get(found.binder.id) ?? []), found]);
      for (const [binder, sources] of from) {
        const added = await elsewhere.add(
          binder,
          sources.map(({ source }) => source.path),
          { highlights },
        );
        paths.push(
          ...added.items.flatMap((item) =>
            item.state !== "missing" && item.path ? [item.path] : [],
          ),
        );
        // What is in already isn't added again when a later binder has a problem.
        setChosen((before) => {
          const next = new Map(before);
          for (const found of sources) next.delete(keyOf(found));
          return next;
        });
      }
      if (paths.length === 0) {
        setProblem(
          t("These sources aren't in that binder any more. Choose others to add."),
        );
        return;
      }
      onAdded(paths);
      onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (binders?.length === 0)
    return (
      <>
        <p
          className={cn(
            "text-[13px]",
            problem ? "text-destructive" : "text-muted-foreground",
          )}
          role={problem ? "alert" : "status"}
        >
          {problem ??
            t(
              "You have no other binders yet. Once you do, you can add their sources here.",
            )}
        </p>
        <div className="mt-4 flex justify-end">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Close")}
          </button>
        </div>
      </>
    );

  const bringHighlights = (
    <label className="mt-1.5 flex items-center gap-2">
      <input
        type="checkbox"
        className="size-3.5 accent-[var(--tint)]"
        checked={highlights}
        onChange={(event) => setHighlights(event.target.checked)}
      />
      {t("Bring your highlights too")}
    </label>
  );
  const fromNames = formatList([
    ...new Set([...chosen.values()].map(({ binder }) => binder.name)),
  ]);

  return (
    <>
      <div className="flex gap-2">
        <input
          autoFocus
          data-first-focus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Search all your binders by title, author or year")}
          aria-label={t("Search all your binders")}
          className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2.5 text-[13px] outline-none focus:border-ring"
        />
        <span className="relative">
          <button
            type="button"
            aria-expanded={choosingTag}
            disabled={tags.length === 0 && tag === null}
            className={cn(BUTTON, "inline-flex max-w-52 items-center gap-1.5")}
            onClick={() => setChoosingTag(!choosingTag)}
          >
            <ListFilter className="size-3.5 flex-none" aria-hidden />
            <span className="truncate">
              {tag === null ? t("Tag") : t("Tag: {tag}", { tag })}
            </span>
            <ChevronDown className="size-3 flex-none" aria-hidden />
          </button>
          {choosingTag && (
            <Popover align="right" onClose={() => setChoosingTag(false)}>
              <div className="max-h-72 overflow-y-auto">
                <Option
                  round
                  on={tag === null}
                  onClick={() => {
                    setTag(null);
                    setChoosingTag(false);
                  }}
                >
                  {t("Any tag")}
                </Option>
                {tags.map((name) => (
                  <Option
                    key={name}
                    round
                    on={tag === name}
                    onClick={() => {
                      setTag(name);
                      setChoosingTag(false);
                    }}
                  >
                    {name}
                  </Option>
                ))}
              </div>
            </Popover>
          )}
        </span>
      </div>

      <div className="mt-3 grid h-80 grid-cols-[200px_minmax(0,1fr)] gap-3 max-sm:h-96 max-sm:grid-cols-1 max-sm:grid-rows-[7rem_minmax(0,1fr)]">
        <div
          className="min-h-0 overflow-y-auto rounded-md border p-1 text-xs"
          aria-label={t("Your binders")}
        >
          {binders === null ? (
            <p className="p-1.5 text-muted-foreground" role="status">
              {t("Finding your binders…")}
            </p>
          ) : (
            binders.map((binder) => {
              const on = !searching && binder.id === open;
              return (
                <button
                  key={binder.id}
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onClick={() => {
                    setOpen(binder.id);
                    setQuery("");
                    setTag(null);
                    setProblem(null);
                  }}
                  className={cn(
                    "flex w-full items-center gap-1.5 rounded-[5px] px-1.5 py-1.5 text-left",
                    on
                      ? "bg-tint-soft font-medium text-tint-foreground"
                      : "hover:bg-muted",
                  )}
                >
                  <FolderClosed className="size-3.5 flex-none opacity-70" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{binder.name}</span>
                    {binder.sharedBy && (
                      <span className="block truncate text-2xs font-normal text-muted-foreground">
                        {t("Shared by {name}", { name: binder.sharedBy })}
                      </span>
                    )}
                  </span>
                  <span className="text-2xs font-normal text-muted-foreground tabular-nums">
                    {held.get(binder.id)?.sources.length ?? binder.works}
                  </span>
                </button>
              );
            })
          )}
        </div>
        <div className="flex min-h-0 flex-col overflow-hidden rounded-md border">
          <div className="flex h-8 flex-none items-center gap-2 border-b px-2.5 text-xs text-muted-foreground">
            <button
              type="button"
              role="checkbox"
              aria-checked={allOn ? true : someOn ? "mixed" : false}
              aria-label={t("Choose all")}
              disabled={free.length === 0}
              onClick={toggleAll}
              className={cn("check-box", (allOn || someOn) && "check-box-on")}
            >
              {allOn && <Check className="size-2.5" strokeWidth={3} aria-hidden />}
              {someOn && <span className="h-[2px] w-2 bg-current" />}
            </button>
            <span className="flex-1 tabular-nums">
              {loading
                ? t("Reading your binders…")
                : tn(shown.length, "{count} source", "{count} sources")}
            </span>
            <span>{t("Newest first")}</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1">
            {shown.slice(0, DRAWN).map((found) => {
              const { source, binder } = found;
              const there = inBinder(source);
              const on = chosen.has(keyOf(found));
              return (
                <button
                  key={keyOf(found)}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  disabled={there}
                  onClick={() => toggle(found)}
                  className="flex w-full items-center gap-2 rounded-[5px] px-1.5 py-1.5 text-left enabled:hover:bg-muted"
                >
                  <span className={cn("check-box", on && "check-box-on")}>
                    {on && <Check className="size-2.5" strokeWidth={3} aria-hidden />}
                  </span>
                  <KindIcon
                    kind={source.kind as Kind}
                    className="size-4 flex-none text-muted-foreground"
                  />
                  <span className={cn("min-w-0 flex-1", there && "opacity-60")}>
                    <span className="block truncate text-xs font-medium">
                      {source.title || t("Untitled")}
                    </span>
                    <span className="block truncate text-2xs text-muted-foreground">
                      {[aboutSource(source), searching && binder.name]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {there && (
                    <span className="inline-flex flex-none items-center gap-1 text-2xs text-muted-foreground">
                      <Check className="size-3" aria-hidden />
                      {t("In binder")}
                    </span>
                  )}
                </button>
              );
            })}
            {!loading && shown.length === 0 && binders !== null && (
              <p className="p-1.5 text-xs text-muted-foreground">
                {searching
                  ? t("No sources match “{query}”", { query: query.trim() })
                  : t("This binder has no sources yet.")}
              </p>
            )}
            {shown.length > DRAWN && (
              <p className="p-1.5 text-xs text-muted-foreground">
                {t("Showing {count} of {total}. Search to find the others.", {
                  count: DRAWN,
                  total: shown.length,
                })}
              </p>
            )}
          </div>
        </div>
      </div>

      {shared ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-md border border-tint-edge bg-muted px-3 py-2.5 text-xs leading-[1.5]">
          <Eye className="mt-0.5 size-3.5 flex-none" aria-hidden />
          <div>
            <b className="font-semibold">
              {people.length
                ? t("{names} will see these sources and their PDFs.", {
                    names: formatList(people),
                  })
                : t("The people in this binder will see these sources and their PDFs.")}
            </b>{" "}
            {fromNames
              ? t(
                  "{binder} is shared, so it gets its own copies. Changes there don't reach {others}.",
                  { binder: binderName, others: fromNames },
                )
              : t(
                  "{binder} is shared, so it gets its own copies. Changes there don't reach your other binders.",
                  { binder: binderName },
                )}
            {bringHighlights}
          </div>
        </div>
      ) : apart.length > 0 ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-md border border-tint-edge bg-muted px-3 py-2.5 text-xs leading-[1.5]">
          <Eye className="mt-0.5 size-3.5 flex-none" aria-hidden />
          <div>
            {t(
              "Others see {others} too, so sources from there come as separate copies. Changes in one binder don't reach the other.",
              { others: formatList(apart) },
            )}
            {bringHighlights}
          </div>
        </div>
      ) : (
        <p className="mt-3 flex items-start gap-2 text-xs leading-[1.5] text-muted-foreground">
          <Link2 className="mt-0.5 size-3.5 flex-none" aria-hidden />
          <span>
            {t(
              "Details, PDF and highlights come along and stay the same in both binders. Status, notes, tags and topics start fresh here.",
            )}
          </span>
        </p>
      )}
      {problem && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
      <div className="mt-4 flex items-center justify-end gap-2">
        <span className="mr-auto text-xs text-muted-foreground tabular-nums">
          {chosen.size > 0 && t("{count} chosen", { count: chosen.size })}
        </span>
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={busy || chosen.size === 0}
          onClick={() => void add()}
        >
          {busy
            ? t("Adding…")
            : chosen.size === 0
              ? t("Add sources")
              : tn(chosen.size, "Add {count} source", "Add {count} sources")}
        </button>
      </div>
    </>
  );
}
