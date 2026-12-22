import {
  CalendarRange,
  FolderOpen,
  Inbox,
  Layers,
  LayoutGrid,
  ListChecks,
  ListFilter,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Tag,
  TextSearch,
} from "lucide-react";
import { useRef, useState } from "react";
import { HelpButton } from "@scholarkit/editor/components/HelpButton";
import { cn } from "@scholarkit/editor/lib/cn";
import { dragWindow, shortcut } from "@scholarkit/editor/lib/platform";
import { startPointerDrag } from "@scholarkit/editor/lib/pointer-drag";
import { HomeMark } from "@scholarkit/editor/components/AppShell";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { viewKey, type View } from "@/lib/items";
import { Mark } from "./Mark";
import { t } from "@scholarkit/i18n";

/** Opens the right-click menu of a sidebar row. */
export type ViewMenu = (event: React.MouseEvent, view: View) => void;

export interface SidebarProps {
  binderName: string;
  question: string;
  /** Writes down the research question; only where the binder can be changed. */
  onQuestion?: (question: string) => void;
  view: View;
  onView: (view: View) => void;
  /** The right-click menu of a saved list or a topic. */
  onViewMenu?: ViewMenu;
  counts: Record<"inbox" | "reading" | "notes", number>;
  /** How many concepts the binder follows. */
  concepts: number;
  tags: Array<{ tag: string; count: number }>;
  /** The saved lists, with how many items each shows. */
  lists: Array<{ name: string; count: number }>;
  /** Starts a list, where the binder can be changed. */
  onNewList?: () => void;
  /** The topics, in their order, with how much is on each. */
  topics: Array<{ name: string; count: number; group: string }>;
  /** Makes a topic by this name, where the binder can be changed. */
  onNewTopic?: (name: string) => void;
  /** Puts the topics in this order, where the binder can be changed. */
  onOrderTopics?: (names: string[]) => void;
  /** Opens Add to binder, where the binder can be changed. */
  onAdd?: () => void;
  onSearch: () => void;
  /**
   * Suggestions for the whole binder, with a Scholarkit account: `pro` where the plan has them,
   * `locked` where it shows a Pro badge.
   */
  suggestions?: "pro" | "locked";
  onSettings: () => void;
  /** Gives the binder another name, where the app can. Rejects with why not. */
  onRenameBinder?: (name: string) => Promise<void>;
  /** Opens another binder, where the app can. */
  onSwitchBinder?: () => void;
  /** What the assistant is doing, over the settings. */
  assistantStatus?: React.ReactNode;
  /** Where the app's icon goes: the Scholarkit home in the browser. Without it the icon opens another binder. */
  homeHref?: string;
  width: number;
  onResize: (width: number) => void;
}

function BinderName({
  name,
  onRename,
}: {
  name: string;
  onRename?: (name: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);

  if (!onRename) return <span className="min-w-0 flex-1 truncate px-1">{name}</span>;
  // The name, and the field that renames it, take the room up to the buttons.

  const close = () => {
    setDraft(null);
    setProblem(null);
  };
  const commit = async () => {
    const wanted = draft?.trim();
    if (busy.current) return;
    if (!wanted || wanted === name) return close();
    busy.current = true;
    try {
      await onRename(wanted);
      close();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      busy.current = false;
    }
  };

  if (draft === null) {
    return (
      <span className="flex min-w-0 flex-1">
        <button
          type="button"
          title={t("Rename binder")}
          onClick={() => setDraft(name)}
          className="h-7 min-w-0 truncate rounded-md px-1 text-left hover:bg-accent"
        >
          {name}
        </button>
      </span>
    );
  }
  return (
    <span className="relative min-w-0 flex-1">
      <input
        autoFocus
        value={draft}
        aria-label={t("Binder name")}
        aria-invalid={problem !== null}
        maxLength={120}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setDraft(event.target.value);
          setProblem(null);
        }}
        // Leaving the field renames; with a problem on show, it gives up.
        onBlur={() => (problem ? close() : void commit())}
        onKeyDown={(event) => {
          if (event.key === "Enter") void commit();
          if (event.key === "Escape") close();
        }}
        className="h-7 w-full rounded-md border border-ring bg-background px-1 text-sm font-semibold outline-none"
      />
      {problem && (
        <span
          role="alert"
          className="popover absolute top-full left-0 z-20 mt-1 w-56 px-2 py-1.5 text-xs font-normal text-destructive"
        >
          {problem}
        </span>
      )}
    </span>
  );
}

