import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mail,
  Newspaper,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  SOURCE_LANGUAGES,
  type FoundSource,
  type SourceCollection,
  type SourceCopy,
  type SourceDetails,
  type SourceLanguage,
  type SourceSearchResponse,
  type SourceType,
} from "@scholarkit/contracts";
import { formatBytes } from "@scholarkit/account-menu";
import { messageOf, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatNumber, t, tn } from "@scholarkit/i18n";
import type { SourceStore } from "@/lib/store";
import {
  COLLECTIONS,
  isOpenRights,
  languageText,
  rightsText,
  sourceDate,
  typeText,
} from "@/lib/sources";
import { Option, Popover } from "./FilterBar";

/** How long typing pauses before a search starts by itself. */
const SEARCH_PAUSE_MS = 500;
/** How long the choice rests on a source before its details are asked for. */
const DETAILS_PAUSE_MS = 200;

const TYPES: SourceType[] = ["book", "newspaper", "letter", "picture"];

interface Filters {
  from?: number;
  to?: number;
  language?: SourceLanguage;
  type?: SourceType;
  collection?: SourceCollection;
  scan?: "1";
}

/** What adding a source came to, for as long as the dialog is open. */
type Added = "adding" | "scan" | "added" | { problem: string };

export interface SourceTabProps {
  /** The open collections, through the account; absent without one. */
  sources?: SourceStore;
  /** Adds a source. Rejects with why not. `scan` settles once its scan is saved. */
  onAdd: (
    source: SourceDetails,
    withScan: boolean,
  ) => Promise<{ scan: Promise<void> | null }>;
  /** Whether the binder has the source with this address. */
  inBinder: (url: string) => boolean;
  onOpenLink: (url: string) => void;
}

const TYPE_ICONS = {
  book: BookOpen,
  newspaper: Newspaper,
  letter: Mail,
  picture: ImageIcon,
};

/** Shows the copies that open below the edge of the details. */
const bringIntoView = (list: HTMLElement | null) =>
  list?.scrollIntoView({ block: "nearest" });

const collectionLink = (collection: SourceCollection) =>
  collection === "europeana"
    ? t("Open at Europeana")
    : t("Open at the Internet Archive");

