import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { Loader2, Plus, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  conceptName,
  EMPTY_USES,
  formText,
  nearSpellings,
  uniqueForms,
  type ConceptFile,
  type ConceptSource,
} from "@/lib/concepts";
import { useConceptUses, useVocabulary } from "@/lib/use-concepts";
import { t, tn } from "@scholarkit/i18n";

/** What the dialog gives when it is done. */
export interface TrackedTerm {
  name: string;
  about: string;
  forms: string[];
  leaveOut: string[];
}

/** A box of chips with a field at its end: Enter or a comma adds what was typed. */
function ChipBox({
  values,
  counts,
  label,
  placeholder,
  struck = false,
  autoFocus = false,
  onChange,
}: {
  values: string[];
  /** How many uses each value finds, or keeps from counting; absent while Binder looks. */
  counts: Record<string, number> | null;
  label: string;
  placeholder: string;
  /** Shown struck through: what is left out. */
  struck?: boolean;
  autoFocus?: boolean;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const next = uniqueForms([...values, ...draft.split(",")]);
    setDraft("");
    if (next.length !== values.length) onChange(next);
  };
  return (
    <div className="ct-box">
      {values.map((value) => (
        <span key={value} className={cn("ct-chip", struck && "out")}>
          {struck ? <s>“{value}”</s> : value}
          {counts && <b>{counts[value] ?? 0}</b>}
          <button
            type="button"
            className="x"
            aria-label={t("Take off {name}", { name: value })}
            title={t("Take off")}
            onClick={() => onChange(values.filter((other) => other !== value))}
          >
            <X className="size-3" aria-hidden />
          </button>
        </span>
      ))}
      <input
        autoFocus={autoFocus}
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        maxLength={80}
        onChange={(event) => {
          const typed = event.target.value;
          if (!typed.endsWith(",")) return setDraft(typed);
          const next = uniqueForms([...values, ...typed.split(",")]);
          setDraft("");
          if (next.length !== values.length) onChange(next);
        }}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          }
          if (event.key === "Backspace" && !draft && values.length)
            onChange(values.slice(0, -1));
        }}
      />
    </div>
  );
}

/** The assistant's part in the dialog: forms that find a use in the sources. */
export interface FormSuggester {
  /** Where the term goes; null for a model on this computer. */
  receiver: string | null;
  /** Whether it counts toward your AI use: our model. */
  counts: boolean;
  run: (
    term: TrackedTerm,
    near: string[],
    signal: AbortSignal,
  ) => Promise<Array<{ form: string; count: number }>>;
}

/**
 * Track a term: its name, what it means, the forms to look for and the
 * phrases to leave out. Each form shows how many uses it finds in the
 * sources, and Binder offers the words spelled almost the same. With a
 * concept given, the dialog changes that one's forms.
 */
