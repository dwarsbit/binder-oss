import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronRight,
  FilePlus2,
  Folder,
  Loader2,
  ScanBarcode,
  Search,
  Sparkles,
} from "lucide-react";
import {
  betterPaperSearchOffer,
  paperSearchOffer,
  useUpgrade,
} from "@scholarkit/account-menu";
import { ActionButton, Sheet, haptic } from "@scholarkit/mobile";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { ServerError } from "@scholarkit/editor/lib/account";
import type { FoundPaper, PaperSearch } from "@scholarkit/editor/references/lookup";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import type { BinderAdder } from "@/lib/phone-add";

/** How long typing pauses before Find a paper searches by itself. */
const SEARCH_PAUSE_MS = 400;

type Step = "start" | "find" | "note";

/**
 * Add to the binder on the phone (mock 5): a DOI, ISBN, arXiv or PubMed ID or a link, looked
 * up on our server, with its open-access PDF; a book's barcode; a paper found by its title or
 * authors; a PDF or EPUB from Files; or a note. What is added goes to the inbox.
 */
export function PhoneAdd({
  adder,
  searchPapers,
  scan,
  offline,
  onAdded,
  onClose,
}: {
  adder: BinderAdder;
  /** Finds papers by their title or authors; absent where the account can't. */
  searchPapers?: (q: string) => Promise<PaperSearch>;
  /** Scans a barcode with the camera: what it reads, or null when the person stopped. */
  scan?: () => Promise<string | null>;
  /** Lookups and files need a connection; a note doesn't. */
  offline?: boolean;
  /** Shows the item just added. */
  onAdded: (path: string) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>("start");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const files = useRef<HTMLInputElement>(null);

  const run = async (work: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const path = await work();
      if (path) {
        haptic("success");
        onAdded(path);
      }
    } catch (error) {
      haptic("error");
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const addText = (value: string) =>
    run(async () => {
      if (offline) throw new Error(t("Connect to the internet to look this up."));
      return adder.add(await adder.prepare(value));
    });

  const scanBook = () =>
    run(async () => {
      const read = await scan?.();
      if (!read) return null;
      if (offline) throw new Error(t("Connect to the internet to look this up."));
      return adder.add(await adder.prepare(read));
    });

  if (step === "find")
    return (
      <Sheet title={t("Find a paper")} onClose={onClose}>
        <FindPaper
          searchPapers={searchPapers}
          offline={offline}
          onAdd={(paper) =>
            adder.addPaper(paper).then((path) => {
              haptic("success");
              onAdded(path);
            })
          }
        />
        <button
          type="button"
          className="phone-link mt-2"
          onClick={() => setStep("start")}
        >
          {t("Back")}
        </button>
      </Sheet>
    );

  if (step === "note")
    return (
      <Sheet
        title={t("Write a note")}
        onClose={onClose}
        action={
          <button
            type="button"
            className="phone-link font-semibold"
            disabled={!text.trim() || busy}
            onClick={() => void run(() => adder.addNote(text))}
          >
            {t("Add")}
          </button>
        }
      >
        <textarea
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={t("Note")}
          placeholder={t(
            "A thought, a question, a quote. The first line is its title.",
          )}
          className="phone-input binder-phone-new-note"
        />
        {problem && (
          <p className="phone-problem mt-2" role="alert">
            {problem}
          </p>
        )}
      </Sheet>
    );

  return (
    <Sheet title={t("Add to the binder")} onClose={onClose}>
      <p className="phone-sheet-sub">
        {t("We look up the details and an open-access PDF.")}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) void addText(text);
        }}
      >
        <input
          className="phone-input"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setProblem(null);
          }}
          aria-label={t("DOI, ISBN or link")}
          placeholder={t("DOI, ISBN or link")}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          inputMode="url"
        />
        <ActionButton
          type="submit"
          state={busy ? "busy" : "idle"}
          busyLabel={t("Adding…")}
          disabled={!text.trim()}
        >
          {t("Add")}
        </ActionButton>
      </form>
      {problem && (
        <p className="phone-problem mt-3" role="alert">
          {problem}
        </p>
      )}
      <ul className="phone-list binder-phone-add-list">
        {scan && (
          <li>
            <Row icon={<ScanBarcode />} onClick={() => void scanBook()} disabled={busy}>
              {t("Scan a book's barcode")}
            </Row>
          </li>
        )}
        <li>
          <Row icon={<Search />} onClick={() => setStep("find")} disabled={busy}>
            {t("Find a paper")}
          </Row>
        </li>
        <li>
          <Row icon={<Folder />} onClick={() => files.current?.click()} disabled={busy}>
            {t("PDF or EPUB from Files")}
          </Row>
        </li>
        <li>
          <Row
            icon={<FilePlus2 />}
            onClick={() => {
              setText("");
              setProblem(null);
              setStep("note");
            }}
            disabled={busy}
          >
            {t("Write a note")}
          </Row>
        </li>
      </ul>
      <input
        ref={files}
        type="file"
        hidden
        accept=".pdf,.epub,application/pdf,application/epub+zip"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void run(() => {
            if (offline)
              throw new Error(
                t("Connect to the internet to add a file to the binder."),
              );
            return adder.addFile(file);
          });
        }}
      />
    </Sheet>
  );
}

