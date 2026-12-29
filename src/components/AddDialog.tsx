import {
  FileText,
  FolderClosed,
  Landmark,
  Library,
  Link2,
  Loader2,
  Mic,
  PenLine,
  Search,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import {
  betterPaperSearchOffer,
  paperSearchOffer,
  useUpgrade,
} from "@scholarkit/account-menu";
import {
  type ComponentProps,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DateField } from "@scholarkit/editor/components/DateField";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { ServerError } from "@scholarkit/editor/lib/account";
import {
  type FoundPaper,
  type PaperSearch,
} from "@scholarkit/editor/references/lookup";
import type { ZoteroItem, ZoteroLibrary } from "@scholarkit/editor/references/zotero";
import { typedLookup, urlOf } from "@/lib/items";
import { titleOfFile } from "@/lib/binder";
import {
  importTranscript,
  minutesOf,
  renameSpeakers,
  speakersOf,
  TRANSCRIPT_EXTENSIONS,
  type Turn,
} from "@/lib/transcript";
import { t, tn } from "@scholarkit/i18n";
import { BindersPanel } from "./BindersPanel";
import { SourceTab, type SourceTabProps } from "./SourceTab";
import { ZoteroPanel } from "./ZoteroPanel";

export type AddTab =
  "reference" | "find" | "source" | "binders" | "zotero" | "interview" | "note";

/** An interview to add: its name, when it took place, and its transcript's turns. */
export interface NewInterview {
  title: string;
  /** `YYYY-MM-DD`, or empty. */
  recorded: string;
  /** The turns, with each speaker under the name chosen for them. */
  turns: Turn[];
  /** Who speaks, in the order they first speak. */
  speakers: string[];
}

const LAST_TAB = "binder.add-tab";

/** The tab Add to binder opened on last time; Reference the first time. */
export function lastAddTab(): AddTab {
  try {
    const tab = localStorage.getItem(LAST_TAB);
    if (
      tab === "reference" ||
      tab === "find" ||
      tab === "source" ||
      tab === "binders" ||
      tab === "zotero" ||
      tab === "interview" ||
      tab === "note"
    )
      return tab;
  } catch {
    // Storage may be off.
  }
  return "reference";
}

function rememberTab(tab: AddTab) {
  try {
    localStorage.setItem(LAST_TAB, tab);
  } catch {
    // Storage may be off.
  }
}

/** What the Reference field holds, with the hint under it. */
function readReference(text: string, freePdfs: boolean) {
  const lookup = typedLookup(text);
  if (lookup)
    return {
      ok: true,
      hint: {
        doi: freePdfs
          ? t(
              "A DOI. Binder looks up the work, and a free PDF of it where there is one.",
            )
          : t("A DOI. Binder looks up the work."),
        isbn: t("An ISBN. Binder looks up the book at Open Library."),
        arxiv: t("An arXiv ID. Binder looks up the preprint."),
        pubmed: t("A PubMed ID. Binder looks up the article at PubMed."),
      }[lookup.kind],
    };
  if (urlOf(text) && !/\s/.test(text.trim()))
    return { ok: true, hint: t("A link. Binder adds the web page by its address.") };
  if (text.trim())
    return {
      ok: false,
      hint: t(
        "This isn't a link or an ID. Find a paper by its title in Find a paper, or keep a thought in Note.",
      ),
    };
  return { ok: false, hint: "" };
}

/**
 * Adds to the binder, in tabs: a reference by its link, DOI, ISBN,
 * arXiv or PubMed ID, or a file; a paper found by its title or authors;
 * an old book, newspaper, letter or picture from an open collection;
 * sources of your other binders;
 * works from Zotero; an interview from its transcript; a thought or a note.
 */
export function AddDialog({
  tab: initialTab,
  onAddText,
  onAddFiles,
  onAddThought,
  onOpenNote,
  searchPapers,
  keywords,
  paperSearchAccess,
  onAddPaper,
  sources,
  onAddSource,
  sourceInBinder,
  onOpenLink,
  binders,
  zoteroInBinder,
  onAddFromZotero,
  onAddInterview,
  onSettings,
  onPlans,
  onClose,
  freePdfs = false,
}: {
  tab: AddTab;
  /** Adds a link, a DOI, an ISBN, an arXiv or PubMed ID. Rejects with why not. */
  onAddText: (text: string) => Promise<void>;
  onAddFiles: (files: File[]) => void;
  /** Adds a thought to the inbox. */
  onAddThought: (text: string) => Promise<void>;
  /** Opens the text as a note, to write more. */
  onOpenNote: (text: string) => void;
  /** Searches OpenAlex through the account; absent without one. */
  searchPapers?: (q: string) => Promise<PaperSearch>;
  /** The binder's keywords, offered as searches. */
  keywords: string[];
  /** Asks, before any search, whether papers may be searched for. Rejects with the notice. */
  paperSearchAccess?: () => Promise<unknown>;
  /** Adds a paper a search found. Rejects with why not. */
  onAddPaper: (paper: FoundPaper) => Promise<void>;
  /** The open collections, through the account; absent without one. */
  sources?: SourceTabProps["sources"];
  onAddSource: SourceTabProps["onAdd"];
  sourceInBinder: SourceTabProps["inBinder"];
  onOpenLink: SourceTabProps["onOpenLink"];
  /** Your other binders, to add sources from; absent without an account. */
  binders?: Omit<ComponentProps<typeof BindersPanel>, "onClose">;
  zoteroInBinder: (library: string, key: string) => boolean;
  onAddFromZotero: (
    library: ZoteroLibrary,
    items: ZoteroItem[],
    options: { files: boolean },
  ) => Promise<{ added: number; withoutFile: number }>;
  /** Adds an interview from its transcript. Rejects with why not. */
  onAddInterview: (interview: NewInterview) => Promise<void>;
  /** Opens the settings on a section: Paper search or Sources. */
  onSettings: (section: string) => void;
  /** Opens the account's plans, where the app has an account. */
  onPlans?: () => void;
  onClose: () => void;
  /** Whether a DOI brings a free PDF along, where there is one. */
  freePdfs?: boolean;
}) {
  const [tab, setTab] = useState<AddTab>(
    initialTab === "binders" && !binders ? "reference" : initialTab,
  );
  const choose = (next: AddTab) => {
    setTab(next);
    rememberTab(next);
  };
  const tabs: Array<[AddTab, string, ReactNode]> = [
    ["reference", t("Reference"), <Link2 key="r" className="size-3.5" aria-hidden />],
    ["find", t("Find a paper"), <Search key="f" className="size-3.5" aria-hidden />],
    [
      "source",
      t("Find a source"),
      <Landmark key="s" className="size-3.5" aria-hidden />,
    ],
    ...(binders
      ? [
          [
            "binders",
            t("Your binders"),
            <FolderClosed key="b" className="size-3.5" aria-hidden />,
          ] satisfies [AddTab, string, ReactNode],
        ]
      : []),
    ["zotero", t("Zotero"), <Library key="z" className="size-3.5" aria-hidden />],
    ["interview", t("Interview"), <Mic key="i" className="size-3.5" aria-hidden />],
    ["note", t("Note"), <PenLine key="n" className="size-3.5" aria-hidden />],
  ];

  return (
    <Dialog title={t("Add to binder")} onClose={onClose}>
      <div
        className={
          tab === "source"
            ? "dialog-source"
            : tab === "binders"
              ? "dialog-binders"
              : "dialog-wider"
        }
      >
        <div
          role="tablist"
          aria-label={t("What to add")}
          className="mt-3 flex overflow-x-auto rounded-md bg-muted p-0.5 max-md:[&_svg]:hidden"
        >
          {tabs.map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => choose(id)}
              className={cn(
                "flex h-7 flex-auto items-center justify-center gap-1.5 rounded-[5px] px-1.5 text-[13px] whitespace-nowrap",
                tab === id
                  ? "bg-background font-medium text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="mt-3">
          {tab === "reference" && (
            <ReferenceTab
              onAddText={onAddText}
              onAddFiles={onAddFiles}
              onClose={onClose}
              freePdfs={freePdfs}
            />
          )}
          {tab === "find" && (
            <FindTab
              searchPapers={searchPapers}
              keywords={keywords}
              paperSearchAccess={paperSearchAccess}
              onAddPaper={onAddPaper}
              onSettings={() => onSettings("paper-search")}
              onPlans={onPlans}
              onClose={onClose}
            />
          )}
          {tab === "source" && (
            <SourceTab
              sources={sources}
              onAdd={onAddSource}
              inBinder={sourceInBinder}
              onOpenLink={onOpenLink}
            />
          )}
          {tab === "binders" && binders && (
            <BindersPanel {...binders} onClose={onClose} />
          )}
          {tab === "zotero" && (
            <ZoteroPanel
              inBinder={zoteroInBinder}
              onAdd={onAddFromZotero}
              onSettings={() => onSettings("sources")}
              onClose={onClose}
            />
          )}
          {tab === "interview" && (
            <InterviewTab onAddInterview={onAddInterview} onClose={onClose} />
          )}
          {tab === "note" && (
            <NoteTab
              onAddThought={onAddThought}
              onOpenNote={onOpenNote}
              onClose={onClose}
            />
          )}
        </div>
      </div>
    </Dialog>
  );
}

function Hint({
  problem,
  children,
}: {
  problem?: string | null;
  children?: ReactNode;
}) {
  return (
    <p
      className={cn(
        "mt-1 min-h-4 text-xs",
        problem ? "text-destructive" : "text-muted-foreground",
      )}
      role={problem ? "alert" : "status"}
    >
      {problem ?? children}
    </p>
  );
}

function ReferenceTab({
  onAddText,
  onAddFiles,
  onClose,
  freePdfs,
}: {
  onAddText: (text: string) => Promise<void>;
  onAddFiles: (files: File[]) => void;
  onClose: () => void;
  freePdfs: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const read = useMemo(() => readReference(text, freePdfs), [text, freePdfs]);

  const add = async () => {
    if (!read.ok || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await onAddText(text);
      onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  const addFiles = (files: File[]) => {
    if (!files.length) return;
    onAddFiles(files);
    onClose();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <input
        autoFocus
        data-first-focus
        value={text}
        aria-label={t("A link, DOI, ISBN, arXiv or PubMed ID")}
        placeholder={t("Paste a link, a DOI, an ISBN, or an arXiv or PubMed ID")}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(null);
        }}
        className="h-9 w-full rounded-md border bg-background px-2.5 text-[13px] outline-none focus:border-ring"
      />
      <Hint problem={problem}>{read.hint}</Hint>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOver(false);
          addFiles([...event.dataTransfer.files]);
        }}
        className={cn(
          "mt-2 rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground",
          over && "border-tint bg-tint-soft",
        )}
      >
        {t("Or drop a PDF or EPUB here, or")}{" "}
        <button
          type="button"
          className="font-medium text-tint-foreground hover:underline"
          onClick={() => picker.current?.click()}
        >
          {t("choose a file…")}
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          addFiles(files);
        }}
      />
      <div className="mt-3 flex justify-end">
        <button type="submit" className={PRIMARY_BUTTON} disabled={!read.ok || busy}>
          {busy ? t("Adding…") : t("Add")}
        </button>
      </div>
    </form>
  );
}

