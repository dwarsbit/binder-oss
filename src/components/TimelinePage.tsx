import { HEADER_BUTTON } from "@scholarkit/editor/components/Dialog";
import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { openExternal } from "@scholarkit/editor/lib/platform";
import {
  ArrowUpRight,
  CalendarRange,
  Check,
  Loader2,
  Sparkles,
  FileText,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Search,
  Upload,
  User,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { dateLabel, isSpan, livedText, parseDate } from "@/lib/dates";
import { coordinatesText } from "@/lib/map";
import { refUrl, type EntityKind, type EntitySummary } from "@/lib/people";
import {
  byYear,
  entryCitation,
  filterEntries,
  yearCounts,
  type TimelineEntry,
  type TimelineFilter,
} from "@/lib/timeline";
import { EventDialog, type EventChanges } from "./EventDialog";
import { NameQuestions, type NameQuestion } from "./NameQuestions";
import { PlaceMap } from "./PlaceMap";
import { TopicChip } from "./TopicPicker";
import { t, tn } from "@scholarkit/i18n";

export type TimelineTab = "timeline" | "people" | "places";

/** What an entry on the timeline can do; all but opening are absent where nothing can change. */
export interface EntryActions {
  /** Every person, place and topic, for the event box. */
  people: string[];
  places: string[];
  topics: string[];
  readOnly: boolean;
  /** Opens the passage in its source, or the item when it has none to read. */
  onOpen: (entry: TimelineEntry) => void;
  onOpenName: (kind: EntityKind | "topic", name: string) => void;
  onEdit: (entry: TimelineEntry, changes: EventChanges) => void;
  /** Keeps an event the assistant proposed, or dismisses it. */
  onKeepProposed?: (entry: TimelineEntry) => void;
  onDismissProposed?: (entry: TimelineEntry) => void;
}

/** The assistant looking for events in the sources already in the binder. */
export interface EventFinder {
  /** Sources it hasn't looked in yet. */
  pending: number;
  /** Where it is, while it looks. */
  running: { done: number; total: number } | null;
  /** Where the text goes, for the button's title. */
  receiver: string | null;
  onFind: () => void;
  onStop: () => void;
}

const QUIET_BUTTON =
  "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground";

/** “Find events in 12 sources”, or how far the assistant got. */
function FindEvents({ finder }: { finder: EventFinder }) {
  if (finder.running)
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
        role="status"
      >
        <Loader2 className="size-3.5 animate-spin text-tint" aria-hidden />
        {t("Looking for events: {done} of {total} sources", {
          done: finder.running.done,
          total: finder.running.total,
        })}
        <button type="button" className={QUIET_BUTTON} onClick={finder.onStop}>
          {t("Stop")}
        </button>
      </span>
    );
  if (!finder.pending) return null;
  return (
    <button
      type="button"
      className={HEADER_BUTTON}
      title={
        finder.receiver
          ? t(
              "The assistant reads them for dated events. Their text goes to {receiver}.",
              {
                receiver: finder.receiver,
              },
            )
          : t("The assistant reads them for dated events, on this computer.")
      }
      onClick={finder.onFind}
    >
      <Sparkles className="size-3.5 text-tint" aria-hidden />
      {tn(
        finder.pending,
        "Find events in {count} source",
        "Find events in {count} sources",
      )}
    </button>
  );
}

