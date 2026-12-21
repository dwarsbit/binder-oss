import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, ChevronLeft, Ellipsis, Quote } from "lucide-react";
import { CheckBox, Segmented, Sheet } from "@scholarkit/mobile";
import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import type { Project } from "@scholarkit/editor/lib/paths";
import { t } from "@scholarkit/i18n";
import {
  isOwnWriting,
  setProperties,
  statusLabel,
  type Item,
  type Status,
} from "@/lib/binder";
import { citationOf, copyCitation } from "@/lib/export";
import {
  categoryLabel,
  hasPlace,
  placeMark,
  unitOf,
  type Highlight,
} from "@/lib/highlights";
import { fullByline, highlightsOf } from "@/lib/phone";

/** The statuses the item page switches between; Set aside is in its menu. */
const SWITCH: Status[] = ["inbox", "to-read", "reading", "processed"];

/** How long after the last key the notes are written. */
const NOTES_DELAY = 600;

/**
 * An item on the phone (mock 3): its title and where it appeared, its status, Read and Cite,
 * its highlights, its notes and its topics.
 */
export function PhoneItem({
  project,
  item,
  readOnly,
  write,
  onBack,
  onRead,
  onRemoveHighlight,
  kept,
}: {
  project: Project;
  item: Item;
  readOnly?: boolean;
  write: (path: string, source: string) => void;
  onBack: () => void;
  onRemoveHighlight: (id: string) => void;
  /** Opens the file in the reader; absent without one. */
  onRead?: (at?: Highlight) => void;
  /** Whether the file is on this phone, and keeping it there for reading offline. */
  kept?: { on: boolean; kept: boolean; onKeep: (keep: boolean) => void };
}) {
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [chosen, setChosen] = useState<Highlight | null>(null);
  const highlights = highlightsOf(project, item);
  const unit = unitOf(item.file);
  const byline = fullByline(item);
  const own = isOwnWriting(item.kind);
  const citable = !own && citationOf(item) !== null;

  const change = (source: (current: string) => string) => {
    const current = project.pages[item.path];
    if (current !== undefined) write(item.path, source(current));
  };
  const setStatus = (status: Status) =>
    change((current) => setProperties(current, { status }));

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="phone-shell">
      <div className="phone-top">
        <header className="binder-phone-bar">
          <button
            type="button"
            className="phone-round"
            aria-label={t("Back")}
            onClick={onBack}
          >
            <ChevronLeft aria-hidden />
          </button>
          {!readOnly && !own && (
            <button
              type="button"
              className="phone-round"
              aria-label={t("More")}
              onClick={() => setMenu(true)}
            >
              <Ellipsis aria-hidden />
            </button>
          )}
        </header>
      </div>
      <div className="phone-scroll binder-phone-page">
        <h1 className="binder-phone-page-title">{item.title}</h1>
        {byline && <p className="binder-phone-page-byline">{byline}</p>}

        {!own && item.status && (
          <div className="mt-4">
            {readOnly || !SWITCH.includes(item.status) ? (
              <p className="binder-phone-page-byline">{statusLabel(item.status)}</p>
            ) : null}
            {!readOnly && (
              <Segmented
                options={SWITCH.map((id) => ({ id, label: statusLabel(id) }))}
                chosen={item.status}
                onChoose={setStatus}
                label={t("Status")}
              />
            )}
          </div>
        )}

        {(onRead || citable) && (
          <div className="binder-phone-actions">
            {onRead && (
              <button
                type="button"
                className="phone-button phone-primary"
                onClick={() => onRead()}
              >
                <BookOpen aria-hidden />
                {item.file?.toLowerCase().endsWith(".pdf") ? t("Read PDF") : t("Read")}
              </button>
            )}
            {citable && (
              <button
                type="button"
                className="phone-button"
                onClick={() =>
                  void copyCitation(item).then(
                    () => setCopied(true),
                    () => {},
                  )
                }
              >
                <Quote aria-hidden />
                {t("Cite")}
              </button>
            )}
          </div>
        )}
        {kept && (
          <label className="binder-phone-keep">
            <CheckBox
              checked={kept.kept}
              label={t("Keep on this phone")}
              onChange={() => kept.onKeep(!kept.kept)}
            />
            <span>
              {t("Keep on this phone")}
              <small>
                {kept.kept
                  ? t("Kept for reading offline.")
                  : kept.on
                    ? t(
                        "On this phone for now. Keep it so it stays when space runs low.",
                      )
                    : t("Read it once, or keep it, to read it offline.")}
              </small>
            </span>
          </label>
        )}
        {copied && (
          <p role="status" className="binder-phone-note">
            {t("Citation copied")}
          </p>
        )}

        {highlights.length > 0 && (
          <section aria-label={t("Highlights")}>
            <h2 className="binder-phone-head">
              {t("Highlights · {count}", { count: highlights.length })}
            </h2>
            <ul className="binder-phone-highlights">
              {highlights.map((highlight) => (
                <li key={highlight.id} data-category={highlight.category}>
                  <button
                    type="button"
                    disabled={readOnly && !onRead}
                    onClick={() => setChosen(highlight)}
                  >
                    <span>{highlight.text}</span>
                    {hasPlace(highlight.page, unit) && (
                      <small>{placeMark(unit, highlight.page)}</small>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label={t("Notes")}>
          <h2 className="binder-phone-head">{t("Notes")}</h2>
          <Notes
            key={item.path}
            markdown={item.markdown}
            readOnly={readOnly}
            onChange={(markdown) =>
              change((current) => writePage({ ...readPage(current), markdown }))
            }
          />
        </section>

        {item.topics.length > 0 && (
          <section aria-label={t("Topics")}>
            <h2 className="binder-phone-head">{t("Topics")}</h2>
            <ul className="binder-phone-topics">
              {item.topics.map((topic) => (
                <li key={topic}>{topic}</li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {chosen && (
        <Sheet title={categoryLabel(chosen.category)} onClose={() => setChosen(null)}>
          <p className="binder-phone-quote">“{chosen.text}”</p>
          <ul className="phone-list">
            {onRead && (
              <li>
                <button
                  type="button"
                  className="phone-row"
                  onClick={() => {
                    setChosen(null);
                    onRead(chosen);
                  }}
                >
                  {t("Read it in the source")}
                </button>
              </li>
            )}
            {!readOnly && (
              <li>
                <button
                  type="button"
                  className="phone-row text-destructive"
                  onClick={() => {
                    onRemoveHighlight(chosen.id);
                    setChosen(null);
                  }}
                >
                  {t("Remove highlight")}
                </button>
              </li>
            )}
          </ul>
        </Sheet>
      )}
      {menu && (
        <Sheet title={item.title} onClose={() => setMenu(false)}>
          <ul className="phone-list">
            <li>
              <button
                type="button"
                className="phone-row"
                onClick={() => {
                  setStatus(item.status === "set-aside" ? "to-read" : "set-aside");
                  setMenu(false);
                }}
              >
                {item.status === "set-aside" ? t("Back to To read") : t("Set aside")}
              </button>
            </li>
          </ul>
        </Sheet>
      )}
    </div>
  );
}

/**
 * The item's notes as text, written a moment after typing stops and when the page closes. What
 * arrives from elsewhere shows while nothing is being typed.
 */
function Notes({
  markdown,
  readOnly,
  onChange,
}: {
  markdown: string;
  readOnly?: boolean;
  onChange: (markdown: string) => void;
}) {
  const [draft, setDraft] = useState(markdown);
  const [typed, setTyped] = useState(false);
  // What arrives from elsewhere shows while nothing waits to be written.
  const [seen, setSeen] = useState(markdown);
  if (markdown !== seen) {
    setSeen(markdown);
    // Our own notes coming back, with their closing newline, leave the text and cursor as they are.
    if (!typed && markdown.trimEnd() !== draft.trimEnd()) setDraft(markdown);
  }
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<string | null>(null);
  const save = useRef(onChange);
  useEffect(() => {
    save.current = onChange;
  });

  const flush = useCallback(() => {
    clearTimeout(typing.current);
    setTyped(false);
    if (pending.current === null) return;
    const text = pending.current;
    pending.current = null;
    save.current(text.endsWith("\n") || text === "" ? text : `${text}\n`);
  }, []);
  // Written when the page closes, too.
  useEffect(() => flush, [flush]);

  if (readOnly)
    return markdown.trim() ? (
      <p className="binder-phone-notes whitespace-pre-wrap">{markdown.trim()}</p>
    ) : (
      <p className="binder-phone-note">{t("No notes.")}</p>
    );

  return (
    <textarea
      className="binder-phone-notes"
      value={draft}
      rows={4}
      placeholder={t("Your notes on this item")}
      aria-label={t("Notes")}
      onChange={(event) => {
        setDraft(event.target.value);
        setTyped(true);
        pending.current = event.target.value;
        clearTimeout(typing.current);
        typing.current = setTimeout(flush, NOTES_DELAY);
      }}
      onBlur={flush}
    />
  );
}
