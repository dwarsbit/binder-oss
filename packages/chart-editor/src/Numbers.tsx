import {
  colorsOf,
  digitsFor,
  textOf,
  written,
  type Chart,
  type FittedLine,
  type Line,
  type NumberStyle,
  type Plan,
} from "@scholarkit/chart";
import { t, tn } from "@scholarkit/i18n";
import { rich } from "@scholarkit/i18n/react";
import { Check, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useDark } from "./Picture";

/** How many digits the numbers of a chart get: enough to see the spread between its groups. */
export function digitsOf({ lines }: Plan): number {
  const spreads = lines.flatMap(({ summary }) =>
    summary ? [summary.sd ?? Math.abs(summary.mean)] : [],
  );
  const least = spreads.filter((one) => one > 0);
  return least.length ? digitsFor(Math.min(...least), 1) : 2;
}

interface Head {
  name: string;
  /** What it stands for, for who points at it. */
  title?: string;
  of: (line: Line) => string;
}

/** The numbers behind the chart, for a text and for who can't see it. */
export function Numbers({
  chart,
  plan,
  children,
}: {
  chart: Chart;
  plan: Plan;
  /** Under the numbers: what else they can say. */
  children?: ReactNode;
}) {
  const dark = useDark();
  const [copied, setCopied] = useState(false);
  const { numbers, palette } = chart.style;
  const digits = digitsOf(plan);
  const say = (value: number | null) =>
    value === null ? "–" : written(value, numbers, digits);
  const whole = (value: number) => written(value, numbers, 0);
  const { lines, trends } = plan;
  const measured = lines.some(({ summary }) => summary);
  const alone = measured && lines.every(({ n }) => n < 2);
  const two = (["group", "series"] as const).filter((key) =>
    lines.some((line) => line[key]),
  );
  const heads: Head[] = [
    { name: "n", title: t("Rows with a value"), of: ({ n }) => whole(n) },
    ...(lines.some(({ missing }) => missing)
      ? [
          {
            name: t("Missing"),
            title: t("Rows without a value, which the chart leaves out"),
            of: ({ missing }: Line) => whole(missing),
          },
        ]
      : []),
    ...(!measured
      ? [
          {
            name: t("Share of the total"),
            of: ({ share }: Line) => `${written(share * 100, numbers, 1)}%`,
          },
        ]
      : [
          {
            name: alone ? t("Value") : t("Mean"),
            of: ({ summary }: Line) => say(summary?.mean ?? null),
          },
          ...(alone
            ? []
            : [
                {
                  name: t("SD"),
                  title: t("Standard deviation: how far the values lie apart"),
                  of: ({ summary }: Line) => say(summary?.sd ?? null),
                },
                {
                  name: t("Median"),
                  title: t("Half of the values are lower, and half are higher"),
                  of: ({ summary }: Line) => say(summary?.median ?? null),
                },
                {
                  name: t("Middle half"),
                  title: t("From the first to the third quartile"),
                  of: ({ summary }: Line) =>
                    summary
                      ? t("{low} to {high}", {
                          low: say(summary.q1),
                          high: say(summary.q3),
                        })
                      : "–",
                },
              ]),
        ]),
  ];
  const colors = colorsOf(palette, plan.colors, dark);
  const colored = plan.legend.length > 0 || lines.some(({ color }) => color > 0);
  const what = plan.design.kind === "histogram" ? plan.across.label : plan.up.label;

  const copy = () =>
    void navigator.clipboard
      .writeText(
        textOf(
          [
            [...two.map(() => ""), ...heads.map(({ name }) => name)],
            ...lines.map((line) => [
              ...two.map((key) => line[key] ?? ""),
              ...heads.map(({ of }) => of(line)),
            ]),
          ],
          "\t",
        ),
      )
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});

  return (
    <section className="cht-card cht-numbers" aria-label={t("Numbers of each group")}>
      <div className="cht-table">
        <table>
          <thead>
            <tr>
              {two.length ? (
                two.map((key, n) => (
                  <th key={key} scope="col">
                    {n ? "" : what}
                  </th>
                ))
              ) : (
                <th scope="col">{what}</th>
              )}
              {heads.map(({ name, title }) => (
                <th key={name} scope="col" title={title}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.slice(0, 60).map((line, n) => (
              <tr key={n}>
                {two.length ? (
                  two.map((key, m) => (
                    <th key={key} scope={m ? undefined : "row"}>
                      {colored && m === two.length - 1 && (
                        <i style={{ background: colors[line.color % colors.length] }} />
                      )}
                      {line[key] ?? "–"}
                    </th>
                  ))
                ) : (
                  <th scope="row">{t("All rows")}</th>
                )}
                {heads.map(({ name, of }) => (
                  <td key={name}>{of(line)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {trends.map((fit, n) => (
        <TrendWords
          key={n}
          {...fit}
          numbers={numbers}
          across={plan.across.label}
          up={plan.up.label}
        />
      ))}
      <footer>
        <span>
          {plan.out > 0 &&
            tn(
              plan.out,
              "{count} row has no value for this chart and is left out.",
              "{count} rows have no value for this chart and are left out.",
            )}
          {lines.length > 60 &&
            ` ${t("The first 60 of {count} groups are listed.", { count: lines.length })}`}
        </span>
        <button type="button" className="cht-button is-quiet" onClick={copy}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? t("Copied") : t("Copy numbers")}
        </button>
      </footer>
      {children}
    </section>
  );
}

/** What a trend says, in a sentence. */
function TrendWords({
  series,
  trend,
  numbers,
  across,
  up,
}: Pick<FittedLine, "series" | "trend"> & {
  numbers: NumberStyle;
  across: string;
  up: string;
}) {
  const values = {
    across: across || t("Across"),
    up: up || t("Up"),
    slope: written(
      trend.slope,
      numbers,
      Math.min(6, digitsFor(Math.abs(trend.slope), 2)),
    ),
    part: `${written((trend.r2 ?? 0) * 100, numbers, 0)}%`,
    r2: written(trend.r2 ?? 0, numbers, 2),
  };
  const bold = [(text: ReactNode) => <b>{text}</b>];
  return (
    <p>
      {series
        ? rich(
            "{series}: when {across} goes up by 1, {up} changes by <0>{slope}</0>. The line explains {part} of the spread (R² = {r2}).",
            bold,
            { series, ...values },
          )
        : rich(
            "When {across} goes up by 1, {up} changes by <0>{slope}</0>. The line explains {part} of the spread (R² = {r2}).",
            bold,
            values,
          )}
    </p>
  );
}