/** The research question, written down in the sidebar where it stays in view. */
function Question({
  question,
  onChange,
}: {
  question: string;
  onChange?: (question: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    if (draft !== null && draft.trim() !== question.trim()) onChange?.(draft);
    setDraft(null);
  };
  if (draft !== null) {
    return (
      <div className="px-2 pt-0.5 pb-2.5">
        <label className="flex flex-col gap-1">
          <span className="text-2xs text-muted-foreground">
            {t("Research question")}
          </span>
          <textarea
            autoFocus
            rows={4}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={done}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                done();
              }
              if (event.key === "Escape") setDraft(null);
            }}
            placeholder={t("What do you want to find out?")}
            className="w-full resize-none rounded-md border border-ring bg-background px-1.5 py-1 text-xs leading-[1.45] outline-none"
          />
        </label>
      </div>
    );
  }
  return (
    <div className="px-1 pt-0.5 pb-2.5">
      <button
        type="button"
        disabled={!onChange}
        title={onChange ? t("Change the research question") : undefined}
        onClick={() => setDraft(question)}
        className="flex w-full flex-col gap-0.5 rounded-md px-1 py-1 text-left enabled:hover:bg-accent"
      >
        <span className="text-2xs text-muted-foreground">{t("Research question")}</span>
        {question ? (
          <span className="line-clamp-5 leading-[1.45] text-secondary-foreground">
            {question}
          </span>
        ) : (
          <span className="leading-[1.45] text-muted-foreground">
            {t("Add a question")}
          </span>
        )}
      </button>
    </div>
  );
}

function NavRow({
  icon,
  label,
  count,
  hint,
  badge,
  active = false,
  onClick,
  onPointerDown,
  onContextMenu,
}: {
  icon: React.ReactNode;
  label: string;
  count?: number;
  hint?: string;
  /** A plan the row comes with, such as Pro. */
  badge?: string;
  active?: boolean;
  onClick: () => void;
  onPointerDown?: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onContextMenu?: (event: React.MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      className={cn("row w-full gap-2 px-2 text-left", active && "row-active")}
    >
      <span className="flex-none text-muted-foreground [.row-active_&]:text-tint-foreground">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && count > 0 && (
        <span className="text-2xs font-normal text-muted-foreground tabular-nums">
          {count}
        </span>
      )}
      {hint && (
        <kbd className="font-sans text-2xs font-normal text-muted-foreground">
          {hint}
        </kbd>
      )}
      {badge && (
        <span className="rounded-full bg-tint-soft px-1.5 text-[10px] font-semibold text-tint-foreground">
          {badge}
        </span>
      )}
    </button>
  );
}

/** The sidebar's edge, which a drag makes wider or narrower. */
function Resizer({
  width,
  onResize,
}: {
  width: number;
  onResize: (width: number) => void;
}) {
  return (
    <div
      className="sidebar-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t("Sidebar width")}
      aria-valuenow={width}
      title={t("Drag to resize")}
      onDoubleClick={() => onResize(SIDEBAR_WIDTH)}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const start = event.clientX;
        startPointerDrag(event, {
          threshold: 0,
          cursor: "col-resize",
          onMove: (move) => onResize(clampWidth(width + move.clientX - start)),
          onDrop: () => {},
        });
      }}
    />
  );
}

