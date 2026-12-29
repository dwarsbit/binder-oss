import { HEADER_BUTTON } from "@scholarkit/editor/components/Dialog";
import { ContextMenu, type MenuAt } from "@scholarkit/editor/components/ContextMenu";
import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarRange,
  Layers,
  List,
  ListTree,
  Loader2,
  MessagesSquare,
  Network,
  Sparkles,
  Upload,
  User,
  UserPen,
  Waypoints,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  authorsIn,
  exchangeOf,
  filterDebate,
  periodsOf,
  spanText,
  worksIn,
  yearsOf,
  type Debate,
  type DebateLink,
  type Exchange,
  type Work,
} from "@/lib/debate";
import { doesLabel, type Does, type Highlight } from "@/lib/highlights";
import { DebateAnswers } from "./DebateAnswers";
import { DebateExchange } from "./DebateExchange";
import { DebateLanes, type DebatePick } from "./DebateLanes";
import {
  AnswerCard,
  DoesMark,
  NamedList,
  namedTimes,
  workLabel,
  type DebateActions,
} from "./DebateParts";

/** What the Debate tab shows, kept while you read a source and come back. */
export interface DebateShown {
  as: "lanes" | "answers";
  author: string;
  /** The second author: with both, only what they say to each other shows. */
  other: string;
  topic: string;
  /** “1900-1909”, or empty. */
  period: string;
  picked: DebatePick;
}

export const FIRST_SHOWN: DebateShown = {
  as: "lanes",
  author: "",
  other: "",
  topic: "",
  period: "",
  picked: null,
};

/** The assistant looking for responses in the sources already in the binder. */
export interface ResponseFinder {
  /** Sources that name another author, which it hasn't read for this yet. */
  pending: number;
  running: { done: number; total: number } | null;
  /** Where the text goes, for the button's title. */
  receiver: string | null;
  onFind: () => void;
  onStop: () => void;
}

export function AuthorTabs({
  tab,
  onTab,
}: {
  tab: "list" | "debate";
  onTab: (tab: "list" | "debate") => void;
}) {
  return (
    <div className="tl-tabs" role="tablist" aria-label={t("Show authors as")}>
      <button
        type="button"
        role="tab"
        aria-selected={tab === "list"}
        onClick={() => onTab("list")}
      >
        <List className="size-3" aria-hidden />
        {t("List")}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={tab === "debate"}
        onClick={() => onTab("debate")}
      >
        <MessagesSquare className="size-3" aria-hidden />
        {t("Debate")}
      </button>
    </div>
  );
}

function FindResponses({ finder }: { finder: ResponseFinder }) {
  if (finder.running)
    return (
      <span
        className="inline-flex flex-none items-center gap-1.5 text-xs text-muted-foreground"
        role="status"
      >
        <Loader2 className="size-3.5 animate-spin text-tint" aria-hidden />
        {t("Looking for responses: {done} of {total} sources", {
          done: finder.running.done,
          total: finder.running.total,
        })}
        <button
          type="button"
          className="inline-flex h-7 items-center rounded-md px-2 text-xs hover:bg-muted hover:text-foreground"
          onClick={finder.onStop}
        >
          {t("Stop")}
        </button>
      </span>
    );
  if (!finder.pending) return null;
  return (
    <button
      type="button"
      className={cn(HEADER_BUTTON, "flex-none")}
      title={
        finder.receiver
          ? t(
              "The assistant reads the passages that name another author. Their text goes to {receiver}.",
              { receiver: finder.receiver },
            )
          : t(
              "The assistant reads the passages that name another author, on this computer.",
            )
      }
      onClick={finder.onFind}
    >
      <Sparkles className="size-3.5 text-tint" aria-hidden />
      {tn(
        finder.pending,
        "Find responses in {count} source",
        "Find responses in {count} sources",
      )}
    </button>
  );
}

const DOES: Does[] = ["objects", "agrees", "builds", "discusses"];

