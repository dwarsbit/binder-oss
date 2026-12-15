import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BUTTON,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { dateText, parseDate, readTypedDate } from "@/lib/dates";
import { eventTitle, type Highlight } from "@/lib/highlights";
import { TopicField } from "./TopicPicker";
import { rich } from "@scholarkit/i18n/react";
import { t } from "@scholarkit/i18n";

/** What the event box changes on a highlight. */
export interface EventChanges {
  /** EDTF; empty takes the highlight off the timeline. */
  date: string;
  event: string;
  people: string[];
  places: string[];
  topics: string[];
}

/**
 * The box that puts a highlight on the timeline, or corrects it there: its
 * date as the source writes it, what happened, and who and where. It
 * opens next to the button that opened it.
 */
export function EventDialog({
  anchor,
  highlight,
  citation,
  people,
  places,
  topics,
  onSave,
  onClose,
}: {
  anchor: HTMLElement;
  highlight: Highlight;
  /** Where the passage is: “Bakker 2011, p. 7”. */
  citation: string;
  /** Every person, place and topic in the binder, for the pickers. */
  people: string[];
  places: string[];
  topics: string[];
  onSave: (changes: EventChanges) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(() => {
    const date = parseDate(highlight.date);
    return date ? dateText(date) : (highlight.date ?? "");
  });
  const [what, setWhat] = useState(highlight.event ?? "");
  const [who, setWho] = useState(highlight.people ?? []);
  const [where, setWhere] = useState(highlight.places ?? []);
  const [on, setOn] = useState(highlight.topics ?? []);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const read = typed.trim() ? readTypedDate(typed) : "";
  const readDate = read ? parseDate(read) : null;

  useLayoutEffect(() => {
    const at = () => {
      const rect = anchor.getBoundingClientRect();
      const width = 420;
      const height = box.current?.offsetHeight ?? 360;
      const below = rect.bottom + 4;
      setPlace({
        left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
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
      if (box.current?.contains(target) || anchor.contains(target)) return;
      if (target.closest?.(".popover")) return;
      onClose();
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [anchor, onClose]);

  const save = () => {
    if (read === null) return;
    onSave({
      date: read,
      event: eventTitle(what),
      people: who,
      places: where,
      topics: on,
    });
    onClose();
  };

  const field = (label: string, control: React.ReactNode) => (
    <div className="grid grid-cols-[76px_1fr] items-start gap-2">
      <span className="pt-1.5 text-xs text-muted-foreground">{label}</span>
      {control}
    </div>
  );

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={t("Event")}
      className="popover event-dialog fixed z-40 w-[420px] p-3 text-[13px] font-normal"
      style={place ?? { visibility: "hidden" }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="mb-2 text-xs font-semibold">{t("Event")}</div>
      <div className="flex flex-col gap-1.5">
        {field(
          t("Date"),
          <div>
            <input
              autoFocus
              className={cn(
                "event-input w-full",
                read === null && "border-destructive",
              )}
              aria-label={t("Date")}
              placeholder={t("As your source writes it")}
              value={typed}
              maxLength={80}
              onChange={(event) => setTyped(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  save();
                }
              }}
            />
            <div className="mt-1 text-[11.5px] leading-snug text-muted-foreground">
              {read === null
                ? t(
                    "Binder can't read this date. Try 1566, c. 1566, spring 1566, 10 Aug 1566 or 1566–1568.",
                  )
                : readDate
                  ? rich(
                      "Read as <0>{date}</0>.",
                      [(c) => <b className="font-medium text-foreground">{c}</b>],
                      {
                        date: dateText(readDate),
                      },
                    )
                  : t(
                      "Write it as your source does: 1566, c. 1566, spring 1566, 1566–1568.",
                    )}
            </div>
          </div>,
        )}
        {field(
          t("What"),
          <textarea
            rows={2}
            className="event-input w-full resize-none"
            aria-label={t("What happened")}
            placeholder={t("What happened, in a few words")}
            value={what}
            maxLength={200}
            onChange={(event) => setWhat(event.target.value.replace(/\r?\n/g, " "))}
          />,
        )}
        {field(
          t("People"),
          <TopicField
            kind="person"
            small
            className="pt-1"
            chosen={who}
            topics={people}
            onChange={setWho}
          />,
        )}
        {field(
          t("Places"),
          <TopicField
            kind="place"
            small
            className="pt-1"
            chosen={where}
            topics={places}
            onChange={setWhere}
          />,
        )}
        {field(
          t("Topics"),
          <TopicField
            small
            className="pt-1"
            chosen={on}
            topics={topics}
            onChange={setOn}
          />,
        )}
      </div>
      <div className="mt-3 rounded-md bg-muted px-2.5 py-2 text-[12px] leading-snug text-muted-foreground">
        “{highlight.text}”<div className="mt-0.5 text-tint-foreground">{citation}</div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        {highlight.date ? (
          <button
            type="button"
            className={cn(QUIET_BUTTON, "hover:text-destructive")}
            onClick={() => {
              onSave({ date: "", event: "", people: who, places: where, topics: on });
              onClose();
            }}
          >
            {t("Take off the timeline")}
          </button>
        ) : null}
        <span className="flex-1" />
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          disabled={read === null}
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