/** The field a new topic's name is typed in, in place of the topics' + button. */
function NewTopic({ onDone }: { onDone: (name: string | null) => void }) {
  const [name, setName] = useState("");
  const done = useRef(false);
  const finish = (wanted: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(wanted?.trim() ? wanted.trim() : null);
  };
  return (
    <div className="flex h-7 items-center gap-2 px-2">
      <Layers className={cn(ICON, "flex-none text-muted-foreground")} aria-hidden />
      <input
        autoFocus
        value={name}
        aria-label={t("Topic name")}
        placeholder={t("Topic name")}
        maxLength={80}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => finish(name)}
        onKeyDown={(event) => {
          if (event.key === "Enter") finish(name);
          if (event.key === "Escape") finish(null);
        }}
        className="h-6 min-w-0 flex-1 rounded-md border border-ring bg-background px-1 text-sm outline-none"
      />
    </div>
  );
}

/** The topics in the sidebar, by group: a drag puts one elsewhere in its group's order. */
function Topics({
  topics,
  active,
  onView,
  onNewTopic,
  onOrderTopics,
  onMenu,
}: {
  topics: Array<{ name: string; count: number; group: string }>;
  active: string;
  onView: (view: View) => void;
  onMenu?: ViewMenu;
  onNewTopic?: (name: string) => void;
  onOrderTopics?: (names: string[]) => void;
}) {
  const grouped = topics.some((topic) => topic.group);
  /** The places a topic can be dragged to: among the topics of its own group. */
  const within = (index: number, to: number) => {
    const group = topics[index].group;
    const first = topics.findIndex((topic) => topic.group === group);
    let last = first;
    while (last + 1 < topics.length && topics[last + 1].group === group) last++;
    return Math.min(Math.max(to, first), last + 1);
  };
  const [adding, setAdding] = useState(false);
  const [dragged, setDragged] = useState<{ name: string; to: number } | null>(null);
  const rows = useRef<HTMLDivElement>(null);
  if (topics.length === 0 && !onNewTopic) return null;

  /** Where in the order the pointer is: before the row it is over, or after the last. */
  const placeAt = (y: number) => {
    const buttons = [...(rows.current?.querySelectorAll("button") ?? [])];
    const at = buttons.findIndex((button) => {
      const box = button.getBoundingClientRect();
      return y < box.top + box.height / 2;
    });
    return at < 0 ? buttons.length : at;
  };
  const names = topics.map((topic) => topic.name);
  return (
    <nav aria-label={t("Topics")} className="mt-3 flex flex-col gap-px">
      <h2 className="flex h-7 items-center pr-1 pl-2 text-2xs font-normal text-muted-foreground">
        <span className="flex-1">{t("Topics")}</span>
        {topics.length > 0 && (
          <button
            type="button"
            aria-label={t("All topics side by side")}
            title={t("All topics side by side")}
            aria-current={active === "topics" ? "page" : undefined}
            onClick={() => onView({ kind: "topics" })}
            className={cn(
              "grid size-6 place-items-center rounded-md hover:bg-accent hover:text-foreground",
              active === "topics" && "bg-accent text-tint-foreground",
            )}
          >
            <LayoutGrid className={ICON} aria-hidden />
          </button>
        )}
        {onNewTopic && (
          <button
            type="button"
            aria-label={t("New topic")}
            title={t("New topic")}
            onClick={() => setAdding(true)}
            className="grid size-6 place-items-center rounded-md hover:bg-accent hover:text-foreground"
          >
            <Plus className={ICON} aria-hidden />
          </button>
        )}
      </h2>
      <div ref={rows} className="relative flex flex-col gap-px">
        {topics.map((topic, index) => (
          <div key={topic.name} className="relative">
            {grouped && topic.group !== topics[index - 1]?.group && (
              <p className="truncate px-2 pt-1.5 pb-0.5 text-2xs text-muted-foreground/80">
                {topic.group || t("Other")}
              </p>
            )}
            {dragged && dragged.to === index && (
              <span className="absolute -top-px right-2 left-2 h-0.5 rounded-full bg-tint" />
            )}
            <NavRow
              icon={<Layers className={ICON} aria-hidden />}
              label={topic.name}
              count={topic.count}
              active={active === `topic:${topic.name}`}
              onClick={() => onView({ kind: "topic", name: topic.name })}
              onContextMenu={
                onMenu
                  ? (event) => onMenu(event, { kind: "topic", name: topic.name })
                  : undefined
              }
              onPointerDown={
                onOrderTopics && topics.length > 1
                  ? (event) => {
                      if (event.button !== 0) return;
                      startPointerDrag(event, {
                        onStart: (move) =>
                          setDragged({
                            name: topic.name,
                            to: within(index, placeAt(move.clientY)),
                          }),
                        onMove: (move) =>
                          setDragged({
                            name: topic.name,
                            to: within(index, placeAt(move.clientY)),
                          }),
                        onDrop: (drop) => {
                          const to = within(index, placeAt(drop.clientY));
                          const next = names.filter((name) => name !== topic.name);
                          next.splice(to > index ? to - 1 : to, 0, topic.name);
                          if (next.join("\n") !== names.join("\n")) onOrderTopics(next);
                        },
                        onEnd: () => setDragged(null),
                      });
                    }
                  : undefined
              }
            />
          </div>
        ))}
        {dragged && dragged.to === topics.length && (
          <span className="absolute right-2 -bottom-px left-2 h-0.5 rounded-full bg-tint" />
        )}
      </div>
      {adding && onNewTopic && (
        <NewTopic
          onDone={(name) => {
            setAdding(false);
            if (name) onNewTopic(name);
          }}
        />
      )}
    </nav>
  );
}

