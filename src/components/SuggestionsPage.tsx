import type { FoundPaper, SuggestionsResponse } from "@scholarkit/contracts";
import { useUpgrade } from "@scholarkit/account-menu";
import { suggestionsOffer } from "@/lib/upgrade-offers";
import { Loader2, Lock, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ServerError } from "@scholarkit/editor/lib/account";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import {
  passes,
  reasonOf,
  suggestionKey,
  type SuggestionFilter,
} from "@/lib/suggestions";
import { FoundPaperRow } from "./FoundPaperRow";

const HEADER_BUTTON =
  "inline-flex h-7 flex-none items-center gap-1.5 rounded-md border bg-card px-2 text-xs font-medium shadow-[0_1px_2px_oklch(0_0_0/5%)] hover:bg-muted disabled:opacity-50";

const FILTERS: { id: SuggestionFilter; label: () => string }[] = [
  { id: "all", label: () => t("All") },
  { id: "cited-by", label: () => t("Cited by your sources") },
  { id: "cites", label: () => t("Citing your sources") },
  { id: "similar", label: () => t("Similar") },
];

type State =
  | { kind: "loading" }
  | { kind: "locked" }
  | { kind: "error"; message: string }
  | { kind: "done"; answer: SuggestionsResponse };

const asError = (error: unknown) =>
  error instanceof ServerError
    ? error
    : new ServerError(
        0,
        "error",
        error instanceof Error ? error.message : String(error),
      );

/**
 * Suggestions for the whole binder (Pro): the papers outside it that its papers cite, are
 * cited by, or resemble, the most pointed-to first, each with why it's here.
 */
