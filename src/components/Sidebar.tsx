import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  BookCheck,
  CalendarRange,
  FolderOpen,
  Inbox,
  Layers,
  LayoutGrid,
  ListChecks,
  ListFilter,
  MonitorSmartphone,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Tag,
  TextSearch,
  UserPen,
} from "lucide-react";
import { useRef, useState } from "react";
import { DownloadApps } from "@scholarkit/account-menu";
import { HelpButton } from "@scholarkit/editor/components/HelpButton";
import { cn } from "@scholarkit/editor/lib/cn";
import { dragWindow, shortcut } from "@scholarkit/editor/lib/platform";
import { startPointerDrag } from "@scholarkit/editor/lib/pointer-drag";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { showMenu } from "@scholarkit/menu";
import { sortTags, type ResearchQuestion } from "@/lib/binder";
import { viewKey, type View } from "@/lib/items";
import {
  loadClosedGroups,
  loadTagSort,
  saveClosedGroups,
  saveTagSort,
  type SidebarGroupId,
} from "@/lib/prefs";
import { Mark } from "./Mark";
import { QuestionDialog } from "./QuestionDialog";
import { OrderedRows } from "./OrderedRows";
import { SidebarGroup } from "./SidebarGroup";
import { t } from "@scholarkit/i18n";

/** Opens the right-click menu of a sidebar row. */
export type ViewMenu = (event: React.MouseEvent, view: View) => void;

