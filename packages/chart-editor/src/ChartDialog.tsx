import { dotsIn, made, MOST_DOTS, type Chart, type Made } from "@scholarkit/chart";
import { t, tn } from "@scholarkit/i18n";
import { FileSpreadsheet, Redo2, Table, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ChartView } from "./ChartView";
import { useHistory } from "./use-history";
import { chartFrom, type FileHere, type TableHere } from "./files";
import { Pick } from "./Pick";
import { chartOf, readFile } from "./read";
import { chartWords } from "./words";

export interface ChartDialogProps {
  chart: Chart;
  /** Tables in the document, to start with one of them. */
  tables?: TableHere[];
  /** Files with a table, to start with one of them. */
  files?: FileHere[];
  /** The chart can go into the document as LaTeX code too. */
  code?: boolean;
  /** The chart is in the document already, and this changes it. */
  existing?: boolean;
  /** Someone else who has the same chart open: the last to save would win. */
  editing?: string | null;
  /** Keeps the chart. The dialog closes when it is kept, and shows why when it isn't. */
  onSave: (chart: Chart, made: Made, asCode: boolean) => Promise<void>;
  onClose: () => void;
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** A chart over the document it goes in. */
export function ChartDialog({
  chart: first,
  tables = [],
  files = [],
  code = false,
  existing = false,
  editing,
  onSave,
  onClose,
}: ChartDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { now: chart, change, undo, redo, canUndo, canRedo } = useHistory(first);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [asCode, setAsCode] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
  }, []);

  useEffect(() => {
    if (!canUndo) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [canUndo]);

  const save = async () => {
    if (saving) return;
    const own = made(chart, chartWords());
    if (!own)
      return setProblem(t("There is no chart yet. Add a table with numbers first."));
    if (asCode && dotsIn(own.drawn) > MOST_DOTS)
      return setProblem(
        t("LaTeX is too slow for this many points. Add the chart as a picture."),
      );
    setSaving(true);
    setProblem(null);
    setLeaving(false);
    try {
      await onSave(chart, own, asCode);
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setSaving(false);
    }
  };
  const openFile = async (file: FileHere) => {
    setProblem(null);
    try {
      const read = await readFile(await file.read());
      if (read.is === "problem") return setProblem(read.text);
      const own = chartOf(read, chart);
      if (own) change({ ...own.chart, id: chart.id });
    } catch {
      setProblem(
        t("{name} can’t be opened. The file may be damaged or gone.", {
          name: file.name,
        }),
      );
    }
  };
  const cancel = () => {
    if (saving) return;
    if (canUndo) setLeaving(true);
    else onClose();
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(isMac() ? event.metaKey : event.ctrlKey) || event.altKey) return;
    // A cell that someone is typing in has a history of its own.
    if ((event.target as Element | null)?.closest?.(".cht-cell-input")) return;
    const key = event.key.toLowerCase();
    const act =
      key === "z"
        ? event.shiftKey
          ? redo
          : undo
        : key === "y" && !isMac()
          ? redo
          : key === "s"
            ? () => void save()
            : null;
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, []);

  return (
    <dialog
      ref={dialog}
      className="cht-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Closing a file picker without a file sends a cancel of its own through here.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        cancel();
      }}
      // Keys typed here are the dialog's, not the page's behind it.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header className="cht-dialog-bar">
        <h2 id={titleId}>{existing ? t("Edit chart") : t("Make a chart")}</h2>
        <span className="cht-dialog-note" role="status">
          {leaving
            ? t("Discard your changes?")
            : (problem ??
              (editing
                ? t(
                    "{name} is editing this chart too. The last one to save replaces the other’s changes.",
                    { name: editing },
                  )
                : asCode
                  ? t("As LaTeX code, the chart can’t be opened here again.")
                  : null))}
        </span>
        {leaving ? (
          <>
            <button
              type="button"
              className="cht-button"
              autoFocus
              onClick={() => setLeaving(false)}
            >
              {t("Keep editing")}
            </button>
            <button type="button" className="cht-button is-bad" onClick={onClose}>
              {t("Discard")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="cht-icon"
              title={t("Undo")}
              aria-label={t("Undo")}
              disabled={!canUndo}
              onClick={undo}
            >
              <Undo2 aria-hidden />
            </button>
            <button
              type="button"
              className="cht-icon"
              title={t("Redo")}
              aria-label={t("Redo")}
              disabled={!canRedo}
              onClick={redo}
            >
              <Redo2 aria-hidden />
            </button>
            {code && (
              <Pick
                hidden
                label={t("Add as")}
                entries={[
                  {
                    label: t("As a picture"),
                    checked: !asCode,
                    onSelect: () => setAsCode(false),
                  },
                  {
                    label: t("As LaTeX code"),
                    checked: asCode,
                    onSelect: () => setAsCode(true),
                  },
                ]}
              >
                {asCode ? t("As LaTeX code") : t("As a picture")}
              </Pick>
            )}
            <button type="button" className="cht-button" onClick={cancel}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              className="cht-button is-primary"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving ? t("Saving…") : existing ? t("Save chart") : t("Add chart")}
            </button>
          </>
        )}
      </header>
      <ChartView
        chart={chart}
        onChange={change}
        start={
          tables.length + files.length > 0 && (
            <TablesHere
              tables={tables}
              files={files}
              onFile={(file) => void openFile(file)}
              onPick={(table) => {
                const own = chartFrom(table, chart.name);
                if (own) change({ ...own, id: chart.id });
              }}
            />
          )
        }
      />
    </dialog>
  );
}

/** The tables of the document, to make a chart of. */
function TablesHere({
  tables,
  files,
  onPick,
  onFile,
}: {
  tables: TableHere[];
  files: FileHere[];
  onPick: (table: TableHere) => void;
  onFile: (file: FileHere) => void;
}) {
  return (
    <>
      <h3>{t("Or use a table that is here already")}</h3>
      <ul className="cht-tables">
        {tables.map((table, n) => {
          const [names = []] = table.rows;
          const rows = table.rows.length - (table.header ? 1 : 0);
          return (
            <li key={n}>
              <button type="button" onClick={() => onPick(table)}>
                <Table aria-hidden />
                <b>{table.name || names.filter(Boolean).join(", ")}</b>
                <small>{tn(rows, "{count} row", "{count} rows")}</small>
              </button>
            </li>
          );
        })}
        {files.map((file) => (
          <li key={file.name}>
            <button type="button" onClick={() => onFile(file)}>
              <FileSpreadsheet aria-hidden />
              <b>{file.name}</b>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
