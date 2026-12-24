import { useState } from "react";
import { Check, ChevronDown, Loader2, X } from "lucide-react";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { t } from "@scholarkit/i18n";
import { itemOfReference } from "@/lib/items";
import {
  kindOfFile,
  STATUSES,
  titleOfFile,
  type Kind,
  type Status,
} from "@/lib/binder";
import type { AddOptions, ToAdd } from "@/lib/phone-add";
import { listByline } from "@/lib/phone";
import { KindIcon } from "../KindIcon";
import { Mark } from "../Mark";

/** What another app shared with Binder: text or a link, or a PDF or EPUB. */
export type Shared = { kind: "text"; text: string } | { kind: "file"; file: File };

/** A binder it can be saved to. */
export interface SaveTarget {
  id: string;
  name: string;
}

/** What the sheet saves: what the text names, or the file. */
export type ToSave = ToAdd | { kind: "file"; file: File };

/**
 * Save to Binder (mock 4): what another app's Share button gave, looked up on our server with
 * its open-access PDF, saved to a binder with a status and a note. Nothing is looked up before
 * the person asks, with Look it up or Save: the address that opens this sheet can come from
 * anywhere, with any text.
 */
export function PhoneSave({
  shared,
  binders,
  binder,
  prepare,
  freePdf,
  onSave,
  onClose,
}: {
  shared: Shared;
  /** The binders this account can add to. */
  binders: SaveTarget[];
  /** The binder that is open: chosen first. */
  binder: string;
  /** What the shared text names, looked up. */
  prepare: (text: string) => Promise<ToAdd>;
  /** The first open-access PDF of a DOI that can be fetched. */
  freePdf: (doi: string) => Promise<string | null>;
  onSave: (
    binder: string,
    what: ToSave,
    options: AddOptions & { pdf?: string | null },
  ) => Promise<void>;
  onClose: () => void;
}) {
  const [what, setWhat] = useState<ToSave | null>(
    shared.kind === "file" ? { kind: "file", file: shared.file } : null,
  );
  const [problem, setProblem] = useState<string | null>(null);
  // Undefined while it is looked for; null when there is none.
  const [pdf, setPdf] = useState<string | null | undefined>(undefined);
  const [picked, setPicked] = useState(binder);
  // The open binder, or the first that can be changed when it can't be.
  const target = binders.some((entry) => entry.id === picked)
    ? picked
    : (binders[0]?.id ?? picked);
  const [status, setStatus] = useState<Status>("inbox");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [looking, setLooking] = useState(false);

  /** Looks up what the shared text names, and its open-access PDF. Null when that failed. */
  const lookUp = async (): Promise<ToSave | null> => {
    if (shared.kind !== "text") return what;
    setLooking(true);
    setProblem(null);
    try {
      const found = await prepare(shared.text);
      setWhat(found);
      if (found.kind === "work" && found.work.doi)
        void freePdf(found.work.doi).then(setPdf, () => setPdf(null));
      return found;
    } catch (error) {
      setProblem(messageOf(error));
      return null;
    } finally {
      setLooking(false);
    }
  };

  const save = async () => {
    if (saving || looking) return;
    setSaving(true);
    setProblem(null);
    // Not looked up yet: saving looks it up first.
    const found = what ?? (await lookUp());
    if (!found) return setSaving(false);
    try {
      await onSave(target, found, {
        status,
        note,
        ...(found.kind === "work" && pdf !== undefined && { pdf }),
      });
    } catch (error) {
      setProblem(messageOf(error));
      setSaving(false);
    }
  };

  return (
    <div className="phone-sheet-layer">
      <div className="phone-scrim" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="binder-save-title"
        className="phone-sheet"
      >
        <div className="phone-grab" aria-hidden />
        <div className="binder-phone-save-head">
          <Mark className="size-7" />
          <h2 id="binder-save-title">{t("Save to Binder")}</h2>
          <button
            type="button"
            className="binder-phone-save-close"
            aria-label={t("Close")}
            onClick={onClose}
          >
            <X aria-hidden />
          </button>
        </div>
        <div className="phone-sheet-body">
          <Preview
            what={what}
            pdf={pdf}
            text={shared.kind === "text" ? shared.text : null}
            looking={looking}
            failed={Boolean(problem) && !what}
            onLookUp={() => void lookUp()}
          />
          <ul className="phone-list binder-phone-add-list">
            <li>
              <label className="phone-row binder-phone-pick">
                <span className="flex-1">{t("Binder")}</span>
                <span className="binder-phone-pick-value">
                  {binders.find((entry) => entry.id === target)?.name}
                  <ChevronDown aria-hidden />
                </span>
                <select
                  value={target}
                  onChange={(event) => setPicked(event.target.value)}
                  aria-label={t("Binder")}
                >
                  {binders.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </label>
            </li>
            <li>
              <label className="phone-row binder-phone-pick">
                <span className="flex-1">{t("Status")}</span>
                <span className="binder-phone-pick-value">
                  {STATUSES.find((entry) => entry.id === status)?.label}
                  <ChevronDown aria-hidden />
                </span>
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value as Status)}
                  aria-label={t("Status")}
                >
                  {STATUSES.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </label>
            </li>
            <li>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                aria-label={t("Add a note")}
                placeholder={t("Add a note")}
                rows={2}
                className="binder-phone-save-note"
              />
            </li>
          </ul>
          {problem && (
            <p className="phone-problem mt-3" role="alert">
              {problem}
            </p>
          )}
          <button
            type="button"
            className="phone-button phone-primary mt-4"
            disabled={
              (!what && shared.kind !== "text") || saving || looking || !binders.length
            }
            onClick={() => void save()}
          >
            {saving ? t("Saving…") : t("Save")}
          </button>
          <p className="phone-fine text-center">
            {status === "inbox"
              ? t("It is in your Inbox on every device right away.")
              : t("It is in your binder on every device right away.")}
          </p>
        </div>
      </div>
    </div>
  );
}