export interface SidebarProps {
  binderName: string;
  /** The research question and what goes with it. */
  about: ResearchQuestion;
  /** Writes down what changed of it; only where the binder can be changed. */
  onAbout?: (changed: Partial<ResearchQuestion>) => void;
  view: View;
  onView: (view: View) => void;
  /** The right-click menu of a saved list or a topic. */
  onViewMenu?: ViewMenu;
  counts: Record<"inbox" | "reading" | "notes", number>;
  /** How many concepts the binder follows. */
  concepts: number;
  /** How many people wrote its sources; absent where authors have no pages. */
  authors?: number;
  tags: Array<{ tag: string; count: number }>;
  /** The saved lists, with how many items each shows. */
  lists: Array<{ name: string; count: number }>;
  /** Starts a list, where the binder can be changed. */
  onNewList?: () => void;
  /** Puts the lists in this order, where the binder can be changed. */
  onOrderLists?: (names: string[]) => void;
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
  /**
   * The check of the binder's references, where there are works to check: how many of them
   * were retracted or have an expression of concern.
   */
  references?: { alerts: number };
  onSettings: () => void;
  /** Gives the binder another name, where the app can. Rejects with why not. */
  onRenameBinder?: (name: string) => Promise<void>;
  /** Opens another binder, where the app can. */
  onSwitchBinder?: () => void;
  /** What the assistant is doing, over the settings. */
  assistantStatus?: React.ReactNode;
  /** The app's icon with the list of Scholarkit's apps; the plain icon without it. */
  switcher?: React.ReactNode;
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

/** Under the binder's name: the research question on one line, or a way to add it. */
function QuestionLine({
  about,
  onOpen,
}: {
  about: ResearchQuestion;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      title={about.question || undefined}
      aria-label={
        about.question
          ? t("Research question: {question}", { question: about.question })
          : undefined
      }
      onClick={onOpen}
      className="block max-w-full truncate rounded-md px-1 text-left text-2xs leading-[18px] font-normal text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      {about.question || t("Add research question")}
    </button>
  );
}

function NavRow({
  icon,
  label,
  count,
  alert,
  hint,
  badge,
  active = false,
  onClick,
  onContextMenu,
}: {
  icon: React.ReactNode;
  label: string;
  count?: number;
  /** A number to look into, in red. */
  alert?: number;
  hint?: string;
  /** A plan the row comes with, such as Pro. */
  badge?: string;
  active?: boolean;
  onClick: () => void;
  onContextMenu?: (event: React.MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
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
      {alert !== undefined && alert > 0 && (
        <span className="rounded-full bg-destructive/10 px-1.5 text-2xs font-semibold text-destructive tabular-nums">
          {alert}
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

/** A button at the end of a group's name. */
function GroupButton({
  label,
  icon,
  active = false,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "grid size-6 flex-none place-items-center rounded-md hover:bg-accent hover:text-foreground",
        active && "bg-accent text-tint-foreground",
      )}
    >
      {icon}
    </button>
  );
}

/** Whether a group of the sidebar is open, and what opens and closes it. */
interface GroupState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

/** The topics in the sidebar, by group: a drag puts one elsewhere in its group's order. */
function Topics({
  topics,
  active,
  group,
  onView,
  onNewTopic,
  onOrderTopics,
  onMenu,
}: {
  topics: Array<{ name: string; count: number; group: string }>;
  active: string;
  group: GroupState;
  onView: (view: View) => void;
  onMenu?: ViewMenu;
  onNewTopic?: (name: string) => void;
  onOrderTopics?: (names: string[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  if (topics.length === 0 && !onNewTopic) return null;
  const grouped = topics.some((topic) => topic.group);
  return (
    <SidebarGroup
      title={t("Topics")}
      count={topics.length}
      open={group.open}
      onToggle={() => group.setOpen(!group.open)}
      buttons={
        <>
          {topics.length > 0 && (
            <GroupButton
              label={t("All topics side by side")}
              icon={<LayoutGrid className={ICON} aria-hidden />}
              active={active === "topics"}
              onClick={() => onView({ kind: "topics" })}
            />
          )}
          {onNewTopic && (
            <GroupButton
              label={t("New topic")}
              icon={<Plus className={ICON} aria-hidden />}
              onClick={() => {
                group.setOpen(true);
                setAdding(true);
              }}
            />
          )}
        </>
      }
    >
      <OrderedRows
        rows={topics}
        onOrder={onOrderTopics}
        caption={
          grouped
            ? (name) => (
                <p className="truncate px-2 pt-1.5 pb-0.5 text-2xs text-muted-foreground/80">
                  {name || t("Other")}
                </p>
              )
            : undefined
        }
      >
        {(topic) => (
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
          />
        )}
      </OrderedRows>
      {adding && onNewTopic && (
        <NewTopic
          onDone={(name) => {
            setAdding(false);
            if (name) onNewTopic(name);
          }}
        />
      )}
    </SidebarGroup>
  );
}

/** The tags in the sidebar, from A to Z or the most used first. */
function Tags({
  tags,
  active,
  group,
  onView,
}: {
  tags: Array<{ tag: string; count: number }>;
  active: string;
  group: GroupState;
  onView: (view: View) => void;
}) {
  const [sort, setSort] = useState(loadTagSort);
  if (tags.length === 0) return null;
  const choose = (wanted: typeof sort) => () => {
    setSort(wanted);
    saveTagSort(wanted);
  };
  const Icon = sort === "used" ? ArrowDownWideNarrow : ArrowDownAZ;
  return (
    <SidebarGroup
      title={t("Tags")}
      count={tags.length}
      open={group.open}
      onToggle={() => group.setOpen(!group.open)}
      buttons={
        group.open &&
        tags.length > 1 && (
          <GroupButton
            label={t("Sort tags")}
            icon={<Icon className={ICON} aria-hidden />}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              showMenu({
                x: box.left,
                y: box.bottom + 4,
                entries: [
                  {
                    label: t("A to Z"),
                    checked: sort === "name",
                    onSelect: choose("name"),
                  },
                  {
                    label: t("Most used"),
                    checked: sort === "used",
                    onSelect: choose("used"),
                  },
                ],
              });
            }}
          />
        )
      }
    >
      {sortTags(tags, sort).map(({ tag, count }) => (
        <NavRow
          key={tag}
          icon={<Tag className={ICON} aria-hidden />}
          label={tag}
          count={count}
          active={active === `tag:${tag}`}
          onClick={() => onView({ kind: "tag", tag })}
        />
      ))}
    </SidebarGroup>
  );
}

export const SIDEBAR_WIDTH = 248;
export const clampWidth = (width: number) =>
  Math.round(Math.min(420, Math.max(200, width)));

const ICON = "size-3.5";

/** The binder: its name and research question, the lists, the topics and the tags. */
export function Sidebar(props: SidebarProps) {
  const active = viewKey(props.view);
  const [asking, setAsking] = useState(false);
  const questionLine = Boolean(props.onAbout || props.about.question);
  const [closed, setClosed] = useState(loadClosedGroups);
  const group = (id: SidebarGroupId): GroupState => ({
    open: !closed.includes(id),
    setOpen: (open) => {
      const next = closed.filter((other) => other !== id);
      if (!open) next.push(id);
      setClosed(next);
      saveClosedGroups(next);
    },
  });
  const lists = group("lists");
  return (
    <aside className="sidebar" aria-label={t("Binder")}>
      <div
        className={cn(
          "sidebar-head flex h-11 flex-none items-center gap-1 px-2 text-sm font-semibold",
          questionLine && "mb-1.5",
        )}
        onPointerDown={dragWindow}
      >
        {props.switcher ?? (
          <span className="mr-1 flex-none">
            <Mark className="size-[22px]" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <BinderName name={props.binderName} onRename={props.onRenameBinder} />
          {questionLine && (
            <QuestionLine about={props.about} onOpen={() => setAsking(true)} />
          )}
        </div>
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
          {props.authors !== undefined && (
            <NavRow
              icon={<UserPen className={ICON} aria-hidden />}
              label={t("Authors")}
              count={props.authors || undefined}
              active={
                active === "authors" ||
                active === "debate" ||
                active.startsWith("author:")
              }
              onClick={() => props.onView({ kind: "authors" })}
            />
          )}
          {props.references && (
            <NavRow
              icon={<BookCheck className={ICON} aria-hidden />}
              label={t("Reference check")}
              alert={props.references.alerts}
              active={active === "references"}
              onClick={() => props.onView({ kind: "references" })}
            />
          )}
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

        <SidebarGroup
          title={t("Lists")}
          label={t("Saved lists")}
          count={props.lists.length}
          open={lists.open}
          onToggle={() => lists.setOpen(!lists.open)}
          buttons={
            props.onNewList && (
              <GroupButton
                label={t("New list")}
                icon={<Plus className={ICON} aria-hidden />}
                onClick={() => {
                  lists.setOpen(true);
                  props.onNewList?.();
                }}
              />
            )
          }
        >
          <OrderedRows rows={props.lists} onOrder={props.onOrderLists}>
            {(list) => (
              <NavRow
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
            )}
          </OrderedRows>
        </SidebarGroup>

        <Topics
          topics={props.topics}
          active={active}
          group={group("topics")}
          onView={props.onView}
          onMenu={props.onViewMenu}
          onNewTopic={props.onNewTopic}
          onOrderTopics={props.onOrderTopics}
        />

        <Tags
          tags={props.tags}
          active={active}
          group={group("tags")}
          onView={props.onView}
        />
      </div>

      <div className="flex-none border-t pt-1">
        {props.assistantStatus}
        <DownloadApps app="binder">
          {(open, label) => (
            <NavRow
              icon={<MonitorSmartphone className={ICON} aria-hidden />}
              label={label}
              onClick={open}
            />
          )}
        </DownloadApps>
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
      {asking && (
        <QuestionDialog
          about={props.about}
          onSave={props.onAbout}
          onClose={() => setAsking(false)}
        />
      )}
    </aside>
  );
}
