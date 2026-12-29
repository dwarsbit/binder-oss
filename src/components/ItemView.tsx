import {
  Check,
  ArrowLeft,
  BookOpen,
  Globe,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileDown,
  FolderInput,
  FolderPlus,
  Library,
  Headphones,
  Network,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Face } from "@scholarkit/collab";
import { Editor } from "@scholarkit/editor/components/Editor";
import { Backlinks } from "@scholarkit/editor/components/PageLinks";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { citePassage } from "@scholarkit/passages";
import type { Backlink } from "@scholarkit/editor/lib/links";
import { baseName } from "@scholarkit/editor/lib/paths";
import {
  isOwnWriting,
  KINDS,
  kindLabel,
  STATUSES,
  type Item,
  type ItemChanges,
  type Kind,
  type Status,
} from "@/lib/binder";
import { ownPagesText, readOwnPages } from "@/lib/authors";
import { hasConceptAuthors } from "@/lib/concept-authors";
import { dateText, parseDate, readTypedDate } from "@/lib/dates";
import { languageOptions } from "@/lib/language-options";
import { isPaged } from "@/lib/text";
import { READING } from "@/lib/items";
import {
  exampleOf,
  numberingOf,
  numberingOptions,
  numbersFound,
  PAGES,
  printedScheme,
} from "@/lib/numbering";
import { knownWork } from "@scholarkit/passages/works";
import { LINK_BUTTON } from "./buttons";
import { FileCard } from "./FileCard";
import { KindIcon } from "./KindIcon";
import { StatusDot } from "./StatusDot";
import { TopicField } from "./TopicPicker";
import { isOpenRights, rightsOf, rightsText } from "@/lib/sources";
import { t, tn } from "@scholarkit/i18n";

/** A text property, changed when the field is left or Enter is pressed. */
function TextField({
  label,
  value,
  placeholder,
  onCommit,
  action,
  readOnly = false,
  fit = false,
}: {
  /** As wide as what is in it, with the action right after it. */
  fit?: boolean;
  label: string;
  value: string;
  placeholder?: string;
  onCommit: (value: string) => void;
  action?: React.ReactNode;
  readOnly?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  // A value changed elsewhere replaces the draft.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft.trim() !== value.trim()) onCommit(draft.trim());
  };
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <input
          className={cn("prop-input min-w-0", fit ? "prop-fit" : "flex-1")}
          aria-label={label}
          value={draft}
          readOnly={readOnly}
          placeholder={placeholder ?? t("Empty")}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={readOnly ? undefined : commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") {
              setDraft(value);
              requestAnimationFrame(() => (event.target as HTMLInputElement).blur());
            }
          }}
        />
        {action}
      </dd>
    </>
  );
}

const READ_BUTTON =
  "inline-flex h-6 flex-none items-center gap-1.5 rounded-[5px] border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85";

const RELATED_BUTTON =
  "inline-flex h-6 flex-none items-center gap-1.5 rounded-[5px] border bg-card px-2 text-xs font-medium text-foreground hover:bg-muted";

