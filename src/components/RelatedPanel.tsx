import type { FoundPaper, RelatedKind, RelatedResponse } from "@scholarkit/contracts";
import { ArrowUpRight, Check, Loader2, Network, Plus, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Select } from "@scholarkit/editor/components/Select";
import { ServerError } from "@scholarkit/editor/lib/account";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import type { RelatedId } from "@/lib/related";

type Sort = "cited" | "newest";

/** What a tab shows: the papers loaded so far, and whether more follow. */
interface TabState {
  works: FoundPaper[];
  page: number;
  more: boolean;
  error: ServerError | null;
}

const SMALL_BUTTON =
  "inline-flex h-6 flex-none items-center gap-1 rounded-[5px] border bg-card px-1.5 text-2xs font-medium hover:bg-muted disabled:opacity-50";

export interface RelatedPanelProps {
  /**
   * The paper: its ID for the server, and its graph on Connected Papers. Give the panel a key
   * per paper, so another paper starts afresh.
   */
  paper: RelatedId & { title: string; connectedPapers: string };
  load: (query: {
    kind: RelatedKind;
    page: number;
    sort: Sort;
  }) => Promise<RelatedResponse>;
  /** Whether the binder has this paper already. */
  inBinder: (paper: FoundPaper) => boolean;
  /** Adds the paper to the inbox. Rejects with why not. */
  onAdd: (paper: FoundPaper) => Promise<void>;
  onOpenLink: (url: string) => void;
  onPlans?: () => void;
  onClose: () => void;
  /** The binder was shared to read: nothing can be added. */
  readOnly?: boolean;
}

