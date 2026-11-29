import { Layers, LayoutGrid, Upload } from "lucide-react";
import { authorsShort } from "@/lib/binder";
import type { OverviewRow } from "@/lib/topics";
import { KindIcon } from "./KindIcon";
import { t, tn } from "@scholarkit/i18n";

const HEADER_BUTTON =
  "inline-flex h-7 flex-none items-center gap-1.5 rounded-md border bg-card px-2 text-xs font-medium shadow-[0_1px_2px_oklch(0_0_0/5%)] hover:bg-muted";

/**
 * All topics side by side: a row for each source on a topic, a column
 * for each topic, and in each cell how many of the source's highlights
 * are on it.
 */
export function TopicsOverview({
  topics,
  rows,
  start,
  end,
  onOpenTopic,
  onOpenItem,
  onExport,
}: {
  topics: string[];
  rows: OverviewRow[];
  /** At the start of the header: the button that shows the sidebar. */
  start?: React.ReactNode;
  /** At the end of the header, such as Ask, Share and the account. */
  end?: React.ReactNode;
  /** Opens a topic's page; at a source's highlights when one is given. */
  onOpenTopic: (topic: string, source?: string) => void;
  onOpenItem: (path: string) => void;
  onExport: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {start}
        <LayoutGrid className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Topics")}</h1>
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {tn(topics.length, "{count} topic", "{count} topics")} ·{" "}
          {tn(rows.length, "{count} source", "{count} sources")}
        </span>
        {rows.length > 0 && (
          <button type="button" className={HEADER_BUTTON} onClick={onExport}>
            <Upload className="size-3.5" aria-hidden />
            {t("Export…")}
          </button>
        )}
        {end}
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {rows.length === 0 ? (
          <p className="px-2 text-[13px] leading-[1.5] text-muted-foreground">
            {topics.length
              ? t(
                  "No source is on a topic yet. Put highlights on topics in the reader, and they show here side by side.",
                )
              : t("No topics in this binder yet. Add one with + next to Topics.")}
          </p>
        ) : (
          <>
            <table className="topics-overview">
              <thead>
                <tr>
                  <th className="text-2xs font-normal text-muted-foreground">
                    {t("Source")}
                  </th>
                  {topics.map((topic) => (
                    <th key={topic}>
                      <button
                        type="button"
                        className="inline-flex max-w-full items-center gap-1.5 rounded-md px-1 text-left hover:bg-muted"
                        title={t("Open the topic")}
                        onClick={() => onOpenTopic(topic)}
                      >
                        <Layers
                          className="size-3 flex-none text-muted-foreground"
                          aria-hidden
                        />
                        <span className="truncate">{topic}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ item, cells }) => (
                  <tr key={item.path}>
                    <td>
                      <button
                        type="button"
                        className="flex w-full min-w-0 items-start gap-2 text-left"
                        onClick={() => onOpenItem(item.path)}
                      >
                        <KindIcon
                          kind={item.kind}
                          className="mt-0.5 size-3.5 flex-none text-muted-foreground"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-medium hover:underline">
                            {item.title}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {[authorsShort(item.authors), item.year]
                              .filter(Boolean)
                              .join(" ")}
                          </span>
                        </span>
                      </button>
                    </td>
                    {cells.map((cell, index) => (
                      <td key={topics[index]}>
                        {cell.highlights > 0 ? (
                          <button
                            type="button"
                            className="overview-count"
                            onClick={() => onOpenTopic(topics[index], item.path)}
                          >
                            {tn(
                              cell.highlights,
                              "{count} highlight",
                              "{count} highlights",
                            )}
                          </button>
                        ) : cell.onItem ? (
                          <button
                            type="button"
                            className="overview-on"
                            onClick={() => onOpenTopic(topics[index], item.path)}
                          >
                            {t("On topic")}
                          </button>
                        ) : (
                          <span className="text-muted-foreground/50" aria-hidden>
                            ·
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 px-2 text-xs text-muted-foreground">
              {t("Click a count to see those highlights, or a topic to open it.")}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