function Legend({ links }: { links: DebateLink[] }) {
  const used = DOES.filter((does) =>
    links.some((link) => link.answers.some((answer) => answer.does === does)),
  );
  const proposed = links.some((link) => link.answers.some((a) => a.proposed));
  const named = links.some((link) => !link.answers.length);
  return (
    <div className="dv-legend">
      {used.map((does) => (
        <span key={does}>
          <DoesMark does={does} />
          {doesLabel(does)}
        </span>
      ))}
      {named && (
        <span className="text-muted-foreground">
          <i className="dv-n">
            {links.find((link) => !link.answers.length)!.named.length}
          </i>
          {t("Times named, not marked yet")}
        </span>
      )}
      {proposed && (
        <span className="text-muted-foreground">
          <i className="dv-dash" />
          {t("Dashed until you keep it")}
        </span>
      )}
    </div>
  );
}

/** One work beside the lanes: who answers it, and whom it answers. */
function WorkPanel({
  work,
  links,
  actions,
  onPick,
}: {
  work: Work;
  links: DebateLink[];
  actions: DebateActions;
  onPick: (pick: DebatePick) => void;
}) {
  const into = links.filter((link) => link.to.path === work.path);
  const out = links.filter((link) => link.from.path === work.path);
  const count = (list: DebateLink[], side: "from" | "to") =>
    new Set(list.flatMap((link) => link[side].authors)).size;
  const part = (list: DebateLink[], side: "from" | "to") => (
    <>
      {list.flatMap((link) =>
        link.answers.map((answer) => (
          <AnswerCard
            key={answer.key}
            answer={answer}
            title={workLabel(link[side])}
            actions={actions}
          />
        )),
      )}
      {list
        .filter((link) => link.named.length > 0)
        .map((link) => (
          <button
            key={link.key}
            type="button"
            className="dv-more"
            onClick={() => onPick({ kind: "link", key: link.key })}
          >
            <span className="min-w-0 flex-1 truncate">{workLabel(link[side])}</span>
            {namedTimes(link.named.length)}
          </button>
        ))}
    </>
  );
  return (
    <>
      <button
        type="button"
        className="mb-1 inline-flex items-center gap-1 text-xs text-tint-foreground hover:underline"
        onClick={() => actions.onOpenWork(work)}
      >
        <ArrowUpRight className="size-3" aria-hidden />
        {t("Open the source")}
      </button>
      {into.length > 0 && (
        <>
          <div className="dv-h">
            {tn(
              count(into, "from"),
              "Answered by {count} author",
              "Answered by {count} authors",
            )}
            <i />
          </div>
          {part(into, "from")}
        </>
      )}
      {out.length > 0 && (
        <>
          <div className="dv-h">
            {tn(count(out, "to"), "Answers {count} author", "Answers {count} authors")}
            <i />
          </div>
          {part(out, "to")}
        </>
      )}
    </>
  );
}

