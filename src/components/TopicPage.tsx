import {
  ArrowUpRight,
  BookOpen,
  Layers,
  MoreHorizontal,
  TextQuote,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Editor as TiptapEditor } from "@tiptap/core";
import { ContextMenu, type MenuAt } from "@scholarkit/editor/components/ContextMenu";
import { Editor } from "@scholarkit/editor/components/Editor";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { authorsShort, kindLabel, type Item } from "@/lib/binder";
import {
  CATEGORIES,
  hasPlace,
  placeMark,
  unitOf,
  type Category,
  type Highlight,
} from "@/lib/highlights";
import type { TopicContents, TopicFile } from "@/lib/topics";
import { ListName } from "./FilterBar";
import { KindIcon } from "./KindIcon";
import { StatusDot } from "./StatusDot";
import { TopicField } from "./TopicPicker";
import { t, tn } from "@scholarkit/i18n";

const HEADER_BUTTON =
  "inline-flex h-7 flex-none items-center gap-1.5 rounded-md border bg-card px-2 text-xs font-medium shadow-[0_1px_2px_oklch(0_0_0/5%)] hover:bg-muted";

const LINK_BUTTON =
  "inline-flex h-6 flex-none items-center gap-1 rounded-[5px] px-1.5 text-xs font-medium text-tint-foreground hover:bg-tint-soft";

/** How the highlights on a topic page are grouped. */
type Grouping = "source" | "category";

/** The line under a source's title: its authors, year and kind. */
const metaOf = (item: Item) =>
  [authorsShort(item.authors), item.year, kindLabel(item.kind)]
    .filter(Boolean)
    .join(" · ");

/** The one line on what a topic covers, changed when the field is left. */
function About({
  value,
  readOnly,
  onChange,
}: {
  value: string;
  readOnly: boolean;
  onChange: (about: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  if (readOnly) {
    return value ? (
      <p className="mt-1 text-[13px] text-muted-foreground">{value}</p>
    ) : null;
  }
  return (
    <textarea
      rows={1}
      className="topic-about"
      aria-label={t("What the topic covers")}
      placeholder={t("What the topic covers, in one line")}
      value={draft}
      maxLength={300}
      onChange={(event) => setDraft(event.target.value.replace(/\r?\n/g, " "))}
      onBlur={() => {
        if (draft.trim() !== value.trim()) onChange(draft.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          setDraft(value);
          requestAnimationFrame(() => (event.target as HTMLTextAreaElement).blur());
        }
      }}
    />
  );
}

/** The group a topic is in, changed when the field is left; the groups there are offered. */
function GroupField({
  value,
  groups,
  readOnly,
  onChange,
}: {
  value: string;
  groups: string[];
  readOnly: boolean;
  onChange: (group: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  if (readOnly)
    return value ? (
      <p className="mt-1 text-xs text-muted-foreground">
        {t("Group")}: {value}
      </p>
    ) : null;
  return (
    <label className="topic-group">
      <span>{t("Group")}</span>
      <input
        list="topic-groups"
        value={draft}
        maxLength={80}
        placeholder={t("No group")}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft.trim() !== value) onChange(draft.trim());
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            setDraft(value);
            requestAnimationFrame(() => (event.target as HTMLInputElement).blur());
          }
        }}
      />
      <datalist id="topic-groups">
        {groups.map((group) => (
          <option key={group} value={group} />
        ))}
      </datalist>
    </label>
  );
}

