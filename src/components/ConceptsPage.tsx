import { HEADER_BUTTON } from "@scholarkit/editor/components/Dialog";
import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import { Loader2, Plus, TextSearch } from "lucide-react";
import type { ConceptFile, ConceptSummary } from "@/lib/concepts";
import { pointLabel } from "@/lib/dates";
import { t, tn } from "@scholarkit/i18n";

/** A year as a list shows it: 1981, or 340 BC. */
export const yearText = (year: number) => pointLabel({ year });

/** The years from the first to the last use: “340 BC–1981”. */
export const yearsText = (first: number | null, last: number | null) =>
  first === null || last === null
    ? ""
    : first === last
      ? yearText(first)
      : `${yearText(first)}–${yearText(last)}`;

/** The class of a sense's color, by its place among the senses; gray for none. */
export const senseColor = (index: number) =>
  ({ background: `var(--sense-${index < 0 ? 0 : (index % 8) + 1})` }) as const;

const BINS = 18;

/** Uses over the years as small bars, on the years all the concepts span. */
function Spark({ years, from, to }: { years: number[]; from: number; to: number }) {
  const bins = Array.from({ length: BINS }, () => 0);
  const width = Math.max(1, to - from);
  for (const year of years)
    bins[Math.min(BINS - 1, Math.floor(((year - from) / width) * BINS))]++;
  const most = Math.max(1, ...bins);
  return (
    <span className="ct-spark" aria-hidden>
      {bins.map((n, i) => (
        <i
          key={i}
          className={n ? undefined : "z"}
          style={n ? { height: `${Math.max(8, (n / most) * 100)}%` } : undefined}
        />
      ))}
    </span>
  );
}

/** The share of each sense as one bar. */
export function SenseBar({
  parts,
  senses,
  className = "ct-mini",
}: {
  parts: Array<{ sense: string | null; count: number }>;
  /** The senses' names in their order, for their colors. */
  senses: string[];
  className?: string;
}) {
  return (
    <span
      className={className}
      title={parts
        .map((part) => `${part.sense ?? t("Not sorted")}: ${part.count}`)
        .join(" · ")}
    >
      {parts.map((part) => (
        <i
          key={part.sense ?? ""}
          style={{
            flex: part.count,
            ...senseColor(part.sense === null ? -1 : senses.indexOf(part.sense)),
          }}
        />
      ))}
    </span>
  );
}

/**
 * The concepts of a binder: the terms you follow through its sources,
 * each with its forms, uses, sources, years and senses.
 */
export function ConceptsPage(props: {
  binder: string;
  concepts: ConceptFile[];
  /** Each concept summed up, in the order of `concepts`; null while Binder looks. */
  summaries: ConceptSummary[] | null;
  /** How far Binder is, while it looks. */
  progress: { done: number; total: number };
  /** How many sources have text Binder can look through. */
  sources: number;
  readOnly: boolean;
  onOpen: (name: string) => void;
  onTrack: () => void;
  start?: React.ReactNode;
  end?: React.ReactNode;
}) {
  const { concepts, summaries } = props;
  const uses = summaries?.reduce((sum, entry) => sum + entry.uses, 0) ?? null;
  const years = summaries?.flatMap((entry) => entry.years) ?? [];
  const from = years.length ? Math.min(...years) : 0;
  const to = years.length ? Math.max(...years) : 0;
  const track = !props.readOnly && (
    <button type="button" className={HEADER_BUTTON} onClick={props.onTrack}>
      <Plus className="size-3.5" aria-hidden />
      {t("Track a term…")}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {props.start}
        <TextSearch className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Concepts")}</h1>
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {concepts.length > 0 &&
            [
              tn(concepts.length, "{count} concept", "{count} concepts"),
              ...(uses === null ? [] : [tn(uses, "{count} use", "{count} uses")]),
            ].join(" · ")}
        </span>
        {concepts.length > 0 && track}
        {props.end}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto" id="page-scroll">
        {concepts.length === 0 ? (
          <EmptyState
            illustration="magnifier"
            title={t("Follow a term through your sources")}
            help={
              props.sources
                ? t(
                    "Pick a term, such as “virtue”, and the spellings and translations to look for. Binder finds every use in your sources and puts them in the order the sources were written, so you see how the meaning shifts.",
                  )
                : t(
                    "Pick a term, such as “virtue”, and Binder finds every use in your sources, in the order they were written. Add a PDF, an e-book or a web page first: this binder has no source with text yet.",
                  )
            }
          >
            {track}
          </EmptyState>
        ) : (
          <div className="ct-wrap wide">
            <p className="text-2xs text-muted-foreground">{props.binder}</p>
            <h2 className="topic-title">{t("Concepts")}</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {t(
                "Follow a term through every source in this binder, in the order they were written.",
              )}
            </p>
            {!summaries && (
              <p
                className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground"
                role="status"
              >
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {t("Looking through your sources…")}
              </p>
            )}
            <table className="tl-table ct-table big mt-5">
              <thead>
                <tr>
                  <th>{t("Concept")}</th>
                  <th>{t("Forms")}</th>
                  <th className="n">{t("Uses")}</th>
                  <th className="n">{t("Sources")}</th>
                  <th>{t("From–to")}</th>
                  <th>{t("Over time")}</th>
                  <th>{t("Senses")}</th>
                </tr>
              </thead>
              <tbody>
                {concepts.map((concept, i) => {
                  const summary = summaries?.[i];
                  return (
                    <tr
                      key={concept.path}
                      tabIndex={0}
                      onClick={() => props.onOpen(concept.name)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") props.onOpen(concept.name);
                      }}
                    >
                      <td>
                        <span className="nm">
                          <TextSearch
                            className="size-4 flex-none text-tint-foreground"
                            aria-hidden
                          />
                          <b>{concept.name}</b>
                        </span>
                        {concept.about && <span className="ab">{concept.about}</span>}
                      </td>
                      <td className="m" title={concept.forms.join(", ")}>
                        {concept.forms.slice(0, 3).join(", ")}
                        {concept.forms.length > 3 && ` +${concept.forms.length - 3}`}
                      </td>
                      <td className="n">{summary?.uses ?? ""}</td>
                      <td className="n">{summary?.sources ?? ""}</td>
                      <td className="m tabular-nums">
                        {summary ? yearsText(summary.first, summary.last) : ""}
                      </td>
                      <td>
                        {summary && summary.years.length > 0 && (
                          <Spark years={summary.years} from={from} to={to} />
                        )}
                      </td>
                      <td>
                        {summary && summary.uses > 0 && (
                          <SenseBar
                            parts={summary.bySense}
                            senses={summary.senses.map((sense) => sense.name)}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
