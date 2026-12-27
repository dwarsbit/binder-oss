import {
  columnOf,
  designFor,
  isYears,
  KINDS,
  type Chart,
  type Column,
  type Design,
  type Kind,
} from "@scholarkit/chart";
import { t } from "@scholarkit/i18n";
import type { MenuItem } from "@scholarkit/menu";
import {
  ChartCandlestick,
  ChartColumn,
  ChartColumnBig,
  ChartLine,
  ChartScatter,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { TypeIcon } from "./DataSheet";
import { Pick, Segments, Toggle } from "./Pick";
import { chartWords, kindName } from "./words";

const ICONS: Record<Kind, LucideIcon> = {
  bars: ChartColumn,
  box: ChartCandlestick,
  histogram: ChartColumnBig,
  scatter: ChartScatter,
  line: ChartLine,
};
export function KindIcon({ kind }: { kind: Kind }) {
  const Icon = ICONS[kind];
  return <Icon aria-hidden />;
}

/** Which kind of chart, and which columns and numbers are in it. */
export function Controls({
  chart,
  onChange,
  look,
  onLook,
}: {
  chart: Chart;
  onChange: (design: Partial<Design>, key?: string) => void;
  /** Whether the settings for how it looks are open. */
  look: boolean;
  onLook: () => void;
}) {
  const { columns, design } = chart;
  const { kind } = design;
  const words = chartWords();
  const nameOf = (column: Column) =>
    column.name.trim() || words.column(columns.indexOf(column) + 1);
  const isNumber = ({ type }: Column) => type === "number";
  const y = columnOf(chart, design.y);
  const color = columnOf(chart, design.color);
  const piled =
    kind === "bars" && color && design.color !== design.x && design.bars !== "beside";

  /** A menu with columns, and what it means to choose none. */
  const column = (
    label: string,
    field: "x" | "y" | "color",
    good: (column: Column) => boolean,
    none?: string,
  ) => {
    const now = columnOf(chart, design[field]);
    const pick = (id: string | null) => () => onChange({ [field]: id });
    const entries: MenuItem[] = [
      ...(none
        ? [{ label: none, checked: !now, onSelect: pick(null) }, "separator" as const]
        : []),
      ...columns.filter(good).map((one) => ({
        label: nameOf(one),
        icon: <TypeIcon type={one.type} />,
        checked: one === now,
        onSelect: pick(one.id),
      })),
    ];
    return (
      <Pick label={label} entries={entries}>
        {now ? (
          <>
            <TypeIcon type={now.type} />
            {nameOf(now)}
          </>
        ) : (
          (none ?? t("Choose a column"))
        )}
      </Pick>
    );
  };
  const anything = () => true;

  const middles = {
    mean: t("Mean"),
    median: t("Median"),
    total: t("Total"),
  };
  const errors: Record<Design["error"], string> = {
    none: t("None"),
    ci: t("95% confidence"),
    se: t("Standard error"),
    sd: t("Standard deviation"),
    column: t("From a column"),
  };
  const errorColumns = columns.filter(
    (one) => isNumber(one) && one.id !== design.y && !isYears(one),
  );
  const errorNow = columnOf(chart, design.errorColumn);
  const trends = {
    none: t("None"),
    one: t("One line"),
    each: t("One for each color"),
  };

  return (
    <div className="cht-controls">
      <div className="cht-kinds" role="group" aria-label={t("Kind of chart")}>
        {KINDS.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={one === kind}
            onClick={() => one !== kind && onChange(designFor(one, columns, design))}
          >
            <KindIcon kind={one} />
            <span>{kindName(one)}</span>
          </button>
        ))}
      </div>
      <div className="cht-picks">
        {kind === "histogram" ? (
          column(t("Values"), "x", isNumber)
        ) : (
          <>
            {kind === "bars"
              ? column(t("Up"), "y", isNumber, t("Number of rows"))
              : column(t("Up"), "y", isNumber)}
            {kind === "scatter"
              ? column(t("Across"), "x", ({ type }) => type !== "text")
              : kind === "line"
                ? column(t("Across"), "x", anything)
                : column(t("Across"), "x", anything, t("All rows together"))}
          </>
        )}
        {column(
          t("Color"),
          "color",
          kind === "histogram" ? ({ type }) => type !== "number" : anything,
          t("One color"),
        )}
        {(kind === "bars" || kind === "line") && y && !piled && (
          <Pick
            label={t("Shows")}
            entries={(["mean", "median", "total"] as const).map((one) => ({
              label: middles[one],
              checked: design.middle === one,
              onSelect: () => onChange({ middle: one }),
            }))}
          >
            {middles[design.middle]}
          </Pick>
        )}
        {(kind === "bars" || kind === "line") &&
          y &&
          !piled &&
          design.middle === "mean" && (
            <Pick
              label={kind === "bars" ? t("Error bars") : t("Band")}
              entries={[
                ...(["none", "ci", "se", "sd"] as const).map((one) => ({
                  label: errors[one],
                  checked: design.error === one,
                  onSelect: () => onChange({ error: one }),
                })),
                ...(errorColumns.length
                  ? [
                      "separator" as const,
                      {
                        label: errors.column,
                        items: errorColumns.map((one) => ({
                          label: nameOf(one),
                          checked: design.error === "column" && errorNow === one,
                          onSelect: () =>
                            onChange({ error: "column", errorColumn: one.id }),
                        })),
                      },
                    ]
                  : []),
              ]}
            >
              {design.error === "column" && errorNow
                ? nameOf(errorNow)
                : errors[design.error]}
            </Pick>
          )}
        {kind === "scatter" && (
          <Pick
            label={t("Trend")}
            entries={(color
              ? (["none", "one", "each"] as const)
              : (["none", "one"] as const)
            ).map((one) => ({
              label: trends[one],
              checked:
                design.trend === one ||
                (!color && one === "one" && design.trend === "each"),
              onSelect: () => onChange({ trend: one }),
            }))}
          >
            {trends[!color && design.trend === "each" ? "one" : design.trend]}
          </Pick>
        )}
        {kind === "bars" && color && design.color !== design.x && (
          <Segments
            label={t("Colors")}
            value={design.bars}
            options={[
              { value: "beside", name: t("Beside") },
              { value: "stacked", name: t("Stacked") },
              { value: "shares", name: t("100%") },
            ]}
            onChange={(bars) => onChange({ bars })}
          />
        )}
        {kind === "histogram" && <Bins design={design} onChange={onChange} />}
        {(kind === "box" || (kind === "bars" && y && !piled)) && (
          <Toggle
            label={t("All points")}
            checked={design.points}
            onChange={(points) => onChange({ points })}
          />
        )}
        {kind === "scatter" && design.trend !== "none" && (
          <Toggle
            label={t("95% band")}
            checked={design.band}
            onChange={(band) => onChange({ band })}
          />
        )}
        <button
          type="button"
          className="cht-button cht-look-button"
          aria-expanded={look}
          onClick={onLook}
        >
          <SlidersHorizontal aria-hidden />
          {t("Look")}
        </button>
      </div>
    </div>
  );
}

function Bins({
  design,
  onChange,
}: {
  design: Design;
  onChange: (design: Partial<Design>, key?: string) => void;
}) {
  return (
    <Pick
      label={t("Bars")}
      entries={[
        {
          label: t("Automatic"),
          checked: design.bins === null,
          onSelect: () => onChange({ bins: null }),
        },
        "separator",
        ...[5, 10, 15, 20, 30, 50].map((bins) => ({
          label: t("About {count}", { count: bins }),
          checked: design.bins === bins,
          onSelect: () => onChange({ bins }),
        })),
      ]}
    >
      {design.bins === null
        ? t("Automatic")
        : t("About {count}", { count: design.bins })}
    </Pick>
  );
}