/** A highlight on the topic page: into your notes, or back to its place in the source. */
function TopicCard({
  highlight,
  item,
  showSource,
  topics,
  readOnly,
  onAddToNotes,
  onOpen,
  onTopics,
  onOpenTopic,
}: {
  highlight: Highlight;
  item: Item;
  /** Grouped by category, a card names its source. */
  showSource: boolean;
  topics: string[];
  readOnly: boolean;
  onAddToNotes: () => void;
  onOpen: () => void;
  onTopics: (topics: string[]) => void;
  onOpenTopic: (topic: string) => void;
}) {
  const category = CATEGORIES.find((entry) => entry.id === highlight.category);
  return (
    <li className={cn("highlight-card !cursor-default", `card-${highlight.category}`)}>
      <div className="flex items-center gap-1 text-2xs text-muted-foreground">
        <span className={cn("category-dot ml-1", `dot-${highlight.category}`)} />
        <span className="px-1 font-medium text-foreground">{category?.label}</span>
        {hasPlace(highlight.page, unitOf(item.file)) && (
          <span className="tabular-nums">
            {placeMark(unitOf(item.file), highlight.page)}
          </span>
        )}
        {showSource && (
          <span className="min-w-0 truncate">
            ·{" "}
            {[authorsShort(item.authors) || item.title, item.year]
              .filter(Boolean)
              .join(" ")}
          </span>
        )}
        <span className="flex-1" />
        {!readOnly && (
          <button
            type="button"
            className="card-button"
            aria-label={t("Add to your notes on this topic")}
            title={t("Add to your notes on this topic")}
            onClick={onAddToNotes}
          >
            <TextQuote className="size-3.5" aria-hidden />
          </button>
        )}
        <button
          type="button"
          className="card-button"
          aria-label={t("Open in the source")}
          title={t("Open in the source")}
          onClick={onOpen}
        >
          <ArrowUpRight className="size-3.5" aria-hidden />
        </button>
      </div>
      <button type="button" className="highlight-text" onClick={onOpen}>
        {highlight.text}
      </button>
      <TopicField
        small
        className="pt-1 pl-4"
        chosen={highlight.topics ?? []}
        topics={topics}
        onChange={readOnly ? undefined : onTopics}
        onOpen={onOpenTopic}
      />
    </li>
  );
}

export interface TopicPageProps {
  name: string;
  /** The topic's file; null while nothing is written on the topic itself. */
  file: TopicFile | null;
  contents: TopicContents;
  /** Every topic in the binder. */
  topics: string[];
  readOnly: boolean;
  /** At the start of the header: the button that shows the sidebar. */
  start?: React.ReactNode;
  /** At the end of the header, such as Ask, Share and the account. */
  end?: React.ReactNode;
  onAbout: (about: string) => void;
  /** The groups of the binder's topics, offered in the topic's Group field. */
  groups: string[];
  /** Puts the topic in a group; "" takes it out of its group. */
  onGroup: (group: string) => void;
  onMarkdown: (markdown: string) => void;
  editorRef: React.RefObject<TiptapEditor | null>;
  /** A highlight as a quote with a link back, in the notes on the topic. */
  quoteOf: (item: Item, highlight: Highlight) => { html: string; text: string };
  onOpenItem: (path: string) => void;
  /** Opens a source in the reader; at a highlight when one is given. */
  onRead?: (item: Item, highlight?: Highlight) => void;
  /** Whether a source can be read in Binder: it has a PDF, an e-book or a kept page. */
  canRead: (item: Item) => boolean;
  onHighlightTopics: (item: Item, id: string, topics: string[]) => void;
  onOpenTopic: (topic: string) => void;
  onExport: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  /** Counts the times the topic was opened or changed elsewhere: a fresh editor each time. */
  opened: number;
  /** A source to scroll to when the page opens, by its path: the overview's count. */
  focus?: string | null;
  /** Follows a link to a place in a source, from the notes on the topic. */
  onClickCapture: (event: React.MouseEvent) => void;
}