function Thumb({
  source,
  image,
  large = false,
}: {
  source: Pick<FoundSource, "type" | "image">;
  image: (path: string) => string;
  large?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const Icon = TYPE_ICONS[source.type];
  const size = large ? "h-36 w-[104px]" : "h-12 w-9";
  return source.image && !broken ? (
    <img
      src={image(source.image)}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={cn(
        size,
        "flex-none rounded-[3px] border bg-white object-cover object-top",
      )}
    />
  ) : (
    <span
      className={cn(
        size,
        "grid flex-none place-items-center rounded-[3px] border bg-muted text-muted-foreground",
      )}
    >
      <Icon className={large ? "size-6" : "size-4"} aria-hidden />
    </span>
  );
}

/** A filter above the results: its name, or what it is set to with a cross to take it off. */
function Chip({
  label,
  value,
  children,
  onClear,
}: {
  label: string;
  /** What it is set to; empty when it isn't. */
  value: string;
  /** What it opens. */
  children: (close: () => void) => ReactNode;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <span className="relative">
      <span
        className={cn(
          "inline-flex h-6 items-center rounded-full border text-xs",
          value
            ? "border-tint-edge bg-tint-soft font-medium text-tint-foreground"
            : "text-muted-foreground hover:bg-muted",
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          onClick={() => setOpen(!open)}
          className={cn(
            "inline-flex h-full items-center gap-1 pl-2.5",
            !value && "pr-2",
          )}
        >
          {value ? t("{filter}: {value}", { filter: label, value }) : label}
          {!value && <ChevronDown className="size-3" aria-hidden />}
        </button>
        {value && (
          <button
            type="button"
            aria-label={t("Remove filter {filter}", { filter: label })}
            onClick={() => {
              onClear();
              close();
            }}
            className="ml-0.5 grid size-5 place-items-center rounded-full"
          >
            <X className="size-3" aria-hidden />
          </button>
        )}
      </span>
      {open && <Popover onClose={close}>{children(close)}</Popover>}
    </span>
  );
}

function Period({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (from: number | undefined, to: number | undefined) => void;
}) {
  const [from, setFrom] = useState(String(filters.from ?? ""));
  const [to, setTo] = useState(String(filters.to ?? ""));
  const year = (text: string) => {
    const value = Number.parseInt(text, 10);
    return Number.isFinite(value) && value > 0 && value <= 2100 ? value : undefined;
  };
  const [first, last] = [year(from), year(to)];
  const backwards = first !== undefined && last !== undefined && first > last;
  const apply = () => {
    if (!backwards) onChange(first, last);
  };
  const field = (
    label: string,
    value: string,
    placeholder: string,
    set: (value: string) => void,
    focus = false,
  ) => (
    <label className="flex flex-col gap-1 text-2xs text-muted-foreground">
      {label}
      <input
        autoFocus={focus}
        inputMode="numeric"
        value={value}
        placeholder={placeholder}
        onChange={(event) => set(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          // The dialog's form would add the chosen source.
          event.preventDefault();
          apply();
        }}
        className="filter-input w-20 text-xs text-foreground"
      />
    </label>
  );
  return (
    <div className="p-1">
      <div className="flex items-end gap-2">
        {field(t("From"), from, "1500", setFrom, true)}
        {field(t("To"), to, "1700", setTo)}
        <button
          type="button"
          disabled={backwards}
          onClick={apply}
          className="h-7 rounded-md border bg-background px-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
        >
          {t("Apply")}
        </button>
      </div>
      {backwards && (
        <p className="mt-1 text-2xs text-destructive">
          {t("The period ends before it starts.")}
        </p>
      )}
    </div>
  );
}

const periodText = ({ from, to }: Filters) => {
  if (from !== undefined && to !== undefined)
    return from === to ? String(from) : `${from}–${to}`;
  if (from !== undefined) return t("{year} or later", { year: from });
  if (to !== undefined) return t("{year} or earlier", { year: to });
  return "";
};

/** The scan as a file to add, or why it can't be and where to read it. */
function ScanRow({
  source,
  chosen,
  onChoose,
  onOpenLink,
}: {
  source: SourceDetails;
  chosen: boolean;
  onChoose: (chosen: boolean) => void;
  onOpenLink: (url: string) => void;
}) {
  const { scan, readAt } = source;
  if (scan)
    return (
      <label className="mt-3 flex items-center gap-2.5 rounded-md border p-2.5 text-xs">
        <span className="grid size-8 flex-none place-items-center rounded bg-tint-soft text-tint-foreground">
          <FileText className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {
              {
                book: t("Add the scan of this book"),
                newspaper: t("Add the scan of this newspaper"),
                letter: t("Add the scan of this manuscript"),
                picture: t("Add this picture"),
              }[source.type]
            }
          </span>
          <span className="block text-muted-foreground">
            {[
              scan.extension.slice(1).replace("jpg", "jpeg").toUpperCase(),
              source.pages &&
                scan.kind === "pdf" &&
                tn(source.pages, "{count} page", "{count} pages"),
              scan.bytes && formatBytes(scan.bytes, { formatNumber }),
            ]
              .filter(Boolean)
              .join(", ")}
          </span>
        </span>
        <input
          type="checkbox"
          checked={chosen}
          onChange={(event) => onChoose(event.target.checked)}
          className="size-4 flex-none accent-primary"
        />
      </label>
    );
  return (
    <div className="mt-3 flex items-center gap-2.5 rounded-md border border-dashed p-2.5 text-xs">
      <span className="grid size-8 flex-none place-items-center rounded bg-muted text-muted-foreground">
        <Link2 className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="font-medium">
          {source.noScan === "too-large"
            ? t("Scan can’t be added: it’s larger than 50 MB")
            : source.noScan === "no-file"
              ? t("Scan can’t be added: the collection has no file of it")
              : ({
                  "in-copyright": t("Scan can’t be added: in copyright"),
                  "cc-nc": t("Scan can’t be added: not for commercial use"),
                  restricted: t("Scan can’t be added: its use is restricted"),
                }[source.rights as string] ??
                t("Scan can’t be added: its rights aren’t stated"))}
        </p>
        <button
          type="button"
          onClick={() => onOpenLink(readAt.url)}
          className="inline-flex items-center gap-0.5 text-left font-medium text-tint-foreground hover:underline"
        >
          {readAt.name === COLLECTIONS["internet-archive"]
            ? t("Read it at the Internet Archive")
            : t("Read it at {place}", { place: readAt.name })}
          <ArrowUpRight className="size-3 flex-none" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/**
 * Find a source, in Add to binder: old books, newspapers, letters and pictures from open
 * collections. The results are on the left, the chosen one with its details on the right. The
 * dialog stays open after adding one, so you can add several.
 */
export function SourceTab({ sources, onAdd, inBinder, onOpenLink }: SourceTabProps) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>({});
  /** The search the results are of. */
  const [searched, setSearched] = useState<string | null>(null);
  const [found, setFound] = useState<SourceSearchResponse | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<"search" | "more" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** The collections the server searches, known after the first answer. */
  const [collections, setCollections] = useState<SourceCollection[]>([]);
  const [chosen, setChosen] = useState(0);
  /** Another copy or volume picked in the details; null for the one in the list. */
  const [copy, setCopy] = useState<string | null>(null);
  const [copiesOpen, setCopiesOpen] = useState(false);
  const [known, setKnown] = useState<
    Record<string, SourceDetails | { problem: string }>
  >({});
  const [withScan, setWithScan] = useState(true);
  const [added, setAdded] = useState<Record<string, Added>>({});
  const list = useRef<HTMLUListElement>(null);
  // Only the latest search's answer counts: an earlier one can arrive after it.
  const latest = useRef(0);

  const words = query.trim();
  const key = JSON.stringify([words, filters]);
  const pending = words.length >= 3 && key !== searched && !problem;

  const search = async (next = 1) => {
    if (!sources || words.length < 3) return;
    const id = ++latest.current;
    setBusy(next > 1 ? "more" : "search");
    setProblem(null);
    try {
      const answer = await sources.search({ q: words, ...filters, page: next });
      if (id !== latest.current) return;
      setCollections(answer.collections);
      setPage(next);
      setSearched(key);
      if (next > 1 && found) {
        const seen = new Set(found.sources.map((source) => source.id));
        setFound({
          ...answer,
          sources: [
            ...found.sources,
            ...answer.sources.filter((source) => !seen.has(source.id)),
          ],
        });
      } else {
        setFound(answer);
        choose(0);
      }
    } catch (error) {
      if (id !== latest.current) return;
      if (next === 1) setFound(null);
      setProblem(messageOf(error));
    } finally {
      if (id === latest.current) setBusy(null);
    }
  };

  const choose = (index: number) => {
    setChosen(index);
    setCopy(null);
    setCopiesOpen(false);
    setWithScan(true);
  };

  // Searches by itself once typing pauses, or a filter changes. After a problem it waits for
  // Search or Enter.
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => void search(), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
    // search changes every render; the words and filters are what start a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, key]);

  const results = found?.sources ?? [];
  const entry = results[chosen];
  const id = copy ?? entry?.id;
  const looked = id ? known[id] : undefined;
  const details = looked && "id" in looked ? looked : null;

  useEffect(() => {
    if (!sources || !id || known[id]) return;
    let live = true;
    const timer = setTimeout(() => {
      sources.details(id).then(
        (answer) =>
          live &&
          setKnown((all) => ({
            ...all,
            [id]: answer ?? {
              problem: t("The collection doesn’t have this source any more."),
            },
          })),
        (error: unknown) =>
          live && setKnown((all) => ({ ...all, [id]: { problem: messageOf(error) } })),
      );
    }, DETAILS_PAUSE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [sources, id, known]);

  const mark = (source: string, state: Added) =>
    setAdded((all) => ({ ...all, [source]: state }));
  const state = id ? added[id] : undefined;
  const there = details ? inBinder(details.url) : false;

  const add = async () => {
    if (!details || there || state === "adding") return;
    const source = details;
    mark(source.id, "adding");
    try {
      const { scan } = await onAdd(source, withScan && source.scan !== null);
      if (!scan) return mark(source.id, "added");
      mark(source.id, "scan");
      // The source is in the binder; its scan can take a while, so you can go on.
      scan.then(
        () => mark(source.id, "added"),
        (error: unknown) => mark(source.id, { problem: messageOf(error) }),
      );
    } catch (error) {
      mark(source.id, { problem: messageOf(error) });
    }
  };

  const fresh = found !== null && key === searched;
  const move = (by: number) => {
    if (!results.length) return;
    const next = (chosen + by + results.length) % results.length;
    choose(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  if (!sources)
    return (
      <p className="text-[13px] text-muted-foreground">
        {t(
          "Sign in to your Scholarkit account to search open collections for old books, newspapers, letters and pictures.",
        )}
      </p>
    );

  const set = (change: Partial<Filters>) => {
    setProblem(null);
    setFilters((now) => ({ ...now, ...change }));
  };
  const pick = <T extends string>(
    options: T[],
    value: T | undefined,
    label: (option: T) => string,
    onPick: (option: T) => void,
    close: () => void,
  ) => (
    <div className="max-h-72 overflow-y-auto" role="menu">
      {options.map((option) => (
        <Option
          key={option}
          round
          on={option === value}
          onClick={() => {
            onPick(option);
            close();
          }}
        >
          {label(option)}
        </Option>
      ))}
    </div>
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // Enter searches new words; on the words just searched, it adds the chosen source.
        if (fresh && results.length) void add();
        else void search();
      }}
    >
      <div className="relative">
        <input
          autoFocus
          data-first-focus
          value={query}
          aria-label={t("Title, author or subject")}
          placeholder={t("Words from the title, the author or the subject")}
          onChange={(event) => {
            setQuery(event.target.value);
            setProblem(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              move(event.key === "ArrowDown" ? 1 : -1);
            }
          }}
          className="h-9 w-full rounded-md border bg-background pr-10 pl-2.5 text-[13px] outline-none focus:border-ring"
        />
        <button
          type="button"
          aria-label={busy === "search" ? t("Searching…") : t("Search")}
          title={t("Search")}
          className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-[5px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          disabled={words.length < 3}
          onClick={() => void search()}
        >
          {busy === "search" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Search className="size-4" aria-hidden />
          )}
        </button>
      </div>
      <div
        className="mt-2 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label={t("Filters")}
      >
        <Chip
          label={t("Period")}
          value={periodText(filters)}
          onClear={() => set({ from: undefined, to: undefined })}
        >
          {(close) => (
            <Period
              filters={filters}
              onChange={(from, to) => {
                set({ from, to });
                close();
              }}
            />
          )}
        </Chip>
        <Chip
          label={t("Language")}
          value={filters.language ? languageText(filters.language) : ""}
          onClear={() => set({ language: undefined })}
        >
          {(close) =>
            pick(
              [...SOURCE_LANGUAGES],
              filters.language,
              languageText,
              (language) => set({ language }),
              close,
            )
          }
        </Chip>
        <Chip
          label={t("Type")}
          value={filters.type ? typeText(filters.type) : ""}
          onClear={() => set({ type: undefined })}
        >
          {(close) =>
            pick(TYPES, filters.type, typeText, (type) => set({ type }), close)
          }
        </Chip>
        {collections.length > 1 && (
          <Chip
            label={t("Collection")}
            value={filters.collection ? COLLECTIONS[filters.collection] : ""}
            onClear={() => set({ collection: undefined })}
          >
            {(close) =>
              pick(
                collections,
                filters.collection,
                (name) => COLLECTIONS[name],
                (collection) => set({ collection }),
                close,
              )
            }
          </Chip>
        )}
        <button
          type="button"
          aria-pressed={filters.scan === "1"}
          onClick={() => set({ scan: filters.scan ? undefined : "1" })}
          className={cn(
            "inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-xs",
            filters.scan
              ? "border-tint-edge bg-tint-soft font-medium text-tint-foreground"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          {filters.scan && <Check className="size-3" aria-hidden />}
          {t("With a scan to add")}
        </button>
      </div>
      {found === null ? (
        <p
          role={problem ? "alert" : undefined}
          className={cn(
            "mt-2 min-h-4 text-xs",
            problem ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {problem ??
            t(
              "Search old books, newspapers, letters and pictures in open collections. Old spellings are found too.",
            )}
        </p>
      ) : (
        <div className="mt-2 grid h-[452px] max-h-[calc(100vh-17rem)] grid-cols-[1fr_340px] overflow-hidden rounded-md border max-md:grid-cols-1 max-md:grid-rows-2">
          <div className="min-h-0 overflow-y-auto border-r max-md:border-r-0 max-md:border-b">
            {results.length === 0 ? (
              <p className="p-3 text-xs text-muted-foreground">
                {t("No sources match. Try fewer words, or take a filter off.")}
              </p>
            ) : (
              <p className="px-3 pt-2 pb-1 text-2xs text-muted-foreground">
                {found.collections.length > 1
                  ? t("Sources from the Internet Archive and Europeana")
                  : t("Sources from the Internet Archive")}
              </p>
            )}
            {found.failed.map((name) => (
              <p
                key={name}
                className="mx-3 mb-1 flex items-center gap-1.5 text-2xs text-muted-foreground"
              >
                <TriangleAlert className="size-3 flex-none" aria-hidden />
                {t("{collection} didn’t answer, so its sources are missing here.", {
                  collection: COLLECTIONS[name],
                })}
              </p>
            ))}
            <ul ref={list} role="listbox" aria-label={t("Sources")}>
              {results.map((source, index) => (
                <li
                  key={source.id}
                  role="option"
                  aria-selected={index === chosen}
                  onClick={() => choose(index)}
                  className={cn(
                    "flex cursor-default gap-2.5 px-3 py-2",
                    index === chosen ? "bg-tint-soft" : "hover:bg-muted/60",
                  )}
                >
                  <Thumb source={source} image={sources.image} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[13px] leading-[1.35] font-medium">
                      {source.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {[
                        sourceDate(source),
                        source.authors
                          .slice(0, 3)
                          .map((name) => name.split(",")[0])
                          .join(", "),
                        source.copies.length
                          ? copiesText(source, source.copies)
                          : source.heldBy,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-2xs text-muted-foreground">
                      <span
                        className={cn(
                          "font-semibold",
                          isOpenRights(source.rights) && "text-success",
                        )}
                      >
                        {rightsText(source.rights)}
                      </span>
                      · {COLLECTIONS[source.collection]}
                      {inBinder(source.url) && (
                        <span className="ml-auto inline-flex items-center gap-0.5 font-medium text-tint-foreground">
                          <Check className="size-3" aria-hidden />
                          {t("In binder")}
                        </span>
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {found.more && fresh && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void search(page + 1)}
                className="flex h-8 w-full items-center justify-center gap-1.5 border-t text-xs font-medium text-tint-foreground hover:bg-muted disabled:opacity-60"
              >
                {busy === "more" && (
                  <Loader2 className="size-3 animate-spin" aria-hidden />
                )}
                {busy === "more" ? t("Searching…") : t("Show more")}
              </button>
            )}
          </div>
          {entry ? (
            <div className="flex min-h-0 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-2">
                <div className="flex gap-3">
                  <Thumb
                    key={id}
                    source={details ?? entry}
                    image={sources.image}
                    large
                  />
                  <div className="min-w-0">
                    <p
                      className="line-clamp-6 text-[13px] leading-[1.35] font-semibold"
                      title={(details ?? entry).title}
                    >
                      {(details ?? entry).title}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenLink((details ?? entry).url)}
                      className="mt-1.5 inline-flex items-center gap-0.5 text-xs font-medium text-tint-foreground hover:underline"
                    >
                      {collectionLink(entry.collection)}
                      <ArrowUpRight className="size-3" aria-hidden />
                    </button>
                  </div>
                </div>
                <Facts source={details ?? entry} />
                {details ? (
                  <ScanRow
                    source={details}
                    chosen={withScan}
                    onChoose={setWithScan}
                    onOpenLink={onOpenLink}
                  />
                ) : looked && "problem" in looked ? (
                  <p role="alert" className="mt-3 text-xs text-destructive">
                    {looked.problem}
                  </p>
                ) : (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                    {t("Looking for its scan…")}
                  </p>
                )}
                {entry.copies.length > 0 && (
                  <div className="mt-2 text-xs">
                    <button
                      type="button"
                      aria-expanded={copiesOpen}
                      onClick={() => setCopiesOpen(!copiesOpen)}
                      className="inline-flex items-center gap-1 font-medium text-tint-foreground"
                    >
                      <ChevronDown
                        className={cn("size-3", !copiesOpen && "-rotate-90")}
                        aria-hidden
                      />
                      {copiesText(entry, entry.copies)}
                    </button>
                    {copiesOpen && (
                      <ul className="mt-1" ref={bringIntoView}>
                        {[entry, ...entry.copies].map((one) => (
                          <li key={one.id}>
                            <button
                              type="button"
                              aria-pressed={one.id === id}
                              onClick={() => {
                                setCopy(one.id === entry.id ? null : one.id);
                                setWithScan(true);
                              }}
                              className={cn(
                                "flex w-full items-baseline gap-1.5 rounded px-1.5 py-1 text-left",
                                one.id === id ? "bg-tint-soft" : "hover:bg-muted",
                              )}
                            >
                              <span className="min-w-0 flex-1 truncate">
                                {[
                                  one.volume &&
                                    t("Volume {volume}", { volume: one.volume }),
                                  one.heldBy,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || COLLECTIONS[entry.collection]}
                              </span>
                              <span
                                className={cn(
                                  "flex-none text-2xs",
                                  isOpenRights(one.rights)
                                    ? "font-semibold text-success"
                                    : "text-muted-foreground",
                                )}
                              >
                                {rightsText(one.rights)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
              <div className="flex flex-none items-center justify-end gap-2 border-t p-3">
                <p
                  role="status"
                  className={cn(
                    "min-w-0 flex-1 text-xs",
                    typeof state === "object"
                      ? "text-destructive"
                      : "text-muted-foreground",
                  )}
                >
                  {typeof state === "object"
                    ? state.problem
                    : state === "scan"
                      ? t("Added. Its scan is on its way.")
                      : state === "added"
                        ? t("Added to your inbox.")
                        : ""}
                </p>
                <button
                  type="submit"
                  className={cn(PRIMARY_BUTTON, "flex-none")}
                  disabled={!details || !fresh || there || state === "adding"}
                >
                  {state === "adding"
                    ? t("Adding…")
                    : there
                      ? t("In binder")
                      : t("Add to binder")}
                </button>
              </div>
            </div>
          ) : (
            <div />
          )}
        </div>
      )}
      {found !== null && (
        <p
          role={problem ? "alert" : undefined}
          className={cn(
            "mt-2 text-xs",
            problem ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {problem ??
            t(
              "↑↓ to choose, Enter to add. This window stays open, so you can add several.",
            )}
        </p>
      )}
    </form>
  );
}

/** "4 copies", or "6 volumes" when each has its own number. */
function copiesText(source: FoundSource, copies: SourceCopy[]): string {
  const all = [source, ...copies];
  const volumes = new Set(all.map((one) => one.volume));
  return all.every((one) => one.volume) && volumes.size > 1
    ? tn(volumes.size, "{count} volume", "{count} volumes")
    : tn(all.length, "{count} copy", "{count} copies");
}

/** What is known about a source, one row each. */
function Facts({ source }: { source: FoundSource | SourceDetails }) {
  const rows: Array<[string, string]> = [
    [source.authors.length > 1 ? t("Authors") : t("Author"), source.authors.join("; ")],
    [t("Date"), sourceDate(source)],
    [t("Volume"), source.volume],
    [t("Published by"), source.publisher],
    [t("Language"), source.language && languageText(source.language)],
    [t("Held by"), source.heldBy],
  ];
  return (
    <dl className="mt-3 grid grid-cols-[5.5rem_1fr] gap-y-0.5 text-xs">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      <dt className="text-muted-foreground">{t("Rights")}</dt>
      <dd className={cn(isOpenRights(source.rights) && "font-medium text-success")}>
        {rightsText(source.rights)}
      </dd>
    </dl>
  );
}