/** Why a search can't run, with what helps: plans, an own key, or waiting. */
function Stopped({
  error,
  onSettings,
  onPlans,
}: {
  error: ServerError;
  onSettings: () => void;
  onPlans?: () => void;
}) {
  const link = "font-medium text-tint-foreground underline-offset-2 hover:underline";
  const offerUpgrade = useUpgrade();
  const seePlans = offerUpgrade ? () => offerUpgrade(paperSearchOffer()) : onPlans;
  // Not having Plus isn't a fault: that notice reads as an offer, gray with the tint.
  const upgrade = error.code === "plus_needed";
  const Icon = upgrade ? Sparkles : TriangleAlert;
  return (
    <div
      role={upgrade ? "status" : "alert"}
      className={cn(
        "mt-2 flex gap-2 rounded-md p-3 text-xs",
        upgrade
          ? "border border-tint-edge bg-muted text-tint-foreground"
          : "bg-destructive/10 text-destructive",
      )}
    >
      <Icon className="mt-px size-3.5 flex-none" aria-hidden />
      <div>
        <p>{error.message}</p>
        {["plus_needed", "key_refused", "key_budget_used"].includes(error.code) && (
          <p className="mt-1">
            {error.code === "plus_needed" && seePlans && (
              <>
                <button type="button" className={link} onClick={seePlans}>
                  {t("See plans")}
                </button>
                {" · "}
              </>
            )}
            <button type="button" className={link} onClick={onSettings}>
              {error.code === "key_refused"
                ? t("Check your OpenAlex key")
                : t("Add your own OpenAlex key")}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

/** How long typing pauses before Find a paper searches by itself. */
const SEARCH_PAUSE_MS = 400;

function FindTab({
  searchPapers,
  keywords,
  paperSearchAccess,
  onAddPaper,
  onSettings,
  onPlans,
  onClose,
}: {
  searchPapers?: (q: string) => Promise<PaperSearch>;
  keywords: string[];
  paperSearchAccess?: () => Promise<unknown>;
  onAddPaper: (paper: FoundPaper) => Promise<void>;
  onSettings: () => void;
  onPlans?: () => void;
  onClose: () => void;
}) {
  const upgrade = useUpgrade();
  const betterPlans = upgrade ? () => upgrade(betterPaperSearchOffer()) : onPlans;
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState<string | null>(null);
  const [found, setFound] = useState<PaperSearch | null>(null);
  const [chosen, setChosen] = useState(0);
  const [busy, setBusy] = useState<"search" | "add" | null>(null);
  const [stopped, setStopped] = useState<ServerError | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  // Only the latest search's answer counts: an earlier one can arrive after it.
  const latest = useRef(0);

  const search = async (q: string) => {
    if (!searchPapers || q.length < 3 || busy === "add") return;
    const id = ++latest.current;
    setBusy("search");
    setProblem(null);
    try {
      const answer = await searchPapers(q);
      if (id !== latest.current) return;
      setStopped(null);
      setFound(answer);
      setSearched(q);
      setChosen(0);
    } catch (error) {
      if (id !== latest.current) return;
      setFound(null);
      if (error instanceof ServerError && error.status !== 0 && error.code !== "error")
        setStopped(error);
      else setProblem(messageOf(error));
    } finally {
      if (id === latest.current) setBusy(null);
    }
  };

  // Without Plus, Pro or an own key, the upgrade notice shows as the tab opens, not after a
  // first search. Other answers (signed out, offline) wait for a search to say so.
  useEffect(() => {
    if (!paperSearchAccess) return;
    let live = true;
    paperSearchAccess().catch((error: unknown) => {
      if (
        live &&
        error instanceof ServerError &&
        ["plus_needed", "search_off"].includes(error.code)
      )
        setStopped((now) => now ?? error);
    });
    return () => {
      live = false;
    };
  }, [paperSearchAccess]);

  // Searches by itself once typing pauses for SEARCH_PAUSE_MS. After a notice (no plan, a
  // refused key, too many searches) it waits for Search or Enter, so it doesn't ask again
  // and again for the same answer.
  const words = query.trim();
  // A search takes three characters.
  const searchable = keywords.filter((word) => word.length >= 3);
  const pending = words.length >= 3 && words !== searched && !stopped;
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => void search(words), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
    // search changes every render; the words are what start a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, words]);

  const add = async (paper: FoundPaper | undefined) => {
    if (!paper || busy) return;
    setBusy("add");
    setProblem(null);
    try {
      await onAddPaper(paper);
      onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(null);
    }
  };

  const works = found?.works ?? [];
  const fresh = searched !== null && query.trim() === searched;
  const move = (by: number) => {
    if (!works.length) return;
    const next = (chosen + by + works.length) % works.length;
    setChosen(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  if (!searchPapers)
    return (
      <p className="text-[13px] text-muted-foreground">
        {t(
          "Sign in to your Scholarkit account to search OpenAlex for papers by their title or authors.",
        )}
      </p>
    );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // Enter searches new words; on the words just searched, it adds the chosen paper.
        if (fresh && works.length) void add(works[chosen]);
        else void search(words);
      }}
    >
      <div className="relative">
        <input
          autoFocus
          data-first-focus
          value={query}
          aria-label={t("Title or authors")}
          placeholder={t("Words from the title, or the authors")}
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
        {/* Searching runs by itself as you type; the glass searches now. */}
        <button
          type="button"
          aria-label={busy === "search" ? t("Searching…") : t("Search")}
          title={t("Search")}
          className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-[5px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          disabled={query.trim().length < 3 || busy === "add"}
          onClick={() => void search(words)}
        >
          {busy === "search" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Search className="size-4" aria-hidden />
          )}
        </button>
      </div>
      {stopped ? (
        <Stopped error={stopped} onSettings={onSettings} onPlans={onPlans} />
      ) : found === null ? (
        <>
          {!words && searchable.length > 0 && (
            <div
              role="group"
              aria-label={t("Search for a keyword")}
              className="mt-2 flex flex-wrap gap-1.5"
            >
              {searchable.map((word) => (
                <button
                  key={word}
                  type="button"
                  className="ct-chip"
                  onClick={() => {
                    setQuery(word);
                    void search(word);
                  }}
                >
                  <Search className="size-3 text-muted-foreground" aria-hidden />
                  {word}
                </button>
              ))}
            </div>
          )}
          <Hint problem={problem}>
            {t("Search OpenAlex's 480 million works by their title or authors.")}
          </Hint>
        </>
      ) : (
        <>
          <div className="mt-2 overflow-hidden rounded-md border">
            {works.length === 0 ? (
              <p className="p-3 text-xs text-muted-foreground">
                {t(
                  "No papers match. Try other words from the title, or a family name.",
                )}
              </p>
            ) : (
              <>
                <p className="px-3 pt-2 pb-1 text-2xs text-muted-foreground">
                  {t("Papers from OpenAlex")}
                </p>
                <ul
                  ref={list}
                  role="listbox"
                  aria-label={t("Papers from OpenAlex")}
                  className="max-h-72 overflow-y-auto"
                >
                  {works.map((work, index) => (
                    <li
                      key={work.openAlexId || index}
                      role="option"
                      aria-selected={index === chosen}
                      onMouseEnter={() => setChosen(index)}
                      onClick={() => void add(work)}
                      className={cn(
                        "cursor-default px-3 py-1.5",
                        index === chosen && "bg-tint-soft",
                      )}
                    >
                      <span className="text-[13px] font-medium">{work.title}</span>
                      {work.freePdf && (
                        <span className="ml-1.5 text-2xs font-semibold text-success">
                          {t("Free PDF")}
                        </span>
                      )}
                      <span className="block truncate text-xs text-muted-foreground">
                        {[
                          work.author
                            .slice(0, 4)
                            .map((name) => name.split(",")[0])
                            .join(", ") + (work.author.length > 4 ? " et al." : ""),
                          work.year,
                          work.container,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
                {found.betterWithPro && betterPlans && (
                  <button
                    type="button"
                    onClick={betterPlans}
                    className="flex w-full items-center gap-1.5 border-t bg-muted px-3 py-2 text-left text-xs font-medium text-tint-foreground hover:underline"
                  >
                    <Sparkles className="size-3.5 flex-none" aria-hidden />
                    {t("Get better results with Pro")}
                  </button>
                )}
              </>
            )}
          </div>
          <Hint problem={problem} />
        </>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {works.length > 0 && t("↑↓ to choose, Enter to add")}
        </span>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={!fresh || !works.length || busy !== null}
          onClick={() => void add(works[chosen])}
        >
          {busy === "add" ? t("Adding…") : t("Add paper")}
        </button>
      </div>
    </form>
  );
}

function NoteTab({
  onAddThought,
  onOpenNote,
  onClose,
}: {
  onAddThought: (text: string) => Promise<void>;
  onOpenNote: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const add = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await onAddThought(text);
      onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <textarea
        autoFocus
        data-first-focus
        rows={5}
        value={text}
        aria-label={t("A thought")}
        placeholder={t("Write down a thought")}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void add();
          }
        }}
        className="w-full resize-none rounded-md border bg-background px-2.5 py-2 text-[13px] leading-normal outline-none focus:border-ring"
      />
      <Hint problem={problem}>
        {t("A short thought goes to your inbox. Open it as a note to write more.")}
      </Hint>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          className={BUTTON}
          onClick={() => {
            onOpenNote(text);
            onClose();
          }}
        >
          {t("Open as a note")}
        </button>
        <button
          type="submit"
          className={PRIMARY_BUTTON}
          disabled={!text.trim() || busy}
        >
          {busy ? t("Adding…") : t("Add to inbox")}
        </button>
      </div>
    </form>
  );
}

/** A transcript file read for import: its name, turns and who speaks in it. */
interface ReadTranscript {
  name: string;
  turns: Turn[];
  speakers: Array<{ name: string; turns: number }>;
  /** When the file was last changed, `YYYY-MM-DD`: a guess at when the interview was. */
  date: string;
}

const FIELD =
  "h-8 w-full rounded-md border bg-background px-2.5 text-[13px] outline-none focus:border-ring";

/** `YYYY-MM-DD` of a moment, in the computer's time zone. */
const dayOf = (time: number) => {
  const date = new Date(time);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

function InterviewTab({
  onAddInterview,
  onClose,
}: {
  onAddInterview: (interview: NewInterview) => Promise<void>;
  onClose: () => void;
}) {
  const [file, setFile] = useState<ReadTranscript | null>(null);
  const [title, setTitle] = useState("");
  const [recorded, setRecorded] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    setProblem(null);
    const extension = chosen.name.toLowerCase().slice(chosen.name.lastIndexOf("."));
    if (!TRANSCRIPT_EXTENSIONS.includes(extension)) {
      setProblem(t("Binder reads transcripts as .docx, .txt, .vtt or .srt files."));
      return;
    }
    try {
      const turns = importTranscript(
        chosen.name,
        new Uint8Array(await chosen.arrayBuffer()),
      );
      if (!turns.length) {
        setProblem(t("This file holds no text Binder can read as a transcript."));
        return;
      }
      const speakers = speakersOf(turns);
      setFile({
        name: chosen.name,
        turns,
        speakers,
        date: chosen.lastModified ? dayOf(chosen.lastModified) : "",
      });
      setNames(
        Object.fromEntries(speakers.map((speaker) => [speaker.name, speaker.name])),
      );
      const other = speakers[1]?.name;
      setTitle(
        speakers.length === 2 && other && !/\s\d+$/.test(other)
          ? t("Interview with {name}", { name: other })
          : titleOfFile(chosen.name),
      );
      setRecorded(chosen.lastModified ? dayOf(chosen.lastModified) : "");
    } catch {
      setProblem(t("This file can't be read. It may be damaged, or not a transcript."));
    }
  };

  const add = async () => {
    if (!file || !title.trim() || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const turns = renameSpeakers(file.turns, names);
      await onAddInterview({
        title: title.trim(),
        recorded: /^\d{4}-\d{2}-\d{2}$/.test(recorded) ? recorded : "",
        turns,
        speakers: speakersOf(turns).map((speaker) => speaker.name),
      });
      onClose();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const minutes = file ? minutesOf(file.turns) : null;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      {file ? (
        <div className="flex items-center gap-2.5 rounded-md border bg-muted px-3 py-2">
          <FileText className="size-4 flex-none text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground">
              {[
                minutes !== null && tn(minutes, "{count} min", "{count} min"),
                tn(file.turns.length, "{count} turn", "{count} turns"),
                tn(
                  file.speakers.length,
                  "{count} speaker found",
                  "{count} speakers found",
                ),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <button
            type="button"
            className="text-xs font-medium text-tint-foreground hover:underline"
            onClick={() => picker.current?.click()}
          >
            {t("Change")}
          </button>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOver(false);
            void read(event.dataTransfer.files[0]);
          }}
          className={cn(
            "rounded-md border border-dashed p-5 text-center text-xs text-muted-foreground",
            over && "border-tint bg-tint-soft",
          )}
        >
          <p>
            {t("Drop a transcript here, or")}{" "}
            <button
              type="button"
              autoFocus
              data-first-focus
              className="font-medium text-tint-foreground hover:underline"
              onClick={() => picker.current?.click()}
            >
              {t("choose a file…")}
            </button>
          </p>
          <p className="mt-1">
            {t(
              "Binder reads Word, text and subtitle files (.docx, .txt, .vtt, .srt) from Teams, Zoom, Otter and others.",
            )}
          </p>
        </div>
      )}
      <input
        ref={picker}
        type="file"
        hidden
        accept={TRANSCRIPT_EXTENSIONS.join(",")}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          void read(chosen);
        }}
      />
      {file && (
        <div className="mt-3 grid grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-2 text-[13px]">
          <label htmlFor="interview-title" className="text-muted-foreground">
            {t("Name")}
          </label>
          <input
            id="interview-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={FIELD}
          />
          <label htmlFor="interview-recorded" className="text-muted-foreground">
            {t("Recorded")}
          </label>
          <DateField
            id="interview-recorded"
            value={recorded}
            onChange={setRecorded}
            clearable
            className={cn(FIELD, "w-40")}
          />
          {file.speakers.length > 0 && (
            <>
              <span className="self-start pt-1.5 text-muted-foreground">
                {t("Who is who")}
              </span>
              <div className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-x-3 gap-y-1.5">
                {file.speakers.map((speaker) => (
                  <SpeakerRow
                    key={speaker.name}
                    speaker={speaker}
                    value={names[speaker.name] ?? ""}
                    onChange={(value) =>
                      setNames((now) => ({ ...now, [speaker.name]: value }))
                    }
                  />
                ))}
                <p className="col-span-2 text-xs text-muted-foreground">
                  {t("Use a code, not a name, to keep a participant anonymous.")}
                </p>
              </div>
            </>
          )}
        </div>
      )}
      <Hint problem={problem} />
      <div className="mt-2 flex justify-end">
        <button
          type="submit"
          className={PRIMARY_BUTTON}
          disabled={!file || !title.trim() || busy}
        >
          {busy ? t("Adding…") : t("Add interview")}
        </button>
      </div>
    </form>
  );
}

function SpeakerRow({
  speaker,
  value,
  onChange,
}: {
  speaker: { name: string; turns: number };
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <span className="truncate text-xs text-muted-foreground" title={speaker.name}>
        “{speaker.name}” · {tn(speaker.turns, "{count} turn", "{count} turns")}
      </span>
      <input
        aria-label={t("Name for {speaker}", { speaker: speaker.name })}
        value={value}
        placeholder={speaker.name}
        onChange={(event) => onChange(event.target.value)}
        className={FIELD}
      />
    </>
  );
}
