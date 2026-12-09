import {
  BookOpenText,
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  Globe,
  Layers,
  Lightbulb,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  findTarget,
  onFindTarget,
  type FindQuery,
  type FindState,
} from "@scholarkit/editor/lib/find";
import type { Excerpt, SearchGroup } from "@scholarkit/search";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";

/** The icon before a search result: a source, a note, a thought or a topic. */
export function SearchIconOf({ group }: { group: SearchGroup }) {
  const Icon =
    group.scope === "topics"
      ? Layers
      : group.kind === "thought"
        ? Lightbulb
        : group.kind === "note"
          ? FileText
          : group.kind === "webpage"
            ? Globe
            : BookOpenText;
  return <Icon className="size-3.5 flex-none text-muted-foreground" aria-hidden />;
}

/** The words of a result's excerpt that the reader can mark: its first part, without the “…”. */
export function excerptWords(excerpt: Excerpt): string {
  const text = excerpt
    .map((part) => part.text)
    .join("")
    .replace(/^…|…$/g, "")
    .trim();
  const words = text.split(/\s+/);
  return words.length > 25 ? words.slice(0, 25).join(" ") : text;
}

const ICON_BUTTON =
  "inline-flex size-6 flex-none items-center justify-center rounded-[5px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent";

/** The bar that finds text in the open page, and replaces it. */
export function FindBar({
  text: initial,
  replacing: replacingAtFirst,
  onClose,
}: {
  text: string;
  replacing: boolean;
  onClose: () => void;
}) {
  const [text, setText] = useState(initial);
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [replacing, setReplacing] = useState(replacingAtFirst);
  const [state, setState] = useState<FindState>({ count: 0, current: -1 });
  const [replaced, setReplaced] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // A new text to find, from the search or Cmd/Ctrl + F with a selection.
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setText(initial);
  }

  /** Marks what matches in the page, and shows the first match. */
  const run = (query: FindQuery) => {
    const target = findTarget();
    if (!target) return;
    const found = target.find(query);
    setState(found.count ? target.move(0) : found);
  };
  const latest = useRef({ text, caseSensitive });
  useEffect(() => {
    latest.current = { text, caseSensitive };
  });
  // Again when the bar opens with a text, and when another page or slide opens.
  useEffect(() => {
    const frame = requestAnimationFrame(() => run(latest.current));
    const stop = onFindTarget(() => run(latest.current));
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, [initial]);
  useEffect(() => () => findTarget()?.clear(), []);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [initial]);

  const target = findTarget();
  const move = (step: 1 | -1) => {
    const current = findTarget();
    if (current) setState(current.move(step));
  };
  const close = () => {
    findTarget()?.clear();
    onClose();
  };

  const label = !text
    ? ""
    : state.count === 0
      ? t("No matches")
      : `${state.current + 1} of ${state.count}`;

  return (
    <div className="find-bar" role="search" aria-label={t("Find in page")}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={replacing ? t("Hide replace") : t("Show replace")}
          aria-expanded={replacing}
          title={replacing ? t("Hide replace") : t("Replace")}
          onClick={() => setReplacing(!replacing)}
        >
          <ChevronRight
            className={cn("size-3.5 transition-transform", replacing && "rotate-90")}
            aria-hidden
          />
        </button>
        <input
          ref={input}
          value={text}
          className="find-field"
          placeholder={t("Find")}
          aria-label={t("Find")}
          onChange={(event) => {
            setText(event.target.value);
            setReplaced(null);
            run({ text: event.target.value, caseSensitive });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              move(event.shiftKey ? -1 : 1);
            } else if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
        />
        <span
          className="w-[72px] flex-none text-right text-2xs text-muted-foreground tabular-nums"
          role="status"
        >
          {label}
        </span>
        <button
          type="button"
          className={cn(
            ICON_BUTTON,
            caseSensitive && "bg-tint-soft text-tint-foreground",
          )}
          aria-pressed={caseSensitive}
          aria-label={t("Match case")}
          title={t("Match case")}
          onClick={() => {
            setCaseSensitive(!caseSensitive);
            run({ text, caseSensitive: !caseSensitive });
          }}
        >
          <CaseSensitive className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={t("Previous match")}
          title={t("Previous match (Shift + Enter)")}
          disabled={!state.count}
          onClick={() => move(-1)}
        >
          <ChevronUp className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={t("Next match")}
          title={t("Next match (Enter)")}
          disabled={!state.count}
          onClick={() => move(1)}
        >
          <ChevronDown className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={t("Close")}
          title={t("Close (Esc)")}
          onClick={close}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      {replacing && (
        <div className="mt-1 flex items-center gap-1 pl-7">
          <input
            value={replacement}
            className="find-field"
            placeholder={t("Replace")}
            aria-label={t("Replace with")}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && target && state.count) {
                event.preventDefault();
                setState(target.replace(replacement));
              } else if (event.key === "Escape") {
                event.preventDefault();
                close();
              }
            }}
          />
          <button
            type="button"
            className="h-6 flex-none rounded-[5px] border bg-background px-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
            disabled={!state.count}
            onClick={() => target && setState(target.replace(replacement))}
          >
            {t("Replace")}
          </button>
          <button
            type="button"
            className="h-6 flex-none rounded-[5px] border bg-background px-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
            disabled={!state.count}
            onClick={() => {
              if (!target) return;
              const count = target.replaceAll(replacement);
              setReplaced(count);
              setState(target.find({ text, caseSensitive }));
            }}
          >
            {t("Replace all")}
          </button>
        </div>
      )}
      {replaced !== null && (
        <p className="mt-1 pl-7 text-2xs text-muted-foreground" role="status">
          {tn(replaced, "Replaced {count} match", "Replaced {count} matches")}
        </p>
      )}
    </div>
  );
}
