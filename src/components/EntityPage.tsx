import { ContextMenu, type MenuAt } from "@scholarkit/editor/components/ContextMenu";
import { Editor } from "@scholarkit/editor/components/Editor";
import { openExternal } from "@scholarkit/editor/lib/platform";
import type { Editor as TiptapEditor } from "@tiptap/core";
import type { LookedUpPlace } from "@scholarkit/contracts";
import {
  CalendarRange,
  Loader2,
  MapPin,
  MoreHorizontal,
  Plus,
  Search,
  ChevronRight,
  User,
  UserPen,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { authorsShort, kindLabel, type Item } from "@/lib/binder";
import { livedText, parseDate, readTypedDate, writeDate } from "@/lib/dates";
import { coordinatesText } from "@/lib/map";
import {
  readLocation,
  refUrl,
  type EntityContents,
  type EntityFile,
  type EntityKind,
  type Location,
} from "@/lib/people";
import type { TimelineEntry } from "@/lib/timeline";
import { HEADER_BUTTON } from "@scholarkit/editor/components/Dialog";
import { ListName } from "./FilterBar";
import { KindIcon } from "./KindIcon";
import { PlaceMap } from "./PlaceMap";
import { TimelineRow, type EntryActions } from "./TimelinePage";
import { t, tn } from "@scholarkit/i18n";

/** A field changed when it is left: what they are, or when they lived. */
function LineField({
  value,
  label,
  placeholder,
  readOnly,
  className,
  invalid,
  onChange,
}: {
  value: string;
  label: string;
  placeholder: string;
  readOnly: boolean;
  className: string;
  invalid?: (draft: string) => boolean;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  if (readOnly) return value ? <span className={className}>{value}</span> : null;
  const bad = invalid?.(draft) ?? false;
  return (
    <input
      className={className}
      aria-label={label}
      aria-invalid={bad || undefined}
      placeholder={placeholder}
      value={draft}
      maxLength={300}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (!bad && draft.trim() !== value.trim()) onChange(draft.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") setDraft(value);
      }}
    />
  );
}

/** Other names: chips, and a field to add one. */
function AkaField({
  names,
  readOnly,
  onChange,
}: {
  names: string[];
  readOnly: boolean;
  onChange: (names: string[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const add = () => {
    const name = draft
      .replace(/[[\],]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (name && !names.includes(name)) onChange([...names, name]);
    setDraft("");
    setAdding(false);
  };
  return (
    <>
      {names.map((name) => (
        <span key={name} className="topic-chip name-chip pr-0.5">
          <span className="truncate">{name}</span>
          {!readOnly && (
            <button
              type="button"
              aria-label={t("Take off {name}", { name })}
              title={t("Take off")}
              className="grid size-4 place-items-center rounded-full hover:bg-foreground/10"
              onClick={() => onChange(names.filter((other) => other !== name))}
            >
              <X className="size-3" aria-hidden />
            </button>
          )}
        </span>
      ))}
      {!readOnly &&
        (adding ? (
          <input
            autoFocus
            className="event-input h-6 w-44 text-xs"
            aria-label={t("Another name")}
            placeholder={t("Another name")}
            value={draft}
            maxLength={80}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={add}
            onKeyDown={(event) => {
              if (event.key === "Enter") add();
              if (event.key === "Escape") {
                setDraft("");
                setAdding(false);
              }
            }}
          />
        ) : (
          <button type="button" className="topic-add" onClick={() => setAdding(true)}>
            <Plus className="size-3" aria-hidden />
            {t("Name")}
          </button>
        ))}
    </>
  );
}

/** Finding where a place is: by its name through our server, or typed. */
function LocationFinder({
  name,
  findPlaces,
  onPick,
  onClose,
}: {
  name: string;
  findPlaces?: (name: string) => Promise<LookedUpPlace[]>;
  onPick: (location: Location, ref: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(name);
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "busy" }
    | { kind: "found"; places: LookedUpPlace[] }
    | { kind: "failed"; message: string }
  >(findPlaces ? { kind: "busy" } : { kind: "idle" });
  const [typed, setTyped] = useState("");
  const typedAt = readLocation(typed);
  const look = (name: string) =>
    findPlaces?.(name).then(
      (places) => setState({ kind: "found", places }),
      (error: unknown) =>
        setState({
          kind: "failed",
          message: error instanceof Error ? error.message : String(error),
        }),
    );
  const find = () => {
    if (!findPlaces || query.trim().length < 2) return;
    setState({ kind: "busy" });
    void look(query.trim());
  };
  useEffect(() => {
    // Finds the place's own name once, when the finder opens.
    void look(name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="loc-finder">
      {findPlaces && (
        <>
          <div className="flex items-center gap-2">
            <label className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border px-2 text-[13px] focus-within:border-ring">
              <Search
                className="size-3.5 flex-none text-muted-foreground"
                aria-hidden
              />
              <input
                autoFocus
                value={query}
                maxLength={120}
                aria-label={t("Place to find")}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") find();
                  if (event.key === "Escape") onClose();
                }}
                className="min-w-0 flex-1 bg-transparent outline-none"
              />
            </label>
            <button type="button" className={HEADER_BUTTON} onClick={() => find()}>
              {t("Find")}
            </button>
          </div>
          {state.kind === "busy" && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {t("Looking it up at Wikidata…")}
            </p>
          )}
          {state.kind === "failed" && (
            <p className="mt-2 text-xs text-destructive">{state.message}</p>
          )}
          {state.kind === "found" &&
            (state.places.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t("No place has that name. Try another, or type where it is below.")}
              </p>
            ) : (
              <ul className="mt-2">
                {state.places.map((place) => (
                  <li key={place.id}>
                    <button
                      type="button"
                      className="loc-result"
                      disabled={place.lat === null || place.lon === null}
                      onClick={() =>
                        place.lat !== null &&
                        place.lon !== null &&
                        onPick({ lat: place.lat, lon: place.lon }, place.id)
                      }
                    >
                      <MapPin
                        className="mt-0.5 size-3.5 flex-none text-muted-foreground"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{place.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {[
                            place.description,
                            place.lat !== null && place.lon !== null
                              ? coordinatesText({ lat: place.lat, lon: place.lon })
                              : t("Where it is isn't known"),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="flex-none text-2xs text-muted-foreground">
                        {place.source === "whg" ? "WHG" : "Wikidata"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </>
      )}
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="flex-none">
          {findPlaces ? t("Or type where it is:") : t("Type where it is:")}
        </span>
        <input
          className="event-input h-7 w-48 tabular-nums"
          aria-label={t("Latitude and longitude")}
          aria-invalid={(Boolean(typed.trim()) && !typedAt) || undefined}
          placeholder="52.16, 4.49"
          value={typed}
          maxLength={60}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && typedAt) onPick(typedAt, "");
            if (event.key === "Escape") onClose();
          }}
        />
        <button
          type="button"
          className={HEADER_BUTTON}
          disabled={!typedAt}
          onClick={() => typedAt && onPick(typedAt, "")}
        >
          {t("Set")}
        </button>
        <span className="flex-1" />
        <button
          type="button"
          className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={onClose}
        >
          {t("Cancel")}
        </button>
      </div>
    </div>
  );
}

const metaOf = (item: Item) =>
  [authorsShort(item.authors), item.year, kindLabel(item.kind)]
    .filter(Boolean)
    .join(" · ");

/**
 * A person's or a place's page: who or what they are, your notes on them,
 * their events on the timeline and the sources that name them.
 */
export function EntityPage(props: {
  kind: EntityKind;
  name: string;
  file: EntityFile | null;
  entries: TimelineEntry[];
  contents: EntityContents;
  actions: EntryActions;
  /** Everyone else of this kind, to merge with. */
  others: string[];
  readOnly: boolean;
  opened: number;
  editorRef: React.RefObject<TiptapEditor | null>;
  start?: React.ReactNode;
  end?: React.ReactNode;
  onAbout: (about: string) => void;
  onAka: (names: string[]) => void;
  onLived: (lived: string) => void;
  /** Null takes the place off the map. */
  onLocation: (location: Location | null, ref: string) => void;
  /** Finds places by name through the server; absent without an account. */
  findPlaces?: (name: string) => Promise<LookedUpPlace[]>;
  onMarkdown: (markdown: string) => void;
  onOpenItem: (path: string) => void;
  /** What an author's page has beside: for someone who wrote a source of the binder. */
  author?: {
    /** Their last name, and how many sources they wrote. */
    short: string;
    sources: number;
    vocabulary: React.ReactNode;
    /** The sources they wrote. */
    works: React.ReactNode;
    onOpenList: () => void;
    /** Opens their sources and names, to change them. */
    onSources: () => void;
  };
  onOpenTimeline: () => void;
  onRename: (name: string) => void;
  onMerge: (into: string) => void;
  onDelete: () => void;
  onClickCapture: (event: React.MouseEvent) => void;
}) {
  const { kind, readOnly, contents, entries, author } = props;
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [finding, setFinding] = useState(false);
  const location = props.file?.location ?? null;
  const ref = props.file?.ref ?? "";
  const Icon = author ? UserPen : kind === "person" ? User : MapPin;
  const lived = parseDate(props.file?.lived);
  const summary = author
    ? [
        tn(author.sources, "{count} source by {name}", "{count} sources by {name}", {
          name: author.short,
        }),
        ...(contents.sources.length
          ? [
              tn(
                contents.sources.length,
                "named in {count} source",
                "named in {count} sources",
              ),
            ]
          : []),
      ].join(" · ")
    : [
        tn(
          entries.filter((entry) => !entry.proposed).length,
          "{count} event",
          "{count} events",
        ),
        tn(contents.sources.length, "{count} source", "{count} sources"),
        ...(contents.notes.length
          ? [tn(contents.notes.length, "{count} note", "{count} notes")]
          : []),
      ].join(" · ");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {props.start}
        <Icon className="size-4 flex-none text-tint-foreground" aria-hidden />
        {author && (
          <>
            <button
              type="button"
              className="-mx-1 h-7 flex-none rounded-md px-1 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={author.onOpenList}
            >
              {t("Authors")}
            </button>
            <ChevronRight
              className="size-3.5 flex-none text-muted-foreground"
              aria-hidden
            />
          </>
        )}
        {readOnly ? (
          <h1 className="truncate text-sm font-semibold">{props.name}</h1>
        ) : (
          <ListName
            name={props.name}
            renaming={renaming}
            onRenaming={setRenaming}
            onRename={props.onRename}
            renameLabel={kind === "person" ? t("Rename person") : t("Rename place")}
            fieldLabel={t("Name")}
          />
        )}
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {summary}
        </span>
        {props.end}
        {!readOnly && (
          <button
            type="button"
            aria-label={t("Options")}
            title={t("Options")}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              setMenu({
                x: box.right - 200,
                y: box.bottom + 4,
                entries: [
                  { label: t("Rename…"), onSelect: () => setRenaming(true) },
                  ...(props.others.length
                    ? [
                        {
                          label: t("Same as…"),
                          items: props.others.slice(0, 40).map((other) => ({
                            label: other,
                            onSelect: () => props.onMerge(other),
                          })),
                        },
                      ]
                    : []),
                  ...(author
                    ? [{ label: t("Sources and names…"), onSelect: author.onSources }]
                    : [
                        "separator" as const,
                        {
                          label:
                            kind === "person"
                              ? t("Delete person…")
                              : t("Delete place…"),
                          onSelect: props.onDelete,
                          destructive: true,
                        },
                      ]),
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
          className={author ? "ct-wrap" : "page topic-page"}
          key={`${props.name}:${props.opened}`}
        >
          <p className="text-2xs text-muted-foreground">
            {author ? t("Author") : kind === "person" ? t("Person") : t("Place")}
          </p>
          <h2 className="topic-title">{props.name}</h2>
          <LineField
            className="topic-about"
            value={props.file?.about ?? ""}
            label={kind === "person" ? t("Who they are") : t("What the place is")}
            placeholder={
              kind === "person"
                ? t("Who they are, in one line")
                : t("What the place is, in one line")
            }
            readOnly={readOnly}
            onChange={props.onAbout}
          />
          <dl className="tl-props">
            <dt>{t("Also known as")}</dt>
            <dd>
              <AkaField
                names={props.file?.aka ?? []}
                readOnly={readOnly}
                onChange={props.onAka}
              />
            </dd>
            {kind === "person" && (
              <>
                <dt>{t("Lived")}</dt>
                <dd>
                  <LineField
                    className="event-input h-7 w-56 tabular-nums"
                    value={lived ? livedText(lived) : (props.file?.lived ?? "")}
                    label={t("Lived")}
                    placeholder={t("1533–1584, or died 1576")}
                    readOnly={readOnly}
                    invalid={(draft) =>
                      Boolean(draft.trim()) && livedOf(draft) === null
                    }
                    onChange={(value) =>
                      props.onLived(value ? (livedOf(value) ?? "") : "")
                    }
                  />
                </dd>
              </>
            )}
            {kind === "place" && (
              <>
                <dt>{t("Location")}</dt>
                <dd>
                  {location ? (
                    <span className="text-[13px] tabular-nums">
                      {coordinatesText(location)}
                      {ref && (
                        <>
                          {" · "}
                          <a
                            href={refUrl(ref)}
                            onClick={(event) => {
                              event.preventDefault();
                              openExternal(refUrl(ref));
                            }}
                            className="text-tint-foreground hover:underline"
                          >
                            {ref.startsWith("whg:")
                              ? t("from the World Historical Gazetteer")
                              : t("from Wikidata")}
                          </a>
                        </>
                      )}
                    </span>
                  ) : (
                    readOnly && (
                      <span className="text-[13px] text-muted-foreground">
                        {t("Not on the map")}
                      </span>
                    )
                  )}
                  {!readOnly && !finding && (
                    <>
                      <button
                        type="button"
                        className="topic-add"
                        onClick={() => setFinding(true)}
                      >
                        <MapPin className="size-3" aria-hidden />
                        {location ? t("Change") : t("Find on the map")}
                      </button>
                      {location && (
                        <button
                          type="button"
                          className="topic-add"
                          onClick={() => props.onLocation(null, "")}
                        >
                          <X className="size-3" aria-hidden />
                          {t("Take off the map")}
                        </button>
                      )}
                    </>
                  )}
                </dd>
              </>
            )}
          </dl>
          {kind === "place" && finding && (
            <LocationFinder
              name={props.name}
              findPlaces={props.findPlaces}
              onClose={() => setFinding(false)}
              onPick={(at, found) => {
                props.onLocation(at, found);
                setFinding(false);
              }}
            />
          )}
          {kind === "place" && location && !finding && (
            <PlaceMap
              className="mt-3"
              height={200}
              interactive={false}
              places={[{ name: props.name, location, events: entries.length }]}
              selected={props.name}
            />
          )}

          {author?.vocabulary}

          {author ? (
            <h3 className="ct-sub mb-2">
              {t("Your notes on this author")}
              <span className="line" />
            </h3>
          ) : (
            <h3 className="topic-heading">
              {kind === "person"
                ? t("Your notes on this person")
                : t("Your notes on this place")}
            </h3>
          )}
          <div onClickCapture={props.onClickCapture}>
            <Editor
              markdown={props.file?.markdown ?? ""}
              readOnly={readOnly}
              editorRef={props.editorRef}
              onChange={(change) => props.onMarkdown(change.markdown)}
            />
          </div>

          {author?.works}

          {(!author || entries.length > 0) && (
            <div className="tl-sub">
              {t("On the timeline")} · {entries.length}
              <span className="line" />
              <button
                type="button"
                className="inline-flex items-center gap-1 hover:text-foreground"
                onClick={props.onOpenTimeline}
              >
                <CalendarRange className="size-3" aria-hidden />
                {t("Open the timeline")}
              </button>
            </div>
          )}
          {entries.length === 0
            ? !author && (
                <p className="mt-2 text-[13px] text-muted-foreground">
                  {t("Nothing dated names them yet.")}
                </p>
              )
            : entries.map((entry) => (
                <TimelineRow
                  key={entry.key}
                  entry={entry}
                  actions={props.actions}
                  compact
                />
              ))}

          {(!author || contents.sources.length > 0) && (
            <div className="tl-sub">
              {t("Sources that name them")} · {contents.sources.length}
              <span className="line" />
            </div>
          )}
          {contents.sources.map(({ item, highlights }) => (
            <button
              type="button"
              key={item.path}
              className="tl-src-row w-full text-left hover:bg-accent"
              onClick={() => props.onOpenItem(item.path)}
            >
              <KindIcon
                kind={item.kind}
                className="size-4 flex-none text-muted-foreground"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {metaOf(item)}
                </span>
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {highlights.length
                  ? tn(highlights.length, "{count} highlight", "{count} highlights")
                  : t("As a whole")}
              </span>
            </button>
          ))}
          {contents.notes.length > 0 && (
            <>
              <div className="tl-sub">
                {t("Your notes and thoughts")} · {contents.notes.length}
                <span className="line" />
              </div>
              {contents.notes.map((note) => (
                <button
                  type="button"
                  key={note.path}
                  className="tl-src-row w-full text-left hover:bg-accent"
                  onClick={() => props.onOpenItem(note.path)}
                >
                  <KindIcon
                    kind={note.kind}
                    className="size-4 flex-none text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1 truncate">{note.title}</span>
                </button>
              ))}
            </>
          )}
        </article>
      </div>
    </div>
  );
}

/** When someone lived, read from what you type: a span, or only a birth or death. */
function livedOf(typed: string): string | null {
  const text = typed.trim();
  const died =
    /^(?:died|d\.|†|overleden|gestorben|gest\.|mort en|morte en|murió en|murio en)\s*(.+)$/i.exec(
      text,
    );
  const born =
    /^(?:born|b\.|\*|geboren|geb\.|né en|née en|nació en|nacio en)\s*(.+)$/i.exec(text);
  const one = died ?? born;
  if (one) {
    const read = readTypedDate(one[1]);
    const date = read ? parseDate(read) : null;
    if (!date?.start) return null;
    return writeDate(
      died ? { start: null, end: date.start } : { start: date.start, end: null },
    );
  }
  return readTypedDate(text);
}
