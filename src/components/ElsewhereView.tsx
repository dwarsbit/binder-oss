import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  FileText,
  FolderClosed,
  Library,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReadSourceResponse } from "@scholarkit/contracts";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { baseName } from "@scholarkit/editor/lib/paths";
import { formatDate, formatList, t } from "@scholarkit/i18n";
import { readItem, statusLabel, type Item } from "@/lib/binder";
import type { Elsewhere } from "@/lib/elsewhere";
import {
  categoryLabel,
  readHighlights,
  unitOf,
  type Highlight,
} from "@/lib/highlights";
import { readPlace } from "@/lib/outside";
import { fullByline } from "@/lib/phone";
import { isReadable } from "@/lib/text";
import type { Checked } from "@/lib/use-outside";
import { isTranscriptPath } from "@/lib/transcript";
import { LINK_BUTTON } from "./buttons";
import { PlaceMark } from "./PlaceMark";
import { Reader } from "./Reader";

/** A source of another binder, as its files say. */
export interface OutsideSource {
  /** The item's path in the list. */
  path: string;
  binder: string;
  /** Its file, as a path in that binder. */
  file: string;
  held: ReadSourceResponse;
}

const NONE: never[] = [];

const highlightsIn = (held: ReadSourceResponse) =>
  readHighlights(held.highlights).highlights;

function HighlightLine({
  highlight,
  file,
}: {
  highlight: Highlight;
  file: string | null;
}) {
  return (
    <li
      className={cn(
        "highlight-card !cursor-default list-none",
        `card-${highlight.category}`,
      )}
    >
      <div className="flex items-center gap-1 text-2xs text-muted-foreground">
        <span className={cn("category-dot ml-1", `dot-${highlight.category}`)} />
        <span className="px-1 font-medium text-foreground">
          {categoryLabel(highlight.category)}
        </span>
        <PlaceMark highlight={highlight} unit={unitOf(file)} />
      </div>
      <div className="px-1 pt-0.5 pl-4 text-[13px] leading-[1.45]">
        {highlight.text}
      </div>
    </li>
  );
}

/**
 * A source that a list found in another binder or in Zotero, to look at and to add. It can be
 * read here; highlighting and notes come once it is in this binder.
 */
