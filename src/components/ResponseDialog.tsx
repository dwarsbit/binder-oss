import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BUTTON,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { canAnswer, linkTo, type Suggestion, type Work } from "@/lib/debate";
import { DOES, doesLabel, shortText, type Does, type Response } from "@/lib/highlights";
import { DoesMark, type ResponseChanges } from "./DebateParts";
import { TopicField } from "./TopicPicker";

const WIDTH = 420;

/**
 * The box that says what a passage does with another work: object, agree,
 * build on it or discuss it. It opens next to the button that opened it.
 */
export function ResponseDialog({
  anchor,
  from,
  text,
  citation,
  response,
  topics,
  works,
  allTopics,
  suggestion,
  onSave,
  onClose,
  onRemove,
}: {
  anchor: HTMLElement | DOMRect;
  /** The source the passage is in; null when it has no author. */
  from: Work | null;
  text: string;
  /** Where the passage is: “Russell 1908, p. 149”. */
  citation: string;
  /** What it says now; null for a new response. */
  response: Response | null;
  topics: string[];
  /** Every work it can answer. */
  works: Work[];
  allTopics: string[];
  suggestion: Suggestion | null;
  onSave: (changes: ResponseChanges) => void;
  onClose: () => void;
  /** Makes it an ordinary highlight again. */
  onRemove?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [does, setDoes] = useState<Does | null>(response?.does ?? null);
  const others = works.filter((work) => work.path !== from?.path);
  const known = response?.to
    ? others.find(
        (work) => linkTo(work.path) === response.to || work.item.title === response.to,
      )
    : undefined;
  const [to, setTo] = useState(
    known?.path ?? (response ? "" : (suggestion?.to.path ?? "")),
  );
  const [short, setShort] = useState(response?.short ?? "");
  const [on, setOn] = useState(topics);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const at = () => {
      const rect =
        anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : anchor;
      const height = box.current?.offsetHeight ?? 320;
      const below = rect.bottom + 4;
      setPlace({
        left: Math.max(8, Math.min(rect.right - WIDTH, window.innerWidth - WIDTH - 8)),
        top:
          below + height > window.innerHeight - 8
            ? Math.max(8, rect.top - height - 4)
            : below,
      });
    };
    at();
    window.addEventListener("resize", at);
    return () => window.removeEventListener("resize", at);
  }, [anchor]);

  useEffect(() => {
    const outside = (event: Event) => {
      const target = event.target as HTMLElement;
      // The pickers open over the box, in a layer of their own.
      if (box.current?.contains(target)) return;
      if (anchor instanceof HTMLElement && anchor.contains(target)) return;
      if (target.closest?.(".popover")) return;
      onClose();
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [anchor, onClose]);

  const chosen = others.find((work) => work.path === to);
  const save = () => {
    if (!does) return;
    const words = shortText(short);
    onSave({
      response: {
        does,
        // A work Binder couldn't find keeps its name in the file.
        to: chosen ? linkTo(chosen.path) : (response?.to ?? ""),
        ...(words ? { short: words } : {}),
      },
      topics: on,
    });
    onClose();
  };

  const field = (label: string, control: React.ReactNode) => (
    <div className="grid grid-cols-[84px_1fr] items-start gap-2">
      <span className="pt-1.5 text-xs text-muted-foreground">{label}</span>
      {control}
    </div>
  );
  const label = (work: Work) =>
    [work.who, work.item.title, work.year].filter(Boolean).join(", ");
  const earlier = from ? others.filter((work) => canAnswer(from, work)) : others;
  const rest = others.filter((work) => !earlier.includes(work));
  const why =
    suggestion && suggestion.to.path === to && !response
      ? suggestion.why === "passage"
        ? t("Named in this passage")
        : t("Named most in this source")
      : "";

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={t("Response")}
      className="popover event-dialog fixed z-40 w-[420px] max-w-[calc(100vw-16px)] p-3 text-[13px] font-normal"
      style={place ?? { visibility: "hidden" }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="mb-2 text-xs font-semibold">{t("Response")}</div>
      <div className="flex flex-col gap-1.5">
        {field(
          t("What it does"),
          <div className="dv-pick" role="radiogroup" aria-label={t("What it does")}>
            {DOES.map(({ id }, i) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={does === id}
                autoFocus={does ? does === id : i === 0}
                className={`dv-${id}`}
                onClick={() => setDoes(id)}
              >
                <DoesMark does={id} />
                {doesLabel(id)}
              </button>
            ))}
          </div>,
        )}
        {field(
          t("To which work"),
          <div className="min-w-0">
            <Select
              aria-label={t("To which work")}
              className="h-7 w-full"
              value={to}
              placeholder={response?.to || t("Pick a work")}
              options={[
                ...earlier.map((work) => ({ value: work.path, label: label(work) })),
                ...rest.map((work, i) => ({
                  value: work.path,
                  label: label(work),
                  ...(i === 0 ? { heading: t("Later, or by the same author") } : {}),
                })),
              ]}
              onChange={setTo}
            />
            {why && (
              <div className="mt-1 text-[11.5px] text-muted-foreground">{why}</div>
            )}
          </div>,
        )}
        {field(
          t("In short"),
          <input
            className="event-input w-full"
            aria-label={t("In short")}
            placeholder={t("What it says, in a few words")}
            value={short}
            maxLength={160}
            onChange={(event) => setShort(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                save();
              }
            }}
          />,
        )}
        {field(
          t("Topics"),
          <TopicField
            small
            className="pt-1"
            chosen={on}
            topics={allTopics}
            onChange={setOn}
          />,
        )}
      </div>
      <div className="mt-3 max-h-32 overflow-y-auto rounded-md bg-muted px-2.5 py-2 text-[12px] leading-snug text-muted-foreground">
        “{text}”<div className="mt-0.5 text-tint-foreground">{citation}</div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        {onRemove && (
          <button
            type="button"
            className={cn(QUIET_BUTTON, "hover:text-destructive")}
            onClick={() => {
              onRemove();
              onClose();
            }}
          >
            {t("Make it a quote")}
          </button>
        )}
        <span className="flex-1" />
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          disabled={!does}
          className={PRIMARY_BUTTON}
          onClick={save}
        >
          {t("Save")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