/** Tags as chips, with a field that adds one. */
function Tags({
  tags,
  path,
  onChange,
}: {
  tags: string[];
  /** The item's path, so the item's right-click menu can find its field. */
  path?: string;
  /** Absent where the binder can't be changed: the chips alone. */
  onChange?: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const tag = draft.trim().replace(/,+$/, "").trim();
    setDraft("");
    if (tag && !tags.includes(tag)) onChange?.([...tags, tag]);
  };
  if (!onChange) {
    return (
      <>
        <dt>{t("Tags")}</dt>
        <dd>
          {tags.map((tag) => (
            <span key={tag} className="chip">
              {tag}
            </span>
          ))}
        </dd>
      </>
    );
  }
  return (
    <>
      <dt>{t("Tags")}</dt>
      <dd>
        {tags.map((tag) => (
          <span key={tag} className="chip pr-0.5">
            {tag}
            <button
              type="button"
              aria-label={t("Remove the tag {tag}", { tag })}
              title={t("Remove tag")}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              className="grid size-4 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        <input
          className="prop-input w-28 flex-1"
          data-tag-input={path}
          aria-label={t("Add a tag")}
          value={draft}
          placeholder={tags.length ? t("Add tag") : t("Add a tag")}
          onChange={(event) => {
            const value = event.target.value;
            if (value.endsWith(",")) {
              setDraft(value);
              requestAnimationFrame(add);
            } else setDraft(value);
          }}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
            if (event.key === "Backspace" && draft === "" && tags.length) {
              onChange(tags.slice(0, -1));
            }
          }}
        />
      </dd>
    </>
  );
}

/** Which details a kind shows when they are empty; filled ones always show. */
const FIELDS: Record<Kind, Array<keyof typeof LABELS>> = {
  article: ["authors", "year", "publishedIn", "volume", "issue", "pages", "doi", "url"],
  book: ["authors", "translators", "year", "publisher", "isbn", "doi"],
  chapter: [
    "authors",
    "translators",
    "year",
    "publishedIn",
    "pages",
    "publisher",
    "doi",
  ],
  webpage: ["authors", "year", "publishedIn", "url"],
  lecture: ["authors", "year", "url"],
  slides: ["authors", "year", "url"],
  interview: ["recorded", "speakers"],
  note: [],
  thought: [],
  file: ["authors", "year", "url"],
};

/** The details a source shows even when they are empty. */
const ALWAYS: Array<keyof typeof LABELS> = ["authors", "year", "recorded", "speakers"];

const LABELS = {
  recorded: t("Recorded"),
  speakers: t("Speakers"),
  authors: t("Authors"),
  translators: t("Translated by"),
  year: t("Year"),
  publishedIn: t("Published in"),
  volume: t("Volume"),
  issue: t("Issue"),
  pages: t("Pages"),
  publisher: t("Publisher"),
  doi: "DOI",
  isbn: "ISBN",
  arxiv: "arXiv",
  pmid: "PubMed",
  url: t("Address"),
} as const;

const KEY_OF = {
  recorded: "recorded",
  speakers: "speakers",
  authors: "authors",
  translators: "translators",
  year: "year",
  publishedIn: "published-in",
  volume: "volume",
  issue: "issue",
  pages: "pages",
  publisher: "publisher",
  doi: "doi",
  isbn: "isbn",
  arxiv: "arxiv",
  pmid: "pmid",
  url: "url",
} as const;

const PLACEHOLDERS: Partial<Record<keyof typeof LABELS, string>> = {
  authors: t("Family, Given; Family, Given"),
  translators: t("Family, Given; Family, Given"),
  pages: "45-67",
  recorded: "2026-11-04",
  speakers: t("You, P03"),
};

/** The title: it wraps, and Enter goes on to the notes. */
function TitleField({
  value,
  fieldRef,
  onChange,
  onDone,
  onEnter,
  readOnly = false,
}: {
  value: string;
  readOnly?: boolean;
  fieldRef: React.RefObject<HTMLTextAreaElement | null>;
  onChange: (title: string) => void;
  onDone: () => void;
  onEnter: () => void;
}) {
  // Where the browser can't size a field to its text, it is sized here.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field || CSS.supports("field-sizing", "content")) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [value, fieldRef]);
  return (
    <textarea
      ref={fieldRef}
      rows={1}
      className="page-title"
      value={value}
      readOnly={readOnly}
      placeholder={t("Untitled")}
      aria-label={t("Title")}
      onChange={(event) => onChange(event.target.value.replace(/\r?\n/g, " "))}
      onBlur={onDone}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onEnter();
        }
      }}
    />
  );
}

/** Where an item goes from the inbox. */
function AcceptBar({
  item,
  onStatus,
}: {
  item: Item;
  onStatus: (status: Status | null) => void;
}) {
  return (
    <div className="accept-bar" role="group" aria-label={t("Move out of the inbox")}>
      <span className="mr-1 text-muted-foreground">
        {item.kind === "thought" ? t("In your inbox and in Notes.") : t("Move to:")}
      </span>
      {item.kind === "thought" ? (
        <button
          type="button"
          onClick={() => onStatus(null)}
          className="h-7 rounded-md border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85"
        >
          {t("Take out of inbox")}
        </button>
      ) : (
        READING.map((status, index) => (
          <button
            key={status}
            type="button"
            onClick={() => onStatus(status)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium",
              index === 0
                ? "border-primary-edge bg-primary-fill text-primary-foreground hover:bg-primary-fill/85"
                : "bg-background hover:bg-muted",
            )}
          >
            {index > 0 && <span className={cn("status-dot", `status-${status}`)} />}
            {STATUSES.find((entry) => entry.id === status)?.label}
          </button>
        ))
      )}
    </div>
  );
}

