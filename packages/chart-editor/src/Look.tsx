import {
  colorsOf,
  numberIn,
  NUMBERS,
  PALETTES,
  SIZES,
  type Chart,
  type Design,
  type Palette,
  type Plan,
  type Size,
} from "@scholarkit/chart";
import { t } from "@scholarkit/i18n";
import { useState } from "react";
import { useDark } from "./Picture";
import { Pick, Segments, Toggle } from "./Pick";

export const paletteName = (palette: Palette): string =>
  palette === "colors" ? t("Colors") : palette === "tints" ? t("Tints") : t("Grays");

export function sizeName(size: Size): string {
  const { width, height } = SIZES[size];
  const values = { width, height };
  switch (size) {
    case "column":
      return t("One column ({width} by {height} mm)", values);
    case "wide":
      return t("One and a half columns ({width} by {height} mm)", values);
    case "page":
      return t("Two columns ({width} by {height} mm)", values);
    case "slide":
      return t("Slide ({width} by {height} mm)", values);
  }
}

const Swatches = ({ palette, count }: { palette: Palette; count: number }) => {
  const dark = useDark();
  return (
    <span className="cht-swatches" aria-hidden>
      {colorsOf(palette, Math.max(3, Math.min(5, count)), dark)
        .slice(0, 5)
        .map((color) => (
          <i key={color} style={{ background: color }} />
        ))}
    </span>
  );
};

/** How the chart looks, apart from its data. */
export function Look({
  chart,
  plan,
  onChange,
}: {
  chart: Chart;
  plan: Plan;
  onChange: (chart: Chart, key?: string) => void;
}) {
  const { design, style, labels } = chart;
  const { kind } = design;
  const inDesign = (more: Partial<Design>, key?: string) =>
    onChange({ ...chart, design: { ...design, ...more } }, key);
  const inStyle = (more: Partial<Chart["style"]>) =>
    onChange({ ...chart, style: { ...style, ...more } });
  const inLabels = (key: "x" | "y" | "alt", text: string) =>
    onChange({ ...chart, labels: { ...labels, [key]: text || null } }, `label-${key}`);
  const grouped = kind === "bars" || kind === "box";
  const orders = {
    table: t("As in the table"),
    name: t("By name"),
    size: t("Largest first"),
  };

  return (
    <section className="cht-card cht-look" aria-label={t("Look")}>
      <div className="cht-picks">
        <Pick
          label={t("Colors")}
          entries={PALETTES.map((palette) => ({
            label: paletteName(palette),
            icon: <Swatches palette={palette} count={plan.colors} />,
            checked: style.palette === palette,
            onSelect: () => inStyle({ palette }),
          }))}
        >
          <Swatches palette={style.palette} count={plan.colors} />
          {paletteName(style.palette)}
        </Pick>
        <Pick
          label={t("Size on paper")}
          entries={(Object.keys(SIZES) as Size[]).map((size) => ({
            label: sizeName(size),
            checked: style.size === size,
            onSelect: () => inStyle({ size }),
          }))}
        >
          {sizeName(style.size)}
        </Pick>
        <Segments
          label={t("Letters on paper")}
          value={style.face}
          options={[
            { value: "sans", name: t("Sans serif") },
            { value: "serif", name: t("Serif") },
          ]}
          onChange={(face) => inStyle({ face })}
        />
        <Pick
          label={t("Number format")}
          entries={NUMBERS.map((numbers) => ({
            label: numbers,
            checked: style.numbers === numbers,
            onSelect: () => inStyle({ numbers }),
          }))}
        >
          {style.numbers}
        </Pick>
        {(grouped || kind === "line") && plan.across.is === "groups" && (
          <Pick
            label={t("Order")}
            entries={(grouped
              ? (["table", "name", "size"] as const)
              : (["table", "name"] as const)
            ).map((order) => ({
              label: orders[order],
              checked: design.order === order,
              onSelect: () => inDesign({ order }),
            }))}
          >
            {orders[design.order]}
          </Pick>
        )}
      </div>
      <div className="cht-picks">
        {grouped && (
          <>
            <Toggle
              label={t("Sideways")}
              checked={design.sideways}
              onChange={(sideways) => inDesign({ sideways })}
            />
            <Toggle
              label={t("n under each group")}
              checked={design.counts}
              onChange={(counts) => inDesign({ counts })}
            />
          </>
        )}
        {kind === "bars" && (
          <Toggle
            label={t("Numbers on bars")}
            checked={design.values}
            onChange={(values) => inDesign({ values })}
          />
        )}
        {kind === "scatter" && design.trend !== "none" && (
          <Toggle
            label={t("R² in the chart")}
            checked={design.values}
            onChange={(values) => inDesign({ values })}
          />
        )}
        {plan.up.is === "values" && plan.up.kind !== "percent" && (
          <>
            {!plan.up.zero && (
              <End
                label={t("Start at")}
                value={design.from}
                onChange={(from) => inDesign({ from }, "from")}
              />
            )}
            <End
              label={t("End at")}
              value={design.to}
              onChange={(to) => inDesign({ to }, "to")}
            />
          </>
        )}
      </div>
      <div className="cht-texts">
        <label>
          <span>{t("Name of the side")}</span>
          <input
            className="cht-input"
            value={labels.y ?? ""}
            placeholder={plan.up.label}
            onChange={(event) => inLabels("y", event.target.value)}
          />
        </label>
        <label>
          <span>{t("Name of the bottom")}</span>
          <input
            className="cht-input"
            value={labels.x ?? ""}
            placeholder={plan.across.label || t("None")}
            onChange={(event) => inLabels("x", event.target.value)}
          />
        </label>
        <label className="is-wide">
          <span>{t("Description, for people who can’t see the chart")}</span>
          <input
            className="cht-input"
            value={labels.alt ?? ""}
            placeholder={plan.alt}
            onChange={(event) => inLabels("alt", event.target.value)}
          />
        </label>
      </div>
    </section>
  );
}

/** Where the numbers begin or end. Empty fits them to the data. */
function End({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="cht-field">
      <span>{label}</span>
      <input
        className="cht-input is-short"
        inputMode="decimal"
        value={text ?? (value === null ? "" : String(value))}
        placeholder={t("Automatic")}
        onChange={(event) => {
          setText(event.target.value);
          const own = event.target.value.trim();
          const read = numberIn(own) ?? numberIn(own, true);
          if (!own) onChange(null);
          else if (read !== null) onChange(read);
        }}
        onBlur={() => setText(null)}
      />
    </label>
  );
}