export function TrackTermDialog({
  sources,
  concept,
  taken,
  suggest,
  onDone,
  onClose,
}: {
  sources: ConceptSource[];
  /** The concept whose forms are changed; absent for a new one. */
  concept?: ConceptFile;
  /** The names of the other concepts. */
  taken: string[];
  /** Has the assistant suggest forms; absent where it can't run. */
  suggest?: FormSuggester;
  onDone: (term: TrackedTerm) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(concept?.name ?? "");
  const [about, setAbout] = useState(concept?.about ?? "");
  const [typedForms, setForms] = useState<string[] | null>(concept?.forms ?? null);
  const [leaveOut, setLeaveOut] = useState(concept?.leaveOut ?? []);
  const cleanName = conceptName(name);
  // Until you change the forms, the term itself is the one form.
  const forms = useMemo(
    () => typedForms ?? (formText(name) ? [formText(name)] : []),
    [typedForms, name],
  );
  const { uses } = useConceptUses(sources, forms, leaveOut, EMPTY_USES);
  const vocabulary = useVocabulary(sources, true);
  const near = useMemo(
    () => (vocabulary ? nearSpellings(vocabulary, forms) : []),
    [vocabulary, forms],
  );
  const clash =
    cleanName &&
    taken.some((other) => other.toLowerCase() === cleanName.toLowerCase()) &&
    cleanName.toLowerCase() !== concept?.name.toLowerCase();
  const withUses = uses?.sources.filter((entry) => entry.uses > 0).length ?? 0;
  const addForm = (form: string) => setForms(uniqueForms([...forms, form]));
  // What the assistant suggests: forms that find a use, or why it couldn't.
  const [suggested, setSuggested] = useState<{
    state: "idle" | "asking" | "done" | "failed";
    forms: Array<{ form: string; count: number }>;
    error?: string;
  }>({ state: "idle", forms: [] });
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);
  const ask = () => {
    if (!suggest || !cleanName) return;
    asking.current?.abort();
    const abort = new AbortController();
    asking.current = abort;
    setSuggested({ state: "asking", forms: [] });
    suggest
      .run(
        { name: cleanName, about: about.trim(), forms, leaveOut },
        near.map((word) => word.word),
        abort.signal,
      )
      .then(
        (found) =>
          !abort.signal.aborted && setSuggested({ state: "done", forms: found }),
        (error: unknown) =>
          !abort.signal.aborted &&
          setSuggested({ state: "failed", forms: [], error: messageOf(error) }),
      );
  };
  const offered = suggested.forms.filter(
    (entry) => !forms.some((form) => form.toLowerCase() === entry.form.toLowerCase()),
  );
  const term: TrackedTerm = { name: cleanName, about: about.trim(), forms, leaveOut };

  return (
    <Dialog
      title={concept ? t("Forms of {name}", { name: concept.name }) : t("Track a term")}
      onClose={onClose}
      className="ct-dialog w-[min(38rem,calc(100vw-2rem))]"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (cleanName && forms.length && !clash) onDone(term);
        }}
      >
        {!concept && (
          <div className="mt-3 grid grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-2 text-[13px]">
            <label htmlFor="ct-term" className="text-muted-foreground">
              {t("Term")}
            </label>
            <input
              id="ct-term"
              autoFocus
              className="event-input"
              value={name}
              maxLength={80}
              aria-invalid={clash || undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {clash && (
              <p className="col-start-2 text-xs text-destructive">
                {t("You track a term with this name already.")}
              </p>
            )}
            <label htmlFor="ct-about" className="text-muted-foreground">
              {t("What it means")}
            </label>
            <input
              id="ct-about"
              className="event-input"
              value={about}
              maxLength={300}
              placeholder={t("In one line. You can leave it out.")}
              onChange={(event) => setAbout(event.target.value)}
            />
          </div>
        )}

        <div className="fl">
          {t("Forms")}
          <span className="m">
            {t(
              "The spellings, endings and translations to look for. End a form with * for any ending.",
            )}
          </span>
        </div>
        <ChipBox
          values={forms}
          counts={uses?.forms ?? null}
          label={t("Add a form")}
          placeholder={t("Add a form")}
          autoFocus={Boolean(concept)}
          onChange={setForms}
        />
        {near.length > 0 && (
          <>
            <div className="fl small">
              {t("Spelled almost the same in your sources")}
            </div>
            <div className="ct-row">
              {near.map((word) => (
                <button
                  key={word.word}
                  type="button"
                  className="ct-chip cand"
                  onClick={() => addForm(word.word)}
                >
                  <Plus className="size-3" aria-hidden />
                  {word.word}
                  <b>{word.count}</b>
                </button>
              ))}
            </div>
          </>
        )}

        {suggest && (
          <>
            <div className="fl small">
              {suggested.state === "asking" ? (
                <span className="inline-flex items-center gap-1.5" role="status">
                  <Loader2 className="size-3.5 animate-spin text-tint" aria-hidden />
                  {t("The assistant is thinking of other forms…")}
                </span>
              ) : (
                <button
                  type="button"
                  className="inline-flex h-6 flex-none items-center gap-1.5 rounded-md border px-2 text-xs font-normal whitespace-nowrap hover:bg-muted disabled:opacity-50"
                  disabled={!cleanName}
                  title={
                    suggest.receiver
                      ? t(
                          "The assistant suggests older spellings and translations. The term goes to {receiver}.",
                          { receiver: suggest.receiver },
                        )
                      : t(
                          "The assistant suggests older spellings and translations, on this computer.",
                        )
                  }
                  onClick={ask}
                >
                  <Sparkles className="size-3.5 text-tint" aria-hidden />
                  {suggested.state === "idle" ? t("Suggest forms") : t("Suggest again")}
                </button>
              )}
              {suggested.state === "idle" && suggest.counts && (
                <span className="m">{t("Counts toward your AI use.")}</span>
              )}
              {suggested.state === "done" && (
                <span className="m">
                  {offered.length
                    ? t("Suggested by the assistant. Each finds uses in your sources.")
                    : suggested.forms.length
                      ? t("You added all the assistant suggested.")
                      : t(
                          "The assistant suggested no form that finds a use in your sources.",
                        )}
                </span>
              )}
              {suggested.state === "failed" && (
                <span className="m text-destructive" role="alert">
                  {suggested.error}
                </span>
              )}
            </div>
            {offered.length > 0 && (
              <div className="ct-row">
                {offered.map((entry) => (
                  <button
                    key={entry.form}
                    type="button"
                    className="ct-chip cand ai"
                    onClick={() => addForm(entry.form)}
                  >
                    <Plus className="size-3" aria-hidden />
                    {entry.form}
                    <b>{entry.count}</b>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        <div className="fl">
          {t("Leave out")}
          <span className="m">{t("Phrases where the word means something else.")}</span>
        </div>
        <ChipBox
          values={leaveOut}
          counts={uses?.leftOut ?? null}
          label={t("Add a phrase")}
          placeholder={t("Add a phrase, such as “by virtue of”")}
          struck
          onChange={setLeaveOut}
        />

        <div className="mt-4 flex items-center gap-2 border-t pt-3">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground" role="status">
            {!sources.length ? (
              t("This binder has no sources with text yet.")
            ) : !forms.length ? (
              ""
            ) : !uses ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {t("Looking through your sources…")}
              </span>
            ) : (
              <>
                <b className="font-semibold text-foreground">
                  {tn(uses.uses.length, "{count} use", "{count} uses")}
                </b>{" "}
                {tn(
                  sources.length,
                  "in {with} of {count} source",
                  "in {with} of {count} sources",
                  { with: withUses },
                )}
              </>
            )}
          </p>
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
          <button
            type="submit"
            className={PRIMARY_BUTTON}
            disabled={!cleanName || !forms.length || Boolean(clash)}
          >
            {concept ? t("Save") : t("Track term")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
