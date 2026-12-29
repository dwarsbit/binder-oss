import { ConfirmDialog } from "@scholarkit/editor/components/ConfirmDialog";
import { ContextMenu, type MenuAt } from "@scholarkit/editor/components/ContextMenu";
import {
  BUTTON,
  HEADER_BUTTON,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { Editor } from "@scholarkit/editor/components/Editor";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import type { Editor as TiptapEditor } from "@tiptap/core";
import {
  ArrowUpRight,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  EyeOff,
  Info,
  Loader2,
  MoreHorizontal,
  Pencil,
  Sparkles,
  TextSearch,
  Undo2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  chartOf,
  inStretch,
  MOST_SENSES,
  senseCounts,
  sourceLabel,
  stretchesOf,
  whenText,
  wordsNear,
  type Sense,
  type Stretch,
  type Chart,
  type ConceptFile,
  type ConceptSource,
  type ConceptUses,
  type Period,
  type Use,
} from "@/lib/concepts";
import { dateText, parseDate, readTypedDate, startYear } from "@/lib/dates";
import { hasPlace, placeMark } from "@/lib/highlights";
import type {
  ChangeSentence,
  ConceptNote,
  ProposedSense,
} from "@/lib/assistant/concepts";
import { useVocabulary } from "@/lib/use-concepts";
import { senseColor, yearText, yearsText } from "./ConceptsPage";
import { ListName } from "./FilterBar";
import { KindIcon } from "./KindIcon";
import { t, tn } from "@scholarkit/i18n";

/** The assistant's notes on a concept: how its use changes, and how its authors differ. */
export type NoteKind = "change" | "differ";

/** What a concept's page can do; all but opening are absent where nothing can change. */
export interface ConceptActions {
  readOnly: boolean;
  /** Opens a use in its source, at its sentence. */
  onOpenUse: (use: Use) => void;
  onOpenItem: (path: string) => void;
  /** Takes one use out of the count, or puts it back. */
  onLeaveOut: (use: Use, out: boolean) => void;
  /** Writes when a source was written on its item. */
  onSetDate: (itemPath: string, edtf: string) => void;
  /** Gives a use a sense, or takes its sense off. */
  onSense: (use: Use, sense: string | null) => void;
  onAddSense: (name: string) => void;
  onChangeSense: (name: string, changes: Partial<Sense>) => void;
  onRemoveSense: (name: string) => void;
  onExport: (kind: "markdown" | "csv") => void;
  /** Keeps a sense the assistant proposes, with the uses it quotes for it. */
  onKeepSense: (sense: ProposedSense) => void;
  onDismissSense: (name: string) => void;
  /** Keeps what the assistant proposes for these uses, or dismisses it. */
  onKeepUses: (uses: Use[]) => void;
  onDismissUse: (use: Use) => void;
  /** Takes the assistant's note over into your notes, or dismisses it. */
  onTakeNote: (note: NoteKind) => void;
  onDismissNote: (note: NoteKind) => void;
  /** Opens a sentence of a source that a quote or a note rests on. */
  onOpenPlace: (place: { file: string; page: number | null; quote: string }) => void;
}

/** What the assistant can do for a concept. */
export type ConceptRun = "senses" | "sort" | "other" | "change" | "differ";

/** The assistant on a concept's page; absent where it can't run. */
export interface ConceptAssistant {
  /** What it is doing for this concept now. */
  running: { kind: ConceptRun; step: string } | null;
  /** It is at work on something else: this waits. */
  busy: boolean;
  /** Why its last work on this concept failed, or a word on how it went. */
  error: string | null;
  note: string | null;
  /** Where the text goes; null for a model on this computer. */
  receiver: string | null;
  /** Whether its work counts toward your AI use: our model. */
  counts: boolean;
  /** Passages in other words: found, only with Plus, or not here. */
  otherWords: "on" | "plus" | "off";
  onPlans?: () => void;
  onRun: (kind: ConceptRun) => void;
  onStop: () => void;
  onDismiss: () => void;
}

// ---------- The chart ----------

/** One part of a bar: what it counts, its name and its color. */
export interface Series {
  /** What `chartOf` counts it under. */
  key: string;
  label: string;
  /** Its place among the colors; -1 for gray. */
  color: number;
}

const periodStart = (period: Period, size: number) =>
  period.index > 0
    ? String(period.index * size)
    : period.index === 0
      ? t("AD 1")
      : t("{year} BC", { year: -period.index * size });

const periodRange = (period: Period, size: number) =>
  period.index >= 0
    ? `${Math.max(1, period.index * size)}–${period.index * size + size - 1}`
    : t("{year} BC", {
        year: `${-period.index * size}–${(-period.index - 1) * size + 1}`,
      });

/** Uses per decade or century as stacked bars, with the count over each. */
function UsesChart({ chart, series }: { chart: Chart; series: Series[] }) {
  const [over, setOver] = useState<number | null>(null);
  const { periods, size } = chart;
  // A label every few periods, on round years: about seven across the chart.
  const step = [1, 2, 5, 10, 20, 50].find((n) => periods.length / n <= 8) ?? 100;
  const shown = series.filter((entry) =>
    periods.some((period) => period.counts[entry.key]),
  );
  return (
    <div
      className="ct-chart"
      role="group"
      aria-label={size === 100 ? t("Uses per century") : t("Uses per decade")}
    >
      <div className="ct-bars">
        {periods.map((period, at) => (
          <div
            key={period.index}
            className="ct-col"
            tabIndex={period.total ? 0 : undefined}
            aria-label={
              period.total
                ? `${periodRange(period, size)}: ${tn(period.total, "{count} use", "{count} uses")}`
                : undefined
            }
            onMouseEnter={() => setOver(period.total ? at : null)}
            onMouseLeave={() => setOver(null)}
            onFocus={() => setOver(period.total ? at : null)}
            onBlur={() => setOver(null)}
          >
            {period.total > 0 && (
              <>
                <span className="ct-total">{period.total}</span>
                <span
                  className="ct-stack"
                  style={{ height: `${(period.total / chart.most) * 82}%` }}
                >
                  {[...shown].reverse().map(
                    (entry) =>
                      period.counts[entry.key] > 0 && (
                        <i
                          key={entry.key}
                          style={{
                            flex: period.counts[entry.key],
                            ...senseColor(entry.color),
                          }}
                        />
                      ),
                  )}
                </span>
              </>
            )}
            {over === at && (
              <div
                className="ct-tip"
                style={at > periods.length / 2 ? { right: 0 } : { left: 0 }}
              >
                <div className="h">{periodRange(period, size)}</div>
                {shown.map(
                  (entry) =>
                    period.counts[entry.key] > 0 && (
                      <div className="r" key={entry.key}>
                        <span className="ct-dot" style={senseColor(entry.color)} />
                        <span>{entry.label}</span>
                        <span>{period.counts[entry.key]}</span>
                      </div>
                    ),
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="ct-axis" aria-hidden>
        {periods.map(
          (period, at) =>
            (period.index % step === 0 || at === 0) &&
            // The first label makes way for a round one right after it.
            !(
              at === 0 &&
              period.index % step !== 0 &&
              step - mod(period.index, step) < step / 2
            ) && (
              <span
                key={period.index}
                style={{
                  left: `${(at / periods.length) * 100}%`,
                  ...(at === 0 ? { transform: "none" } : {}),
                }}
              >
                {periodStart(period, size)}
              </span>
            ),
        )}
      </div>
    </div>
  );
}

const mod = (n: number, by: number) => ((n % by) + by) % by;

// ---------- A use ----------

/** A sentence with the form that found it marked. */
export function Marked({ use }: { use: Pick<Use, "sentence" | "mark"> }) {
  if (!use.mark) return <>“{use.sentence}”</>;
  const [from, to] = use.mark;
  return (
    <>
      “{use.sentence.slice(0, from)}
      <mark className="ct-form">{use.sentence.slice(from, to)}</mark>
      {use.sentence.slice(to)}”
    </>
  );
}

/** Where a use is in its source: “p. 36”, or “passage” in a web page. */
export const placeText = (use: Pick<Use, "page" | "source">) =>
  hasPlace(use.page, use.source.unit)
    ? placeMark(use.source.unit, use.page)
    : t("passage");

export function UseCard({
  use,
  main,
  actions,
  senses,
  cite,
}: {
  use: Use;
  /** The concept's first form: a use found by another one says which. */
  main: string;
  actions: ConceptActions;
  senses: Sense[];
  /**
   * Names the source too, where the uses of several sources stand together: by its author,
   * or by its title where the author is known.
   */
  cite?: "author" | "title";
}) {
  const at = senses.findIndex((sense) => sense.name === use.sense);
  return (
    <div className={cn("ct-use", use.proposed && "prop")}>
      <p className="q">
        <Marked use={use} />
        {use.otherWords && !use.proposed && (
          <span className="ct-badge plain">{t("Other words")}</span>
        )}
        {use.form && use.form !== main && (
          <span className="ct-badge plain">
            {t("Found as “{form}”", { form: use.form })}
          </span>
        )}
        {use.missing && (
          <span className="ct-badge plain">{t("Not found in this file")}</span>
        )}
      </p>
      <div className="m">
        <button
          type="button"
          className="tl-src"
          title={t("Open in the source")}
          onClick={() => actions.onOpenUse(use)}
        >
          <ArrowUpRight className="size-3" aria-hidden />
          {cite
            ? [
                (cite === "author" && sourceLabel(use.source.item).who) ||
                  use.source.item.title,
                placeText(use),
              ].join(", ")
            : placeText(use)}
        </button>
        {cite === "author" && use.source.date && (
          <span className="text-muted-foreground tabular-nums">
            {whenText(use.source.date)}
          </span>
        )}
        <span className="grow" />
        {use.proposed && (
          <>
            <span
              className="ct-sense-prop"
              title={t("The assistant proposes this. It counts once you keep it.")}
            >
              <Sparkles className="size-3 text-tint" aria-hidden />
              {use.proposed.sense && (
                <span
                  className="ct-dot"
                  style={senseColor(
                    senses.findIndex((sense) => sense.name === use.proposed!.sense),
                  )}
                />
              )}
              {use.proposed.sense ?? t("Same idea, other words")}
            </span>
            {!actions.readOnly && (
              <>
                <button
                  type="button"
                  className={cn(BUTTON, "h-6 px-2 text-xs")}
                  onClick={() => actions.onKeepUses([use])}
                >
                  {t("Keep")}
                </button>
                <button
                  type="button"
                  className="h-6 rounded-[5px] px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => actions.onDismissUse(use)}
                >
                  {t("Dismiss")}
                </button>
              </>
            )}
          </>
        )}
        {!actions.readOnly && !use.proposed && (
          <button
            type="button"
            className="ct-icon-btn quiet"
            aria-label={t("Leave out this use")}
            title={t("Leave out this use")}
            onClick={() => actions.onLeaveOut(use, true)}
          >
            <EyeOff className="size-3.5" aria-hidden />
          </button>
        )}
        {senses.length > 0 &&
          !use.proposed &&
          (actions.readOnly ? (
            use.sense && (
              <span className="ct-sense-prop">
                <span className="ct-dot" style={senseColor(at)} />
                {use.sense}
              </span>
            )
          ) : (
            <Select
              aria-label={t("Sense")}
              className={cn("ct-sense", !use.sense && "none")}
              value={at < 0 ? "" : use.sense!}
              options={[
                { value: "", label: use.sense ? t("No sense") : t("Give a sense") },
                ...senses.map((sense, i) => ({
                  value: sense.name,
                  label: sense.name,
                  icon: <span className="ct-dot" style={senseColor(i)} />,
                })),
              ]}
              onChange={(name) => actions.onSense(use, name || null)}
            />
          ))}
      </div>
    </div>
  );
}

// ---------- When a source was written ----------

/** “Set date…”: a field for when the source was written, as the source would write it. */
function SetDate({ onSet }: { onSet: (edtf: string) => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const read = typed.trim() ? readTypedDate(typed) : null;
  const date = read ? parseDate(read) : null;
  if (!open)
    return (
      <button
        type="button"
        className={HEADER_BUTTON}
        onClick={(event) => {
          event.stopPropagation();
          setTyped("");
          setOpen(true);
        }}
      >
        <CalendarPlus className="size-3.5" aria-hidden />
        {t("Set date…")}
      </button>
    );
  const save = () => {
    if (!read) return;
    onSet(read);
    setOpen(false);
  };
  return (
    <span
      className="inline-flex flex-wrap items-center gap-1.5"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <input
        autoFocus
        className="event-input h-7 w-44 text-xs"
        aria-label={t("When it was written")}
        aria-invalid={(Boolean(typed.trim()) && !read) || undefined}
        placeholder={t("c. 340 BC, 1513, May 1785")}
        value={typed}
        maxLength={60}
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") save();
          if (event.key === "Escape") setOpen(false);
        }}
      />
      {date && <span className="tabular-nums">{dateText(date)}</span>}
      <button type="button" className={HEADER_BUTTON} disabled={!read} onClick={save}>
        {t("Save")}
      </button>
      <button
        type="button"
        className="h-6 rounded-[5px] px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={() => setOpen(false)}
      >
        {t("Cancel")}
      </button>
    </span>
  );
}

const sourceTitle = (source: ConceptSource) => {
  const { who, title } = sourceLabel(source.item);
  return (
    <span title={[who, title].filter(Boolean).join(", ")}>
      {who && <b>{who}</b>}
      {who && ", "}
      {title}
    </span>
  );
};

// ---------- The page ----------

type UsesView = "date" | "sense" | "source";

/** A sense in a filter that stands for the uses without one. */
const UNSORTED = "\u0000";

const stretchText = (stretch: Stretch) =>
  stretch.from === null && stretch.to === null
    ? t("All sources")
    : stretch.from === null
      ? t("Before {year}", { year: yearText(stretch.to!) })
      : stretch.to === null
        ? t("From {year}", { year: yearText(stretch.from) })
        : t("{from} to {to}", {
            from: yearText(stretch.from),
            to: yearText(stretch.to),
          });

/** The senses you wrote, each with its line, its uses and a field for one more. */
function Senses({
  senses,
  counts,
  actions,
}: {
  senses: Sense[];
  counts: Map<string | null, number>;
  actions: ConceptActions;
}) {
  const [adding, setAdding] = useState("");
  /** The sense with sorted uses that waits on a yes before it goes. */
  const [removing, setRemoving] = useState<string | null>(null);
  const add = () => {
    if (!adding.trim()) return;
    actions.onAddSense(adding);
    setAdding("");
  };
  return (
    <div className="ct-senses">
      {senses.map((sense, i) => (
        <div className="ct-sense-row" key={sense.name}>
          <span className="ct-dot" style={senseColor(i)} />
          {actions.readOnly ? (
            <>
              <span>{sense.name}</span>
              <span className="text-muted-foreground">{sense.about}</span>
            </>
          ) : (
            <>
              <LineField
                label={t("Name of the sense")}
                value={sense.name}
                maxLength={60}
                onSave={(name) => name && actions.onChangeSense(sense.name, { name })}
              />
              <LineField
                className="about"
                label={t("What the term means in this sense")}
                placeholder={t("What the term means in this sense")}
                value={sense.about}
                maxLength={200}
                onSave={(about) => actions.onChangeSense(sense.name, { about })}
              />
            </>
          )}
          <span className="n">
            {tn(counts.get(sense.name) ?? 0, "{count} use", "{count} uses")}
          </span>
          {!actions.readOnly && (
            <button
              type="button"
              className="ct-icon-btn"
              aria-label={t("Delete the sense “{name}”", { name: sense.name })}
              title={t("Delete sense")}
              onClick={() =>
                counts.get(sense.name)
                  ? setRemoving(sense.name)
                  : actions.onRemoveSense(sense.name)
              }
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      ))}
      {!actions.readOnly && senses.length < MOST_SENSES && (
        <div className="ct-sense-row add">
          <span className="ct-dot" style={senseColor(-1)} />
          <input
            aria-label={t("Add a sense")}
            placeholder={
              senses.length
                ? t("Add a sense")
                : t("Add a sense, such as “excellence of character”")
            }
            value={adding}
            maxLength={60}
            onChange={(event) => setAdding(event.target.value)}
            onBlur={add}
            onKeyDown={(event) => {
              if (event.key === "Enter") add();
              if (event.key === "Escape") setAdding("");
            }}
          />
        </div>
      )}
      {removing !== null && (
        <ConfirmDialog
          title={t("Delete the sense “{name}”?", { name: removing })}
          body={tn(
            counts.get(removing) ?? 0,
            "The {count} use you gave this sense stays, without a sense.",
            "The {count} uses you gave this sense stay, without a sense.",
          )}
          confirmLabel={t("Delete sense")}
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            actions.onRemoveSense(removing);
            setRemoving(null);
          }}
        />
      )}
    </div>
  );
}

export const QUIET =
  "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 disabled:hover:bg-transparent";

/** What the assistant can do next for the concept, or what it is doing. */
export function AssistantRow({
  assistant,
  offers,
}: {
  assistant: ConceptAssistant;
  offers: Array<{ kind: ConceptRun; label: string; title: string }>;
}) {
  const { running } = assistant;
  if (running)
    return (
      <div className="ct-next" role="status">
        <Loader2 className="size-3.5 animate-spin text-tint" aria-hidden />
        <span className="grow">{running.step}…</span>
        <button type="button" className={QUIET} onClick={assistant.onStop}>
          {t("Stop")}
        </button>
      </div>
    );
  if (!offers.length && !assistant.error && !assistant.note) return null;
  const where = assistant.receiver
    ? t("Their sentences go to {receiver}.", { receiver: assistant.receiver })
    : t("It runs on this computer.");
  return (
    <div className="ct-next">
      {offers.map((offer) =>
        offer.kind === "other" && assistant.otherWords === "plus" ? (
          <span key={offer.kind} className="inline-flex items-center gap-1.5">
            <button
              type="button"
              className={QUIET}
              title={t(
                "With Plus, the assistant also finds passages on the same idea that don't use the term.",
              )}
              onClick={assistant.onPlans}
              disabled={!assistant.onPlans}
            >
              <Sparkles className="size-3.5" aria-hidden />
              {offer.label}
            </button>
            <span className="sk-settings-badge">{t("Plus")}</span>
          </span>
        ) : (
          <button
            key={offer.kind}
            type="button"
            className={HEADER_BUTTON}
            title={`${offer.title} ${where}`}
            disabled={assistant.busy}
            onClick={() => assistant.onRun(offer.kind)}
          >
            <Sparkles className="size-3.5 text-tint" aria-hidden />
            {offer.label}
          </button>
        ),
      )}
      {offers.length > 0 && assistant.counts && (
        <span className="m">{t("Counts toward your AI use.")}</span>
      )}
      {(assistant.error || assistant.note) && (
        <span
          className={cn("grow", assistant.error ? "text-destructive" : "m")}
          role={assistant.error ? "alert" : "status"}
        >
          {assistant.error ?? assistant.note}
          <button
            type="button"
            className="ml-2 underline hover:text-foreground"
            onClick={assistant.onDismiss}
          >
            {t("OK")}
          </button>
        </span>
      )}
    </div>
  );
}

/** The senses the assistant proposes, each with the uses it quotes: keep or dismiss. */
function ProposedSenses({
  senses,
  actions,
  full,
}: {
  senses: ProposedSense[];
  actions: ConceptActions;
  /** There are eight senses already: none can be kept. */
  full: boolean;
}) {
  return (
    <div className="ct-note dashed">
      <div className="ct-note-head">
        <Sparkles className="size-3.5 text-tint" aria-hidden />
        <b>
          {tn(
            senses.length,
            "The assistant proposes {count} sense",
            "The assistant proposes {count} senses",
          )}
        </b>
        <span className="m">
          {t("From a sample of the uses. Keep the ones that fit; you can rename them.")}
        </span>
      </div>
      <div className="ct-prop-grid">
        {senses.map((sense) => (
          <div className="ct-prop" key={sense.name}>
            <div className="h">
              <b>{sense.name}</b>
              {!actions.readOnly && (
                <>
                  <button
                    type="button"
                    className={cn(BUTTON, "h-6 px-2 text-xs")}
                    disabled={full}
                    onClick={() => actions.onKeepSense(sense)}
                  >
                    {t("Keep")}
                  </button>
                  <button
                    type="button"
                    className="h-6 rounded-[5px] px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => actions.onDismissSense(sense.name)}
                  >
                    {t("Dismiss")}
                  </button>
                </>
              )}
            </div>
            {sense.about && <p>{sense.about}</p>}
            {sense.examples.map((example) => (
              <div className="ex" key={`${example.file}:${example.sentence}`}>
                “{example.sentence}”
                <button
                  type="button"
                  className="tl-src"
                  title={t("Open in the source")}
                  onClick={() =>
                    actions.onOpenPlace({
                      file: example.file,
                      page: example.page,
                      quote: example.sentence,
                    })
                  }
                >
                  <ArrowUpRight className="size-3" aria-hidden />
                  {t("Source")}
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A note of the assistant's on the uses, each sentence with the use it rests on. */
export function AssistantNote({
  kind,
  title,
  sentences,
  actions,
  onAgain,
}: {
  kind: NoteKind;
  title: string;
  sentences: ChangeSentence[];
  actions: ConceptActions;
  /** Has the assistant write it again; absent where it can't run. */
  onAgain?: () => void;
}) {
  const open = (sentence: ChangeSentence) =>
    actions.onOpenPlace({
      file: sentence.file,
      page: sentence.page,
      quote: sentence.quote,
    });
  return (
    <div className="ct-note">
      <div className="ct-note-head">
        <Sparkles className="size-3.5 text-tint" aria-hidden />
        <b>{title}</b>
        <span className="m">{t("By the assistant. Check it against the uses.")}</span>
        <span className="grow" />
        {!actions.readOnly && (
          <>
            <button
              type="button"
              className={cn(BUTTON, "h-6 px-2 text-xs")}
              onClick={() => actions.onTakeNote(kind)}
            >
              {t("Take over into my notes")}
            </button>
            {onAgain && (
              <button type="button" className={cn(QUIET, "h-6")} onClick={onAgain}>
                {t("Write again")}
              </button>
            )}
            <button
              type="button"
              className={cn(QUIET, "h-6")}
              onClick={() => actions.onDismissNote(kind)}
            >
              {t("Dismiss")}
            </button>
          </>
        )}
      </div>
      <p>
        {sentences.map((sentence, i) => (
          <span key={i}>
            {sentence.text}
            <button
              type="button"
              className="ct-cite"
              title={sentence.label}
              aria-label={t("Source {n}: {label}", { n: i + 1, label: sentence.label })}
              onClick={() => open(sentence)}
            >
              {i + 1}
            </button>{" "}
          </span>
        ))}
      </p>
      <div className="ct-refs">
        {sentences.map((sentence, i) => (
          <button type="button" key={i} onClick={() => open(sentence)}>
            <span className="ct-cite">{i + 1}</span>
            {sentence.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A line you change in place: saved when you leave it or press Enter. */
function LineField({
  value,
  label,
  placeholder,
  maxLength,
  className,
  onSave,
}: {
  value: string;
  label: string;
  placeholder?: string;
  maxLength: number;
  className?: string;
  onSave: (value: string) => void;
}) {
  const [typed, setTyped] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setTyped(value);
  }
  return (
    <input
      className={className}
      aria-label={label}
      placeholder={placeholder}
      value={typed}
      maxLength={maxLength}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={() => {
        const next = typed.replace(/\s+/g, " ").trim();
        if (next !== value) onSave(next);
        if (!next) setTyped(value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setTyped(value);
      }}
    />
  );
}

/** How many uses a source or a sense shows before “Show all”. */
const FIRST = 3;
/** How many more each click on “Show more” shows in a long list. */
const MORE = 100;

export interface ConceptPageProps {
  concept: ConceptFile;
  /** The uses, with what you decided; null while Binder looks through the sources. */
  found: ConceptUses | null;
  /** The senses you wrote. */
  senses: Sense[];
  /** What the assistant proposes, until you keep or dismiss it. */
  note: ConceptNote | null;
  assistant?: ConceptAssistant;
  progress: { done: number; total: number };
  actions: ConceptActions;
  opened: number;
  editorRef: React.RefObject<TiptapEditor | null>;
  start?: React.ReactNode;
  end?: React.ReactNode;
  /** The concept by author, in the place of its uses over time; absent where there is none. */
  authors?: {
    on: boolean;
    onSwitch: (on: boolean) => void;
    /** What the header offers for it, and the columns. */
    offer: React.ReactNode;
    body: React.ReactNode;
  };
  /** Forms that count in one author's sources alone. */
  extraForms?: Array<{ form: string; author: string }>;
  onAbout: (about: string) => void;
  onMarkdown: (markdown: string) => void;
  /** Opens the forms and left-out phrases, to change them. */
  onEditForms: () => void;
  onOpenList: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onClickCapture: (event: React.MouseEvent) => void;
}

/**
 * A concept's page: its forms, its uses over time, your notes and every
 * use in the order the sources were written.
 */
export function ConceptPage(props: ConceptPageProps) {
  const { concept, found, actions, senses, note, assistant, extraForms } = props;
  const { readOnly } = actions;
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [view, setView] = useState<UsesView>("date");
  const [form, setForm] = useState("");
  const [sense, setSense] = useState("");
  const [only, setOnly] = useState("");
  /** What the chart's bars are made of: senses, once there are any, or forms. */
  const [chartBy, setChartBy] = useState<"sense" | "form" | null>(null);
  const by = senses.length ? (chartBy ?? "sense") : "form";
  const [open, setOpen] = useState<Record<string, number>>({});
  const [hiddenShown, setHiddenShown] = useState(false);
  const [about, setAbout] = useState(concept.about);
  const [aboutSeen, setAboutSeen] = useState(concept.about);
  if (aboutSeen !== concept.about) {
    setAboutSeen(concept.about);
    setAbout(concept.about);
  }

  const uses = useMemo(() => found?.uses ?? [], [found]);
  const counts = useMemo(() => senseCounts(uses), [uses]);
  const proposedUses = useMemo(() => uses.filter((use) => use.proposed), [uses]);
  const [proposedOnly, setProposedOnly] = useState(false);
  if (proposedOnly && !proposedUses.length) setProposedOnly(false);
  const unsorted = uses.filter(
    (use) => use.sense === null && !use.proposed && !use.missing,
  ).length;
  const offers: Array<{ kind: ConceptRun; label: string; title: string }> = [];
  if (assistant && found && uses.length >= 2) {
    if (senses.length < MOST_SENSES && !note?.senses.length)
      offers.push({
        kind: "senses",
        label: senses.length ? t("Propose more senses") : t("Propose senses"),
        title: t("The assistant reads a sample of the uses and proposes senses."),
      });
    if (senses.length > 0 && unsorted > 0)
      offers.push({
        kind: "sort",
        label: tn(unsorted, "Sort {count} use", "Sort {count} uses"),
        title: t("The assistant proposes a sense for each use that has none."),
      });
    if (assistant.otherWords !== "off")
      offers.push({
        kind: "other",
        label: t("Find the same idea in other words"),
        title: t(
          "The assistant looks for passages on the same idea that don't use the term.",
        ),
      });
  }
  if (sense && sense !== UNSORTED && !senses.some((entry) => entry.name === sense))
    setSense("");
  if (view === "sense" && !senses.length) setView("date");
  const allSources = useMemo(
    () => found?.sources.map((entry) => entry.source) ?? [],
    [found],
  );
  const vocabulary = useVocabulary(allSources, uses.length > 0);
  const withUses = found?.sources.filter((entry) => entry.uses > 0) ?? [];
  const years = uses
    .filter((use) => use.source.date)
    .map((use) => startYear(use.source.date!));
  const notDated = withUses.filter(
    (entry) => !entry.source.dated && entry.source.date,
  ).length;
  const undated = withUses.filter((entry) => !entry.source.date).length;

  const forms = useMemo(
    () => [...new Set([...concept.forms, ...(extraForms ?? []).map((e) => e.form)])],
    [concept.forms, extraForms],
  );
  // The chart: by the form that found each use.
  const formSeries = useMemo<Series[]>(() => {
    const colored = forms.slice(0, forms.length > 8 ? 7 : 8);
    return [
      ...colored.map((name, i) => ({ key: name, label: name, color: i })),
      ...(forms.length > colored.length
        ? [{ key: "…", label: t("Other forms"), color: -1 }]
        : []),
      { key: "", label: t("Other words"), color: -1 },
    ];
  }, [forms]);
  const senseSeries = useMemo<Series[]>(
    () => [
      ...senses.map((entry, i) => ({ key: entry.name, label: entry.name, color: i })),
      { key: UNSORTED, label: t("Not sorted yet"), color: -1 },
    ],
    [senses],
  );
  const series = by === "sense" ? senseSeries : formSeries;
  const chart = useMemo(() => {
    if (by === "sense") return chartOf(uses, (use) => use.sense ?? UNSORTED);
    const colored = new Set(formSeries.map((entry) => entry.key));
    return chartOf(uses, (use) =>
      use.form === null ? "" : colored.has(use.form) ? use.form : "…",
    );
  }, [uses, by, formSeries]);
  const legend =
    by === "sense"
      ? senseSeries
          .map((entry) => ({
            ...entry,
            count: counts.get(entry.key === UNSORTED ? null : entry.key) ?? 0,
            filters: true,
          }))
          .filter((entry) => entry.count > 0 || entry.key !== UNSORTED)
      : formSeries
          .map((entry) => ({
            ...entry,
            count: uses.filter((use) =>
              entry.key === ""
                ? use.form === null
                : entry.key === "…"
                  ? use.form !== null &&
                    !formSeries.some((other) => other.key === use.form)
                  : use.form === entry.key,
            ).length,
            filters: entry.key !== "" && entry.key !== "…",
          }))
          .filter((entry) => entry.count > 0 || entry.filters);
  const picked = by === "sense" ? sense : form;
  const pick = (key: string) => {
    if (by === "sense") setSense(sense === key ? "" : key);
    else setForm(form === key ? "" : key);
    if (view === "source") setView("date");
  };

  // The words that stand with the term, by stretch of years.
  const near = useMemo(() => {
    if (!vocabulary) return null;
    const dated = uses.filter((use) => use.source.date);
    const stretches = stretchesOf(dated.map((use) => startYear(use.source.date!)));
    return stretches
      .map((stretch) => ({
        stretch,
        words: wordsNear(
          dated.filter((use) => inStretch(startYear(use.source.date!), stretch)),
          vocabulary,
          8,
        ),
      }))
      .filter((entry) => entry.words.length > 0);
  }, [uses, vocabulary]);

  const shown = useMemo(
    () =>
      uses.filter(
        (use) =>
          (!form || use.form === form) &&
          (!sense || (sense === UNSORTED ? use.sense === null : use.sense === sense)) &&
          (!only || use.source.item.path === only) &&
          (!proposedOnly || use.proposed),
      ),
    [uses, form, sense, only, proposedOnly],
  );
  const bySource = useMemo(() => {
    const groups = new Map<string, { source: ConceptSource; uses: Use[] }>();
    for (const use of shown) {
      const path = use.source.item.path;
      let group = groups.get(path);
      if (!group) groups.set(path, (group = { source: use.source, uses: [] }));
      group.uses.push(use);
    }
    return [...groups.values()];
  }, [shown]);
  const bySense = useMemo(
    () =>
      [...senses.map((entry) => entry.name), null]
        .map((name) => ({
          name,
          uses: uses.filter(
            (use) =>
              (use.proposed ? use.proposed.sense : use.sense) === name &&
              (!form || use.form === form) &&
              (!only || use.source.item.path === only) &&
              (!proposedOnly || use.proposed),
          ),
        }))
        .filter((group) => group.uses.length > 0 || group.name !== null),
    [uses, senses, form, only, proposedOnly],
  );

  const summary = found
    ? [
        tn(uses.length, "{count} use", "{count} uses"),
        tn(withUses.length, "{count} source", "{count} sources"),
        ...(years.length ? [yearsText(Math.min(...years), Math.max(...years))] : []),
      ].join(" · ")
    : "";

  const list = (key: string, all: Use[]) => {
    const limit = only ? Math.max(open[key] ?? 0, MORE) : (open[key] ?? FIRST);
    return {
      uses: all.slice(0, limit),
      rest: all.length - Math.min(all.length, limit),
      more: () => setOpen((now) => ({ ...now, [key]: limit + MORE })),
      fewer:
        !only && limit > FIRST && all.length > FIRST
          ? () => setOpen((now) => ({ ...now, [key]: FIRST }))
          : null,
    };
  };

  const filter = (
    label: string,
    value: string,
    any: string,
    options: Array<[string, string]>,
    onChange: (value: string) => void,
  ) => (
    <Select
      aria-label={label}
      className={cn("tl-filter h-7", value && "tl-filter-on")}
      value={value}
      options={[
        { value: "", label: `${label}: ${any}` },
        ...options.map(([id, text]) => ({ value: id, label: `${label}: ${text}` })),
      ]}
      onChange={onChange}
    />
  );

  /** Over time or by author: in the header, or above the page where that is narrow. */
  const views = props.authors && (
    <>
      <div className="tl-seg" role="tablist" aria-label={t("Show the uses")}>
        {(
          [
            [false, t("Over time")],
            [true, t("By author")],
          ] as const
        ).map(([on, label]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={props.authors!.on === on}
            onClick={() => {
              props.authors!.onSwitch(on);
              // The other view starts at its top, wherever this one was.
              document.getElementById("page-scroll")?.scrollTo({ top: 0 });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {props.authors.on && props.authors.offer}
    </>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {props.start}
        <TextSearch className="size-4 flex-none text-tint-foreground" aria-hidden />
        <button
          type="button"
          className="-mx-1 h-7 flex-none rounded-md px-1 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={props.onOpenList}
        >
          {t("Concepts")}
        </button>
        <ChevronRight
          className="size-3.5 flex-none text-muted-foreground"
          aria-hidden
        />
        {readOnly ? (
          <h1 className="truncate text-sm font-semibold">{concept.name}</h1>
        ) : (
          <ListName
            name={concept.name}
            renaming={renaming}
            onRenaming={setRenaming}
            onRename={props.onRename}
            renameLabel={t("Rename concept")}
            fieldLabel={t("Name")}
          />
        )}
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {summary}
        </span>
        {views && <span className="hidden items-center gap-2 sm:flex">{views}</span>}
        {props.end}
        {!readOnly && (
          <button
            type="button"
            aria-label={t("Options")}
            title={t("Options")}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              setMenu({
                x: box.right - 200,
                y: box.bottom + 4,
                entries: [
                  { label: t("Rename…"), onSelect: () => setRenaming(true) },
                  { label: t("Change forms…"), onSelect: props.onEditForms },
                  "separator" as const,
                  {
                    label: t("Export as Markdown…"),
                    onSelect: () => actions.onExport("markdown"),
                    disabled: !found,
                  },
                  {
                    label: t("Export as CSV…"),
                    onSelect: () => actions.onExport("csv"),
                    disabled: !found,
                  },
                  "separator" as const,
                  {
                    label: t("Delete concept…"),
                    onSelect: props.onDelete,
                    destructive: true,
                  },
                ],
              });
            }}
            className="grid size-7 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        )}
      </header>
      {menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}

      <div className="min-h-0 flex-1 overflow-y-auto" id="page-scroll">
        {views && (
          <div className="flex flex-wrap items-center gap-2 px-6 pt-3 text-xs sm:hidden">
            {views}
          </div>
        )}
        {props.authors?.on ? (
          <div className="ca-wrap">{props.authors.body}</div>
        ) : (
          <article className="ct-wrap" key={`${concept.name}:${props.opened}`}>
            <p className="text-2xs text-muted-foreground">{t("Concept")}</p>
            <h2 className="topic-title">{concept.name}</h2>
            {readOnly ? (
              concept.about && <p className="topic-about">{concept.about}</p>
            ) : (
              <input
                className="topic-about"
                aria-label={t("What it means")}
                placeholder={t("What the term means, in one line")}
                value={about}
                maxLength={300}
                onChange={(event) => setAbout(event.target.value)}
                onBlur={() => {
                  if (about.trim() !== concept.about) props.onAbout(about.trim());
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                  if (event.key === "Escape") setAbout(concept.about);
                }}
              />
            )}
            <dl className="ct-props">
              <dt>{t("Forms")}</dt>
              <dd>
                {concept.forms.map((name) => (
                  <span key={name} className="ct-chip">
                    {name}
                    {found && <b>{found.forms[name] ?? 0}</b>}
                  </span>
                ))}
                {extraForms?.map(({ form: name, author }) => (
                  <span key={`${author}:${name}`} className="ct-chip">
                    {t("{form}, only in {name}", { form: name, name: author })}
                  </span>
                ))}
                {!readOnly && (
                  <button
                    type="button"
                    className="ct-chip add"
                    onClick={props.onEditForms}
                  >
                    <Pencil className="size-3" aria-hidden />
                    {t("Change forms…")}
                  </button>
                )}
              </dd>
              {concept.leaveOut.length > 0 && (
                <>
                  <dt>{t("Left out")}</dt>
                  <dd>
                    {concept.leaveOut.map((phrase) => (
                      <span key={phrase} className="ct-chip out">
                        <s>“{phrase}”</s>
                        {found && <b>{found.leftOut[phrase] ?? 0}</b>}
                      </span>
                    ))}
                  </dd>
                </>
              )}
            </dl>

            {(senses.length > 0 || (!readOnly && uses.length > 0)) && (
              <>
                <div className="ct-sub">
                  {t("Senses")}
                  <span className="line" />
                  <span className="ct-hint">
                    {senses.length
                      ? tn(
                          counts.get(null) ?? 0,
                          "{count} use not sorted yet",
                          "{count} uses not sorted yet",
                        )
                      : t("What the term means, in up to eight senses")}
                  </span>
                </div>
                <Senses senses={senses} counts={counts} actions={actions} />
                {assistant && <AssistantRow assistant={assistant} offers={offers} />}
                {note && note.senses.length > 0 && (
                  <ProposedSenses
                    senses={note.senses}
                    actions={actions}
                    full={senses.length >= MOST_SENSES}
                  />
                )}
              </>
            )}

            {!found ? (
              <p
                className="mt-8 flex items-center gap-1.5 text-xs text-muted-foreground"
                role="status"
              >
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {props.progress.total > 1
                  ? t("Looking through your sources: {done} of {total}", props.progress)
                  : t("Looking through your sources…")}
              </p>
            ) : uses.length === 0 ? (
              <p className="mt-8 text-[13px] text-muted-foreground">
                {found.sources.length
                  ? t(
                      "None of these forms is in the text of your sources. Change the forms, or add a source that uses the term.",
                    )
                  : t(
                      "This binder has no source with text yet. Add a PDF, an e-book or a web page, and its uses show here.",
                    )}
              </p>
            ) : (
              <>
                <div className="ct-sub">
                  {t("Uses over time")}
                  <span className="line" />
                  <span className="ct-hint">
                    {chart.size === 100 ? t("per century") : t("per decade")}
                  </span>
                  {senses.length > 0 && (
                    <div className="tl-seg" role="tablist" aria-label={t("Chart by")}>
                      {(
                        [
                          ["sense", t("By sense")],
                          ["form", t("By form")],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={by === id}
                          onClick={() => setChartBy(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="ct-over">
                  {chart.periods.length > 0 ? (
                    <UsesChart chart={chart} series={series} />
                  ) : (
                    <p className="pb-5 text-[13px] text-muted-foreground">
                      {t("None of the sources that use the term has a date yet.")}
                    </p>
                  )}
                  <div className="ct-legend">
                    {legend.map((entry) => (
                      <button
                        key={entry.key}
                        type="button"
                        className="ct-leg"
                        aria-pressed={picked !== "" && picked === entry.key}
                        disabled={!entry.filters}
                        title={t("Show only these uses")}
                        onClick={() => pick(entry.key)}
                      >
                        <span className="ct-dot" style={senseColor(entry.color)} />
                        <span className="truncate">{entry.label}</span>
                        <span className="n">{entry.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {chart.undated > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tn(
                      chart.undated,
                      "{count} use is in a source without a date, so it isn't in the chart.",
                      "{count} uses are in sources without a date, so they aren't in the chart.",
                    )}
                  </p>
                )}
              </>
            )}

            {note && note.change.length > 0 ? (
              <AssistantNote
                kind="change"
                title={t("How its use changes")}
                sentences={note.change}
                actions={actions}
                onAgain={
                  assistant && !assistant.busy && !assistant.running
                    ? () => assistant.onRun("change")
                    : undefined
                }
              />
            ) : (
              assistant &&
              !assistant.running &&
              uses.filter((use) => use.source.date).length >= 2 && (
                <div className="ct-next">
                  <button
                    type="button"
                    className={HEADER_BUTTON}
                    disabled={assistant.busy}
                    title={t(
                      "The assistant writes a short note on how the use changes over time. Each sentence names the use it rests on.",
                    )}
                    onClick={() => assistant.onRun("change")}
                  >
                    <Sparkles className="size-3.5 text-tint" aria-hidden />
                    {t("Describe how its use changes")}
                  </button>
                </div>
              )
            )}

            <h3 className="ct-sub">
              {t("Your notes on this concept")}
              <span className="line" />
            </h3>
            <div className="mt-2" onClickCapture={props.onClickCapture}>
              <Editor
                markdown={concept.markdown}
                readOnly={readOnly}
                editorRef={props.editorRef}
                onChange={(change) => props.onMarkdown(change.markdown)}
              />
            </div>

            {uses.length > 0 && near?.length !== 0 && (
              <>
                <div className="ct-sub">
                  {t("Words it appears with")}
                  <span className="line" />
                </div>
                {near ? (
                  <>
                    <table className="ct-near">
                      <tbody>
                        {near.map(({ stretch, words }) => (
                          <tr key={`${stretch.from}:${stretch.to}`}>
                            <th scope="row">{stretchText(stretch)}</th>
                            <td>
                              {words.map((entry) => (
                                <span key={entry.word} className="ct-chip">
                                  {entry.word}
                                  <b>{entry.count}</b>
                                </span>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t(
                        "Words that stand in a sentence with the term more often than elsewhere in your sources, by when the sources were written.",
                      )}
                    </p>
                  </>
                ) : (
                  <p
                    className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"
                    role="status"
                  >
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    {t("Counting the words of your sources…")}
                  </p>
                )}
              </>
            )}

            {found && uses.length > 0 && (
              <>
                <div className="ct-sub">
                  {t("Uses")}
                  <span className="line" />
                  <div className="tl-seg" role="tablist">
                    {(
                      [
                        ["date", t("By date")],
                        ...(senses.length ? [["sense", t("By sense")] as const] : []),
                        ["source", t("By source")],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={view === id}
                        onClick={() => setView(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {proposedUses.length > 0 && (
                  <div className="ct-note dashed mt-3">
                    <div className="ct-note-head">
                      <Sparkles className="size-3.5 text-tint" aria-hidden />
                      <b>
                        {tn(
                          proposedUses.length,
                          "The assistant proposes a sense for {count} use",
                          "The assistant proposes a sense for {count} uses",
                        )}
                      </b>
                      <span className="m">
                        {t("They show dashed and count once you keep them.")}
                      </span>
                      <span className="grow" />
                      <button
                        type="button"
                        className={cn(QUIET, "h-6")}
                        aria-pressed={proposedOnly}
                        onClick={() => {
                          setProposedOnly(!proposedOnly);
                          if (view === "source") setView("date");
                        }}
                      >
                        {proposedOnly ? t("Show all uses") : t("Show only these")}
                      </button>
                      {!readOnly && (
                        <button
                          type="button"
                          className={cn(PRIMARY_BUTTON, "h-6 px-2 text-xs")}
                          onClick={() => actions.onKeepUses(proposedUses)}
                        >
                          {t("Keep all")}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {(notDated > 0 || undated > 0) && (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-tint-soft px-3 py-2 text-[12.5px]">
                    <Info className="mt-0.5 size-3.5 flex-none text-tint" aria-hidden />
                    <span>
                      {notDated > 0 &&
                        tn(
                          notDated,
                          "{count} source has no date for when it was written, so it stands at the year it was published.",
                          "{count} sources have no date for when they were written, so they stand at the year they were published.",
                        )}{" "}
                      {undated > 0 &&
                        tn(
                          undated,
                          "{count} source has no date at all and stands last.",
                          "{count} sources have no date at all and stand last.",
                        )}{" "}
                      {view === "source"
                        ? t("Set a date to put a source in its place.")
                        : t("Set dates under By source.")}
                    </span>
                  </p>
                )}

                {view !== "source" && (
                  <div className="tl-bar mt-3">
                    {filter(
                      t("Form"),
                      form,
                      t("Any"),
                      forms.map((name) => [name, name]),
                      setForm,
                    )}
                    {view === "date" &&
                      senses.length > 0 &&
                      filter(
                        t("Sense"),
                        sense,
                        t("Any"),
                        [
                          ...senses.map((entry): [string, string] => [
                            entry.name,
                            entry.name,
                          ]),
                          [UNSORTED, t("Not sorted yet")],
                        ],
                        setSense,
                      )}
                    {filter(
                      t("Source"),
                      only,
                      t("All {count}", { count: withUses.length }),
                      withUses.map(({ source }) => [
                        source.item.path,
                        source.item.title,
                      ]),
                      setOnly,
                    )}
                    {(form || only || (view === "date" && sense)) && (
                      <button
                        type="button"
                        className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                        onClick={() => {
                          setForm("");
                          setSense("");
                          setOnly("");
                        }}
                      >
                        {t("Clear filters")}
                      </button>
                    )}
                  </div>
                )}

                {view === "date" && (
                  <>
                    {shown.length === 0 && (
                      <p className="mt-6 text-[13px] text-muted-foreground">
                        {t("No use matches these filters.")}
                      </p>
                    )}
                    <div className="mt-2">
                      {bySource.map((group) => {
                        const { source } = group;
                        const part = list(source.item.path, group.uses);
                        return (
                          <section className="ct-group" key={source.item.path}>
                            <div className="ct-when">
                              {source.date ? (
                                <b>{whenText(source.date)}</b>
                              ) : (
                                <span className="text-muted-foreground">
                                  {t("No date")}
                                </span>
                              )}
                              {!source.dated && source.date && (
                                <small>{t("published")}</small>
                              )}
                            </div>
                            <div className="ct-rail">
                              <i className={source.dated ? undefined : "undated"} />
                            </div>
                            <div className="ct-body">
                              <div className="ct-src">
                                <KindIcon
                                  kind={source.item.kind}
                                  className="size-4 flex-none text-muted-foreground"
                                />
                                <button
                                  type="button"
                                  className="t text-left hover:underline"
                                  title={t("Open the source")}
                                  onClick={() => actions.onOpenItem(source.item.path)}
                                >
                                  {sourceTitle(source)}
                                </button>
                                {!only && group.uses.length > FIRST ? (
                                  <button
                                    type="button"
                                    className="n"
                                    onClick={part.fewer ?? part.more}
                                  >
                                    {part.fewer
                                      ? t("Show fewer")
                                      : tn(
                                          group.uses.length,
                                          "Show all {count}",
                                          "Show all {count}",
                                        )}
                                    {part.fewer ? (
                                      <ChevronUp className="size-3" aria-hidden />
                                    ) : (
                                      <ChevronDown className="size-3" aria-hidden />
                                    )}
                                  </button>
                                ) : (
                                  <span className="n">
                                    {tn(
                                      group.uses.length,
                                      "{count} use",
                                      "{count} uses",
                                    )}
                                  </span>
                                )}
                              </div>
                              {part.uses.map((use) => (
                                <UseCard
                                  key={use.id}
                                  use={use}
                                  main={concept.forms[0] ?? ""}
                                  actions={actions}
                                  senses={senses}
                                />
                              ))}
                              {part.rest > 0 && (only || part.fewer) && (
                                <button
                                  type="button"
                                  className="ct-more"
                                  onClick={part.more}
                                >
                                  {tn(
                                    Math.min(part.rest, MORE),
                                    "Show {count} more",
                                    "Show {count} more",
                                  )}
                                  <ChevronDown className="size-3" aria-hidden />
                                </button>
                              )}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  </>
                )}

                {view === "sense" && (
                  <div className="mt-2">
                    {bySense.map((group) => {
                      const key = `sense:${group.name ?? ""}`;
                      const all = group.uses;
                      const limit = open[key] ?? FIRST;
                      const at = senses.findIndex((entry) => entry.name === group.name);
                      return (
                        <section className="ct-by-sense" key={key}>
                          <div className="ct-src">
                            <span className="ct-dot" style={senseColor(at)} />
                            <span className="t">
                              <b>{group.name ?? t("Not sorted yet")}</b>
                              {at >= 0 && senses[at].about && (
                                <span className="text-muted-foreground">
                                  {" · "}
                                  {senses[at].about}
                                </span>
                              )}
                            </span>
                            {all.length > FIRST ? (
                              <button
                                type="button"
                                className="n"
                                onClick={() =>
                                  setOpen((now) => ({
                                    ...now,
                                    [key]: limit > FIRST ? FIRST : MORE,
                                  }))
                                }
                              >
                                {limit > FIRST
                                  ? t("Show fewer")
                                  : tn(
                                      all.length,
                                      "Show all {count}",
                                      "Show all {count}",
                                    )}
                                {limit > FIRST ? (
                                  <ChevronUp className="size-3" aria-hidden />
                                ) : (
                                  <ChevronDown className="size-3" aria-hidden />
                                )}
                              </button>
                            ) : (
                              <span className="n">
                                {tn(all.length, "{count} use", "{count} uses")}
                              </span>
                            )}
                          </div>
                          {all.length === 0 && (
                            <p className="mt-1.5 text-xs text-muted-foreground">
                              {t("No uses have this sense yet.")}
                            </p>
                          )}
                          {all.slice(0, limit).map((use) => (
                            <UseCard
                              key={use.id}
                              use={use}
                              main={concept.forms[0] ?? ""}
                              actions={actions}
                              senses={senses}
                              cite="author"
                            />
                          ))}
                          {limit > FIRST && all.length > limit && (
                            <button
                              type="button"
                              className="ct-more"
                              onClick={() =>
                                setOpen((now) => ({ ...now, [key]: limit + MORE }))
                              }
                            >
                              {tn(
                                Math.min(all.length - limit, MORE),
                                "Show {count} more",
                                "Show {count} more",
                              )}
                              <ChevronDown className="size-3" aria-hidden />
                            </button>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}

                {view === "source" && (
                  <table className="tl-table ct-table">
                    <thead>
                      <tr>
                        <th>{t("Written")}</th>
                        <th>{t("Source")}</th>
                        <th>{t("Published")}</th>
                        <th className="n">{t("Uses")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {found.sources.map(({ source, uses: count }) => (
                        <tr
                          key={source.item.path}
                          className={cn(!source.dated && "miss", !count && "plain")}
                          tabIndex={count ? 0 : undefined}
                          title={count ? t("Show the uses in this source") : undefined}
                          onClick={() => {
                            if (!count) return;
                            setOnly(source.item.path);
                            setView("date");
                          }}
                          onKeyDown={(event) => {
                            if (event.key !== "Enter" || !count) return;
                            setOnly(source.item.path);
                            setView("date");
                          }}
                        >
                          <td className="w">
                            <span className={cn("ct-date", !source.dated && "miss")}>
                              {source.date ? whenText(source.date) : t("No date")}
                            </span>
                          </td>
                          <td>
                            <span className="nm">
                              <KindIcon
                                kind={source.item.kind}
                                className="size-4 flex-none text-muted-foreground"
                              />
                              {sourceTitle(source)}
                            </span>
                            {!source.dated && (
                              <div className="why">
                                {source.date
                                  ? t(
                                      "Not dated yet: placed by the year it was published.",
                                    )
                                  : t("Not dated yet, and no year it was published.")}
                                {!readOnly && (
                                  <SetDate
                                    onSet={(edtf) =>
                                      actions.onSetDate(source.item.path, edtf)
                                    }
                                  />
                                )}
                              </div>
                            )}
                          </td>
                          <td className="m tabular-nums">{source.item.year}</td>
                          <td className="n">{count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {found.hidden.length > 0 && (
                  <div className="mt-6">
                    <button
                      type="button"
                      className="ct-more"
                      onClick={() => setHiddenShown(!hiddenShown)}
                    >
                      {tn(
                        found.hidden.length,
                        "{count} use you left out",
                        "{count} uses you left out",
                      )}
                      {hiddenShown ? (
                        <ChevronUp className="size-3" aria-hidden />
                      ) : (
                        <ChevronDown className="size-3" aria-hidden />
                      )}
                    </button>
                    {hiddenShown &&
                      found.hidden.map((use) => (
                        <div className="ct-use" key={use.id}>
                          <p className="q text-muted-foreground">
                            <Marked use={use} />
                          </p>
                          <div className="m">
                            <button
                              type="button"
                              className="tl-src"
                              onClick={() => actions.onOpenUse(use)}
                            >
                              <ArrowUpRight className="size-3" aria-hidden />
                              {[sourceLabel(use.source.item).who, placeText(use)]
                                .filter(Boolean)
                                .join(", ")}
                            </button>
                            <span className="grow" />
                            {!readOnly && (
                              <button
                                type="button"
                                className={cn(BUTTON, "h-6 px-2 text-xs")}
                                onClick={() => actions.onLeaveOut(use, false)}
                              >
                                <Undo2 className="mr-1 inline size-3" aria-hidden />
                                {t("Put back")}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
                <p className="mt-8 text-xs text-muted-foreground">
                  {t(
                    "Uses are counted in the text Binder could read of each source. A word a scan's recognition misread isn't found.",
                  )}
                </p>
              </>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