export function ElsewhereView({
  item,
  names,
  shared,
  elsewhere,
  adding,
  onAdd,
  onOpenHere,
  onRead,
  onOpenLink,
  onBack,
  backLabel,
  alone,
}: {
  item: Item;
  /** The binders it is in, the one it shows from first; "Zotero" for a work there. */
  names: string[];
  /** Whether that binder is someone else's: the highlights in it aren't all yours. */
  shared: boolean;
  elsewhere: Elsewhere;
  /** It is on its way to this binder. */
  adding: boolean;
  onAdd: () => void;
  /** Opens the source where it is in this binder; absent when it isn't. */
  onOpenHere?: () => void;
  onRead: (source: OutsideSource) => void;
  onOpenLink: (href: string) => void;
  onBack: () => void;
  backLabel: string;
  /** It takes the place of a chart, and always has its way back. */
  alone?: boolean;
}) {
  const [found, setFound] = useState<{ path: string; held: ReadSourceResponse } | null>(
    null,
  );
  const [problem, setProblem] = useState<{ path: string; text: string } | null>(null);
  const { path } = item;
  const place = useMemo(() => readPlace(path), [path]);
  const inBinder = place?.kind === "binder" ? place : null;
  useEffect(() => {
    if (!inBinder) return;
    let live = true;
    elsewhere.read(inBinder.id, inBinder.path).then(
      (held) => live && setFound({ path, held }),
      (error: unknown) => live && setProblem({ path, text: messageOf(error) }),
    );
    return () => {
      live = false;
    };
  }, [elsewhere, inBinder, path]);

  const [name] = names;
  const held = found?.path === path ? found.held : null;
  const highlights = held ? highlightsIn(held) : NONE;
  // The list knows the details that it filters by; the source's own file has the others.
  const byline = fullByline(
    held && inBinder ? readItem(inBinder.path, held.source) : item,
  );
  const file = item.file && baseName(item.file);
  const canRead =
    item.file &&
    (isTranscriptPath(item.file)
      ? held?.transcript !== undefined
      : held?.file && isReadable(item.file));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-9 pt-6 pb-8 max-sm:px-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <button
            type="button"
            className={cn(
              "back-button size-6 flex-none items-center justify-center rounded-md hover:bg-muted hover:text-foreground",
              alone && "is-alone",
            )}
            aria-label={backLabel}
            title={backLabel}
            onClick={onBack}
          >
            <ArrowLeft className="size-3.5" aria-hidden />
          </button>
          {inBinder ? (
            <FolderClosed className="size-3.5 flex-none" aria-hidden />
          ) : (
            <Library className="size-3.5 flex-none" aria-hidden />
          )}
          <span className="min-w-0 truncate">
            {t("From {places}", { places: formatList(names) })}
          </span>
          {item.status && (
            <>
              <span aria-hidden>·</span>
              <span className="flex-none">
                {t("Status there: {status}", { status: statusLabel(item.status) })}
              </span>
            </>
          )}
          <span className="flex-1" />
          <button
            type="button"
            className={LINK_BUTTON}
            onClick={() =>
              inBinder
                ? elsewhere.open(inBinder.id, inBinder.path)
                : onOpenLink(item.zotero)
            }
          >
            {t("Open in {app}", { app: inBinder ? name : "Zotero" })}
            <ArrowUpRight className="size-3" aria-hidden />
          </button>
        </div>
        <h2 className="mt-2 text-[24px] leading-tight font-bold tracking-tight text-balance">
          {item.title}
        </h2>
        {byline && <p className="mt-1.5 text-[13px] text-muted-foreground">{byline}</p>}
        {file && (
          <div className="mt-4 flex h-11 items-center gap-2.5 rounded-lg border px-3 text-[13px]">
            <FileText className="size-4 flex-none text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 truncate" title={file}>
              {file}
            </span>
            {canRead && inBinder && held && (
              <button
                type="button"
                className={LINK_BUTTON}
                onClick={() =>
                  onRead({ path, binder: inBinder.id, file: item.file!, held })
                }
              >
                <BookOpen className="size-3" aria-hidden />
                {t("Read")}
              </button>
            )}
          </div>
        )}
        {problem?.path === path && !held && (
          <p className="mt-4 text-xs text-muted-foreground" role="status">
            {t("The highlights and the file can't be read now. {problem}", {
              problem: problem.text,
            })}
          </p>
        )}
        {highlights.length > 0 && (
          <>
            <h3 className="mt-6 mb-1 text-xs font-semibold text-muted-foreground">
              {shared
                ? t("Highlights in {binder}", { binder: name })
                : t("Your highlights in {binder}", { binder: name })}
            </h3>
            <ul className="flex flex-col gap-1">
              {highlights.map((highlight) => (
                <HighlightLine
                  key={highlight.id}
                  highlight={highlight}
                  file={item.file}
                />
              ))}
            </ul>
          </>
        )}
        {item.tags.length > 0 && !inBinder && (
          <div className="mt-4 flex flex-wrap gap-1">
            {item.tags.map((tag) => (
              <span key={tag} className="chip">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="accept-bar">
        <span className="mr-1 min-w-0 flex-1 text-muted-foreground">
          {onOpenHere
            ? t(
                "This source is in this binder too, with a status and notes of its own.",
              )
            : inBinder
              ? t(
                  "This source is in {binder}. Add it here to highlight in it and to give it a status, notes and topics.",
                  { binder: name },
                )
              : t(
                  "This work is in Zotero. Add it here to read and highlight it, and to give it a status, notes and topics.",
                )}
        </span>
        <AddHere adding={adding} onAdd={onAdd} onOpenHere={onOpenHere} />
      </div>
    </div>
  );
}

const ADD_BUTTON =
  "inline-flex h-7 flex-none items-center gap-1 rounded-md border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85 disabled:opacity-50";

/** Adds a source from elsewhere to this binder, or opens the one that is here already. */
export function AddHere({
  adding,
  onAdd,
  onOpenHere,
}: {
  adding: boolean;
  onAdd: () => void;
  onOpenHere?: () => void;
}) {
  return (
    <button
      type="button"
      className={ADD_BUTTON}
      disabled={adding}
      onClick={onOpenHere ?? onAdd}
    >
      {onOpenHere ? (
        <>
          <Check className="size-3.5" aria-hidden />
          {t("Open it here")}
        </>
      ) : adding ? (
        t("Adding…")
      ) : (
        t("Add to binder")
      )}
    </button>
  );
}

/** A source of another binder in the reader: to read, with the highlights it has there. */
export function ElsewhereReader({
  source,
  title,
  name,
  elsewhere,
  actions,
  onBack,
}: {
  source: OutsideSource;
  title: string;
  name: string;
  elsewhere: Elsewhere;
  /** At the end of the bar: adding it. */
  actions?: React.ReactNode;
  onBack: () => void;
}) {
  const { binder, file, held } = source;
  const highlights = useMemo(() => highlightsIn(held), [held]);
  const readBytes = useCallback(
    async () =>
      held.transcript !== undefined && isTranscriptPath(file)
        ? (new TextEncoder().encode(held.transcript).buffer as ArrayBuffer)
        : held.file && elsewhere.bytes(binder, held.file.hash),
    [elsewhere, binder, file, held],
  );
  return (
    <Reader
      key={source.path}
      title={title}
      file={file}
      readBytes={readBytes}
      highlights={highlights}
      readOnly
      proposed={NONE}
      onKeepProposed={() => {}}
      onDismissProposed={() => {}}
      onAddHighlight={() => {}}
      onChangeHighlight={() => {}}
      onRemoveHighlight={() => {}}
      topics={NONE}
      quoteOf={(highlight) => ({ html: "", text: highlight.text })}
      onAddToNotes={() => {}}
      target={null}
      actions={actions}
      onBack={onBack}
      backLabel={t("Back to the item")}
      notes={
        <p className="p-4 text-xs leading-[1.5] text-muted-foreground">
          {t(
            "You're reading this in {binder}. Add it to this binder to highlight in it and take notes.",
            { binder: name },
          )}
        </p>
      }
    />
  );
}

/** Under a list that looks outside the binder: when its places were asked, or why not. */
export function CheckedLine({ checked }: { checked: Checked }) {
  // "Just now" becomes a time after a minute.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { asking, at, behind, missing, problem } = checked;
  const text = asking
    ? t("Checking your other sources…")
    : missing.length
      ? t("{places} can't be reached now, so what is there is missing here.", {
          places: formatList(missing),
        })
      : behind.length
        ? t("{places} can't be reached now. The list shows what was there before.", {
            places: formatList(behind),
          })
        : (problem ??
          (at === null ? "" : isRecent(at) ? t("Checked just now") : timeOf(at)));
  return (
    <span className="min-w-0 truncate" role="status" title={text}>
      {text}
    </span>
  );
}

const isRecent = (at: number) => Date.now() - at < 60_000;
const timeOf = (at: number) =>
  t("Checked at {time}", {
    time: formatDate(new Date(at), { hour: "numeric", minute: "2-digit" }),
  });
