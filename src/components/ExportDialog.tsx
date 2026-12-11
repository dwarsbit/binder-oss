import { useEffect, useMemo, useState } from "react";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import {
  EXPORT_FORMATS,
  type ExportFormat,
} from "@scholarkit/editor/references/export";
import type { Project } from "@scholarkit/editor/lib/paths";
import type { Item } from "@/lib/binder";
import {
  codedPassages,
  codedProject,
  codedScope,
  codesOf,
  type CodedOptions,
} from "@/lib/coded-export";
import { exportFileName, exportText, isExportable } from "@/lib/export";
import { loadExportFormat, saveExportFormat } from "@/lib/prefs";
import { codebookXml, qdpx } from "@/lib/qdpx";
import { QDC, QDPX, saveBinaryFile, saveExport, saveTextFile } from "@/lib/save-export";
import type { TopicSummary } from "@/lib/topics";
import { t, tn } from "@scholarkit/i18n";

/** What the dialog exports: references in a format, or coded interviews. */
type Format = ExportFormat | "coded";

const HINTS: Record<ExportFormat, string> = {
  bibtex: t("For LaTeX, and for reference managers such as Zotero and Mendeley."),
  ris: t("For reference managers: Zotero, Mendeley, EndNote and most others."),
  "csl-json": t("For Pandoc, and other tools that format citations in a CSL style."),
};

const initialFormat = (coded: boolean): Format => {
  const saved = loadExportFormat();
  if (saved === "coded" && coded) return "coded";
  return EXPORT_FORMATS.some((entry) => entry.id === saved)
    ? (saved as ExportFormat)
    : "bibtex";
};

const sources = (count: number) => tn(count, "{count} source", "{count} sources");

/** "8 interviews", or "8 interviews, 10 papers". */
const interviewsAndPapers = (interviews: number, papers: number) =>
  papers
    ? t("{interviews}, {papers}", {
        interviews: tn(interviews, "{count} interview", "{count} interviews"),
        papers: tn(papers, "{count} paper", "{count} papers"),
      })
    : tn(interviews, "{count} interview", "{count} interviews");

/** What coded interviews need besides the items: the binder, its topics and a way to read a paper's text. */
export interface CodedSource {
  project: Project;
  topics: TopicSummary[];
  pagesOf: (item: Item) => Promise<string[] | null>;
}

/**
 * Exports the sources of a list, or of the whole binder, as BibTeX,
 * RIS or CSL JSON: saved as a file or copied. Notes and thoughts are
 * your own writing and stay out. A binder with interviews can also
 * export them coded, as a REFI-QDA project.
 */
