import {
  ReferenceCheck,
  type Notices,
  type ReferenceCheckProps,
  type ReferenceRow,
  type Versions,
} from "@scholarkit/assistant";
import { HEADER_BUTTON } from "@scholarkit/editor/components/Dialog";
import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import { BookCheck, RefreshCw } from "lucide-react";
import { useState } from "react";

/** The reference check of the whole binder: what was retracted, and what to look at. */
export function ReferencesPage({
  rows,
  notices,
  versions,
  onUse,
  onOpenItem,
  onOpenLink,
  start,
  end,
}: {
  rows: ReferenceRow[];
  notices: Notices;
  versions: Versions;
  /** Changes the items; absent where the binder can't be changed. */
  onUse?: ReferenceCheckProps["onUse"];
  onOpenItem: (path: string) => void;
  onOpenLink: (url: string) => void;
  /** At the start of the header: the button that shows the sidebar. */
  start?: React.ReactNode;
  /** At the end of the header, such as Ask, Share and the account. */
  end?: React.ReactNode;
}) {
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const check = async () => {
    setChecking(true);
    setProblem(null);
    try {
      await notices.renew();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {start}
        <BookCheck className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Reference check")}</h1>
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {tn(
            rows.length,
            "{count} work in this binder",
            "{count} works in this binder",
          )}
        </span>
        {rows.length > 0 && (
          <button
            type="button"
            className={HEADER_BUTTON}
            disabled={checking}
            onClick={() => void check()}
          >
            <RefreshCw
              className={cn("size-3.5", checking && "animate-spin")}
              aria-hidden
            />
            {t("Check again")}
          </button>
        )}
        {end}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={cn(
            "mx-auto max-w-[800px] px-8 pt-6 pb-16 max-sm:px-4",
            !rows.length && "flex min-h-full flex-col pb-8",
          )}
        >
          {problem && (
            <p
              role="alert"
              className="mb-4 rounded-md bg-destructive/10 p-3 text-xs text-destructive"
            >
              {t("Couldn't check just now.")} {problem}
            </p>
          )}
          {rows.length ? (
            <ReferenceCheck
              rows={rows}
              notices={notices}
              versions={versions}
              onUse={onUse}
              onOpenWork={(work) => onOpenItem(work.id)}
              onOpen={onOpenLink}
            />
          ) : (
            <EmptyState
              illustration="magnifier"
              title={t("Add an article, a book or a chapter first")}
            />
          )}
        </div>
      </div>
    </div>
  );
}
