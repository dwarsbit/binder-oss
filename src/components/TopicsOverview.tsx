import { useState } from "react";
import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import { cn } from "@scholarkit/editor/lib/cn";
import { Layers, LayoutGrid, Plus, Upload } from "lucide-react";
import {
  columnLabel,
  hasAnything,
  overviewColumns,
  topicGroupName,
  topicGroups,
  type OverviewRow,
  type OverviewSources,
  type TopicSummary,
} from "@/lib/topics";
import { KindIcon } from "./KindIcon";
import { t, tn } from "@scholarkit/i18n";

const HEADER_BUTTON =
  "inline-flex h-7 flex-none items-center gap-1.5 rounded-md border bg-card px-2 text-xs font-medium shadow-[0_1px_2px_oklch(0_0_0/5%)] hover:bg-muted";

/** How dark a count is: from 1 for the fewest to 4 for the most on the page. */
const levelOf = (count: number, most: number) =>
  Math.max(1, Math.min(4, Math.ceil((count / Math.max(most, 1)) * 4)));

/** The field a new group's name is typed in, in place of the last heading. */
function NewGroup({ onDone }: { onDone: (name: string | null) => void }) {
  const [name, setName] = useState("");
  return (
    <input
      autoFocus
      className="h-6 w-56 rounded-[5px] border bg-card px-1.5 text-xs font-semibold outline-none focus:border-ring"
      aria-label={t("Group name")}
      placeholder={t("Group name")}
      value={name}
      maxLength={80}
      onChange={(event) => setName(event.target.value)}
      onBlur={() => onDone(topicGroupName(name) || null)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onDone(topicGroupName(name) || null);
        if (event.key === "Escape") onDone(null);
      }}
    />
  );
}

/**
 * All topics side by side: a row for each topic, by group, with what it
 * means, and a column for each interview or paper, with how many of its
 * passages are on the topic. Interviews shown alone get one column for
 * all papers together. This is the binder's codebook.
 */