export function SuggestionsPage({
  sources,
  locked,
  load,
  inBinder,
  hidden,
  onAdd,
  onHide,
  onPlans,
  onLocked,
  start,
  end,
  readOnly,
}: {
  /** How many of the binder's papers have a DOI or PubMed ID to look them up by. */
  sources: number;
  /** The plan is known and doesn't have Suggestions. */
  locked: boolean;
  /** The suggestions; `refresh` asks the server even when this browser kept an answer. */
  load: (refresh: boolean) => Promise<SuggestionsResponse>;
  inBinder: (paper: FoundPaper) => boolean;
  /** Papers hidden for good, by `suggestionKey`. */
  hidden: Set<string>;
  /** Adds the paper to the inbox. Rejects with why not. */
  onAdd: (paper: FoundPaper) => Promise<void>;
  onHide: (paper: FoundPaper) => void;
  onPlans?: () => void;
  /** The server said the plan doesn't have Suggestions. */
  onLocked?: () => void;
  /** At the start of the header: the button that shows the sidebar. */
  start?: React.ReactNode;
  /** At the end of the header, such as Ask, Share and the account. */
  end?: React.ReactNode;
  readOnly?: boolean;
}) {
  const [state, setState] = useState<State>(() =>
    locked ? { kind: "locked" } : { kind: "loading" },
  );
  const [refreshing, setRefreshing] = useState(false);
  const upgrade = useUpgrade();
  const seePlans = upgrade ? () => upgrade(suggestionsOffer()) : onPlans;
  const [filter, setFilter] = useState<SuggestionFilter>("all");
  const [adding, setAdding] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [addError, setAddError] = useState<{ id: string; message: string } | null>(
    null,
  );
  const asked = useRef(false);

  const fetchSuggestions = async (refresh: boolean) => {
    try {
      setState({ kind: "done", answer: await load(refresh) });
    } catch (error) {
      const failed = asError(error);
      const refused = failed.code === "pro_needed" || failed.code === "plus_needed";
      setState(
        refused ? { kind: "locked" } : { kind: "error", message: failed.message },
      );
      if (refused) onLocked?.();
    } finally {
      setRefreshing(false);
    }
  };

  // The page asks once, when it opens with papers to look at.
  useEffect(() => {
    if (asked.current || locked || !sources) return;
    asked.current = true;
    void fetchSuggestions(false);
  });

  const refresh = () => {
    setRefreshing(true);
    void fetchSuggestions(true);
  };

  const add = async (paper: FoundPaper) => {
    const id = paper.openAlexId;
    setAddError(null);
    setAdding((set) => new Set(set).add(id));
    try {
      await onAdd(paper);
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

  // A paper added here stays in the list, marked, until the page opens again.
  const shown =
    state.kind === "done"
      ? state.answer.suggestions.filter(
          (entry) =>
            !hidden.has(suggestionKey(entry.paper)) &&
            (added.has(entry.paper.openAlexId) || !inBinder(entry.paper)),
        )
      : [];
  const filtered = shown.filter((entry) => passes(entry, filter));
  const isLocked = locked || state.kind === "locked";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {start}
        <Sparkles className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Suggestions")}</h1>
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {state.kind === "done" && !isLocked
            ? tn(
                shown.length,
                "{count} paper your binder points to",
                "{count} papers your binder points to",
              )
            : t("Papers your binder points to")}
        </span>
        {!isLocked && sources > 0 && (
          <button
            type="button"
            className={HEADER_BUTTON}
            disabled={refreshing || state.kind === "loading"}
            onClick={refresh}
          >
            <RefreshCw
              className={cn("size-3.5", refreshing && "animate-spin")}
              aria-hidden
            />
            {t("Refresh")}
          </button>
        )}
        {end}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] px-8 pt-8 pb-16 max-sm:px-4">
          <h2 className="text-[28px] leading-tight font-bold tracking-tight">
            {t("Suggestions")}
          </h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {t(
              "Papers your sources cite, papers that cite them, and papers like them, that aren't in this binder yet. The more of your sources point to a paper, the higher it comes.",
            )}
          </p>
          {isLocked ? (
            <div className="mt-6 rounded-lg bg-muted p-5 text-[13px]">
              <p className="flex items-center gap-1.5 font-medium text-tint-foreground">
                <Lock className="size-3.5" aria-hidden />
                {t("Suggestions for the whole binder come with Pro.")}
              </p>
              <p className="mt-1 text-muted-foreground">
                {t(
                  "With Plus you see related research for one paper at a time, from the Related button on a paper.",
                )}
              </p>
              {seePlans && (
                <button
                  type="button"
                  onClick={seePlans}
                  className="mt-3 inline-flex h-7 items-center rounded-md border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85"
                >
                  {t("See plans")}
                </button>
              )}
            </div>
          ) : !sources ? (
            <p className="mt-6 text-[13px] text-muted-foreground">
              {t(
                "Add papers with a DOI or PubMed ID, and Suggestions finds the papers around them.",
              )}
            </p>
          ) : state.kind === "loading" ? (
            <p className="mt-6 flex items-center gap-2 text-[13px] text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {t("Asking OpenAlex…")}
            </p>
          ) : state.kind === "error" ? (
            <p
              role="alert"
              className="mt-6 rounded-md bg-destructive/10 p-3 text-xs text-destructive"
            >
              {state.message}
            </p>
          ) : state.kind === "done" && !state.answer.known ? (
            <p className="mt-6 text-[13px] text-muted-foreground">
              {t("OpenAlex knows none of the papers in this binder yet.")}
            </p>
          ) : (
            <>
              <div
                role="group"
                aria-label={t("Show")}
                className="mt-6 flex flex-wrap items-center gap-1.5 border-b pb-1.5 text-xs"
              >
                {FILTERS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={filter === entry.id}
                    onClick={() => setFilter(entry.id)}
                    className={cn(
                      "inline-flex h-6 items-center rounded-full px-2",
                      filter === entry.id
                        ? "bg-tint-soft font-medium text-tint-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {entry.label()}
                  </button>
                ))}
              </div>
              {filtered.length ? (
                <ul className="mt-2 flex flex-col gap-px">
                  {filtered.map((entry) => {
                    const id = entry.paper.openAlexId;
                    return (
                      <FoundPaperRow
                        key={id}
                        work={entry.paper}
                        reason={reasonOf(entry)}
                        there={added.has(id) ? "added" : null}
                        adding={adding.has(id)}
                        error={addError?.id === id ? addError.message : undefined}
                        readOnly={readOnly}
                        onAdd={() => void add(entry.paper)}
                        onHide={() => onHide(entry.paper)}
                      />
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 px-2 text-[13px] text-muted-foreground">
                  {t(
                    "No suggestions here yet. Add more papers, and Suggestions finds more.",
                  )}
                </p>
              )}
              {!readOnly && filtered.length > 0 && (
                <p className="mt-3 px-2 text-xs text-muted-foreground">
                  {t(
                    "Not interested in one? Hover it and choose Hide; it won't come back.",
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
