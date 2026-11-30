import type { FoundPaper } from "@scholarkit/contracts";
import { Check, EyeOff, Loader2, Plus } from "lucide-react";
import { t } from "@scholarkit/i18n";

const SMALL_BUTTON =
  "inline-flex h-6 flex-none items-center gap-1 rounded-[5px] border bg-card px-1.5 text-2xs font-medium hover:bg-muted disabled:opacity-50";

/** Byline of a found paper: "Delgado, Salmerón · 2021 · Learning and Instruction". */
export function byline(work: FoundPaper) {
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

/**
 * A paper from OpenAlex in a list of related research or suggestions: title, byline, and Add,
 * or where the binder has it already.
 */
export function FoundPaperRow({
  work,
  there,
  adding,
  error,
  reason,
  readOnly,
  onAdd,
  onHide,
}: {
  work: FoundPaper;
  /** Just added to the inbox, in the binder already, or neither. */
  there: "added" | "binder" | null;
  adding: boolean;
  /** Why adding failed. */
  error?: string;
  /** Why the paper is here, under the byline. */
  reason?: string;
  readOnly?: boolean;
  onAdd: () => void;
  /** Hides the paper for good, on hover. */
  onHide?: () => void;
}) {
  return (
    <li className="group flex gap-2 rounded-md px-2 py-2 hover:bg-muted/60">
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
        {reason && <div className="mt-1 text-xs text-tint-foreground">{reason}</div>}
        {error && (
          <p role="alert" className="mt-1 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-none items-start gap-1 pt-0.5">
        {onHide && !readOnly && there === null && (
          <button
            type="button"
            className={`${SMALL_BUTTON} opacity-0 group-focus-within:opacity-100 group-hover:opacity-100`}
            aria-label={t("Hide “{title}”", { title: work.title })}
            title={t("Hide")}
            onClick={onHide}
          >
            <EyeOff className="size-3" aria-hidden />
            {t("Hide")}
          </button>
        )}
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
              disabled={adding}
              aria-label={t("Add “{title}” to the inbox", { title: work.title })}
              onClick={onAdd}
            >
              {adding ? (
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
}
