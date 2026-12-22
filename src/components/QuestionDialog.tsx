import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { ResearchQuestion } from "@/lib/binder";
import { ChipBox } from "./ChipBox";

const AREA = "event-input field-sizing-content w-full resize-none leading-[1.45]";
const LABEL = "text-xs font-medium";

/** Keywords on one line each, each kept once whatever its capitals. */
export function uniqueKeywords(keywords: string[]): string[] {
  const kept: string[] = [];
  for (const keyword of keywords.map((word) => word.replace(/\s+/g, " ").trim()))
    if (keyword && !kept.some((other) => other.toLowerCase() === keyword.toLowerCase()))
      kept.push(keyword);
  return kept;
}

const same = (a: string | string[], b: string | string[]) =>
  JSON.stringify(a) === JSON.stringify(b);

/** What a person who can't change the binder sees: the parts that are filled in. */
function ReadOnly({ about }: { about: ResearchQuestion }) {
  const part = (label: string, value: React.ReactNode) => (
    <div className="flex flex-col gap-1">
      <h3 className={LABEL}>{label}</h3>
      {value}
    </div>
  );
  return (
    <div className="mt-3 flex flex-col gap-3.5 text-[13px] leading-[1.45]">
      {about.question &&
        part(t("Question"), <p className="whitespace-pre-line">{about.question}</p>)}
      {about.description &&
        part(
          t("Description"),
          <p className="whitespace-pre-line">{about.description}</p>,
        )}
      {about.subQuestions.length > 0 &&
        part(
          t("Sub-questions"),
          <ol className="list-decimal pl-5">
            {about.subQuestions.map((sub, index) => (
              <li key={index}>{sub}</li>
            ))}
          </ol>,
        )}
      {about.keywords.length > 0 &&
        part(
          t("Keywords"),
          <div className="flex flex-wrap gap-1.5">
            {about.keywords.map((word) => (
              <span key={word} className="ct-chip">
                {word}
              </span>
            ))}
          </div>,
        )}
    </div>
  );
}

/**
 * The research question and what goes with it: a description, the
 * sub-questions and the keywords. All of them can be left empty. Without
 * `onSave` it only shows them.
 */
export function QuestionDialog({
  about,
  onSave,
  onClose,
}: {
  about: ResearchQuestion;
  /** Gets the parts that changed, so what someone else changed meanwhile stays. */
  onSave?: (changed: Partial<ResearchQuestion>) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [start] = useState(about);
  const [question, setQuestion] = useState(about.question);
  const [description, setDescription] = useState(about.description);
  // There is always a line to write a sub-question on.
  const [subs, setSubs] = useState(() =>
    about.subQuestions.length ? about.subQuestions : [""],
  );
  const [keywords, setKeywords] = useState(about.keywords);
  const list = useRef<HTMLDivElement>(null);

  /** Puts the cursor on a sub-question, once it is there. */
  const focusSub = (index: number) =>
    requestAnimationFrame(() =>
      list.current?.querySelectorAll("textarea")[index]?.focus(),
    );
  const addSub = (after: number) => {
    setSubs([...subs.slice(0, after + 1), "", ...subs.slice(after + 1)]);
    focusSub(after + 1);
  };
  const removeSub = (index: number) => {
    const rest = subs.filter((_, at) => at !== index);
    setSubs(rest.length ? rest : [""]);
    focusSub(Math.max(0, index - 1));
  };

  const save = () => {
    const changed: Partial<ResearchQuestion> = {};
    const subQuestions = subs.map((sub) => sub.trim()).filter(Boolean);
    if (!same(question.trim(), start.question)) changed.question = question.trim();
    if (!same(description.trim(), start.description))
      changed.description = description.trim();
    if (!same(subQuestions, start.subQuestions)) changed.subQuestions = subQuestions;
    if (!same(keywords, start.keywords)) changed.keywords = keywords;
    if (Object.keys(changed).length) onSave?.(changed);
    onClose();
  };

  return (
    <Dialog
      title={t("Research question")}
      onClose={onClose}
      className="question-dialog"
    >
      {!onSave ? (
        <ReadOnly about={about} />
      ) : (
        <form
          className="mt-3 flex flex-col gap-3.5 text-[13px]"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-question`} className={LABEL}>
              {t("Question")}
            </label>
            <textarea
              id={`${id}-question`}
              autoFocus
              rows={2}
              className={cn(AREA, "min-h-[52px]")}
              placeholder={t("How do first-year students read for their courses?")}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey) return;
                if (event.nativeEvent.isComposing) return;
                event.preventDefault();
                save();
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-description`} className={LABEL}>
              {t("Description")}
            </label>
            <textarea
              id={`${id}-description`}
              rows={3}
              maxLength={2000}
              className={cn(AREA, "max-h-48 min-h-[70px]")}
              placeholder={t(
                "A thesis on reading habits in the first term, with a survey and a diary study",
              )}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div
            role="group"
            aria-labelledby={`${id}-subs`}
            className="flex flex-col gap-1.5"
          >
            <span id={`${id}-subs`} className={LABEL}>
              {t("Sub-questions")}
            </span>
            <div ref={list} className="flex flex-col gap-1.5">
              {subs.map((sub, index) => (
                <div key={index} className="flex items-center gap-1.5">
                  <span
                    className="w-4 flex-none text-right text-xs text-muted-foreground tabular-nums"
                    aria-hidden
                  >
                    {index + 1}.
                  </span>
                  <textarea
                    rows={1}
                    maxLength={300}
                    aria-label={t("Sub-question {number}", { number: index + 1 })}
                    className={cn(AREA, "min-w-0 flex-1")}
                    placeholder={
                      subs.length === 1
                        ? t("Do they read less on screen than on paper?")
                        : undefined
                    }
                    value={sub}
                    onChange={(event) => {
                      const typed = event.target.value.replace(/\r?\n/g, " ");
                      setSubs(subs.map((other, at) => (at === index ? typed : other)));
                    }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        if (sub.trim()) addSub(index);
                      }
                      if (event.key === "Backspace" && !sub && subs.length > 1) {
                        event.preventDefault();
                        removeSub(index);
                      }
                    }}
                  />
                  {(subs.length > 1 || sub) && (
                    <button
                      type="button"
                      aria-label={t("Remove sub-question {number}", {
                        number: index + 1,
                      })}
                      title={t("Remove")}
                      className="grid size-6 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      onClick={() => removeSub(index)}
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              className="ml-[22px] inline-flex h-6 items-center gap-1 self-start rounded-md px-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => addSub(subs.length - 1)}
            >
              <Plus className="size-3.5" aria-hidden />
              {t("Add sub-question")}
            </button>
          </div>
          <div
            role="group"
            aria-labelledby={`${id}-keywords`}
            className="flex flex-col"
          >
            <span id={`${id}-keywords`} className={LABEL}>
              {t("Keywords")}
            </span>
            <ChipBox
              values={keywords}
              unique={uniqueKeywords}
              label={t("Add a keyword")}
              placeholder={keywords.length ? t("Add a keyword") : t("academic reading")}
              onChange={setKeywords}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={BUTTON} onClick={onClose}>
              {t("Cancel")}
            </button>
            <button type="submit" className={PRIMARY_BUTTON}>
              {t("Save")}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
