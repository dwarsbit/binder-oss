import { isEmpty, type Drawing } from "@scholarkit/molecule";
import { t } from "@scholarkit/i18n";
import { Redo2, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { MoleculeView } from "./MoleculeView";
import { useHistory } from "./use-history";
import { Pick } from "./Pick";
import type { Lookup } from "./Search";

export interface MoleculeDialogProps {
  drawing: Drawing;
  lookup?: Lookup;
  /** Whether its style can be chosen: a question keeps only what is drawn. */
  look?: boolean;
  /** The drawing can go into the document as LaTeX code too. */
  code?: boolean;
  /** The drawing is in the document already, and this changes it. */
  existing?: boolean;
  /** Someone else who has the same drawing open: the last to save would win. */
  editing?: string | null;
  /** It is LaTeX code that isn't what Molecule writes for the drawing: changed by hand, say. */
  byHand?: boolean;
  /** Keeps the drawing. The dialog closes when it is kept, and shows why when it isn't. */
  onSave: (drawing: Drawing, asCode: boolean) => Promise<void>;
  onClose: () => void;
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** A drawing over the document it goes in. */
export function MoleculeDialog({
  drawing: first,
  lookup,
  look,
  code = false,
  existing = false,
  editing,
  byHand = false,
  onSave,
  onClose,
}: MoleculeDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { now: drawing, change, undo, redo, canUndo, canRedo } = useHistory(first);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [asCode, setAsCode] = useState(code);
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
    if (isEmpty(drawing))
      return setProblem(t("There is nothing here yet. Draw something first."));
    setSaving(true);
    setProblem(null);
    setLeaving(false);
    try {
      await onSave(drawing, asCode);
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setSaving(false);
    }
  };
  const cancel = () => {
    if (saving) return;
    if (canUndo) setLeaving(true);
    else onClose();
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(isMac() ? event.metaKey : event.ctrlKey) || event.altKey) return;
    // A field that someone is typing in has a history of its own.
    if ((event.target as Element | null)?.closest?.(".mol-type, .mol-search")) return;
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
      className="mol-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      // Keys typed here are the dialog's, not the page's behind it.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <header className="mol-dialog-bar">
        <h2 id={titleId}>{existing ? t("Edit molecule") : t("Draw a molecule")}</h2>
        <span className="mol-dialog-note" role="status">
          {leaving
            ? t("Discard your changes?")
            : (problem ??
              (editing
                ? t(
                    "{name} is editing this drawing too. The last one to save replaces the other’s changes.",
                    { name: editing },
                  )
                : byHand
                  ? t(
                      "The code in your paper differs from this drawing. Saving replaces it.",
                    )
                  : null))}
        </span>
        {leaving ? (
          <>
            <button
              type="button"
              className="mol-button"
              autoFocus
              onClick={() => setLeaving(false)}
            >
              {t("Keep editing")}
            </button>
            <button type="button" className="mol-button is-bad" onClick={onClose}>
              {t("Discard")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="mol-icon"
              title={t("Undo")}
              aria-label={t("Undo")}
              disabled={!canUndo}
              onClick={undo}
            >
              <Undo2 aria-hidden />
            </button>
            <button
              type="button"
              className="mol-icon"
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
                    label: t("As LaTeX code"),
                    checked: asCode,
                    onSelect: () => setAsCode(true),
                  },
                  {
                    label: t("As a picture"),
                    checked: !asCode,
                    onSelect: () => setAsCode(false),
                  },
                ]}
              >
                {asCode ? t("As LaTeX code") : t("As a picture")}
              </Pick>
            )}
            <button type="button" className="mol-button" onClick={cancel}>
              {t("Cancel")}
            </button>
            <button
              type="button"
              className="mol-button is-primary"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving
                ? t("Saving…")
                : existing
                  ? t("Save molecule")
                  : t("Add molecule")}
            </button>
          </>
        )}
      </header>
      <MoleculeView
        drawing={drawing}
        onChange={change}
        lookup={lookup}
        amounts={false}
        look={look}
        onProblem={setProblem}
      />
    </dialog>
  );
}