export interface ItemViewProps {
  item: Item;
  /** The title as its file has it: empty while it is being typed anew. */
  title: string;
  /** Counts the times the item was opened or changed elsewhere: a fresh editor each time. */
  opened: number;
  /** The language Binder reads in the item's text, as a code; empty when it can't tell. */
  textLanguage?: string;
  /** Where the item is in the list it was opened from. */
  position: { index: number; total: number } | null;
  onPrevious?: () => void;
  onNext?: () => void;
  /** Shown in a narrow window, where the list and the item take turns. */
  onBack: () => void;
  backLabel: string;
  /** The item takes the place of what it was opened from, in a wide window too. */
  alone?: boolean;
  onTitle: (title: string) => void;
  /** The title field was left: the item's file gets its name. */
  onTitleDone: () => void;
  onChange: (changes: ItemChanges) => void;
  onMarkdown: (markdown: string) => void;
  onOpenFile: (path: string) => void;
  /** How many highlights are in the item's file. */
  highlights: number;
  onOpenLink: (url: string) => void;
  /** Opens the item's file in the reader; absent when it can't be read there. */
  onRead?: () => void;
  /** Shows or hides related research for the item; absent when it has no ID to look up. */
  onRelated?: () => void;
  relatedOpen?: boolean;
  /** Keeps the text of the item's web page; absent where the app can't fetch it. */
  onKeep?: () => void;
  keeping?: boolean;
  /** Looks for a free PDF of the work by its DOI; absent where Binder can't. */
  onFindPdf?: () => void;
  findingPdf?: boolean;
  /** Gets the scan of a source from an open collection, for one without its file. */
  onFindScan?: () => void;
  gettingScan?: boolean;
  /** Why its scan didn't come, the last time you asked for it. */
  scanProblem?: string;
  /** Whether a free PDF was looked for and none was found. */
  noFreePdf?: boolean;
  /**
   * Picks a file on this computer to be the item's own: added, or in place
   * of the one it has. Absent where the item takes no file of its own.
   */
  onChooseFile?: () => void;
  /** Makes a file dropped on the item's details its own. Absent with `onChooseFile`. */
  onDropFile?: (file: File) => void;
  /** Gets the file of an item added from Zotero, from Zotero; absent for other items. */
  onFileFromZotero?: () => void;
  gettingFile?: boolean;
  /** Takes the item's file away; absent where it has none or can't change. */
  onRemoveFile?: () => void;
  /** Above the file: that the paper was retracted, say. */
  notice?: React.ReactNode;
  onDelete: () => void;
  /** Moves the item to another binder of the account; absent where the binder isn't in it. */
  onMove?: () => void;
  /** Uses the source in one more binder; absent where it can't, and for notes. */
  onAlsoUse?: () => void;
  /**
   * In the binder Rapport saves to, an interview's way on to the binder you work in: Move to the
   * binder you changed last (`latest`), or to another one.
   */
  moveBar?: { latest: string | null; onLatest: () => void; onOther: () => void };
  /** An interview's recording, next to it: Listen opens the transcript with the player. */
  onListen?: () => void;
  /** The address of the item's file, when it is a picture to show. */
  picture?: string | null;
  /** Opens the item's file in the small app it was made in, such as Automata. */
  onOpenWork?: () => void;
  /** Opens the interview in Rapport, where it was transcribed. */
  onEditInRapport?: () => void;
  /**
   * The binder was shared with you to read: the item shows as it is, with nothing to
   * change it with.
   */
  readOnly?: boolean;
  /** Who added the item, when it was someone else in a shared binder. */
  addedBy?: string;
  /** That person, when they are still in the binder: their face shows by the name. */
  addedByPerson?: { id: string; name: string; photo?: string | null };
  /** Every topic in the binder, for the item's own. */
  topics: string[];
  onOpenTopic: (topic: string) => void;
  /** Every person and place in the binder; absent until it has some, and the fields stay hidden. */
  people?: string[];
  places?: string[];
  onOpenName?: (kind: "person" | "place", name: string) => void;
  /** What the assistant wrote about the item, between its details and the notes. */
  assistant?: React.ReactNode;
  /** Your notes on it in your other binders, under the ones here. */
  otherNotes?: React.ReactNode;
  backlinks: Backlink[];
  focusRef: React.RefObject<(() => void) | null>;
  focusEndRef: React.RefObject<(() => void) | null>;
  titleRef: React.RefObject<HTMLTextAreaElement | null>;
}

/** An item: its details over the notes on it, in blocks. */
/**
 * The item's title and details, where a file dropped becomes the item's
 * own; the notes below keep their own drop, which puts a file in a note.
 */