export function TopicsOverview({
  topics,
  rows,
  readOnly,
  start,
  end,
  onOpenTopic,
  onOpenItem,
  onGroup,
  onExport,
}: {
  /** The topics, by group, in their order. */
  topics: TopicSummary[];
  /** Every interview and every other source on a topic, with what it has on each. */
  rows: OverviewRow[];
  readOnly: boolean;
  /** At the start of the header: the button that shows the sidebar. */
  start?: React.ReactNode;
  /** At the end of the header, such as Ask, Share and the account. */
  end?: React.ReactNode;
  /** Opens a topic's page; at a source's passages when one is given. */
  onOpenTopic: (topic: string, source?: string) => void;
  onOpenItem: (path: string) => void;
  /** Puts a topic in a group; "" takes it out of its group. */
  onGroup: (topic: string, group: string) => void;
  /** Saves the overview, as shown, as a Markdown table. */
  onExport: (shown: OverviewSources) => void;
}) {
  const interviews = rows.filter((row) => row.item.kind === "interview");
  const papers = rows.filter((row) => row.item.kind !== "interview");
  const [chosen, setChosen] = useState<OverviewSources | null>(null);
  const shown: OverviewSources =
    chosen ?? (interviews.length ? "interviews" : "papers");
  const [newGroups, setNewGroups] = useState<string[]>([]);
  const [addingGroup, setAddingGroup] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<string | null>(null);

  const columns = overviewColumns(rows, shown);
  const papersColumn = shown === "interviews" && papers.length > 0;
  const index = new Map(topics.map((topic, at) => [topic.name, at]));
  const paperSum = (at: number) =>
    papers.reduce((total, row) => total + row.cells[at].highlights, 0);
  const most = Math.max(
    1,
    ...columns.flatMap((row) => row.cells.map((cell) => cell.highlights)),
  );

  const grouped = topicGroups(topics);
  const groupNames = grouped.map((group) => group.name).filter(Boolean);
  const pending = newGroups.filter((name) => !groupNames.includes(name));
  const sections = [
    ...grouped.filter((group) => group.name),
    ...pending.map((name) => ({ name, topics: [] as TopicSummary[] })),
    ...grouped.filter((group) => !group.name),
  ];
  const withHeadings = sections.some((group) => group.name) || addingGroup;
  const canGroup = !readOnly && topics.length > 0;
  const width = 2 + columns.length + (papersColumn ? 1 : 0);
  const untouched = interviews.filter((row) => !hasAnything(row));

  const summary = [
    groupNames.length
      ? tn(
          groupNames.length,
          "{topics} in {count} group",
          "{topics} in {count} groups",
          {
            topics: tn(topics.length, "{count} topic", "{count} topics"),
          },
        )
      : tn(topics.length, "{count} topic", "{count} topics"),
    ...(interviews.length
      ? [tn(interviews.length, "{count} interview", "{count} interviews")]
      : []),
    ...(papers.length ? [tn(papers.length, "{count} paper", "{count} papers")] : []),
  ].join(" · ");

  const drop = (group: string) => {
    if (dragged) {
      const topic = topics.find((entry) => entry.name === dragged);
      if (topic && topic.group !== group) onGroup(dragged, group);
    }
    setDragged(null);
    setDropAt(null);
  };

  const heading = (name: string) => (
    <tr
      key={`group:${name}`}
      className={cn("overview-group", dropAt === name && dragged && "is-drop")}
      onDragOver={(event) => {
        if (!dragged) return;
        event.preventDefault();
        setDropAt(name);
      }}
      onDragLeave={() => setDropAt((at) => (at === name ? null : at))}
      onDrop={(event) => {
        event.preventDefault();
        drop(name);
      }}
    >
      <th colSpan={width} scope="colgroup">
        {name || t("Other")}
      </th>
    </tr>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {start}
        <LayoutGrid className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Topics")}</h1>
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {summary}
        </span>
        {canGroup && (
          <button
            type="button"
            className={HEADER_BUTTON}
            onClick={() => setAddingGroup(true)}
          >
            <Plus className="size-3.5" aria-hidden />
            {t("Group")}
          </button>
        )}
        {topics.length > 0 && (
          <button
            type="button"
            className={HEADER_BUTTON}
            onClick={() => onExport(shown)}
          >
            <Upload className="size-3.5" aria-hidden />
            {t("Export…")}
          </button>
        )}
        {end}
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {topics.length === 0 ? (
          <div className="flex h-full">
            <EmptyState icon={<Layers aria-hidden />} title={t("No topics yet")} />
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              {interviews.length > 0 && papers.length > 0 && (
                <div
                  role="radiogroup"
                  aria-label={t("Sources")}
                  className="inline-flex gap-0.5 rounded-[7px] bg-muted p-0.5"
                >
                  {(
                    [
                      ["interviews", t("Interviews")],
                      ["papers", t("Papers")],
                      ["both", t("Both")],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={shown === id}
                      onClick={() => setChosen(id)}
                      className={cn(
                        "inline-flex h-6 items-center rounded-[5px] px-2.5 text-xs font-medium",
                        shown === id
                          ? "bg-card text-foreground shadow-[0_1px_2px_oklch(0_0_0/8%),0_0_0_1px_var(--border)]"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {shown === "papers"
                  ? t(
                      "Highlights per topic in each source. Click a number to read them.",
                    )
                  : t(
                      "Passages per topic in each interview. Click a number to read them.",
                    )}
              </p>
            </div>
            <table className="topics-overview topic-matrix">
              <thead>
                <tr>
                  <th scope="col">{t("Topic")}</th>
                  <th scope="col">{t("What it means")}</th>
                  {columns.map(({ item }) => (
                    <th key={item.path} scope="col" className="matrix-count">
                      <button
                        type="button"
                        className="matrix-column"
                        title={item.title}
                        onClick={() => onOpenItem(item.path)}
                      >
                        {shown === "both" && (
                          <KindIcon
                            kind={item.kind}
                            className="size-3 flex-none text-muted-foreground"
                          />
                        )}
                        <span className="truncate">{columnLabel(item)}</span>
                      </button>
                    </th>
                  ))}
                  {papersColumn && (
                    <th scope="col" className="matrix-count">
                      {t("Papers")}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {sections.flatMap((group) => [
                  ...(withHeadings ? [heading(group.name)] : []),
                  ...(group.topics.length === 0
                    ? [
                        <tr key={`empty:${group.name}`} className="overview-hint">
                          <td colSpan={width}>{t("Drag a topic here.")}</td>
                        </tr>,
                      ]
                    : []),
                  ...group.topics.map((topic) => {
                    const at = index.get(topic.name) ?? 0;
                    const sum = paperSum(at);
                    return (
                      <tr
                        key={topic.name}
                        draggable={canGroup}
                        className={cn(dragged === topic.name && "opacity-50")}
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", topic.name);
                          setDragged(topic.name);
                        }}
                        onDragEnd={() => {
                          setDragged(null);
                          setDropAt(null);
                        }}
                      >
                        <td>
                          <button
                            type="button"
                            className="inline-flex max-w-full items-center gap-1.5 rounded-md px-1 text-left font-medium hover:bg-muted"
                            title={t("Open the topic")}
                            onClick={() => onOpenTopic(topic.name)}
                          >
                            <Layers
                              className="size-3.5 flex-none text-muted-foreground"
                              aria-hidden
                            />
                            <span className="truncate">{topic.name}</span>
                          </button>
                        </td>
                        <td className="matrix-about">{topic.about}</td>
                        {columns.map(({ item, cells }) => {
                          const cell = cells[at];
                          return (
                            <td key={item.path} className="matrix-count">
                              {cell.highlights > 0 ? (
                                <button
                                  type="button"
                                  className={cn(
                                    "matrix-cell",
                                    `level-${levelOf(cell.highlights, most)}`,
                                  )}
                                  title={tn(
                                    cell.highlights,
                                    "{count} passage in {source}",
                                    "{count} passages in {source}",
                                    { source: item.title },
                                  )}
                                  onClick={() => onOpenTopic(topic.name, item.path)}
                                >
                                  {cell.highlights}
                                </button>
                              ) : cell.onItem ? (
                                <button
                                  type="button"
                                  className="matrix-cell is-on"
                                  title={t("On topic")}
                                  aria-label={t("On topic")}
                                  onClick={() => onOpenTopic(topic.name, item.path)}
                                >
                                  ✓
                                </button>
                              ) : (
                                <span className="text-muted-foreground/50" aria-hidden>
                                  ·
                                </span>
                              )}
                            </td>
                          );
                        })}
                        {papersColumn && (
                          <td className="matrix-count">
                            {sum > 0 ? (
                              <button
                                type="button"
                                className="matrix-cell level-1"
                                title={tn(
                                  sum,
                                  "{count} highlight in papers",
                                  "{count} highlights in papers",
                                )}
                                onClick={() => onOpenTopic(topic.name)}
                              >
                                {sum}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/50" aria-hidden>
                                ·
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  }),
                ])}
                {addingGroup && (
                  <tr className="overview-group">
                    <th colSpan={width}>
                      <NewGroup
                        onDone={(name) => {
                          setAddingGroup(false);
                          if (name && !groupNames.includes(name))
                            setNewGroups((list) => [...list, name]);
                        }}
                      />
                    </th>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="mt-3 px-2 text-xs text-muted-foreground">
              {[
                canGroup && withHeadings
                  ? t("Drag a topic onto a group heading to move it.")
                  : t("Click a number to see those passages, or a topic to open it."),
                ...(shown !== "papers" && untouched.length
                  ? [
                      tn(
                        untouched.length,
                        "{names} has no topics yet.",
                        "{names} have no topics yet.",
                        {
                          names: untouched
                            .map((row) => columnLabel(row.item))
                            .join(", "),
                        },
                      ),
                    ]
                  : []),
              ].join(" ")}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