/** What is saved, as it will show in the binder, and its open-access PDF. */
function Preview({
  what,
  pdf,
  text,
  looking,
  failed,
  onLookUp,
}: {
  what: ToSave | null;
  pdf: string | null | undefined;
  /** The shared text, while it isn't looked up. */
  text: string | null;
  looking: boolean;
  failed: boolean;
  onLookUp: () => void;
}) {
  let kind: Kind = "article";
  let title = "";
  let meta = "";
  if (what?.kind === "work") {
    const item = itemOfReference(what.work);
    kind = item.kind;
    title = item.title;
    meta = [
      listByline({
        authors: item.authors ?? [],
        year: item.year ?? "",
        publishedIn: item.publishedIn ?? "",
        kind: item.kind,
      }),
      item.doi && `DOI ${item.doi}`,
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (what?.kind === "link") {
    kind = "webpage";
    title = what.title;
    meta = what.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  } else if (what?.kind === "thought") {
    kind = "thought";
    title = what.text.trim().split(/\r?\n/)[0] ?? "";
    meta = t("A thought");
  } else if (what?.kind === "file") {
    kind = kindOfFile(what.file.name);
    title = titleOfFile(what.file.name) || what.file.name;
    meta = `${what.file.name} · ${sizeOf(what.file.size)}`;
  }
  return (
    <div className="phone-list binder-phone-save-preview">
      <div className="binder-phone-save-what">
        {what ? (
          <>
            <KindIcon kind={kind} className="binder-phone-save-kind" />
            <div className="min-w-0">
              <p className="binder-phone-item-title">{title}</p>
              {meta && <p className="binder-phone-item-meta">{meta}</p>}
            </div>
          </>
        ) : text && !looking ? (
          <>
            <KindIcon kind="webpage" className="binder-phone-save-kind" />
            <div className="min-w-0">
              <p className="binder-phone-item-title">{text.trim().split(/\r?\n/)[0]}</p>
              <p className="binder-phone-item-meta">
                {failed && `${t("This couldn't be looked up.")} `}
                <button type="button" className="phone-link" onClick={onLookUp}>
                  {failed ? t("Try again") : t("Look it up")}
                </button>
              </p>
            </div>
          </>
        ) : (
          <p className="binder-phone-item-meta">
            {failed ? t("This couldn't be looked up.") : t("Looking it up…")}
          </p>
        )}
      </div>
      {what?.kind === "work" && what.work.doi && (
        <p className="binder-phone-save-pdf">
          {pdf === undefined ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              {t("Looking for an open-access PDF…")}
            </>
          ) : pdf ? (
            <>
              <Check aria-hidden />
              {t("Open-access PDF found")}
            </>
          ) : (
            <span className="pl-9 text-muted-foreground">
              {t("No open-access PDF. You can add the PDF later.")}
            </span>
          )}
        </p>
      )}
    </div>
  );
}

/** A file's size, as people read it. */
function sizeOf(bytes: number): string {
  if (bytes < 1024 * 1024)
    return t("{n} KB", { n: Math.max(1, Math.round(bytes / 1024)) });
  return t("{n} MB", { n: (bytes / 1024 / 1024).toFixed(1) });
}