function FileDrop({
  title,
  hasFile,
  onDrop,
  children,
}: {
  title: string;
  hasFile: boolean;
  /** Absent where the item takes no file: the details are only shown. */
  onDrop?: (file: File) => void;
  children: React.ReactNode;
}) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const hasFiles = (event: React.DragEvent) =>
    event.dataTransfer.types.includes("Files");
  if (!onDrop) return <>{children}</>;
  return (
    <div
      className="item-head"
      // The window's cover, for a new item, stays away while a file is over the details.
      onDragEnter={(event) => {
        if (!hasFiles(event)) return;
        event.stopPropagation();
        depth.current += 1;
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!hasFiles(event)) return;
        event.stopPropagation();
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        // Not the window's drop, which adds a new item.
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        depth.current = 0;
        setOver(false);
        const file = event.dataTransfer.files[0];
        if (!file) return;
        event.preventDefault();
        event.stopPropagation();
        onDrop(file);
      }}
    >
      {children}
      {over && (
        <div className="item-drop-cover" aria-hidden>
          <span>
            {hasFile
              ? t("Drop to replace the item's file")
              : t("Drop to make this the item's file")}
          </span>
          <span className="item-drop-title">{title}</span>
        </div>
      )}
    </div>
  );
}

export function ItemView({ focusRef, focusEndRef, titleRef, ...props }: ItemViewProps) {
  const { item } = props;
  const file = item.file;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [props.opened]);

  const isFilled = (field: keyof typeof LABELS) => {
    const value = item[field];
    return Array.isArray(value) ? value.length > 0 : value !== "";
  };
  const offered = (Object.keys(LABELS) as Array<keyof typeof LABELS>).filter(
    (field) =>
      ((field !== "translators" || hasConceptAuthors) && isFilled(field)) ||
      (!props.readOnly && FIELDS[item.kind].includes(field)),
  );
  // Empty details wait behind one row, apart from who wrote it and when.
  const [allDetails, setAllDetails] = useState(false);
  const folded = allDetails
    ? []
    : offered.filter((field) => !isFilled(field) && !ALWAYS.includes(field));
  const shown = offered.filter((field) => !folded.includes(field));
  const numbering = numberingOf(item);
  const statedRights = rightsOf(item.rights);
  /** Where a detail's Open button goes: the DOI, the arXiv or PubMed page, the address. */
  const linkOf = (field: keyof typeof LABELS): string => {
    switch (field) {
      case "doi":
        return item.doi
          ? `https://doi.org/${item.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}`
          : "";
      case "arxiv":
        return item.arxiv ? `https://arxiv.org/abs/${encodeURI(item.arxiv)}` : "";
      case "pmid":
        return /^\d+$/.test(item.pmid)
          ? `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/`
          : "";
      case "url":
        return /^https?:\/\//i.test(item.url) ? item.url : "";
      default:
        return "";
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 flex-none items-center gap-1.5 border-b px-3 text-xs text-muted-foreground">
        <button
          type="button"
          className={cn(
            "back-button size-6 flex-none items-center justify-center rounded-md hover:bg-muted hover:text-foreground",
            props.alone && "is-alone",
          )}
          aria-label={props.backLabel}
          title={props.backLabel}
          onClick={props.onBack}
        >
          <ArrowLeft className="size-3.5" aria-hidden />
        </button>
        <KindIcon kind={item.kind} className="size-3.5 flex-none" />
        <span className="font-medium text-foreground">{kindLabel(item.kind)}</span>
        {item.zotero && (
          <button
            type="button"
            className={LINK_BUTTON}
            onClick={() => props.onOpenLink(item.zotero)}
          >
            {t("Open in Zotero")}
          </button>
        )}
        <span className="flex-1" />
        {props.onRelated && (
          <button
            type="button"
            className={cn(
              RELATED_BUTTON,
              props.relatedOpen && "border-tint-edge bg-tint-soft text-tint-foreground",
            )}
            aria-pressed={Boolean(props.relatedOpen)}
            onClick={props.onRelated}
          >
            <Network className="size-3.5" aria-hidden />
            {t("Related")}
          </button>
        )}
        {props.onRead && (
          <button type="button" className={READ_BUTTON} onClick={props.onRead}>
            <BookOpen className="size-3.5" aria-hidden />
            {t("Read")}
          </button>
        )}
        {props.position && props.position.total > 1 && (
          <>
            <span className="tabular-nums">
              {t("{number} of {total}", {
                number: props.position.index + 1,
                total: props.position.total,
              })}
            </span>
            <button
              type="button"
              aria-label={t("Previous item")}
              title={t("Previous item")}
              disabled={!props.onPrevious}
              onClick={props.onPrevious}
              className="grid size-6 place-items-center rounded-md enabled:hover:bg-muted enabled:hover:text-foreground disabled:opacity-40"
            >
              <ChevronUp className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={t("Next item")}
              title={t("Next item")}
              disabled={!props.onNext}
              onClick={props.onNext}
              className="grid size-6 place-items-center rounded-md enabled:hover:bg-muted enabled:hover:text-foreground disabled:opacity-40"
            >
              <ChevronDown className="size-3.5" aria-hidden />
            </button>
          </>
        )}
        {props.onAlsoUse && (
          <button
            type="button"
            aria-label={t("Also use in another binder")}
            title={t("Also use in another binder")}
            onClick={props.onAlsoUse}
            className="grid size-6 place-items-center rounded-md hover:bg-muted hover:text-foreground"
          >
            <FolderPlus className="size-3.5" aria-hidden />
          </button>
        )}
        {props.onMove && (
          <button
            type="button"
            aria-label={t("Move to another binder")}
            title={t("Move to another binder")}
            onClick={props.onMove}
            className="grid size-6 place-items-center rounded-md hover:bg-muted hover:text-foreground"
          >
            <FolderInput className="size-3.5" aria-hidden />
          </button>
        )}
        {!props.readOnly && (
          <button
            type="button"
            aria-label={t("Delete item")}
            title={t("Delete item")}
            onClick={props.onDelete}
            className="grid size-6 place-items-center rounded-md hover:bg-muted hover:text-destructive"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        )}
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto" id="page-scroll">
        <article className="page" key={props.opened}>
          <FileDrop
            title={props.title}
            hasFile={Boolean(item.file)}
            onDrop={props.onDropFile}
          >
            <TitleField
              value={props.title}
              readOnly={props.readOnly}
              fieldRef={titleRef}
              onChange={props.onTitle}
              onDone={props.onTitleDone}
              onEnter={() => focusRef.current?.()}
            />
            {props.notice}
            {file && (
              <FileCard
                item={item}
                file={file}
                highlights={props.highlights}
                onOpen={() => props.onOpenFile(file)}
                onRead={props.onRead}
                picture={props.picture}
                onOpenWork={props.onOpenWork}
                onEditInRapport={props.onEditInRapport}
                onReplace={props.onChooseFile}
                onRemove={props.onRemoveFile}
              />
            )}
            <dl className="item-props">
              <dt>{t("Kind")}</dt>
              <dd>
                <Select
                  className="prop-input w-auto"
                  aria-label={t("Kind")}
                  disabled={props.readOnly}
                  value={item.kind}
                  options={KINDS.map((kind) => ({
                    value: kind.id,
                    label: kind.label,
                    icon: <KindIcon kind={kind.id} />,
                  }))}
                  onChange={(kind) => {
                    // A note has no status; a source taken for a note keeps none either.
                    const status = isOwnWriting(kind)
                      ? kind === "thought"
                        ? item.status
                        : null
                      : (item.status ?? "inbox");
                    props.onChange({ kind, status });
                  }}
                />
              </dd>
              {item.kind !== "note" && (
                <>
                  <dt>{t("Status")}</dt>
                  <dd className="flex-nowrap">
                    <Select
                      className="prop-input w-auto"
                      aria-label={t("Status")}
                      disabled={props.readOnly}
                      value={item.status ?? ""}
                      options={[
                        ...(item.kind === "thought"
                          ? [{ value: "", label: t("In notes"), icon: <StatusDot /> }]
                          : []),
                        ...STATUSES.map((status) => ({
                          value: status.id as string,
                          label: status.label,
                          icon: <StatusDot status={status.id} />,
                        })),
                      ]}
                      onChange={(status) => props.onChange({ status: status || null })}
                    />
                  </dd>
                </>
              )}
              {shown.map((field) => (
                <TextField
                  key={field}
                  label={LABELS[field]}
                  value={
                    field === "authors" || field === "translators"
                      ? item[field].join("; ")
                      : field === "speakers"
                        ? item.speakers.join(", ")
                        : item[field]
                  }
                  placeholder={PLACEHOLDERS[field]}
                  readOnly={props.readOnly}
                  onCommit={(value) =>
                    props.onChange({
                      [KEY_OF[field]]:
                        field === "authors" ||
                        field === "translators" ||
                        field === "speakers"
                          ? value
                              .split(field === "speakers" ? "," : ";")
                              .map((name) => name.trim())
                              .filter(Boolean)
                          : value,
                    })
                  }
                  action={
                    linkOf(field) ? (
                      <button
                        type="button"
                        className={LINK_BUTTON}
                        onClick={() => props.onOpenLink(linkOf(field))}
                      >
                        <ExternalLink className="size-3" aria-hidden />
                        {t("Open")}
                      </button>
                    ) : undefined
                  }
                />
              ))}
              {folded.length > 0 && (
                <>
                  <dt />
                  <dd>
                    <button
                      type="button"
                      className={cn(LINK_BUTTON, "-ml-1.5 text-muted-foreground")}
                      onClick={() => setAllDetails(true)}
                    >
                      <ChevronDown className="size-3" aria-hidden />
                      {tn(folded.length, "{count} more detail", "{count} more details")}
                    </button>
                  </dd>
                </>
              )}
              {!item.file &&
                (props.onChooseFile ||
                  props.onFindPdf ||
                  props.onFindScan ||
                  props.onKeep) && (
                  <>
                    <dt>{t("File")}</dt>
                    <dd>
                      {props.onChooseFile && (
                        <button
                          type="button"
                          className={LINK_BUTTON}
                          onClick={props.onChooseFile}
                        >
                          <Upload className="size-3" aria-hidden />
                          {t("Add a file…")}
                        </button>
                      )}
                      {props.onFileFromZotero && (
                        <button
                          type="button"
                          className={LINK_BUTTON}
                          disabled={props.gettingFile}
                          onClick={props.onFileFromZotero}
                        >
                          <Library className="size-3" aria-hidden />
                          {props.gettingFile
                            ? t("Getting the PDF from Zotero…")
                            : t("Get the PDF from Zotero")}
                        </button>
                      )}
                      {(props.onFindScan || props.gettingScan) && (
                        <button
                          type="button"
                          className={LINK_BUTTON}
                          disabled={props.gettingScan}
                          onClick={props.onFindScan}
                        >
                          <FileDown className="size-3" aria-hidden />
                          {props.gettingScan
                            ? t("Getting the scan…")
                            : t("Get the scan")}
                        </button>
                      )}
                      {props.onFindPdf &&
                        (props.noFreePdf && !props.findingPdf ? (
                          <span className="text-muted-foreground">
                            {t("No free PDF is known for this DOI.")}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className={LINK_BUTTON}
                            disabled={props.findingPdf}
                            onClick={props.onFindPdf}
                          >
                            <FileDown className="size-3" aria-hidden />
                            {props.findingPdf
                              ? t("Looking for a free PDF…")
                              : t("Find a free PDF")}
                          </button>
                        ))}
                      {props.onKeep && (
                        <button
                          type="button"
                          className={LINK_BUTTON}
                          disabled={props.keeping}
                          onClick={props.onKeep}
                        >
                          <Globe className="size-3" aria-hidden />
                          {props.keeping
                            ? t("Keeping the page…")
                            : t("Keep the page text")}
                        </button>
                      )}
                      {props.scanProblem && !props.gettingScan && (
                        <p role="alert" className="w-full py-1 text-destructive">
                          {props.scanProblem}
                        </p>
                      )}
                    </dd>
                  </>
                )}
              {hasConceptAuthors &&
                !isOwnWriting(item.kind) &&
                item.kind !== "interview" &&
                (item.language ||
                  item.authorPages ||
                  (!props.readOnly && folded.length === 0)) && (
                  <>
                    <dt>{t("Language")}</dt>
                    <dd>
                      <Select
                        className="prop-input w-auto"
                        aria-label={t("Language")}
                        disabled={props.readOnly}
                        value={item.language}
                        options={languageOptions(
                          item.language,
                          props.textLanguage ?? "",
                        )}
                        onChange={(language) =>
                          props.onChange({ language: language || null })
                        }
                      />
                    </dd>
                    {item.file && isPaged(item.file) && item.authors.length > 0 && (
                      <TextField
                        fit
                        label={t("Author's pages")}
                        value={item.authorPages}
                        placeholder={t("All, or as 7-244")}
                        readOnly={props.readOnly}
                        onCommit={(value) => {
                          const own = readOwnPages(value);
                          if (own || !value)
                            props.onChange({
                              "author-pages": own ? ownPagesText(own) : null,
                            });
                        }}
                      />
                    )}
                  </>
                )}
              {!isOwnWriting(item.kind) &&
                item.kind !== "interview" &&
                (numbering ||
                  item.numbering ||
                  (!props.readOnly && folded.length === 0)) && (
                  <>
                    <dt>{t("Numbering")}</dt>
                    <dd>
                      <Select
                        className="prop-input w-auto"
                        listClassName="numbering-list"
                        aria-label={t("Numbering")}
                        title={t(
                          "What passages in this work are cited by, whatever the edition",
                        )}
                        disabled={props.readOnly}
                        value={numbering?.scheme ?? PAGES}
                        options={numberingOptions()}
                        onChange={(value) => {
                          const known =
                            knownWork(item.authors, props.title)?.scheme ?? PAGES;
                          props.onChange({
                            numbering: value === known ? null : value,
                            // The numbers read were in the other numbering.
                            numbers: null,
                          });
                        }}
                      />
                    </dd>
                    {numbering && (
                      <TextField
                        fit
                        label={t("Cite as")}
                        value={numbering.cite}
                        placeholder={t("Its short title, such as Rep.")}
                        readOnly={props.readOnly}
                        onCommit={(value) => {
                          const known = numberingOf({ ...item, citeAs: "" })?.cite;
                          props.onChange({ "cite-as": value === known ? null : value });
                        }}
                        action={
                          numbering.cite && (
                            <span className="flex-none px-1 text-muted-foreground">
                              {citePassage(
                                {
                                  numbering: numbering.scheme,
                                  shorthand: numbering.cite,
                                },
                                exampleOf(numbering),
                              )?.short ?? ""}
                            </span>
                          )
                        }
                      />
                    )}
                    {item.file && printedScheme(item) && (
                      <>
                        <dt>{t("Numbers found")}</dt>
                        <dd>
                          {item.numbers.length > 0 ? (
                            <>
                              <span className="tabular-nums">{numbersFound(item)}</span>
                              <span className="inline-flex items-center gap-1 px-1 text-tint-foreground">
                                <Check className="size-3" aria-hidden />
                                {t("Checked")}
                              </span>
                            </>
                          ) : props.readOnly || !props.onRead ? (
                            <span className="text-muted-foreground">
                              {t("Not checked yet")}
                            </span>
                          ) : (
                            <button
                              type="button"
                              className={cn(LINK_BUTTON, "-ml-1.5")}
                              onClick={props.onRead}
                            >
                              {t("Read the source to find them")}
                            </button>
                          )}
                        </dd>
                      </>
                    )}
                  </>
                )}
              {item.recording && (
                <>
                  <dt>{t("Recording")}</dt>
                  <dd>
                    <span className="min-w-0 truncate" title={item.recording}>
                      {baseName(item.recording)}
                    </span>
                    {props.onListen && (
                      <button
                        type="button"
                        className={LINK_BUTTON}
                        onClick={props.onListen}
                      >
                        <Headphones className="size-3" aria-hidden />
                        {t("Listen")}
                      </button>
                    )}
                  </dd>
                </>
              )}
              {(!props.readOnly || item.topics.length > 0) && (
                <>
                  <dt>{t("Topics")}</dt>
                  <dd>
                    <TopicField
                      chosen={item.topics}
                      topics={props.topics}
                      onChange={
                        props.readOnly
                          ? undefined
                          : (topics) => props.onChange({ topics })
                      }
                      onOpen={props.onOpenTopic}
                    />
                  </dd>
                </>
              )}
              {(item.people.length > 0 || (!props.readOnly && props.people)) && (
                <>
                  <dt>{t("People")}</dt>
                  <dd>
                    <TopicField
                      kind="person"
                      chosen={item.people}
                      topics={props.people ?? []}
                      onChange={
                        props.readOnly
                          ? undefined
                          : (people) => props.onChange({ people })
                      }
                      onOpen={
                        props.onOpenName &&
                        ((name) => props.onOpenName!("person", name))
                      }
                    />
                  </dd>
                </>
              )}
              {(item.places.length > 0 || (!props.readOnly && props.places)) && (
                <>
                  <dt>{t("Places")}</dt>
                  <dd>
                    <TopicField
                      kind="place"
                      chosen={item.places}
                      topics={props.places ?? []}
                      onChange={
                        props.readOnly
                          ? undefined
                          : (places) => props.onChange({ places })
                      }
                      onOpen={
                        props.onOpenName && ((name) => props.onOpenName!("place", name))
                      }
                    />
                  </dd>
                </>
              )}
              {(item.dated || (!props.readOnly && (props.people || props.places))) && (
                <>
                  <dt>{t("Dated")}</dt>
                  <dd>
                    <DatedField
                      value={item.dated}
                      readOnly={Boolean(props.readOnly)}
                      onChange={(dated) => props.onChange({ dated })}
                    />
                  </dd>
                </>
              )}
              {item.heldBy && (
                <>
                  <dt>{t("Held by")}</dt>
                  <dd>
                    <span className="min-w-0 truncate" title={item.heldBy}>
                      {item.heldBy}
                    </span>
                  </dd>
                </>
              )}
              {item.collection && (
                <>
                  <dt>{t("Collection")}</dt>
                  <dd>{item.collection}</dd>
                </>
              )}
              {item.rights && (
                <>
                  <dt>{t("Rights")}</dt>
                  <dd>
                    <span
                      className={cn(
                        isOpenRights(statedRights) && "font-medium text-success",
                      )}
                    >
                      {statedRights ? rightsText(statedRights) : item.rights}
                    </span>
                  </dd>
                </>
              )}
              {props.readOnly ? (
                item.tags.length > 0 && <Tags tags={item.tags} />
              ) : (
                <Tags
                  tags={item.tags}
                  path={item.path}
                  onChange={(tags) => props.onChange({ tags })}
                />
              )}
              {item.added && (
                <>
                  <dt>{t("Added")}</dt>
                  <dd className="text-muted-foreground tabular-nums">{item.added}</dd>
                </>
              )}
              {props.addedBy && (
                <>
                  <dt>{t("Added by")}</dt>
                  <dd className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                    {props.addedByPerson && (
                      <Face person={props.addedByPerson} size={18} />
                    )}
                    <span className="truncate">{props.addedBy}</span>
                  </dd>
                </>
              )}
            </dl>
          </FileDrop>
          {props.assistant}
          <Editor
            markdown={item.markdown}
            readOnly={props.readOnly}
            onChange={(change) => props.onMarkdown(change.markdown)}
            focusRef={focusRef}
            focusEndRef={focusEndRef}
          />
          {props.otherNotes}
          <Backlinks links={props.backlinks} />
        </article>
      </div>
      {props.moveBar && !props.readOnly ? (
        <div
          className="accept-bar"
          role="group"
          aria-label={t("Move to another binder")}
        >
          <span className="mr-1 text-muted-foreground">
            {t("Work on it with your other sources:")}
          </span>
          {props.moveBar.latest && (
            <button
              type="button"
              onClick={props.moveBar.onLatest}
              className="h-7 max-w-56 truncate rounded-md border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85"
            >
              {t("Move to {binder}", { binder: props.moveBar.latest })}
            </button>
          )}
          <button
            type="button"
            onClick={props.moveBar.onOther}
            className="h-7 rounded-md border bg-background px-2.5 text-xs font-medium hover:bg-muted"
          >
            {t("Move to another binder…")}
          </button>
        </div>
      ) : (
        item.status === "inbox" &&
        !props.readOnly && (
          <AcceptBar item={item} onStatus={(status) => props.onChange({ status })} />
        )
      )}
    </div>
  );
}

/** When the item itself was written, such as a letter: typed as the source gives it, kept as EDTF. */
function DatedField({
  value,
  readOnly,
  onChange,
}: {
  value: string;
  readOnly: boolean;
  onChange: (dated: string) => void;
}) {
  const shown = () => {
    const date = parseDate(value);
    return date ? dateText(date) : value;
  };
  const [draft, setDraft] = useState(shown);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(shown());
  }
  if (readOnly) return <span className="tabular-nums">{shown()}</span>;
  const read = draft.trim() ? readTypedDate(draft) : "";
  return (
    <input
      className={cn(
        "h-6 min-w-0 flex-1 rounded-[5px] bg-transparent px-1 -mx-1 tabular-nums outline-none hover:bg-muted focus:bg-muted placeholder:text-muted-foreground",
        read === null && "text-destructive",
      )}
      aria-label={t("Dated")}
      title={t(
        "When the source itself was written, such as a letter: it puts it on the timeline.",
      )}
      placeholder={t("When it was written, if it matters")}
      value={draft}
      maxLength={80}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (read !== null && read !== value) onChange(read);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(shown());
      }}
    />
  );
}