export function ExportDialog({
  binderName,
  listName,
  listItems,
  allItems,
  coded,
  onClose,
}: {
  binderName: string;
  /** The list the dialog was opened from, such as "Reading list" or a tag. */
  listName: string;
  listItems: Item[];
  allItems: Item[];
  coded: CodedSource;
  onClose: () => void;
}) {
  const listCount = useMemo(() => listItems.filter(isExportable).length, [listItems]);
  const allCount = useMemo(() => allItems.filter(isExportable).length, [allItems]);
  const listScope = useMemo(
    () => codedScope(coded.project, listItems),
    [coded.project, listItems],
  );
  const allScope = useMemo(
    () => codedScope(coded.project, allItems),
    [coded.project, allItems],
  );
  const hasInterviews = allScope.interviews.length > 0;
  const [format, setFormat] = useState<Format>(() => {
    const listOfInterviews =
      listScope.interviews.length > 0 &&
      listScope.interviews.length === listItems.length;
    return listOfInterviews ? "coded" : initialFormat(hasInterviews);
  });
  const isCoded = format === "coded";
  const [codedWhole, setCodedWhole] = useState(listScope.interviews.length === 0);
  const [options, setOptions] = useState<CodedOptions>({
    topicNotes: true,
    passageNotes: true,
  });
  const [whole, setWhole] = useState(listCount === 0);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const chosen = whole ? allItems : listItems;
  const count = whole ? allCount : listCount;
  const referenceFormat: ExportFormat = isCoded ? "bibtex" : format;
  const text = useMemo(
    () => (isCoded ? "" : exportText(referenceFormat, chosen)),
    [isCoded, referenceFormat, chosen],
  );
  const name = exportFileName(
    whole ? binderName : `${binderName} (${listName})`,
    referenceFormat,
  );

  const scope = codedWhole ? allScope : listScope;
  const codedName = (extension: string) =>
    exportFileName(
      codedWhole
        ? t("{binder} interviews", { binder: binderName })
        : `${binderName} (${listName})`,
      "bibtex",
    ).replace(/\.bib$/, `.${extension}`);
  const groups = new Set(coded.topics.map((topic) => topic.group).filter(Boolean)).size;
  const passages = useMemo(
    () => codedPassages(coded.project, [...scope.interviews, ...scope.papers]),
    [coded.project, scope],
  );

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const pick = (next: Format) => {
    setFormat(next);
    saveExportFormat(next);
    setProblem(null);
  };

  const saveCoded = async () => {
    if (!scope.interviews.length || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const made = await codedProject(
        coded.project,
        scope,
        coded.topics,
        options,
        allItems,
        coded.pagesOf,
      );
      if (await saveBinaryFile(codedName("qdpx"), QDPX, qdpx(made))) onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const saveCodebook = async () => {
    if (!coded.topics.length || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const xml = codebookXml(codesOf(coded.project, coded.topics, false));
      const file = exportFileName(
        t("{binder} codebook", { binder: binderName }),
        "bibtex",
      );
      if (await saveTextFile(file.replace(/\.bib$/, ".qdc"), QDC, xml)) onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (isCoded) return saveCoded();
    if (!count || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      if (await saveExport(name, referenceFormat, text)) onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    setProblem(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setProblem(
        t("Binder couldn't copy the references. Save them as a file instead."),
      );
    }
  };

  const formats: Array<{ id: Format; label: string }> = [
    ...EXPORT_FORMATS,
    ...(hasInterviews ? [{ id: "coded" as const, label: t("Coded interviews") }] : []),
  ];

  const scopeOptions = [
    {
      whole: false,
      label: listName,
      count: listScope.interviews.length,
      detail: interviewsAndPapers(listScope.interviews.length, listScope.papers.length),
    },
    {
      whole: true,
      label: t("Whole binder"),
      count: allScope.interviews.length,
      detail: interviewsAndPapers(allScope.interviews.length, allScope.papers.length),
    },
  ];

  return (
    <Dialog
      title={hasInterviews ? t("Export") : t("Export references")}
      onClose={onClose}
    >
      <form
        className="dialog-wide"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset className="mt-4">
          <legend className="text-xs text-muted-foreground">{t("Format")}</legend>
          <div
            role="radiogroup"
            aria-label={t("Format")}
            className="mt-1.5 inline-flex gap-0.5 rounded-[7px] bg-muted p-0.5"
          >
            {formats.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="radio"
                aria-checked={format === entry.id}
                onClick={() => pick(entry.id)}
                className={cn(
                  "inline-flex h-6 items-center rounded-[5px] px-2.5 text-xs font-medium",
                  format === entry.id
                    ? "bg-card text-foreground shadow-[0_1px_2px_oklch(0_0_0/8%),0_0_0_1px_var(--border)]"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {isCoded
              ? t(
                  "A REFI-QDA project (.qdpx) that NVivo, ATLAS.ti and MAXQDA open. Topics become codes, topic groups become code groups.",
                )
              : HINTS[referenceFormat]}
          </p>
        </fieldset>

        {isCoded ? (
          <>
            <fieldset className="mt-4">
              <legend className="text-xs text-muted-foreground">
                {t("Which interviews")}
              </legend>
              <div className="mt-1">
                {scopeOptions.map((option) => (
                  <label
                    key={option.label + String(option.whole)}
                    className={cn(
                      "flex h-7 items-center gap-2 text-[13px]",
                      option.count === 0 && "text-muted-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name="coded-scope"
                      className="size-3.5 accent-[var(--tint)]"
                      checked={codedWhole === option.whole}
                      disabled={option.count === 0}
                      onChange={() => {
                        setCodedWhole(option.whole);
                        setProblem(null);
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {option.detail}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-3">
              <legend className="text-xs text-muted-foreground">
                {t("Also include")}
              </legend>
              {(
                [
                  ["topicNotes", t("Your notes on each topic"), t("As code memos")],
                  [
                    "passageNotes",
                    t("Your notes that quote a passage"),
                    t("As memos on the coded passage"),
                  ],
                ] as const
              ).map(([key, label, detail]) => (
                <label key={key} className="mt-1.5 flex items-start gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-3.5 accent-[var(--tint)]"
                    checked={options[key]}
                    onChange={(event) =>
                      setOptions((current) => ({
                        ...current,
                        [key]: event.target.checked,
                      }))
                    }
                  />
                  <span>
                    {label}
                    <span className="block text-xs text-muted-foreground">
                      {detail}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>

            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-md bg-muted px-3 py-2.5 text-[13px] tabular-nums">
              <dt>{t("Transcripts")}</dt>
              <dd className="text-right">{scope.interviews.length}</dd>
              {scope.papers.length > 0 && (
                <>
                  <dt>{t("Papers")}</dt>
                  <dd className="text-right">{scope.papers.length}</dd>
                </>
              )}
              <dt>
                {groups
                  ? tn(groups, "Codes, in {count} group", "Codes, in {count} groups")
                  : t("Codes")}
              </dt>
              <dd className="text-right">{coded.topics.length}</dd>
              <dt>{t("Coded passages")}</dt>
              <dd className="text-right">{passages}</dd>
            </dl>
          </>
        ) : (
          <>
            <fieldset className="mt-4">
              <legend className="text-xs text-muted-foreground">
                {t("Which sources")}
              </legend>
              <div className="mt-1">
                {[
                  { whole: false, label: listName, count: listCount },
                  { whole: true, label: t("Whole binder"), count: allCount },
                ].map((option) => (
                  <label
                    key={option.label + String(option.whole)}
                    className={cn(
                      "flex h-7 items-center gap-2 text-[13px]",
                      option.count === 0 && "text-muted-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name="export-scope"
                      className="size-3.5 accent-[var(--tint)]"
                      checked={whole === option.whole}
                      disabled={option.count === 0}
                      onChange={() => {
                        setWhole(option.whole);
                        setProblem(null);
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {sources(option.count)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <pre
              aria-label={t("Preview")}
              tabIndex={0}
              className="mt-3 max-h-44 overflow-auto rounded-md bg-muted px-3 py-2.5 font-mono text-[11.5px] leading-normal whitespace-pre-wrap"
            >
              {count ? text : t("This binder has no sources to export yet.")}
            </pre>
          </>
        )}

        <p
          className={cn(
            "mt-1 min-h-4 text-xs",
            problem ? "text-destructive" : "text-muted-foreground",
          )}
          role={problem ? "alert" : "status"}
        >
          {problem ??
            (isCoded
              ? scope.interviews.length
                ? codedName("qdpx")
                : ""
              : copied
                ? t("Copied.")
                : count
                  ? name
                  : "")}
        </p>

        <div className="mt-2 flex items-center justify-end gap-2">
          <button type="button" className={QUIET_BUTTON} onClick={onClose}>
            {t("Cancel")}
          </button>
          {isCoded ? (
            <button
              type="button"
              className={BUTTON}
              disabled={!coded.topics.length || busy}
              onClick={() => void saveCodebook()}
            >
              {t("Codebook only (.qdc)")}
            </button>
          ) : (
            <button
              type="button"
              className={BUTTON}
              disabled={!count}
              onClick={() => void copy()}
            >
              {copied ? t("Copied") : t("Copy")}
            </button>
          )}
          <button
            type="submit"
            className={PRIMARY_BUTTON}
            disabled={(isCoded ? !scope.interviews.length : !count) || busy}
          >
            {busy ? t("Saving…") : isDesktop ? t("Save…") : t("Download")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