/** A topic's page: your notes on it, what your sources say on it, and your notes and thoughts on it. Keyed by the topic's name. */
export function TopicPage(props: TopicPageProps) {
  const { contents, readOnly } = props;
  const [grouping, setGrouping] = useState<Grouping>("source");
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const page = useRef<HTMLElement>(null);
  const { focus } = props;
  useEffect(() => {
    if (!focus) return;
    const found = [...(page.current?.querySelectorAll("[data-source]") ?? [])].find(
      (element) => element.getAttribute("data-source") === focus,
    );
    found?.scrollIntoView({ block: "start" });
    found?.classList.add("topic-source-focus");
  }, [focus]);

  const sources = contents.sources.length;
  const summary = [
    tn(contents.highlights, "{count} highlight", "{count} highlights"),
    tn(sources, "{count} source", "{count} sources"),
    ...(contents.notes.length
      ? [tn(contents.notes.length, "{count} note", "{count} notes")]
      : []),
  ].join(" · ");

  const addToNotes = (item: Item, highlight: Highlight) => {
    const editor = props.editorRef.current;
    if (!editor) return;
    const end = editor.state.doc.content.size;
    editor
      .chain()
      .insertContentAt(
        editor.isEmpty ? { from: 0, to: end } : end,
        props.quoteOf(item, highlight).html,
      )
      .focus("end")
      .run();
  };

  const card = (item: Item, highlight: Highlight, showSource: boolean) => (
    <TopicCard
      key={`${item.path}:${highlight.id}`}
      highlight={highlight}
      item={item}
      showSource={showSource}
      topics={props.topics}
      readOnly={readOnly}
      onAddToNotes={() => addToNotes(item, highlight)}
      onOpen={() =>
        props.canRead(item) && props.onRead
          ? props.onRead(item, highlight)
          : props.onOpenItem(item.path)
      }
      onTopics={(topics) => props.onHighlightTopics(item, highlight.id, topics)}
      onOpenTopic={props.onOpenTopic}
    />
  );

  const byCategory = CATEGORIES.map((category) => ({
    category: category.id as Category,
    label: category.label,
    cards: contents.sources.flatMap(({ item, highlights }) =>
      highlights
        .filter((h) => h.category === category.id)
        .map((highlight) => ({ item, highlight })),
    ),
  })).filter((group) => group.cards.length > 0);
  const withoutHighlights = contents.sources.filter((s) => s.highlights.length === 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {props.start}
        <Layers className="size-4 flex-none text-tint-foreground" aria-hidden />
        {readOnly ? (
          <h1 className="truncate text-sm font-semibold">{props.name}</h1>
        ) : (
          <ListName
            name={props.name}
            renaming={renaming}
            onRenaming={setRenaming}
            onRename={props.onRename}
            renameLabel={t("Rename topic")}
            fieldLabel={t("Topic name")}
          />
        )}
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {summary}
        </span>
        <button type="button" className={HEADER_BUTTON} onClick={props.onExport}>
          <Upload className="size-3.5" aria-hidden />
          {t("Export…")}
        </button>
        {props.end}
        {!readOnly && (
          <button
            type="button"
            aria-label={t("Topic options")}
            title={t("Topic options")}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              setMenu({
                x: box.right - 168,
                y: box.bottom + 4,
                entries: [
                  { label: t("Rename…"), onSelect: () => setRenaming(true) },
                  "separator",
                  {
                    label: t("Delete topic…"),
                    onSelect: props.onDelete,
                    destructive: true,
                  },
                ],
              });
            }}
            className="grid size-7 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        )}
      </header>
      {menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}

      <div className="min-h-0 flex-1 overflow-y-auto" id="page-scroll">
        <article
          ref={page}
          className="page topic-page"
          key={`${props.name}:${props.opened}`}
        >
          <p className="text-2xs text-muted-foreground">{t("Topic")}</p>
          <h2 className="topic-title">{props.name}</h2>
          <About
            value={props.file?.about ?? ""}
            readOnly={readOnly}
            onChange={props.onAbout}
          />
          <GroupField
            value={props.file?.group ?? ""}
            groups={props.groups}
            readOnly={readOnly}
            onChange={props.onGroup}
          />

          <h3 className="topic-heading">{t("Your notes on this topic")}</h3>
          <div onClickCapture={props.onClickCapture}>
            <Editor
              markdown={props.file?.markdown ?? ""}
              readOnly={readOnly}
              editorRef={props.editorRef}
              onChange={(change) => props.onMarkdown(change.markdown)}
            />
          </div>

          <div className="topic-section">
            <h3 className="flex-1">{t("What your sources say")}</h3>
            {contents.highlights > 0 && (
              <Select
                className="topic-grouping"
                aria-label={t("Group the highlights")}
                value={grouping}
                options={[
                  { value: "source", label: t("By source") },
                  { value: "category", label: t("By category") },
                ]}
                onChange={(value) => setGrouping(value as Grouping)}
              />
            )}
          </div>
          {sources === 0 && (
            <p className="mt-3 text-[13px] leading-[1.5] text-muted-foreground">
              {readOnly
                ? t("Nothing is on this topic yet.")
                : t(
                    "Nothing is on this topic yet. In the reader, put a highlight on it with + Topic on its card. Put a whole source, note or thought on it in its Topics field.",
                  )}
            </p>
          )}
          {grouping === "source" ? (
            contents.sources.map(({ item, highlights }) => (
              <section key={item.path} className="mt-4" data-source={item.path}>
                <div className="flex items-center gap-2 text-[13px]">
                  <KindIcon
                    kind={item.kind}
                    className="size-3.5 flex-none text-muted-foreground"
                  />
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
                    onClick={() => props.onOpenItem(item.path)}
                  >
                    {item.title}
                  </button>
                  {item.status && <StatusDot status={item.status} />}
                </div>
                <div className="mb-1 pl-[22px] text-xs text-muted-foreground">
                  {metaOf(item)}
                </div>
                {highlights.length ? (
                  <ul className="flex flex-col gap-1 pl-[22px]">
                    {highlights.map((h) => card(item, h, false))}
                  </ul>
                ) : (
                  <WithoutHighlights
                    item={item}
                    canRead={props.canRead}
                    onRead={props.onRead}
                  />
                )}
              </section>
            ))
          ) : (
            <>
              {byCategory.map((group) => (
                <section key={group.category} className="mt-4">
                  <div className="mb-1 flex items-center gap-2 text-[13px] font-medium">
                    <span className={cn("category-dot", `dot-${group.category}`)} />
                    {group.label}
                  </div>
                  <ul className="flex flex-col gap-1 pl-[22px]">
                    {group.cards.map(({ item, highlight }) =>
                      card(item, highlight, true),
                    )}
                  </ul>
                </section>
              ))}
              {withoutHighlights.map(({ item }) => (
                <section key={item.path} className="mt-4" data-source={item.path}>
                  <div className="flex items-center gap-2 text-[13px]">
                    <KindIcon
                      kind={item.kind}
                      className="size-3.5 flex-none text-muted-foreground"
                    />
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
                      onClick={() => props.onOpenItem(item.path)}
                    >
                      {item.title}
                    </button>
                  </div>
                  <WithoutHighlights
                    item={item}
                    canRead={props.canRead}
                    onRead={props.onRead}
                  />
                </section>
              ))}
            </>
          )}

          {contents.notes.length > 0 && (
            <>
              <div className="topic-section">
                <h3>{t("Notes and thoughts")}</h3>
              </div>
              <ul className="mt-2 flex flex-col gap-px">
                {contents.notes.map((note) => (
                  <li key={note.path}>
                    <button
                      type="button"
                      className="row w-full gap-2 px-2 text-left"
                      onClick={() => props.onOpenItem(note.path)}
                    >
                      <KindIcon
                        kind={note.kind}
                        className="size-3.5 flex-none text-muted-foreground"
                      />
                      <span className="min-w-0 flex-1 truncate">{note.title}</span>
                      <span className="text-2xs text-muted-foreground">
                        {kindLabel(note.kind)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>
      </div>
    </div>
  );
}

/** A source on the topic as a whole, without highlights on it yet. */
function WithoutHighlights({
  item,
  canRead,
  onRead,
}: { item: Item } & Pick<TopicPageProps, "canRead" | "onRead">) {
  return (
    <p className="flex items-center gap-1 pl-[22px] text-xs text-muted-foreground">
      {t("On this topic, without highlights yet.")}
      {onRead && canRead(item) && (
        <button type="button" className={LINK_BUTTON} onClick={() => onRead(item)}>
          <BookOpen className="size-3" aria-hidden />
          {t("Read")}
        </button>
      )}
    </p>
  );
}