function Row({
  icon,
  onClick,
  disabled,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="phone-row binder-phone-add-row"
      onClick={onClick}
      disabled={disabled}
    >
      <span className="binder-phone-add-icon" aria-hidden>
        {icon}
      </span>
      <span className="flex-1">{children}</span>
      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
    </button>
  );
}

/** Find a paper: OpenAlex's works by their title or authors, through our server. */
function FindPaper({
  searchPapers,
  offline,
  onAdd,
}: {
  searchPapers?: (q: string) => Promise<PaperSearch>;
  offline?: boolean;
  onAdd: (paper: FoundPaper) => Promise<void>;
}) {
  const upgrade = useUpgrade();
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState<string | null>(null);
  const [found, setFound] = useState<PaperSearch | null>(null);
  const [busy, setBusy] = useState<"search" | number | null>(null);
  const [stopped, setStopped] = useState<ServerError | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Only the latest search's answer counts: an earlier one can arrive after it.
  const latest = useRef(0);

  const search = async (q: string) => {
    if (!searchPapers || q.length < 3) return;
    const id = ++latest.current;
    setBusy("search");
    setProblem(null);
    try {
      const answer = await searchPapers(q);
      if (id !== latest.current) return;
      setStopped(null);
      setFound(answer);
      setSearched(q);
    } catch (error) {
      if (id !== latest.current) return;
      setFound(null);
      setSearched(q);
      if (error instanceof ServerError && error.status !== 0 && error.code !== "error")
        setStopped(error);
      else setProblem(messageOf(error));
    } finally {
      if (id === latest.current) setBusy(null);
    }
  };

  const words = query.trim();
  const pending = words.length >= 3 && words !== searched && !stopped && !offline;
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => void search(words), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
    // search changes every render; the words are what start a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, words]);

  const add = async (paper: FoundPaper, index: number) => {
    if (busy !== null) return;
    setBusy(index);
    setProblem(null);
    try {
      await onAdd(paper);
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(null);
    }
  };

  if (!searchPapers)
    return (
      <p className="phone-sheet-sub">
        {t(
          "Sign in to your Scholarkit account to search OpenAlex for papers by their title or authors.",
        )}
      </p>
    );

  const works = found?.works ?? [];
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void search(words);
        }}
      >
        <label className="binder-phone-search binder-phone-find">
          {busy === "search" ? (
            <Loader2 className="animate-spin" aria-hidden />
          ) : (
            <Search aria-hidden />
          )}
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setProblem(null);
            }}
            aria-label={t("Title or authors")}
            placeholder={t("Words from the title, or the authors")}
            enterKeyHint="search"
          />
        </label>
      </form>
      {offline ? (
        <p className="phone-sheet-sub mt-3">
          {t("Connect to the internet to search for papers.")}
        </p>
      ) : stopped ? (
        <div
          role={stopped.code === "plus_needed" ? "status" : "alert"}
          className={cn(
            "binder-phone-stopped",
            stopped.code === "plus_needed" && "binder-phone-offer",
          )}
        >
          <p>{stopped.message}</p>
          {stopped.code === "plus_needed" && upgrade && (
            <button
              type="button"
              className="phone-link"
              onClick={() => upgrade(paperSearchOffer())}
            >
              {t("See plans")}
            </button>
          )}
        </div>
      ) : found === null ? (
        <p className="phone-sheet-sub mt-3">
          {problem ??
            t("Search OpenAlex's 480 million works by their title or authors.")}
        </p>
      ) : works.length === 0 ? (
        <p className="phone-sheet-sub mt-3">
          {t("No papers match. Try other words from the title, or a family name.")}
        </p>
      ) : (
        <>
          <ul
            className="phone-list binder-phone-add-list"
            aria-label={t("Papers from OpenAlex")}
          >
            {works.map((work, index) => (
              <li key={work.openAlexId || index}>
                <button
                  type="button"
                  className="binder-phone-paper"
                  disabled={busy !== null}
                  onClick={() => void add(work, index)}
                >
                  <span className="binder-phone-item-title">{work.title}</span>
                  <span className="binder-phone-item-meta">
                    {[
                      work.author
                        .slice(0, 2)
                        .map((name) => name.split(",")[0])
                        .join(", ") + (work.author.length > 2 ? " et al." : ""),
                      work.year,
                      work.container,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {(work.freePdf || busy === index) && (
                    <span className="binder-phone-free">
                      {busy === index ? t("Adding…") : t("Free PDF")}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {found.betterWithPro && upgrade && (
            <button
              type="button"
              className="phone-link mt-1 inline-flex items-center gap-1.5"
              onClick={() => upgrade(betterPaperSearchOffer())}
            >
              <Sparkles className="size-4" aria-hidden />
              {t("Get better results with Pro")}
            </button>
          )}
          {problem && (
            <p className="phone-problem mt-2" role="alert">
              {problem}
            </p>
          )}
        </>
      )}
    </>
  );
}