/** The panel beside the debate, for the work or the line you picked. */
function Side({
  links,
  picked,
  actions,
  onPick,
}: {
  links: DebateLink[];
  picked: NonNullable<DebatePick>;
  actions: DebateActions;
  onPick: (pick: DebatePick) => void;
}) {
  const work =
    picked.kind === "work"
      ? worksIn(links).find((entry) => entry.path === picked.path)
      : undefined;
  const link =
    picked.kind === "link"
      ? links.find((entry) => entry.key === picked.key)
      : undefined;
  if (!work && !link) return null;
  return (
    <aside className="dv-side" aria-label={t("Details")}>
      <div className="flex items-start gap-2 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">
            {work
              ? [work.who, work.year].filter(Boolean).join(" · ")
              : `${workLabel(link!.from)} → ${workLabel(link!.to)}`}
          </p>
          <h2>
            {work
              ? work.item.title
              : t("{author} on {other}", {
                  author: link!.from.who,
                  other: link!.to.who,
                })}
          </h2>
        </div>
        <button
          type="button"
          aria-label={t("Close")}
          title={t("Close")}
          className="-mr-1.5 grid size-7 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={() => onPick(null)}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-4">
        {work ? (
          <WorkPanel work={work} links={links} actions={actions} onPick={onPick} />
        ) : (
          <>
            <p className="mb-2 text-xs leading-[1.5] text-muted-foreground">
              {t("{title}, on {other}", {
                title: link!.from.item.title,
                other: link!.to.item.title,
              })}
            </p>
            {link!.answers.map((answer) => (
              <AnswerCard
                key={answer.key}
                answer={answer}
                title={workLabel(link!.from)}
                actions={actions}
              />
            ))}
            {link!.named.length > 0 && (
              <>
                <div className="dv-h">
                  {t("Named, not marked yet")} · {link!.named.length}
                  <i />
                </div>
                <NamedList
                  key={link!.key}
                  uses={link!.named.map((use) => ({ link: link!, use }))}
                  actions={actions}
                />
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

/**
 * The debate in a binder, a tab of Authors: which works answer which, over
 * the years or as conversations, and what two authors say to each other.
 */
export function DebatePage(props: {
  debate: Debate;
  shown: DebateShown;
  onShown: (shown: DebateShown) => void;
  /** Each author's name in short, by the name of their page. */
  names: Map<string, string>;
  topics: string[];
  /** What Binder still does before every line is there: reading the files, looking for names. */
  looking: string | null;
  /** Sources with text that name no other author. */
  silent: number;
  /** Sources Binder has no text of, so it can't look for names in them. */
  withoutText: number;
  actions: DebateActions;
  highlightsOf: (path: string) => Highlight[];
  onOpenClaim: (path: string, highlight: string, page: number | null) => void;
  onTab: (tab: "list" | "debate") => void;
  onExport: (kind: "markdown" | "csv", debate: Debate) => void;
  onMap?: (exchange: Exchange, left: string, right: string) => void;
  finder?: ResponseFinder;
  onKeepAll?: () => void;
  onAsk?: () => void;
  start?: React.ReactNode;
  end?: React.ReactNode;
}) {
  const { debate, shown, names, actions } = props;
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const change = (changes: Partial<DebateShown>) =>
    props.onShown({ ...shown, picked: null, ...changes });
  const taking = useMemo(() => worksIn(debate.links), [debate]);
  const everyone = useMemo(
    () =>
      authorsIn(taking).sort((a, b) =>
        (names.get(a) ?? a).localeCompare(names.get(b) ?? b),
      ),
    [taking, names],
  );
  // An author, topic or period that is gone since stops being a filter.
  const author = everyone.includes(shown.author) ? shown.author : "";
  const partners = useMemo(
    () =>
      author
        ? everyone.filter(
            (name) =>
              name !== author &&
              debate.links.some(
                ({ from, to }) =>
                  (from.authors.includes(author) && to.authors.includes(name)) ||
                  (from.authors.includes(name) && to.authors.includes(author)),
              ),
          )
        : [],
    [author, everyone, debate],
  );
  const other = partners.includes(shown.other) ? shown.other : "";
  const topic = props.topics.includes(shown.topic) ? shown.topic : "";
  const [from, to] = shown.period ? shown.period.split("-").map(Number) : [null, null];
  const filtered = useMemo(
    () => filterDebate(debate, { author, topic, from, to }),
    [debate, author, topic, from, to],
  );
  const exchange = useMemo(
    () =>
      author && other ? exchangeOf(filtered, author, other, props.highlightsOf) : null,
    [filtered, author, other, props.highlightsOf],
  );
  const answers = debate.links.flatMap((link) => link.answers);
  const proposed = answers.filter((answer) => answer.proposed).length;
  const inView = exchange ? worksIn(exchange.links) : taking;
  const summary = exchange
    ? [
        t("{author} and {other}", {
          author: names.get(author) ?? author,
          other: names.get(other) ?? other,
        }),
        spanText(yearsOf(inView)),
      ]
    : [
        tn(everyone.length, "{count} author", "{count} authors"),
        tn(taking.length, "{count} source", "{count} sources"),
        ...(answers.length - proposed
          ? [tn(answers.length - proposed, "{count} response", "{count} responses")]
          : []),
        ...(proposed ? [tn(proposed, "{count} proposed", "{count} proposed")] : []),
        spanText(yearsOf(taking)),
      ];
  const any = t("Any");
  const pick = (
    label: string,
    icon: React.ReactNode,
    value: string,
    options: Array<[value: string, label: string]>,
    onChange: (value: string) => void,
    first: string | null = any,
  ) => (
    <Select
      aria-label={label}
      className={cn("tl-filter h-7", value && "tl-filter-on")}
      value={value}
      options={[
        ...(first !== null ? [{ value: "", label: `${label}: ${first}`, icon }] : []),
        ...options.map(([entry, text]) => ({
          value: entry,
          label: `${label}: ${text}`,
          icon,
        })),
      ]}
      onChange={onChange}
    />
  );
  const people = (list: string[]) =>
    list.map((name): [string, string] => [name, names.get(name) ?? name]);
  const userIcon = <User className="size-3.5" />;
  const empty = !debate.links.length;
  const lifted = !answers.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {props.start}
        <UserPen className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Authors")}</h1>
        <span className="min-w-0 flex-1 truncate text-muted-foreground tabular-nums">
          {!empty && summary.filter(Boolean).join(" · ")}
        </span>
        <AuthorTabs tab="debate" onTab={props.onTab} />
        {!empty && props.onAsk && (
          <button
            type="button"
            className={cn(HEADER_BUTTON, "dv-wide")}
            onClick={props.onAsk}
          >
            <Sparkles className="size-3.5 text-tint" aria-hidden />
            {t("Ask about this debate")}
          </button>
        )}
        {!empty && (
          <button
            type="button"
            className={cn(HEADER_BUTTON, "dv-wide")}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              setMenu({
                x: box.right - 200,
                y: box.bottom + 4,
                entries: [
                  {
                    label: t("Export as Markdown…"),
                    onSelect: () => props.onExport("markdown", filtered),
                  },
                  {
                    label: t("Export as CSV…"),
                    onSelect: () => props.onExport("csv", filtered),
                  },
                ],
              });
            }}
          >
            <Upload className="size-3.5" aria-hidden />
            {t("Export…")}
          </button>
        )}
        {props.end}
      </header>
      {menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}

      {empty ? (
        <div className="min-h-0 flex-1 overflow-y-auto" id="page-scroll">
          {props.looking ? (
            <p
              className="flex items-center justify-center gap-1.5 pt-16 text-xs text-muted-foreground"
              role="status"
            >
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {props.looking}
            </p>
          ) : (
            <EmptyState
              illustration="magnifier"
              title={t("No debate yet")}
              help={t(
                "When a source names the author of an earlier source in this binder, a line between them shows here. You can also mark a passage as a response while you read.",
              )}
            />
          )}
        </div>
      ) : (
        <div className="dv-body" id="page-scroll">
          <div className="dv-main">
            <div className="dv-bar">
              {exchange ? (
                <>
                  <button
                    type="button"
                    className={HEADER_BUTTON}
                    onClick={() => change({ author: "", other: "" })}
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    {t("All authors")}
                  </button>
                  {pick(
                    t("Between"),
                    userIcon,
                    author,
                    people(everyone.filter((name) => name !== other)),
                    (value) => change({ author: value }),
                    null,
                  )}
                  <button
                    type="button"
                    aria-label={t("Swap sides")}
                    title={t("Swap sides")}
                    className="grid size-7 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => change({ author: other, other: author })}
                  >
                    <ArrowLeftRight className="size-3.5" aria-hidden />
                  </button>
                  {pick(
                    t("And"),
                    userIcon,
                    other,
                    people(partners),
                    (value) => change({ other: value }),
                    null,
                  )}
                  <span className="flex-1" />
                  {props.onMap && exchange.turns.some((turn) => turn.answer) && (
                    <button
                      type="button"
                      className={HEADER_BUTTON}
                      onClick={() => props.onMap!(exchange, author, other)}
                    >
                      <Network className="size-3.5" aria-hidden />
                      {t("Make an argument map")}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div
                    className="tl-seg"
                    role="tablist"
                    aria-label={t("Show the debate as")}
                  >
                    {(
                      [
                        ["lanes", t("Lanes"), Waypoints],
                        ["answers", t("Answers"), ListTree],
                      ] as const
                    ).map(([id, label, Icon]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={shown.as === id}
                        onClick={() => change({ as: id })}
                      >
                        <Icon className="mr-1 inline size-3" aria-hidden />
                        {label}
                      </button>
                    ))}
                  </div>
                  {pick(t("Author"), userIcon, author, people(everyone), (value) =>
                    change({ author: value, other: "" }),
                  )}
                  {author &&
                    partners.length > 0 &&
                    pick(t("And"), userIcon, "", people(partners), (value) =>
                      change({ other: value }),
                    )}
                  {props.topics.length > 0 &&
                    pick(
                      t("Topic"),
                      <Layers className="size-3.5" />,
                      topic,
                      props.topics.map((name) => [name, name]),
                      (value) => change({ topic: value }),
                    )}
                  {pick(
                    t("Period"),
                    <CalendarRange className="size-3.5" />,
                    shown.period,
                    periodsOf(taking).map((period) => [
                      `${period.from}-${period.to}`,
                      `${period.from}–${period.to}`,
                    ]),
                    (value) => change({ period: value }),
                    spanText(yearsOf(taking)) || any,
                  )}
                </>
              )}
            </div>
            {props.looking && (
              <p
                className="mx-[18px] mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"
                role="status"
              >
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {props.looking}
              </p>
            )}
            {!exchange && (lifted || proposed > 0 || props.finder?.running) && (
              <div className="dv-note">
                {proposed > 0 ? (
                  <Sparkles className="size-4 flex-none text-tint" aria-hidden />
                ) : (
                  <Waypoints className="size-4 flex-none text-tint" aria-hidden />
                )}
                <span className="min-w-0 flex-1">
                  {proposed > 0
                    ? t(
                        "The assistant proposes responses. Each rests on a passage that is in its source word for word. Click a line to read it, and keep or dismiss it.",
                      )
                    : actions.readOnly
                      ? t(
                          "These lines show who names whom, and how often. Click one to read the passages.",
                        )
                      : t(
                          "These lines show who names whom, and how often. Click one to read the passages and mark what they do: object, agree or build on.",
                        )}
                </span>
                {props.finder && <FindResponses finder={props.finder} />}
                {proposed > 0 && props.onKeepAll && (
                  <button
                    type="button"
                    className={HEADER_BUTTON}
                    onClick={props.onKeepAll}
                  >
                    {t("Keep all")}
                  </button>
                )}
              </div>
            )}
            {!exchange &&
              !lifted &&
              !proposed &&
              !props.finder?.running &&
              !!props.finder?.pending && (
                <div className="mx-[18px] mt-3 flex">
                  <FindResponses finder={props.finder} />
                </div>
              )}
            {exchange ? (
              <DebateExchange
                exchange={exchange}
                left={author}
                names={names}
                actions={actions}
                onOpenClaim={props.onOpenClaim}
              />
            ) : !filtered.links.length ? (
              <p className="tl-empty">
                {t("Nothing here with these filters.")}{" "}
                <button
                  type="button"
                  className="text-tint-foreground hover:underline"
                  onClick={() =>
                    change({ author: "", other: "", topic: "", period: "" })
                  }
                >
                  {t("Clear filters")}
                </button>
              </p>
            ) : shown.as === "lanes" ? (
              <>
                <DebateLanes
                  links={filtered.links}
                  lifted={lifted}
                  names={names}
                  picked={shown.picked}
                  onPick={(picked) => props.onShown({ ...shown, picked })}
                />
                <Legend links={filtered.links} />
              </>
            ) : (
              <DebateAnswers
                debate={filtered}
                actions={actions}
                picked={shown.picked}
                onPick={(picked) => props.onShown({ ...shown, picked })}
              />
            )}
            {!exchange &&
              !props.looking &&
              (props.silent > 0 || props.withoutText > 0) && (
                <p className="dv-foot">
                  {[
                    ...(props.silent
                      ? [
                          tn(
                            props.silent,
                            "{count} source names no other author in this binder.",
                            "{count} sources name no other author in this binder.",
                          ),
                        ]
                      : []),
                    ...(props.withoutText
                      ? [
                          tn(
                            props.withoutText,
                            "{count} source has no text to look through.",
                            "{count} sources have no text to look through.",
                          ),
                        ]
                      : []),
                  ].join(" ")}
                </p>
              )}
          </div>
          {!exchange && shown.picked && (
            <Side
              links={filtered.links}
              picked={shown.picked}
              actions={actions}
              onPick={(picked) => props.onShown({ ...shown, picked })}
            />
          )}
        </div>
      )}
    </div>
  );
}
