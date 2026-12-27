import { made, type Chart } from "@scholarkit/chart";
import {
  chartFiles,
  chartWords,
  Pick,
  Picture,
  type ChartFiles,
} from "@scholarkit/chart-editor";
import "@scholarkit/chart-editor/chart.css";
import { t, tn } from "@scholarkit/i18n";
import {
  BookOpen,
  CalendarDays,
  Check,
  CircleDot,
  ExternalLink,
  Image,
  Layers,
  Library,
  Newspaper,
  Percent,
  Shapes,
  Tag,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Item } from "@/lib/binder";
import { aspectName, barName, chartOfList, chartPage } from "@/lib/list-chart";
import { ASPECTS, type Aspect, type ListView } from "@/lib/list-view";
import { loadListView, saveListView } from "@/lib/prefs";
import { ItemList } from "./ItemList";

const ICONS: Record<Aspect, LucideIcon> = {
  year: CalendarDays,
  topic: Layers,
  tag: Tag,
  kind: Shapes,
  status: CircleDot,
  author: User,
  publishedIn: Newspaper,
};

/** A saved list as a chart: how many items there are of each year, topic, kind and so on. */
export default function ListChart({
  name,
  items,
  onOpen,
  onMenu,
  onSave,
  onOpenPage,
}: {
  /** What the list is called. */
  name: string;
  items: Item[];
  onOpen: (path: string) => void;
  onMenu?: React.ComponentProps<typeof ItemList>["onMenu"];
  /** Keeps the chart as a picture in the binder. Rejects when that failed. */
  onSave?: (files: ChartFiles) => Promise<void>;
  /** Opens a page of Scholarkit in the browser. */
  onOpenPage?: (page: string) => void;
}) {
  const [view, setView] = useState(loadListView);
  const change = (next: Partial<ListView>) => {
    setPicked(null);
    setView({ ...view, ...next });
    saveListView({ ...view, ...next });
  };
  const words = useMemo(() => chartWords(), []);
  const list = useMemo(() => chartOfList(name, items, view), [name, items, view]);
  const own = useMemo(() => list && made(list.chart, words), [list, words]);
  // The bar someone clicked, with its items.
  const [picked, setPicked] = useState<{
    of: Chart;
    name: string;
    items: Item[];
  } | null>(null);
  const bar = picked && picked.of === list?.chart ? picked : null;
  const [saving, setSaving] = useState<"no" | "now" | "done">("no");

  const aspects = (now: Aspect | null, choose: (aspect: Aspect) => void) =>
    ASPECTS.map((aspect) => {
      const Icon = ICONS[aspect];
      return {
        label: aspectName(aspect),
        icon: <Icon aria-hidden />,
        checked: aspect === now,
        onSelect: () => choose(aspect),
      };
    });
  const Across = ICONS[view.across];
  const Color = view.color && ICONS[view.color];
  const shares = view.shares && view.color !== null && view.color !== view.across;

  return (
    <div className="list-chart">
      <div className="list-chart-bar">
        <Pick
          label={t("Count")}
          entries={[
            {
              label: t("Items"),
              icon: <Library aria-hidden />,
              checked: !shares,
              onSelect: () => change({ shares: false }),
            },
            {
              label: t("Share of each color"),
              icon: <Percent aria-hidden />,
              checked: shares,
              disabled: view.color === null || view.color === view.across,
              onSelect: () => change({ shares: true }),
            },
          ]}
        >
          {shares ? <Percent aria-hidden /> : <Library aria-hidden />}
          {shares ? t("Share of each color") : t("Items")}
        </Pick>
        <Pick
          label={t("Across")}
          entries={aspects(view.across, (across) => change({ across }))}
        >
          <Across aria-hidden />
          {aspectName(view.across)}
        </Pick>
        <Pick
          label={t("Color")}
          entries={[
            {
              label: t("One color"),
              checked: view.color === null,
              onSelect: () => change({ color: null }),
            },
            "separator",
            ...aspects(view.color, (color) => change({ color })),
          ]}
        >
          {Color && <Color aria-hidden />}
          {view.color ? aspectName(view.color) : t("One color")}
        </Pick>
        <span className="flex-1" />
        {onSave && (
          <button
            type="button"
            className="cht-button"
            disabled={!own || saving === "now"}
            onClick={() => {
              if (!list) return;
              setSaving("now");
              onSave(chartFiles(list.chart, own)).then(
                () => {
                  setSaving("done");
                  setTimeout(() => setSaving("no"), 2500);
                },
                () => setSaving("no"),
              );
            }}
          >
            {saving === "done" ? <Check aria-hidden /> : <Image aria-hidden />}
            {saving === "done" ? t("Saved in attachments") : t("Save as a picture")}
          </button>
        )}
        {onOpenPage && (
          <button
            type="button"
            className="cht-button"
            disabled={!list}
            onClick={() => list && onOpenPage(chartPage(list.chart))}
          >
            <ExternalLink aria-hidden />
            {t("Open in Chart")}
          </button>
        )}
      </div>

      {list && own ? (
        <>
          <div className="list-chart-card">
            <Picture
              plan={own.plan}
              style={list.chart.style}
              words={words}
              rowsAre={t("Items")}
              height={
                list.chart.design.sideways
                  ? Math.max(220, list.bars * 28 + 90)
                  : undefined
              }
              onRows={(rows) =>
                setPicked({
                  of: list.chart,
                  name: barName(list.chart, rows[0]),
                  items: [...new Set(rows.map((row) => list.rows[row]))],
                })
              }
            />
          </div>
          {bar ? (
            <section className="list-chart-items" aria-label={bar.name}>
              <h2>
                <BookOpen className="size-3.5" aria-hidden />
                <span className="min-w-0 truncate">{bar.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {tn(bar.items.length, "{count} item", "{count} items")}
                </span>
                <button
                  type="button"
                  className="ml-auto grid size-6 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={t("Close")}
                  onClick={() => setPicked(null)}
                >
                  <X className="size-3.5" />
                </button>
              </h2>
              <ItemList
                items={bar.items}
                selected={null}
                showStatus
                empty={null}
                onOpen={onOpen}
                onMenu={onMenu}
              />
            </section>
          ) : (
            <p className="list-chart-note">
              {[
                tn(
                  new Set(list.rows).size,
                  "{count} item from this list. Click a bar to see its items.",
                  "{count} items from this list. Click a bar to see its items.",
                ),
                list.without > 0 &&
                  tn(
                    list.without,
                    "{count} item has no year and is left out.",
                    "{count} items have no year and are left out.",
                  ),
                list.more > 0 &&
                  tn(
                    list.more,
                    "The smallest one has no bar.",
                    "The {count} smallest ones have no bar.",
                  ),
                list.repeats &&
                  t(
                    "An item with several topics, tags or authors counts once for each.",
                  ),
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
          )}
        </>
      ) : (
        <p className="list-chart-note">
          {t(
            "None of the items in this list has a year. Pick something else to go across.",
          )}
        </p>
      )}
    </div>
  );
}