/** Byline of a found paper: "Delgado, Salmerón · 2021 · Learning and Instruction". */
function byline(work: FoundPaper) {
  return [
    work.author
      .slice(0, 4)
      .map((name) => name.split(",")[0])
      .join(", ") + (work.author.length > 4 ? " et al." : ""),
    work.year,
    work.container,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Related research for one paper: like it, cited by it, citing it; each to add in a click. */
export function RelatedPanel({
  paper,
  load,
  inBinder,
  onAdd,
  onOpenLink,
  onPlans,
  onClose,
  readOnly,
}: RelatedPanelProps) {
  const [kind, setKind] = useState<RelatedKind>("similar");
  const [sort, setSort] = useState<Sort>("cited");
  // Answered tabs only: a tab not in here is still loading its first page.
  const [tabs, setTabs] = useState<Record<string, TabState>>({});
  const [loadingMore, setLoadingMore] = useState(false);
  const [counts, setCounts] = useState<RelatedResponse["counts"] | null>(null);
  const [adding, setAdding] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [addError, setAddError] = useState<{ id: string; message: string } | null>(
    null,
  );
  const asked = useRef(new Set<string>());
  const tabKey = kind === "cited-by" ? `${kind}:${sort}` : kind;
  const tab = tabs[tabKey] ?? null;

  const fetchPage = useCallback(
    async (forKey: string, forKind: RelatedKind, forSort: Sort, page: number) => {
      try {
        const answer = await load({ kind: forKind, page, sort: forSort });
        setCounts(answer.counts);
        setTabs((all) => {
          const before = all[forKey];
          return {
            ...all,
            [forKey]: {
              works:
                page === 1 || !before
                  ? answer.works
                  : [...before.works, ...answer.works],
              page,
              more: answer.more,
              error: null,
            },
          };
        });
      } catch (error) {
        const failed =
          error instanceof ServerError
            ? error
            : new ServerError(
                0,
                "error",
                error instanceof Error ? error.message : String(error),
              );
        setTabs((all) => ({
          ...all,
          [forKey]: {
            ...(all[forKey] ?? { works: [], page: 0, more: false }),
            error: failed,
          },
        }));
      } finally {
        setLoadingMore(false);
      }
    },
    [load],
  );

  // A tab loads its first page the first time it shows.
  useEffect(() => {
    if (asked.current.has(tabKey)) return;
    asked.current.add(tabKey);
    void fetchPage(tabKey, kind, sort, 1);
  }, [tabKey, kind, sort, fetchPage]);

  const showMore = () => {
    if (!tab) return;
    setLoadingMore(true);
    void fetchPage(tabKey, kind, sort, tab.page + 1);
  };

  const add = async (work: FoundPaper) => {
    const id = work.openAlexId;
    setAddError(null);
    setAdding((set) => new Set(set).add(id));
    try {
      await onAdd(work);
      setAdded((set) => new Set(set).add(id));
    } catch (error) {
      setAddError({
        id,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setAdding((set) => {
        const next = new Set(set);
        next.delete(id);
        return next;
      });
    }
  };

  const TABS: Array<{ id: RelatedKind; label: string; count?: number }> = [
    { id: "similar", label: t("Similar"), count: counts?.similar },
    { id: "references", label: t("References"), count: counts?.references },
    { id: "cited-by", label: t("Cited by"), count: counts?.citedBy },
  ];
  const upgrade = tab?.error?.code === "plus_needed";
  const lead =
    kind === "similar"
      ? t("Closest in meaning to this paper")
      : kind === "references"
        ? t("Papers this one cites")
        : t("Papers that cite this one");
  const nothing =
    kind === "similar"
      ? t("OpenAlex knows no papers like this one yet.")
      : kind === "references"
        ? t("OpenAlex knows no references of this paper.")
        : t("No paper cites this one yet, as far as OpenAlex knows.");

  return (
    <section
      className="flex min-h-0 flex-1 flex-col"
      aria-label={t("Related research")}
    >
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3">
        <Network className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          {t("Related research")}
        </h2>
        <button
          type="button"
          aria-label={t("Close")}
          title={t("Close")}
          onClick={onClose}
          className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </button>
      </header>

      <div
        role="tablist"
        aria-label={t("Related research")}
        className="mx-3 mt-2 grid flex-none grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5 text-xs"
      >
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={kind === entry.id}
            onClick={() => setKind(entry.id)}
            className={cn(
              "flex h-7 min-w-0 items-center justify-center gap-1 rounded-md px-1",
              kind === entry.id
                ? "bg-card font-medium shadow-[0_1px_2px_oklch(0_0_0/8%)]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="truncate">{entry.label}</span>
            {entry.count !== undefined && (
              <span className="text-2xs font-normal text-muted-foreground tabular-nums">
                {entry.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex flex-none items-center gap-2 px-4 pt-2.5 pb-1 text-2xs text-muted-foreground">
        <span className="flex-1">{lead}</span>
        {kind === "cited-by" && (
          <Select
            className="h-6 w-auto border-0 bg-transparent px-1 text-2xs shadow-none"
            aria-label={t("Order")}
            value={sort}
            options={[
              { value: "cited", label: t("Most cited") },
              { value: "newest", label: t("Newest") },
            ]}
            onChange={(next) => setSort(next)}
          />
        )}
      </div>

      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
        {!tab ? (
          <p className="flex items-center gap-1.5 px-2.5 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            {t("Asking OpenAlex…")}
          </p>
        ) : upgrade ? (
          <div
            role="status"
            className="m-1.5 rounded-lg border border-tint-edge bg-muted p-4 text-[13px] text-tint-foreground"
          >
            <p className="flex items-center gap-1.5 font-medium">
              <Sparkles className="size-3.5 flex-none" aria-hidden />
              {t("Related research comes with Plus and Pro.")}
            </p>
            <p className="mt-1 text-muted-foreground">
              {t(
                "See papers like this one, the papers it cites and the papers that cite it, and add them to your binder in one click.",
              )}
            </p>
            {onPlans && (
              <button
                type="button"
                onClick={onPlans}
                className="mt-3 inline-flex h-7 items-center rounded-md border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85"
              >
                {t("See plans")}
              </button>
            )}
          </div>
        ) : tab.error && !tab.works.length ? (
          <p
            role="alert"
            className="m-1.5 rounded-md bg-destructive/10 p-3 text-xs text-destructive"
          >
            {tab.error.message}
          </p>
        ) : !tab.works.length ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{nothing}</p>
        ) : (
          <ul className="flex flex-col">
            {tab.works.map((work, index) => {
              const id = work.openAlexId;
              const there = added.has(id) ? "added" : inBinder(work) ? "binder" : null;
              return (
                <li
                  key={id || index}
                  className="flex gap-2 rounded-md px-2 py-2 hover:bg-muted/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] leading-[1.35] font-medium">
                      {work.title}
                      {work.freePdf && (
                        <span className="ml-1.5 text-2xs font-semibold whitespace-nowrap text-success">
                          {t("Free PDF")}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {byline(work)}
                    </div>
                    {addError?.id === id && (
                      <p role="alert" className="mt-1 text-xs text-destructive">
                        {addError.message}
                      </p>
                    )}
                  </div>
                  <div className="flex-none pt-0.5">
                    {there === "added" ? (
                      <span className="inline-flex h-6 items-center gap-1 rounded-[5px] bg-tint-soft px-1.5 text-2xs font-medium text-tint-foreground">
                        <Check className="size-3" aria-hidden />
                        {t("In inbox")}
                      </span>
                    ) : there === "binder" ? (
                      <span className="inline-flex h-6 items-center gap-1 px-1.5 text-2xs text-muted-foreground">
                        <Check className="size-3" aria-hidden />
                        {t("In binder")}
                      </span>
                    ) : (
                      !readOnly && (
                        <button
                          type="button"
                          className={SMALL_BUTTON}
                          disabled={adding.has(id)}
                          aria-label={t("Add “{title}” to the inbox", {
                            title: work.title,
                          })}
                          onClick={() => void add(work)}
                        >
                          {adding.has(id) ? (
                            <Loader2 className="size-3 animate-spin" aria-hidden />
                          ) : (
                            <Plus className="size-3" aria-hidden />
                          )}
                          {t("Add")}
                        </button>
                      )
                    )}
                  </div>
                </li>
              );
            })}
            {tab.more && (
              <li className="px-2 pt-1">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={showMore}
                  className="inline-flex h-6 items-center gap-1 rounded-[5px] px-0.5 text-xs font-medium text-tint-foreground hover:underline disabled:opacity-50"
                >
                  {loadingMore && (
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                  )}
                  {t("Show more")}
                </button>
              </li>
            )}
            {tab.error && tab.works.length > 0 && (
              <li role="alert" className="px-2 pt-1 text-xs text-destructive">
                {tab.error.message}
              </li>
            )}
          </ul>
        )}
      </div>

      <footer className="flex h-9 flex-none items-center gap-2 border-t px-3 text-2xs text-muted-foreground">
        <span className="flex-1 truncate">{t("Papers from OpenAlex")}</span>
        {counts && (
          <button
            type="button"
            onClick={() => onOpenLink(paper.connectedPapers)}
            className="inline-flex items-center gap-1 font-medium text-tint-foreground hover:underline"
          >
            {t("Open in Connected Papers")}
            <ArrowUpRight className="size-3" aria-hidden />
          </button>
        )}
      </footer>
    </section>
  );
}