/** One entry on the timeline: its date, what happened, the passage and who and where. */
export function TimelineRow({
  entry,
  actions,
  compact = false,
}: {
  entry: TimelineEntry;
  actions: EntryActions;
  compact?: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { main, sub } = dateLabel(entry.date);
  const span = isSpan(entry.date);
  return (
    <div
      className={cn(
        "tl-e",
        compact && "compact",
        anchor && "editing",
        entry.proposed && "proposed",
      )}
    >
      <div className="tl-date">
        <b>{main}</b>
        {sub && <div className="text-[11px]">{sub}</div>}
      </div>
      <div>
        <div
          className={cn(
            "tl-dot",
            span && "span",
            !entry.highlight && "own",
            entry.proposed && "proposed",
          )}
        />
      </div>
      <div className="min-w-0">
        <button
          type="button"
          className="tl-title hover:underline"
          onClick={() => actions.onOpen(entry)}
        >
          {entry.proposed && (
            <Sparkles
              className="size-3.5 flex-none text-tint"
              aria-label={t("Proposed by the assistant")}
            />
          )}
          {entry.title}
        </button>
        {entry.quote && <div className="tl-quote">“{entry.quote}”</div>}
        <div className="tl-meta">
          {entry.people.map((name) => (
            <TopicChip
              key={`p:${name}`}
              kind="person"
              name={name}
              small
              onOpen={() => actions.onOpenName("person", name)}
            />
          ))}
          {entry.places.map((name) => (
            <TopicChip
              key={`l:${name}`}
              kind="place"
              name={name}
              small
              onOpen={() => actions.onOpenName("place", name)}
            />
          ))}
          {entry.topics.map((name) => (
            <TopicChip
              key={`t:${name}`}
              name={name}
              small
              onOpen={() => actions.onOpenName("topic", name)}
            />
          ))}
          <button
            type="button"
            className="tl-src"
            onClick={() => actions.onOpen(entry)}
          >
            <ArrowUpRight className="size-3" aria-hidden />
            {entryCitation(entry)}
          </button>
        </div>
      </div>
      <div className="tl-act">
        {entry.proposed && !actions.readOnly && (
          <>
            <button
              type="button"
              aria-label={t("Keep event")}
              title={t("Keep event")}
              className="grid size-6 place-items-center rounded-md text-tint-foreground hover:bg-tint-soft"
              onClick={() => actions.onKeepProposed?.(entry)}
            >
              <Check className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={t("Dismiss event")}
              title={t("Dismiss event")}
              className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => actions.onDismissProposed?.(entry)}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </>
        )}
        {!actions.readOnly && entry.highlight && !entry.proposed && (
          <button
            type="button"
            aria-label={t("Edit event")}
            title={t("Edit event")}
            className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
      {anchor && entry.highlight && !entry.proposed && (
        <EventDialog
          anchor={anchor}
          highlight={entry.highlight}
          citation={entryCitation(entry)}
          people={actions.people}
          places={actions.places}
          topics={actions.topics}
          onSave={(changes) => actions.onEdit(entry, changes)}
          onClose={() => setAnchor(null)}
        />
      )}
    </div>
  );
}

/** The bars of the years: how much happened in each, the ones shown in the tint. */
function YearStrip({
  all,
  shown,
  onYear,
}: {
  all: TimelineEntry[];
  shown: TimelineEntry[];
  onYear: (year: number) => void;
}) {
  const range = yearCounts(all);
  const inView = yearCounts(shown);
  if (!range) return null;
  // At most 80 bars: years together in steps when the timeline is long.
  const span = range.last - range.first + 1;
  const step = Math.max(1, Math.ceil(span / 80));
  const first = Math.floor(range.first / step) * step;
  const bars: Array<{ year: number; count: number; in: boolean }> = [];
  for (let year = first; year <= range.last; year += step) {
    let count = 0;
    let on = false;
    for (let y = year; y < year + step; y++) {
      count += range.counts.get(y) ?? 0;
      on ||= (inView?.counts.get(y) ?? 0) > 0;
    }
    bars.push({ year, count, in: on });
  }
  const most = Math.max(...bars.map((bar) => bar.count));
  const ticks = [
    bars[0].year,
    bars[Math.floor(bars.length / 2)].year,
    bars[bars.length - 1].year,
  ];
  return (
    <>
      <div className="tl-strip" aria-hidden>
        {bars.map((bar) => (
          <button
            type="button"
            tabIndex={-1}
            key={bar.year}
            className={cn(bar.in && "in")}
            title={step > 1 ? `${bar.year}–${bar.year + step - 1}` : String(bar.year)}
            disabled={!bar.count}
            onClick={() => onYear(bar.year)}
          >
            <i
              style={{ height: bar.count ? `${6 + (bar.count / most) * 40}px` : "2px" }}
            />
          </button>
        ))}
      </div>
      <div className="tl-ticks" aria-hidden>
        {[...new Set(ticks)].map((year) => (
          <span key={year}>{year}</span>
        ))}
      </div>
    </>
  );
}

/** Map or List, on the Places tab. */
function PlacesSwitch({
  shown,
  onShow,
}: {
  shown: "map" | "list";
  onShow: (shown: "map" | "list") => void;
}) {
  return (
    <div className="tl-seg" role="tablist" aria-label={t("Show places as")}>
      {(
        [
          ["map", t("Map")],
          ["list", t("List")],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={shown === id}
          onClick={() => onShow(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** "Holland, Zeeland and 3 more": the places with no location, to name under the map. */
function unplacedText(names: string[]) {
  if (names.length <= 3)
    return new Intl.ListFormat(undefined, { type: "conjunction" }).format(names);
  return t("{names} and {count} more", {
    names: names.slice(0, 3).join(", "),
    count: names.length - 3,
  });
}

/**
 * The places of a binder on a map, sized by their events on the timeline
 * as filtered, with the one picked and its events beside it.
 */
function PlacesMap({
  places,
  entries,
  bar,
  actions,
  onShowOnTimeline,
}: {
  places: EntitySummary[];
  /** The timeline as filtered. */
  entries: TimelineEntry[];
  bar: React.ReactNode;
  actions: EntryActions;
  onShowOnTimeline: (place: string) => void;
}) {
  const counts = useMemo(() => {
    const found = new Map<string, number>();
    for (const entry of entries)
      for (const name of new Set(entry.places))
        found.set(name, (found.get(name) ?? 0) + 1);
    return found;
  }, [entries]);
  const located = places.filter((place) => place.location);
  const unplaced = places.filter((place) => !place.location).map((place) => place.name);
  const [picked, setPicked] = useState<string | null>(null);
  const top = [...located].sort(
    (a, b) => (counts.get(b.name) ?? 0) - (counts.get(a.name) ?? 0),
  )[0];
  const shown = located.find((place) => place.name === picked) ?? top ?? null;
  const events = shown
    ? entries.filter((entry) => entry.places.includes(shown.name))
    : [];
  const range = yearCounts(events);
  return (
    <div className="tl-wrap wide">
      <div className="tl-bar">{bar}</div>
      {located.length === 0 ? (
        <p className="mt-6 max-w-[60ch] text-[13px] leading-[1.5] text-muted-foreground">
          {places.length
            ? t(
                "None of these places has a location yet. Open a place and find it on the map, or type where it is.",
              )
            : t(
                "No places yet. Add one in the list, or name one when you put a highlight on the timeline.",
              )}
        </p>
      ) : (
        <div className="mp-wrap">
          <div className="min-w-0">
            <PlaceMap
              places={located.map((place) => ({
                name: place.name,
                location: place.location!,
                events: counts.get(place.name) ?? 0,
                faded: !counts.get(place.name),
              }))}
              selected={shown?.name ?? null}
              onSelect={setPicked}
            />
            {unplaced.length > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-xs leading-[1.5] text-muted-foreground">
                <MapPin className="mt-0.5 size-3 flex-none" aria-hidden />
                <span>
                  {t("Not on the map: {names}. Open one to give it a location.", {
                    names: unplacedText(unplaced),
                  })}
                </span>
              </p>
            )}
          </div>
          {shown && (
            <div className="mp-side">
              <p className="text-2xs text-muted-foreground">{t("Place")}</p>
              <h3>
                <MapPin className="size-4 text-tint-foreground" aria-hidden />
                {shown.name}
              </h3>
              <p className="mt-0.5 text-xs leading-[1.5] text-muted-foreground">
                {shown.about && <span className="block">{shown.about}</span>}
                {shown.location && coordinatesText(shown.location)}
                {shown.ref && (
                  <>
                    {" · "}
                    <a
                      href={refUrl(shown.ref)}
                      onClick={(event) => {
                        event.preventDefault();
                        openExternal(refUrl(shown.ref));
                      }}
                      className="text-tint-foreground hover:underline"
                    >
                      {shown.ref.startsWith("whg:")
                        ? t("from the World Historical Gazetteer")
                        : t("from Wikidata")}
                    </a>
                  </>
                )}
              </p>
              <div className="tl-sub">
                {range
                  ? range.first === range.last
                    ? t("On the timeline, {years}", { years: String(range.first) })
                    : t("On the timeline, {years}", {
                        years: `${range.first}–${range.last}`,
                      })
                  : t("On the timeline")}{" "}
                · {events.length}
                <span className="line" />
              </div>
              {events.length === 0 ? (
                <p className="mt-2 text-[13px] text-muted-foreground">
                  {t("Nothing dated names it yet.")}
                </p>
              ) : (
                events.slice(0, 8).map((entry) => (
                  <div key={entry.key} className="mp-mini">
                    <span className="d">{dateLabel(entry.date).main}</span>
                    <button
                      type="button"
                      className="t text-left hover:underline"
                      onClick={() => actions.onOpen(entry)}
                    >
                      {entry.title}
                    </button>
                    <button
                      type="button"
                      className="s text-left hover:underline"
                      onClick={() => actions.onOpen(entry)}
                    >
                      <ArrowUpRight className="inline size-3" aria-hidden />{" "}
                      {entryCitation(entry)}
                    </button>
                  </div>
                ))
              )}
              {events.length > 8 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {tn(events.length - 8, "{count} more", "{count} more")}
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className={HEADER_BUTTON}
                  onClick={() => actions.onOpenName("place", shown.name)}
                >
                  {t("Open {name}", { name: shown.name })}
                </button>
                {events.length > 0 && (
                  <button
                    type="button"
                    className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => onShowOnTimeline(shown.name)}
                  >
                    {t("Show on the timeline")}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** People or places as a table: a row each, with how often they come up. */
function NamesTable({
  kind,
  names,
  readOnly,
  onOpen,
  onNew,
  leading,
}: {
  kind: EntityKind;
  names: EntitySummary[];
  readOnly: boolean;
  onOpen: (name: string) => void;
  onNew: (name: string) => void;
  /** Before the find field: Map or List, on Places. */
  leading?: React.ReactNode;
}) {
  const [find, setFind] = useState("");
  const [sort, setSort] = useState<"events" | "name">("events");
  const lower = find.trim().toLocaleLowerCase();
  const shown = names
    .filter(
      (entry) =>
        !lower ||
        entry.name.toLocaleLowerCase().includes(lower) ||
        entry.aka.some((other) => other.toLocaleLowerCase().includes(lower)),
    )
    .sort((a, b) =>
      sort === "events"
        ? b.events - a.events || b.sources - a.sources || a.name.localeCompare(b.name)
        : a.name.localeCompare(b.name),
    );
  const Icon = kind === "person" ? User : MapPin;
  const exact = names.some((entry) => entry.name.toLocaleLowerCase() === lower);
  return (
    <div className="tl-wrap">
      <div className="tl-bar">
        {leading}
        <label className="flex h-7 w-64 items-center gap-1.5 rounded-md border px-2 text-[13px] focus-within:border-ring">
          <Search className="size-3.5 flex-none text-muted-foreground" aria-hidden />
          <input
            value={find}
            maxLength={80}
            aria-label={kind === "person" ? t("Find a person") : t("Find a place")}
            placeholder={kind === "person" ? t("Find a person") : t("Find a place")}
            onChange={(event) => setFind(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && find.trim() && !exact && !readOnly) {
                onNew(find);
                setFind("");
              }
            }}
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          />
          {find && (
            <button
              type="button"
              aria-label={t("Clear")}
              onClick={() => setFind("")}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </label>
        {!readOnly && find.trim() && !exact && (
          <button
            type="button"
            className={HEADER_BUTTON}
            onClick={() => (onNew(find), setFind(""))}
          >
            <Plus className="size-3.5" aria-hidden />
            {kind === "person"
              ? t("Add the person “{name}”", { name: find.trim() })
              : t("Add the place “{name}”", { name: find.trim() })}
          </button>
        )}
        <span className="flex-1" />
        <Select
          aria-label={t("Sort")}
          className="tl-filter"
          value={sort}
          options={[
            { value: "events", label: t("Most events first") },
            { value: "name", label: t("By name") },
          ]}
          onChange={(value) => setSort(value as "events" | "name")}
        />
      </div>
      {names.length === 0 ? (
        <p className="mt-6 text-[13px] leading-[1.5] text-muted-foreground">
          {kind === "person"
            ? t(
                "No people yet. Add one above, or name one when you put a highlight on the timeline.",
              )
            : t(
                "No places yet. Add one above, or name one when you put a highlight on the timeline.",
              )}
        </p>
      ) : (
        <table className="tl-table">
          <thead>
            <tr>
              <th>{t("Name")}</th>
              <th>{t("Also known as")}</th>
              {kind === "person" && <th>{t("Lived")}</th>}
              <th className="n">{t("Events")}</th>
              <th className="n">{t("Sources")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => {
              const lived = parseDate(entry.lived);
              return (
                <tr key={entry.name} onClick={() => onOpen(entry.name)}>
                  <td>
                    <button
                      type="button"
                      className="nm"
                      onClick={() => onOpen(entry.name)}
                    >
                      <Icon className="size-3.5 text-muted-foreground" aria-hidden />
                      {entry.name}
                    </button>
                  </td>
                  <td className="m">{entry.aka.join(", ")}</td>
                  {kind === "person" && (
                    <td className="m tabular-nums">
                      {lived ? livedText(lived) : entry.lived}
                    </td>
                  )}
                  <td className="n">{entry.events}</td>
                  <td className="n">{entry.sources}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * The timeline of a binder, with its people and places: what happened,
 * when, to whom and where, each with the passage it rests on.
 */
export function TimelinePage(props: {
  tab: TimelineTab;
  onTab: (tab: TimelineTab) => void;
  entries: TimelineEntry[];
  people: EntitySummary[];
  places: EntitySummary[];
  topics: string[];
  actions: EntryActions;
  onNew: (kind: EntityKind, name: string) => void;
  onExport: () => void;
  /** Names on proposed events that may be someone in the binder. */
  questions?: NameQuestion[];
  /** Absent where the assistant can't read the sources. */
  finder?: EventFinder;
  /** Keeps every event the assistant proposes. */
  onKeepAll?: () => void;
  /** Asks the assistant about the timeline. */
  onAsk?: () => void;
  start?: React.ReactNode;
  end?: React.ReactNode;
}) {
  const { entries, tab } = props;
  const [filter, setFilter] = useState<TimelineFilter>({});
  const anyLocated = props.places.some((place) => place.location);
  const [placesAs, setPlacesAs] = useState<"map" | "list" | null>(null);
  const placesShown = placesAs ?? (anyLocated ? "map" : "list");
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => filterEntries(entries, filter), [entries, filter]);
  const groups = useMemo(() => byYear(shown), [shown]);
  const sources = useMemo(() => {
    const found = new Map<string, string>();
    for (const entry of entries) found.set(entry.item.path, entry.item.title);
    return [...found].sort((a, b) => a[1].localeCompare(b[1]));
  }, [entries]);
  const range = yearCounts(entries);
  const proposed = entries.filter((entry) => entry.proposed).length;
  const summary =
    tab === "timeline"
      ? [
          tn(entries.length - proposed, "{count} event", "{count} events"),
          ...(proposed ? [tn(proposed, "{count} proposed", "{count} proposed")] : []),
          ...(range
            ? [
                range.first === range.last
                  ? String(range.first)
                  : `${range.first}–${range.last}`,
              ]
            : []),
          tn(sources.length, "{count} source", "{count} sources"),
        ].join(" · ")
      : tab === "people"
        ? tn(props.people.length, "{count} person", "{count} people")
        : [
            tn(props.places.length, "{count} place", "{count} places"),
            ...(anyLocated
              ? [
                  tn(
                    props.places.filter((place) => place.location).length,
                    "{count} on the map",
                    "{count} on the map",
                  ),
                ]
              : []),
          ].join(" · ");
  const filtered = Boolean(
    filter.person || filter.place || filter.topic || filter.source,
  );

  const any = t("Any");
  const pick = (
    key: "person" | "place" | "topic" | "source",
    label: string,
    icon: React.ReactNode,
    options: Array<[value: string, label: string]>,
  ) => (
    <Select
      aria-label={label}
      className={cn("tl-filter h-7", filter[key] && "tl-filter-on")}
      value={filter[key] ?? ""}
      options={[
        { value: "", label: `${label}: ${any}`, icon },
        ...options.map(([value, text]) => ({
          value,
          label: `${label}: ${text}`,
          icon,
        })),
      ]}
      onChange={(value) => setFilter((before) => ({ ...before, [key]: value || null }))}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {props.start}
        <CalendarRange className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Timeline")}</h1>
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {summary}
        </span>
        <div className="tl-tabs" role="tablist">
          {(
            [
              ["timeline", t("Timeline"), CalendarRange],
              ["people", t("People"), User],
              ["places", t("Places"), MapPin],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => props.onTab(id)}
            >
              <Icon className="size-3" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        {tab === "timeline" && props.onAsk && (
          <button type="button" className={HEADER_BUTTON} onClick={props.onAsk}>
            <Sparkles className="size-3.5 text-tint" aria-hidden />
            {t("Ask about the timeline")}
          </button>
        )}
        {tab === "timeline" && entries.length > proposed && (
          <button type="button" className={HEADER_BUTTON} onClick={props.onExport}>
            <Upload className="size-3.5" aria-hidden />
            {t("Export…")}
          </button>
        )}
        {props.end}
      </header>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto" id="page-scroll">
        {tab === "places" && placesShown === "map" ? (
          <PlacesMap
            places={props.places}
            entries={filterEntries(entries, {
              person: filter.person,
              topic: filter.topic,
            })}
            actions={props.actions}
            bar={
              <>
                <PlacesSwitch shown="map" onShow={setPlacesAs} />
                {entries.length > 0 &&
                  pick(
                    "person",
                    t("Person"),
                    <User className="size-3" aria-hidden />,
                    props.people.map((entry) => [entry.name, entry.name]),
                  )}
                {entries.length > 0 &&
                  pick(
                    "topic",
                    t("Topic"),
                    <Layers className="size-3" aria-hidden />,
                    props.topics.map((name) => [name, name]),
                  )}
              </>
            }
            onShowOnTimeline={(place) => {
              setFilter({ place });
              props.onTab("timeline");
            }}
          />
        ) : tab === "people" || tab === "places" ? (
          <NamesTable
            leading={
              tab === "places" ? (
                <PlacesSwitch shown="list" onShow={setPlacesAs} />
              ) : undefined
            }
            kind={tab === "people" ? "person" : "place"}
            names={tab === "people" ? props.people : props.places}
            readOnly={props.actions.readOnly}
            onOpen={(name) =>
              props.actions.onOpenName(tab === "people" ? "person" : "place", name)
            }
            onNew={(name) => props.onNew(tab === "people" ? "person" : "place", name)}
          />
        ) : entries.length === 0 ? (
          <EmptyState
            illustration="timeline"
            title={t("Nothing on the timeline yet")}
            help={t(
              "Give a highlight a date and it shows here, with the passage it rests on: in the reader, click the calendar on its card. A source with a date of its own, such as a letter, shows here too.",
            )}
          >
            {props.finder && <FindEvents finder={props.finder} />}
          </EmptyState>
        ) : (
          <div className="tl-wrap">
            <div className="tl-bar">
              {pick(
                "person",
                t("Person"),
                <User className="size-3" aria-hidden />,
                props.people.map((entry) => [entry.name, entry.name]),
              )}
              {pick(
                "place",
                t("Place"),
                <MapPin className="size-3" aria-hidden />,
                props.places.map((entry) => [entry.name, entry.name]),
              )}
              {pick(
                "topic",
                t("Topic"),
                <Layers className="size-3" aria-hidden />,
                props.topics.map((name) => [name, name]),
              )}
              {pick(
                "source",
                t("Source"),
                <FileText className="size-3" aria-hidden />,
                sources,
              )}
              {filtered && (
                <button
                  type="button"
                  className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setFilter({})}
                >
                  {t("Clear filters")}
                </button>
              )}
            </div>
            {(proposed > 0 ||
              (props.finder && (props.finder.pending > 0 || props.finder.running))) && (
              <div className="tl-proposed">
                {proposed > 0 && (
                  <>
                    <Sparkles className="size-3.5 flex-none text-tint" aria-hidden />
                    <span className="min-w-0 flex-1">
                      {tn(
                        proposed,
                        "The assistant proposes {count} event. Keep the ones that hold.",
                        "The assistant proposes {count} events. Keep the ones that hold.",
                      )}
                    </span>
                    {props.onKeepAll && !props.actions.readOnly && (
                      <button
                        type="button"
                        className="h-7 rounded-md px-2 text-xs font-medium text-tint-foreground hover:bg-tint-soft"
                        onClick={props.onKeepAll}
                      >
                        {t("Keep all")}
                      </button>
                    )}
                  </>
                )}
                {proposed === 0 && <span className="flex-1" />}
                {props.finder && <FindEvents finder={props.finder} />}
              </div>
            )}
            {props.questions && props.questions.length > 0 && (
              <div className="mt-2">
                <NameQuestions questions={props.questions} />
              </div>
            )}
            <YearStrip
              all={entries}
              shown={shown}
              onYear={(year) => {
                const target = [
                  ...(scroller.current?.querySelectorAll<HTMLElement>("[data-year]") ??
                    []),
                ].find((element) => Number(element.dataset.year) >= year);
                target?.scrollIntoView({ block: "start", behavior: "smooth" });
              }}
            />
            {shown.length === 0 && (
              <p className="mt-6 text-[13px] text-muted-foreground">
                {t("Nothing on the timeline matches these filters.")}
              </p>
            )}
            {groups.map((group) => (
              <section key={group.year}>
                <div className="tl-year" data-year={group.year}>
                  {group.year > 0
                    ? group.year
                    : t("{year} BC", { year: 1 - group.year })}
                  <span className="n">
                    {tn(group.entries.length, "{count} event", "{count} events")}
                  </span>
                  <span className="line" />
                </div>
                {group.entries.map((entry) => (
                  <TimelineRow key={entry.key} entry={entry} actions={props.actions} />
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
