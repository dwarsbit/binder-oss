import { t, tn } from "@scholarkit/i18n";
import { Select } from "@scholarkit/editor/components/Select";
import { BUTTON } from "@scholarkit/editor/components/Dialog";
import { defaultTextLanguages, TEXT_LANGUAGES, textLanguagesLabel } from "@/lib/ocr";
import type { RecognitionState } from "@/lib/recognize";

/** The background recognition, as Settings and search show it and change it. */
export interface RecognitionControls {
  on: boolean;
  setOn: (on: boolean) => void;
  languages: string;
  setLanguages: (languages: string) => void;
  state: RecognitionState;
  pause: (paused: boolean) => void;
  /** An item's title for a file of the binder. */
  nameOf: (path: string) => string;
  /** Reading on our server, for a binder in your account. */
  server?: {
    on: boolean;
    setOn: (on: boolean) => void;
    /** Whether your plan has it: Plus and Pro. */
    allowed: boolean;
  };
}

/**
 * What the recognition is doing, in a line: the file it reads and how far
 * it is, or why it waits. Null when there's nothing to say.
 */
export function recognitionLine(
  state: RecognitionState,
  nameOf: (path: string) => string,
): string | null {
  if (state.error) return state.error;
  const more = state.waiting.length - (state.current ? 1 : 0);
  if (state.paused === "you")
    return tn(
      state.waiting.length,
      "Paused. {count} file waiting.",
      "Paused. {count} files waiting.",
    );
  if (state.paused === "battery")
    return tn(
      state.waiting.length,
      "Waiting while this computer runs on its battery. {count} file waiting.",
      "Waiting while this computer runs on its battery. {count} files waiting.",
    );
  if (!state.current) return null;
  const name = nameOf(state.current.path);
  const { done, total } = state.current.progress;
  const now =
    total > 1
      ? t("Recognizing the text of {name}: page {page} of {total}", {
          name,
          page: Math.min(done + 1, total),
          total,
        })
      : t("Recognizing the text of {name}", { name });
  return more > 0 ? `${now} ${tn(more, "· {count} more", "· {count} more")}` : now;
}

/** The share of the current file done, from 0 to 1. */
export const recognitionShare = (state: RecognitionState) =>
  state.current?.progress.total
    ? state.current.progress.done / state.current.progress.total
    : 0;

/** Search's footer while text is recognized: the line and a bar. */
export function RecognitionStatus({
  state,
  nameOf,
}: {
  state: RecognitionState;
  nameOf: (path: string) => string;
}) {
  const line = recognitionLine(state, nameOf);
  if (!line) return null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="min-w-0 truncate">{line}</span>
      {state.current && !state.paused && (
        <span className="scan-progress" aria-hidden>
          <span style={{ width: `${100 * recognitionShare(state)}%` }} />
        </span>
      )}
    </span>
  );
}

/** The languages to read in: this one, the interface's with English, or one of the others. */
export function TextLanguageSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (languages: string) => void;
}) {
  const first = defaultTextLanguages();
  return (
    <Select
      aria-label={t("Languages")}
      value={value}
      options={[
        ...[...new Set([first, value])].map((option) => ({
          value: option,
          label: textLanguagesLabel(option),
        })),
        ...TEXT_LANGUAGES.filter((l) => l.code !== value && l.code !== first).map(
          (l) => ({
            value: l.code,
            label: t(l.name),
          }),
        ),
      ]}
      onChange={onChange}
    />
  );
}

/** Settings' Now row: what is being read, and Pause or Go on. */
export function RecognitionNow({ controls }: { controls: RecognitionControls }) {
  const { state } = controls;
  const line =
    recognitionLine(state, controls.nameOf) ??
    (state.sent
      ? tn(
          state.sent,
          "{count} file sent to our server since this binder opened. Its text comes in by itself.",
          "{count} files sent to our server since this binder opened. Their text comes in by itself.",
        )
      : state.read
        ? tn(
            state.read,
            "{count} file read since this binder opened. Every scan and picture has its text.",
            "{count} files read since this binder opened. Every scan and picture has its text.",
          )
        : t("Every scan and picture has its text."));
  const busy = state.waiting.length > 0 && !state.error;
  return (
    <div className="flex items-center gap-3">
      <span className="min-w-0 flex-1 text-[12px] text-muted-foreground">{line}</span>
      {state.current && !state.paused && (
        <span className="scan-progress max-w-[120px]" aria-hidden>
          <span style={{ width: `${100 * recognitionShare(state)}%` }} />
        </span>
      )}
      {busy && (
        <button
          type="button"
          className={BUTTON}
          onClick={() => controls.pause(state.paused !== "you")}
        >
          {state.paused === "you" ? t("Go on") : t("Pause")}
        </button>
      )}
    </div>
  );
}