export const SIDEBAR_WIDTH = 248;
export const clampWidth = (width: number) =>
  Math.round(Math.min(420, Math.max(200, width)));

const ICON = "size-3.5";

/** The binder: its name and research question, the lists, the topics and the tags. */
export function Sidebar(props: SidebarProps) {
  const active = viewKey(props.view);
  return (
    <aside className="sidebar" aria-label={t("Binder")}>
      <div
        className="sidebar-head flex h-11 flex-none items-center gap-1 px-2 text-sm font-semibold"
        onPointerDown={dragWindow}
      >
        <HomeMark
          className="mark"
          href={props.homeHref}
          onClick={props.homeHref ? undefined : props.onSwitchBinder}
          label={props.homeHref ? t("Scholarkit home") : t("All binders")}
        >
          <Mark className="size-[22px]" />
        </HomeMark>
        <BinderName name={props.binderName} onRename={props.onRenameBinder} />
        {props.onSwitchBinder && (
          <button
            type="button"
            aria-label={t("All binders")}
            title={t("All binders")}
            onClick={props.onSwitchBinder}
            className="grid size-6 flex-none place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <FolderOpen className={ICON} aria-hidden />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        <Question question={props.question} onChange={props.onQuestion} />
        {props.onAdd && (
          <button
            type="button"
            onClick={props.onAdd}
            className="mx-1 mb-2 flex h-7 w-[calc(100%-8px)] items-center gap-2 rounded-md border bg-card px-2 font-medium shadow-[0_1px_2px_oklch(0_0_0/5%)] hover:bg-muted"
          >
            <Plus className={ICON} aria-hidden />
            <span className="flex-1 text-left">{t("Add to binder")}</span>
            <kbd className="font-sans text-2xs font-normal text-muted-foreground">
              {shortcut("Mod+N")}
            </kbd>
          </button>
        )}
        <nav aria-label={t("Lists")} className="flex flex-col gap-px">
          <NavRow
            icon={<Inbox className={ICON} aria-hidden />}
            label={t("Inbox")}
            count={props.counts.inbox}
            active={active === "inbox"}
            onClick={() => props.onView({ kind: "inbox" })}
          />
          <NavRow
            icon={<ListChecks className={ICON} aria-hidden />}
            label={t("Reading list")}
            count={props.counts.reading}
            active={active === "reading"}
            onClick={() => props.onView({ kind: "reading" })}
          />
          <NavRow
            icon={<NotebookPen className={ICON} aria-hidden />}
            label={t("Notes")}
            count={props.counts.notes}
            active={active === "notes"}
            onClick={() => props.onView({ kind: "notes" })}
          />
          <NavRow
            icon={<CalendarRange className={ICON} aria-hidden />}
            label={t("Timeline")}
            active={
              active === "timeline" ||
              active === "people" ||
              active === "places" ||
              active.startsWith("person:") ||
              active.startsWith("place:")
            }
            onClick={() => props.onView({ kind: "timeline" })}
          />
          <NavRow
            icon={<TextSearch className={ICON} aria-hidden />}
            label={t("Concepts")}
            count={props.concepts || undefined}
            active={active === "concepts" || active.startsWith("concept:")}
            onClick={() => props.onView({ kind: "concepts" })}
          />
          <NavRow
            icon={<Search className={ICON} aria-hidden />}
            label={t("Search")}
            hint={shortcut("Mod+K")}
            onClick={props.onSearch}
          />
          {props.suggestions && (
            <NavRow
              icon={<Sparkles className={ICON} aria-hidden />}
              label={t("Suggestions")}
              badge={props.suggestions === "locked" ? t("Pro") : undefined}
              active={active === "suggestions"}
              onClick={() => props.onView({ kind: "suggestions" })}
            />
          )}
        </nav>

        <nav aria-label={t("Saved lists")} className="mt-3 flex flex-col gap-px">
          <h2 className="flex h-7 items-center pr-1 pl-2 text-2xs font-normal text-muted-foreground">
            <span className="flex-1">{t("Lists")}</span>
            {props.onNewList && (
              <button
                type="button"
                aria-label={t("New list")}
                title={t("New list")}
                onClick={props.onNewList}
                className="grid size-6 place-items-center rounded-md hover:bg-accent hover:text-foreground"
              >
                <Plus className={ICON} aria-hidden />
              </button>
            )}
          </h2>
          {props.lists.map((list) => (
            <NavRow
              key={list.name}
              icon={<ListFilter className={ICON} aria-hidden />}
              label={list.name}
              count={list.count}
              active={active === `list:${list.name}`}
              onClick={() => props.onView({ kind: "list", name: list.name })}
              onContextMenu={
                props.onViewMenu
                  ? (event) =>
                      props.onViewMenu?.(event, { kind: "list", name: list.name })
                  : undefined
              }
            />
          ))}
        </nav>

        <Topics
          topics={props.topics}
          active={active}
          onView={props.onView}
          onMenu={props.onViewMenu}
          onNewTopic={props.onNewTopic}
          onOrderTopics={props.onOrderTopics}
        />

        {props.tags.length > 0 && (
          <nav aria-label={t("Tags")} className="mt-3 flex flex-col gap-px">
            <h2 className="flex h-7 items-center px-2 text-2xs font-normal text-muted-foreground">
              {t("Tags")}
            </h2>
            {props.tags.map(({ tag, count }) => (
              <NavRow
                key={tag}
                icon={<Tag className={ICON} aria-hidden />}
                label={tag}
                count={count}
                active={active === `tag:${tag}`}
                onClick={() => props.onView({ kind: "tag", tag })}
              />
            ))}
          </nav>
        )}
      </div>

      <div className="flex-none border-t pt-1">
        {props.assistantStatus}
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <NavRow
              icon={<Settings className={ICON} aria-hidden />}
              label={t("Settings")}
              onClick={props.onSettings}
            />
          </div>
          <HelpButton
            start="https://scholarkit.app/docs/binder/getting-started/"
            guide={{
              label: t("Binder documentation"),
              url: "https://scholarkit.app/docs/binder/",
            }}
            source="https://github.com/dwarsbit/binder-oss"
            shortcuts={[
              ["Mod+N", t("Add to binder")],
              ["Mod+K", t("Search")],
              ["Mod+F", t("Find in the open item")],
              ["Mod+J", t("Ask the assistant")],
            ]}
          />
        </div>
      </div>
      <Resizer width={props.width} onResize={props.onResize} />
    </aside>
  );
}
