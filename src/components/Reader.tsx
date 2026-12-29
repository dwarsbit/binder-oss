import {
  BookOpen,
  CalendarPlus,
  CalendarRange,
  ArrowLeft,
  Check,
  Layers,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GripVertical,
  ListTree,
  ScanText,
  Search,
  Link2,
  Network,
  NotebookPen,
  Sparkles,
  TextQuote,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
  Pencil,
} from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@scholarkit/editor/lib/cn";
import { Select } from "@scholarkit/editor/components/Select";
import {
  AudioPlayer,
  type PlayerControls,
} from "@scholarkit/editor/components/AudioPlayer";
import { openExternal } from "@scholarkit/editor/lib/platform";
import { boxesOf, rangeOf, textMap } from "@/lib/dom-text";
import {
  CATEGORIES,
  RESPONSE,
  categoryLabel,
  oneLine,
  missingHighlights,
  placeMark,
  unitOf,
  type Category,
  type Highlight,
  type Unit,
} from "@/lib/highlights";
import {
  chapterHtml,
  chapterTexts,
  EpubError,
  openEpub,
  type EpubContentsEntry,
} from "@/lib/epub";
import {
  defaultTextLanguages,
  RecognizeError,
  recognizeText,
  scanStateOf,
  TEXT_LANGUAGES,
  textLanguagesLabel,
  type Recognizing,
  type ScanState,
} from "@/lib/ocr";
import { openPdf, pageContent, pageText, type PdfDocument } from "@/lib/pdf";
import { loadTextLanguages, saveTextLanguages } from "@/lib/prefs";
import {
  htmlPages,
  isEpub,
  isPaged,
  isPdf,
  isReadable,
  matchesIn,
  textOfBytes,
} from "@/lib/text";
import { keptArticle } from "@/lib/webpage";
import { formatTime, isTranscriptPath, readTranscript } from "@/lib/transcript";
import { TopicChip, TopicField, TopicPicker } from "./TopicPicker";
import type { Suggestion, Work } from "@/lib/debate";
import { DoesTag, workLabel, type ResponseChanges } from "./DebateParts";
import { EventDialog, type EventChanges } from "./EventDialog";
import { ResponseDialog } from "./ResponseDialog";
import { NameQuestions, type NameQuestion } from "./NameQuestions";
import { dateText, parseDate } from "@/lib/dates";
import { t } from "@scholarkit/i18n";
import type { Mark } from "@scholarkit/passages/margins";
import type { Numbering } from "@/lib/numbering";
import {
  numberId,
  NumbersBar,
  NumbersPanel,
  PassageJump,
  usePassageNumbers,
  type ReaderNumbering,
} from "./PassageNumbers";
import { PassageField, PlaceMark } from "./PlaceMark";

/** Where the reader goes: a page, a highlight, a passage, or a text to find. */
export interface ReaderTarget {
  page: number | null;
  highlight: string | null;
  find: string | null;
  /** The words of a passage, from a link the assistant wrote. */
  passage: string | null;
  /** A passage in the work's own numbers, such as `514a`: gone to once they are read. */
  ref?: string | null;
  /** Counts the requests: the same place asked for twice is gone to twice. */
  nonce: number;
}

/** What is found in the source: the query, and the match shown. */
interface Finding {
  query: string;
  /** The page of the match shown, and which match on that page it is. */
  page: number | null;
  nth: number;
}

/** A place to scroll to once its page is drawn. */
interface Pending {
  page: number | null;
  highlight: string | null;
  find: boolean;
}
/** A place asked for: each request has its own id, and is gone to once. */
type Request = Pending & { id: number };

/** Scrolls an element; outside the components, which only read the DOM. */
const scrollElement = (element: Element, top: number) => {
  element.scrollTop = top;
};

const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
/** The widest a page is drawn at 100%, in CSS pixels. */
const FIT_MAX = 860;

/** A highlight as drawn: a class of its own for proposed highlights and passages. */
type Marked = Highlight & { className?: string };

/** The id a passage from a link is drawn under. */
const PASSAGE = "passage";
/** Proposed highlights are drawn under their id with this before it. */
const PROPOSED = "proposed:";

const NO_MARKS: Mark[] = [];

/** Draws the highlights and what is found on one page of the source. */
function paintMarks(
  page: Element,
  textRoot: Element,
  highlights: Marked[],
  finding: Finding | null,
  pageNumber: number | null,
  numbers: Mark[] = NO_MARKS,
) {
  let layer = page.querySelector(":scope > .marks");
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "marks";
    page.prepend(layer);
    // Under the text, over the drawn page.
    const canvas = page.querySelector(":scope > canvas");
    if (canvas) canvas.after(layer);
  }
  layer.replaceChildren();
  const map = textMap(textRoot);
  const add = (range: Range | null, className: string, id?: string) => {
    if (!range) return;
    boxesOf(range, page).forEach((box) => {
      const mark = document.createElement("div");
      mark.className = className;
      mark.style.left = `${box.left}px`;
      mark.style.top = `${box.top}px`;
      mark.style.width = `${box.width}px`;
      mark.style.height = `${box.height}px`;
      if (id) mark.dataset.highlight = id;
      layer.append(mark);
    });
  };
  // The work's own numbers: a tint behind each, beside the text or in brackets in it.
  const inText = new Map<string, number>();
  for (const number of numbers) {
    if (number.page !== (pageNumber ?? 1)) continue;
    if (number.inline) {
      const nth = inText.get(number.read) ?? 0;
      inText.set(number.read, nth + 1);
      add(
        rangeOf(textRoot, `[${number.read}]`, nth, map),
        "number-mark",
        numberId(number),
      );
    } else if (number.box) {
      const mark = document.createElement("div");
      mark.className = "number-mark number-beside";
      mark.style.left = `${number.box.left * 100}%`;
      mark.style.top = `${number.box.top * 100}%`;
      mark.style.width = `${number.box.width * 100}%`;
      mark.style.height = `${number.box.height * 100}%`;
      mark.dataset.highlight = numberId(number);
      layer.append(mark);
    }
  }
  for (const highlight of highlights) {
    if (highlight.page !== pageNumber) continue;
    add(
      rangeOf(textRoot, highlight.text, 0, map),
      highlight.className ?? `hl-mark hl-${highlight.category}`,
      highlight.id,
    );
  }
  if (finding?.query) {
    for (let nth = 0; nth < 500; nth++) {
      const range = rangeOf(textRoot, finding.query, nth, map);
      if (!range) break;
      const current = finding.page === pageNumber && finding.nth === nth;
      add(range, current ? "hl-mark hl-find hl-find-current" : "hl-mark hl-find");
    }
  }
}

/** Scrolls to what `pending` asks for on a page just drawn; true when done. */
function reach(page: Element, pending: Pending): boolean {
  const target = pending.highlight
    ? page.querySelector(`.marks [data-highlight="${CSS.escape(pending.highlight)}"]`)
    : pending.find
      ? page.querySelector(".marks .hl-find-current")
      : null;
  if (target) {
    target.scrollIntoView({ block: "center" });
    if (pending.highlight) {
      const marks = page.querySelectorAll(
        `.marks [data-highlight="${CSS.escape(pending.highlight)}"]`,
      );
      for (const mark of marks) {
        mark.classList.remove("flash");
        void (mark as HTMLElement).offsetWidth;
        mark.classList.add("flash");
      }
    }
    return true;
  }
  return !pending.highlight && !pending.find;
}

interface SourceProps {
  bytes: ArrayBuffer;
  zoom: number;
  highlights: Marked[];
  finding: Finding | null;
  /** The work's own numbers on the pages, once checked. */
  numbers?: Mark[];
  /** Where to go, once: a page and maybe a highlight or the match shown. */
  request: Request | null;
  scroller: React.RefObject<HTMLDivElement | null>;
  onPage: (page: number) => void;
  onPages: (pages: number) => void;
  onError: (message: string) => void;
  /** A PDF once it is open, and null when it closes. */
  onDocument?: (doc: PdfDocument | null) => void;
  /** The room around a PDF's page, in pixels: less on a phone. */
  gutter?: number;
}

/** A PDF, page under page, drawn as the pages come into view. */
function PdfSource(props: SourceProps) {
  const { bytes, zoom, scroller, request, gutter = 48 } = props;
  const [doc, setDoc] = useState<PdfDocument | null>(null);
  const [sizes, setSizes] = useState<Array<{ width: number; height: number }>>([]);
  const [width, setWidth] = useState(0);
  const shells = useRef<Array<HTMLDivElement | null>>([]);
  const drawn = useRef(new Map<number, { scale: number; cancel: () => void }>());
  const near = useRef(new Set<number>());
  // The last request gone to, and the page a request waits on to be drawn.
  const done = useRef(0);
  const waiting = useRef<number | null>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    let cancelled = false;
    let opened: PdfDocument | null = null;
    openPdf(bytes)
      .then(async (loaded) => {
        opened = loaded;
        const found: Array<{ width: number; height: number }> = [];
        for (let n = 1; n <= loaded.numPages; n++) {
          const viewport = (await loaded.getPage(n)).getViewport({ scale: 1 });
          found.push({ width: viewport.width, height: viewport.height });
        }
        if (cancelled) return;
        // A new file, such as one with recognized text, draws every page again.
        for (const page of drawn.current.values()) page.cancel();
        drawn.current.clear();
        setSizes(found);
        setDoc(loaded);
        latest.current.onPages(loaded.numPages);
        latest.current.onDocument?.(loaded);
      })
      .catch(() => {
        if (!cancelled) latest.current.onError(t("This PDF can't be read."));
      });
    return () => {
      cancelled = true;
      latest.current.onDocument?.(null);
      void opened?.loadingTask.destroy();
    };
  }, [bytes]);

  // The page width follows the window.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scroller]);

  const widest = Math.max(1, ...sizes.map((size) => size.width));
  const fit = Math.min(Math.max(width - gutter, 200), FIT_MAX) / widest;
  const scale = fit * zoom;

  /** Draws a page: the picture, its text to select, and the marks. */
  const draw = useRef<(n: number) => void>(() => {});
  // Before the effects below, so a new scale draws with the new scale.
  useLayoutEffect(() => {
    draw.current = (n: number) => {
      const shell = shells.current[n - 1];
      if (!doc || !shell) return;
      const had = drawn.current.get(n);
      if (had?.scale === scale) return;
      had?.cancel();
      let cancelled = false;
      let task: { cancel: () => void } | null = null;
      drawn.current.set(n, {
        scale,
        cancel: () => {
          cancelled = true;
          task?.cancel();
        },
      });
      void (async () => {
        const page = await doc.getPage(n);
        if (cancelled) return;
        const lib = await import("pdfjs-dist");
        const viewport = page.getViewport({ scale });
        const dpr = window.devicePixelRatio || 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        const render = page.render({
          canvas,
          viewport,
          transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0],
        });
        task = render;
        const text = document.createElement("div");
        text.className = "textLayer";
        const layer = new lib.TextLayer({
          textContentSource: await pageContent(doc, n),
          container: text,
          viewport,
        });
        await Promise.all([render.promise, layer.render()]).catch(() => {
          cancelled = true;
        });
        if (cancelled) return;
        shell.replaceChildren(canvas, text);
        const { highlights, finding, request, numbers } = latest.current;
        paintMarks(shell, text, highlights, finding, n, numbers);
        if (request && request.id !== done.current && waiting.current === n) {
          if (reach(shell, request)) done.current = request.id;
        }
      })();
    };
  });

  const undraw = (n: number) => {
    drawn.current.get(n)?.cancel();
    drawn.current.delete(n);
    shells.current[n - 1]?.replaceChildren();
  };

  // Pages are drawn near the view and let go far from it.
  useEffect(() => {
    const root = scroller.current;
    if (!root || !doc) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const n = Number((entry.target as HTMLElement).dataset.page);
          if (entry.isIntersecting) {
            near.current.add(n);
            draw.current(n);
          } else {
            near.current.delete(n);
            undraw(n);
          }
        }
      },
      { root, rootMargin: "1500px 0px" },
    );
    for (const shell of shells.current) if (shell) observer.observe(shell);
    return () => observer.disconnect();
  }, [doc, sizes, scroller]);

  // A new zoom draws the pages in view again, keeping the place.
  const place = useRef<{ page: number; offset: number } | null>(null);
  useLayoutEffect(() => {
    const root = scroller.current;
    const kept = place.current;
    if (root && kept) {
      const shell = shells.current[kept.page - 1];
      if (shell)
        scrollElement(root, shell.offsetTop + kept.offset * shell.offsetHeight);
    }
    for (const n of near.current) draw.current(n);
  }, [scale, scroller]);

  // The marks follow the highlights and what is found.
  useEffect(() => {
    for (const n of drawn.current.keys()) {
      const shell = shells.current[n - 1];
      const text = shell?.querySelector(".textLayer");
      if (shell && text)
        paintMarks(shell, text, props.highlights, props.finding, n, props.numbers);
    }
  }, [props.highlights, props.finding, props.numbers]);

  // Going to a page: there at once, then to the highlight or match once drawn.
  useEffect(() => {
    const root = scroller.current;
    if (!request || request.id === done.current || !root || !doc) return;
    const n = Math.min(Math.max(request.page ?? 1, 1), doc.numPages);
    const shell = shells.current[n - 1];
    if (!shell) return;
    if (drawn.current.get(n)?.scale === scale && shell.querySelector(".textLayer")) {
      if (reach(shell, request)) {
        done.current = request.id;
        return;
      }
    }
    // To the page; once it is drawn, the mark is centered.
    scrollElement(root, shell.offsetTop - 16);
    if (!request.highlight && !request.find) done.current = request.id;
    else waiting.current = n;
  }, [request, doc, scroller, scale]);

  // The page in view is the one across the middle of the window.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const onScroll = () => {
      const line = root.scrollTop + root.clientHeight / 2;
      let page = 1;
      for (let i = 0; i < shells.current.length; i++) {
        const shell = shells.current[i];
        if (shell && shell.offsetTop <= line) page = i + 1;
      }
      const shell = shells.current[page - 1];
      if (shell)
        place.current = {
          page,
          offset: (root.scrollTop - shell.offsetTop) / Math.max(1, shell.offsetHeight),
        };
      latest.current.onPage(page);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, [scroller]);

  if (!doc)
    return (
      <p className="p-6 text-[13px] text-muted-foreground">{t("Opening the PDF…")}</p>
    );
  return (
    <div className="pdf-pages">
      {sizes.map((size, i) => (
        <div
          key={i}
          ref={(element) => {
            shells.current[i] = element;
          }}
          className="pdf-page"
          data-page={i + 1}
          aria-label={t("Page {number}", { number: i + 1 })}
          style={
            {
              width: `${Math.floor(size.width * scale)}px`,
              height: `${Math.floor(size.height * scale)}px`,
              "--total-scale-factor": scale,
              "--scale-round-x": "1px",
              "--scale-round-y": "1px",
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** A kept web page, as text to read. */
function HtmlSource(props: SourceProps) {
  const { bytes, zoom, highlights, finding, request } = props;
  const done = useRef(0);
  const page = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  const kept = useMemo(() => keptArticle(new TextDecoder().decode(bytes)), [bytes]);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useLayoutEffect(() => {
    if (article.current) article.current.innerHTML = kept.html;
    latest.current.onPages(1);
    latest.current.onPage(1);
  }, [kept]);

  useEffect(() => {
    const shell = page.current;
    const text = article.current;
    if (!shell || !text) return;
    const paint = () => {
      paintMarks(
        shell,
        text,
        latest.current.highlights,
        latest.current.finding,
        null,
        latest.current.numbers,
      );
      const wanted = latest.current.request;
      if (wanted && wanted.id !== done.current && reach(shell, wanted))
        done.current = wanted.id;
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(text);
    return () => observer.disconnect();
  }, [kept, highlights, finding, zoom, request, props.numbers]);

  return (
    <div ref={page} className="html-page" style={{ fontSize: `${16 * zoom}px` }}>
      {/^https?:\/\//i.test(kept.url) && (
        <p className="html-source">
          {t("Kept from")}{" "}
          <a
            href={kept.url}
            onClick={(event) => {
              event.preventDefault();
              openExternal(kept.url);
            }}
          >
            {kept.url.replace(/^https?:\/\//, "")}
          </a>
        </p>
      )}
      <article
        ref={article}
        className="html-article"
        onClick={(event) => {
          const link = (event.target as Element).closest("a[href]");
          if (!link) return;
          event.preventDefault();
          const href = link.getAttribute("href");
          if (href && window.getSelection()?.isCollapsed) openExternal(href);
        }}
      />
    </div>
  );
}

/**
 * An interview's transcript, turn under turn: the time, who speaks and what they say, with the
 * topics of its highlighted passages next to each turn. A turn is a "page" at its time.
 */
function TranscriptSource(
  props: SourceProps & {
    onOpenTopic?: (topic: string) => void;
    /** With a recording: a time plays from there. */
    onPlayFrom?: (seconds: number) => void;
    /** Where the recording is, while it plays. */
    playing?: number | null;
  },
) {
  const { bytes, zoom, highlights, finding, request } = props;
  const done = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const turns = useMemo(
    () => readTranscript(new TextDecoder().decode(bytes)).turns,
    [bytes],
  );
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useLayoutEffect(() => {
    latest.current.onPages(0);
    latest.current.onPage(1);
  }, [turns]);

  useEffect(() => {
    const shell = root.current;
    if (!shell) return;
    const paint = () => {
      for (const words of shell.querySelectorAll<HTMLElement>(".turn-words")) {
        const text = words.querySelector(".turn-text");
        const at = words.dataset.time;
        if (text)
          paintMarks(
            words,
            text,
            latest.current.highlights,
            latest.current.finding,
            at === undefined || at === "" ? null : Number(at),
          );
      }
      const wanted = latest.current.request;
      if (wanted && wanted.id !== done.current) {
        if (reach(shell, wanted)) done.current = wanted.id;
        else if (wanted.page !== null && !wanted.highlight && !wanted.find) {
          shell
            .querySelector(`[data-page="${wanted.page}"]`)
            ?.scrollIntoView({ block: "start" });
          done.current = wanted.id;
        }
      }
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(shell);
    return () => observer.disconnect();
  }, [turns, highlights, finding, zoom, request]);

  /** The topics of the highlights in a turn, each once. */
  const topicsIn = (time: number | null, text: string) => {
    const words = oneLine(text);
    return [
      ...new Set(
        highlights
          .filter(
            (h) =>
              !h.className &&
              h.page === time &&
              h.topics?.length &&
              words.includes(oneLine(h.text)),
          )
          .flatMap((h) => h.topics ?? []),
      ),
    ];
  };

  if (!turns.length)
    return (
      <p className="p-6 text-[13px] text-muted-foreground">
        {t("This transcript has no text yet.")}
      </p>
    );
  return (
    <div ref={root} className="transcript" style={{ fontSize: `${15 * zoom}px` }}>
      {turns.map((turn, index) => {
        const topics = topicsIn(turn.time, turn.text);
        const next = turns.slice(index + 1).find((later) => later.time !== null);
        const playing =
          props.playing != null &&
          turn.time !== null &&
          props.playing >= turn.time &&
          (next?.time == null || props.playing < next.time);
        return (
          <div
            key={index}
            className={playing ? "turn turn-playing" : "turn"}
            data-page={turn.time === null ? undefined : turn.time}
          >
            {turn.time !== null && props.onPlayFrom ? (
              <button
                type="button"
                className="turn-time"
                title={t("Listen from {time}", { time: formatTime(turn.time) })}
                onClick={() => props.onPlayFrom?.(turn.time!)}
              >
                {formatTime(turn.time)}
              </button>
            ) : (
              <span className="turn-time">
                {turn.time === null ? "" : formatTime(turn.time)}
              </span>
            )}
            <div className="turn-words" data-time={turn.time === null ? "" : turn.time}>
              {turn.speaker && <p className="turn-speaker">{turn.speaker}</p>}
              <p className="turn-text">{turn.text}</p>
            </div>
            <div className="turn-topics">
              {topics.map((topic) => (
                <TopicChip
                  key={topic}
                  name={topic}
                  small
                  onOpen={
                    props.onOpenTopic ? () => props.onOpenTopic?.(topic) : undefined
                  }
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Where a chapter of an EPUB leads on: the one before it, and the one after. */
function ChapterTurn({
  chapter,
  titles,
  onChapter,
}: {
  chapter: number;
  titles: string[];
  onChapter: (chapter: number) => void;
}) {
  const before = chapter > 1 ? chapter - 1 : null;
  const after = chapter < titles.length ? chapter + 1 : null;
  if (!before && !after) return null;
  const name = (n: number) => titles[n - 1] || t("Chapter {number}", { number: n });
  return (
    <nav className="epub-turn" aria-label={t("Chapters")}>
      {before ? (
        <button type="button" onClick={() => onChapter(before)}>
          <ChevronLeft className="size-3.5 flex-none" aria-hidden />
          <span className="truncate">{name(before)}</span>
        </button>
      ) : (
        <span />
      )}
      {after && (
        <button type="button" className="justify-end" onClick={() => onChapter(after)}>
          <span className="truncate">{t("Next: {title}", { title: name(after) })}</span>
          <ChevronRight className="size-3.5 flex-none" aria-hidden />
        </button>
      )}
    </nav>
  );
}

/** What the reader's bar shows of an EPUB: its chapters and its table of contents. */
export interface BookOutline {
  titles: string[];
  contents: EpubContentsEntry[];
}

/** An EPUB, one chapter at a time, as text to read. */
function EpubSource(
  props: SourceProps & { onOutline: (outline: BookOutline) => void },
) {
  const { bytes, zoom, highlights, finding, request, scroller } = props;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const book = useMemo(() => {
    try {
      return openEpub(bytes);
    } catch (error) {
      return error instanceof EpubError && error.reason === "locked" ? "locked" : null;
    }
  }, [bytes]);
  const [chapter, setChapter] = useState(() => Math.max(request?.page ?? 1, 1));
  const done = useRef(0);
  const page = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);

  useEffect(() => {
    if (book === "locked")
      latest.current.onError(
        t("This book is locked with DRM, so Binder can't open it."),
      );
    else if (!book) latest.current.onError(t("This EPUB can't be read."));
    else {
      latest.current.onPages(book.chapters.length);
      latest.current.onOutline({
        titles: book.chapters.map((c) => c.title),
        contents: book.contents,
      });
    }
  }, [book]);

  // The chapter shown, with its images from the book.
  const shown = useMemo(() => {
    if (!book || book === "locked") return null;
    const urls: string[] = [];
    const html = chapterHtml(book, chapter, {
      image: (path, type) => {
        const url = URL.createObjectURL(
          new Blob([book.files[path] as BlobPart], { type }),
        );
        urls.push(url);
        return url;
      },
    });
    return { html, urls };
  }, [book, chapter]);
  useEffect(
    () => () => shown?.urls.forEach((url) => URL.revokeObjectURL(url)),
    [shown],
  );

  const turn = setChapter;

  // A place asked for in another chapter: that chapter first.
  const [seenRequest, setSeenRequest] = useState<number | null>(null);
  if (request && request.id !== seenRequest && book && book !== "locked") {
    setSeenRequest(request.id);
    const wanted = Math.min(Math.max(request.page ?? chapter, 1), book.chapters.length);
    if (wanted !== chapter) setChapter(wanted);
  }

  useLayoutEffect(() => {
    if (article.current) article.current.innerHTML = shown?.html ?? "";
    const root = scroller.current;
    if (root) scrollElement(root, 0);
    latest.current.onPage(chapter);
  }, [shown, chapter, scroller]);

  useEffect(() => {
    const shell = page.current;
    const text = article.current;
    if (!shell || !text) return;
    const paint = () => {
      paintMarks(
        shell,
        text,
        latest.current.highlights,
        latest.current.finding,
        chapter,
        latest.current.numbers,
      );
      const wanted = latest.current.request;
      if (
        wanted &&
        wanted.id !== done.current &&
        (wanted.page ?? chapter) === chapter &&
        reach(shell, wanted)
      )
        done.current = wanted.id;
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(text);
    return () => observer.disconnect();
  }, [shown, chapter, highlights, finding, zoom, request, props.numbers]);

  if (!book || book === "locked") return null;
  return (
    <div
      ref={page}
      className="html-page epub-page"
      data-page={chapter}
      style={{ fontSize: `${17 * zoom}px` }}
    >
      <article
        ref={article}
        className="html-article"
        onClick={(event) => {
          const link = (event.target as Element).closest("a");
          if (!link || !window.getSelection()?.isCollapsed) return;
          const inBook = Number(link.getAttribute("data-chapter"));
          const href = link.getAttribute("href");
          if (inBook) {
            event.preventDefault();
            turn(inBook);
          } else if (href) {
            event.preventDefault();
            openExternal(href);
          }
        }}
      />
      <ChapterTurn
        chapter={chapter}
        titles={book.chapters.map((c) => c.title)}
        onChapter={turn}
      />
    </div>
  );
}

/** The table of contents of an EPUB, in the reader's bar. */
function ContentsMenu({
  outline,
  chapter,
  onChapter,
}: {
  outline: BookOutline;
  chapter: number;
  onChapter: (chapter: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);
  const entries = outline.contents.length
    ? outline.contents
    : outline.titles.map((title, i) => ({ title, chapter: i + 1, depth: 0 }));
  const name = (n: number) =>
    outline.titles[n - 1] || t("Chapter {number}", { number: n });
  // The entry of the chapter shown: the last one that opens it or a chapter before it.
  const current = entries.reduce<number>(
    (found, entry, i) => (entry.chapter <= chapter ? i : found),
    -1,
  );
  return (
    <div ref={box} className="relative min-w-0 flex-none">
      <button
        type="button"
        className={cn("contents-button", open && "bg-muted")}
        aria-expanded={open}
        aria-haspopup="menu"
        title={t("Contents")}
        onClick={() => setOpen((was) => !was)}
      >
        <ListTree className="size-3.5 flex-none" aria-hidden />
        <span className="truncate">{name(chapter)}</span>
        <ChevronDown className="size-3 flex-none" aria-hidden />
      </button>
      {open && (
        <div className="contents-menu" role="menu" aria-label={t("Contents")}>
          <p className="contents-heading">{t("Contents")}</p>
          {entries.map((entry, i) => (
            <button
              key={i}
              type="button"
              role="menuitem"
              className={cn(i === current && "current")}
              style={{ paddingLeft: `${8 + entry.depth * 14}px` }}
              onClick={() => {
                setOpen(false);
                onChapter(entry.chapter);
              }}
            >
              <span className="truncate">{entry.title || name(entry.chapter)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Above a scanned PDF: the offer to recognize its text, the progress while
 * it runs, and once done, a word that recognized text has mistakes.
 */
function ScanBar({
  doc,
  bytes,
  onSave,
  background,
  readOnServer,
}: {
  doc: PdfDocument;
  bytes: ArrayBuffer;
  onSave: (bytes: Uint8Array) => Promise<void>;
  /** Whether Binder recognizes the text of scans by itself, in the background. */
  background: boolean;
  /** Our server read its text: it's added to the PDF as soon as it opens. */
  readOnServer: boolean;
}) {
  const [found, setFound] = useState<{ doc: PdfDocument; state: ScanState } | null>(
    null,
  );
  const state = found?.doc === doc ? found.state : null;
  const [languages, setLanguages] = useState(
    () => loadTextLanguages() ?? defaultTextLanguages(),
  );
  const [progress, setProgress] = useState<Recognizing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    void scanStateOf(doc)
      .then((next) => !cancelled && setFound({ doc, state: next }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [doc]);
  useEffect(() => () => stop.current?.abort(), []);

  const run = async (again: boolean) => {
    const controller = new AbortController();
    stop.current = controller;
    setError(null);
    setChoosing(false);
    saveTextLanguages(languages);
    setProgress({ done: 0, total: 0 });
    try {
      const out = await recognizeText(doc, bytes, {
        languages,
        again,
        date: new Date().toISOString().slice(0, 10),
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (out) await onSave(out);
      else if (!controller.signal.aborted)
        setError(t("Binder found no pages without text to recognize."));
    } catch (problem) {
      setError(
        problem instanceof RecognizeError
          ? problem.message
          : problem instanceof Error && /encrypt/i.test(problem.message)
            ? t("This PDF is protected, so Binder can't add text to it.")
            : t("The text wasn't recognized. {error}", {
                error: problem instanceof Error ? problem.message : String(problem),
              }),
      );
    } finally {
      if (stop.current === controller) stop.current = null;
      setProgress(null);
    }
  };

  // Search finds the server's text already; the PDF gets it to highlight.
  const started = useRef<PdfDocument | null>(null);
  useEffect(() => {
    if (!readOnServer || state?.kind !== "scan" || started.current === doc) return;
    started.current = doc;
    void run(false);
    // run is the same for the open document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnServer, state, doc]);

  if (!state || state.kind === "text") return null;
  const picker = (
    <span className="scan-language">
      {t("Language:")}
      <Select
        aria-label={t("Language")}
        value={languages}
        options={[
          ...[...new Set([defaultTextLanguages(), languages])].map((option) => ({
            value: option,
            label: textLanguagesLabel(option),
          })),
          ...TEXT_LANGUAGES.filter(
            (l) => l.code !== languages && l.code !== defaultTextLanguages(),
          ).map((l) => ({ value: l.code, label: t(l.name) })),
        ]}
        onChange={setLanguages}
      />
    </span>
  );
  return (
    <div className="scan-bar" role="status">
      <ScanText className="size-3.5 flex-none text-muted-foreground" aria-hidden />
      {progress ? (
        <>
          <span className="flex-none">
            {progress.total
              ? t("Recognizing the text… page {done} of {total}", {
                  done: Math.min(progress.done + 1, progress.total),
                  total: progress.total,
                })
              : t("Getting ready to recognize the text…")}
          </span>
          <span className="scan-progress" aria-hidden>
            <span
              style={{
                width: `${progress.total ? (100 * progress.done) / progress.total : 0}%`,
              }}
            />
          </span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {t("On this device. You can keep reading.")}
          </span>
          <button
            type="button"
            className="scan-button"
            onClick={() => stop.current?.abort()}
          >
            {t("Stop")}
          </button>
        </>
      ) : state.kind === "scan" || choosing ? (
        <>
          <span className="min-w-0 flex-1">
            {error ??
              (state.kind === "scan"
                ? background
                  ? t(
                      "This PDF is a scan. Binder recognizes its text in the background, so you can find and highlight it soon.",
                    )
                  : t(
                      "This PDF is a scan: its pages are pictures, so their text can't be found or highlighted yet.",
                    )
                : t("Recognize the text again, in another language if it needs one."))}
          </span>
          {picker}
          <button
            type="button"
            className={READ_BUTTON}
            onClick={() => void run(state.kind === "recognized")}
          >
            {background && state.kind === "scan"
              ? t("Recognize now")
              : t("Recognize the text")}
          </button>
          {choosing && (
            <button
              type="button"
              className="scan-button"
              onClick={() => setChoosing(false)}
            >
              {t("Cancel")}
            </button>
          )}
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 text-muted-foreground">
            {error ??
              t(
                "Text recognized from the scan. Check a quote against the page before you use it.",
              )}
          </span>
          <button
            type="button"
            className={LINK_BUTTON}
            onClick={() => setChoosing(true)}
          >
            {t("Recognize again…")}
          </button>
        </>
      )}
    </div>
  );
}

const READ_BUTTON =
  "inline-flex h-6 flex-none items-center gap-1.5 rounded-[5px] border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85";
const LINK_BUTTON =
  "inline-flex h-6 flex-none items-center gap-1 rounded-[5px] px-1.5 text-xs font-medium text-tint-foreground hover:bg-tint-soft";

/** What the reader needs to say what a passage does with another work of the binder. */
export interface Responding {
  /** The open source; null when it has no author. */
  from: Work | null;
  works: Work[];
  /** The work a link in a response names; null when it isn't in the binder. */
  find: (name: string) => Work | null;
  /** The work a passage most likely answers. */
  suggest: (text: string) => Suggestion | null;
  citation: (page: number | null, ref?: string) => string;
  onChange: (id: string, changes: ResponseChanges) => void;
  /** Keeps a proposed response with these changes. */
  onKeepAs: (id: string, changes: ResponseChanges) => void;
}

/** What a response does and to which work, on its card. */
function ResponseLine({
  highlight,
  find,
  onEdit,
}: {
  highlight: Highlight;
  find?: (name: string) => Work | null;
  onEdit?: (anchor: HTMLElement) => void;
}) {
  const { response } = highlight;
  if (!response) return null;
  const work = response.to ? find?.(response.to) : null;
  const to = work ? workLabel(work) : (response.to.split("/").pop() ?? "");
  const line = (
    <>
      <DoesTag does={response.does} to={to || undefined} />
      {work && (
        <span className="min-w-0 truncate text-muted-foreground">
          {work.item.title}
        </span>
      )}
    </>
  );
  return (
    <div className="pt-0.5 pl-4">
      {onEdit ? (
        <button
          type="button"
          className="flex max-w-full items-center gap-1.5 rounded text-xs hover:underline"
          title={t("Change response")}
          onClick={(event) => onEdit(event.currentTarget)}
        >
          {line}
        </button>
      ) : (
        <span className="flex max-w-full items-center gap-1.5 text-xs">{line}</span>
      )}
      {response.short && (
        <p className="pt-0.5 text-xs text-muted-foreground">{response.short}</p>
      )}
    </div>
  );
}

/** A highlight, an event or a response the assistant proposes: keep it, or dismiss it. */
function ProposedCard({
  highlight,
  unit,
  onOpen,
  onKeep,
  onDismiss,
  responding,
  topics,
}: {
  highlight: Highlight;
  unit: Unit;
  onOpen: () => void;
  onKeep: () => void;
  onDismiss: () => void;
  responding?: Responding;
  topics: string[];
}) {
  const [changing, setChanging] = useState<HTMLElement | null>(null);
  const dated = parseDate(highlight.date);
  const [keep, dismiss] = highlight.response
    ? [t("Keep response"), t("Dismiss response")]
    : dated
      ? [t("Keep event"), t("Dismiss event")]
      : [t("Keep highlight"), t("Dismiss highlight")];
  return (
    <li className={cn("highlight-card proposed-card", `card-${highlight.category}`)}>
      <div className="flex items-center gap-1 text-2xs text-muted-foreground">
        <span className={cn("category-dot", `dot-${highlight.category}`)} />
        <span className="px-1">{categoryLabel(highlight.category)}</span>
        <PlaceMark highlight={highlight} unit={unit} />
        <span className="flex-1" />
        {highlight.response && responding && (
          <button
            type="button"
            className="card-button"
            aria-label={t("Change response")}
            title={t("Change response")}
            onClick={(event) => setChanging(changing ? null : event.currentTarget)}
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
        )}
        <button
          type="button"
          className="card-button"
          aria-label={keep}
          title={keep}
          onClick={onKeep}
        >
          <Check className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          className="card-button"
          aria-label={dismiss}
          title={dismiss}
          onClick={onDismiss}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      {dated && (
        <div className="flex items-center gap-1 pt-0.5 pl-4 text-2xs text-muted-foreground">
          <CalendarRange
            className="size-3 flex-none text-tint-foreground"
            aria-hidden
          />
          <span className="font-medium text-foreground tabular-nums">
            {dateText(dated)}
          </span>
          {highlight.event && <span className="truncate">· {highlight.event}</span>}
        </div>
      )}
      <ResponseLine highlight={highlight} find={responding?.find} />
      <button type="button" className="highlight-text" onClick={onOpen}>
        {highlight.text}
      </button>
      {((highlight.people?.length ?? 0) > 0 || (highlight.places?.length ?? 0) > 0) && (
        <div className="flex flex-wrap items-center gap-1 pt-1 pl-4">
          {(highlight.people ?? []).map((name) => (
            <TopicChip key={`p:${name}`} kind="person" small name={name} />
          ))}
          {(highlight.places ?? []).map((name) => (
            <TopicChip key={`l:${name}`} kind="place" small name={name} />
          ))}
        </div>
      )}
      {changing && responding && (
        <ResponseDialog
          anchor={changing}
          from={responding.from}
          text={highlight.text}
          citation={responding.citation(highlight.page, highlight.ref)}
          response={highlight.response ?? null}
          topics={highlight.topics ?? []}
          works={responding.works}
          allTopics={topics}
          suggestion={null}
          onSave={(changes) => responding.onKeepAs(highlight.id, changes)}
          onClose={() => setChanging(null)}
        />
      )}
    </li>
  );
}

/** No highlight missing: one set for every render. */
const NONE_MISSING: ReadonlySet<string> = new Set();

/** One highlight in the side panel: drag it into the notes, or add it there. */
function HighlightCard({
  highlight,
  unit,
  missing = false,
  onOpen,
  onCategory,
  onRemove,
  onAddToNotes,
  dragData,
  readOnly = false,
  topics,
  onTopics,
  onOpenTopic,
  event,
  onOpenName,
  numbering,
  onPassage,
  editions,
  responding,
}: {
  /** What marking a response needs; absent where there is no debate view. */
  responding?: Responding;
  /** The numbering the highlight's passage is in, and what changes it. */
  numbering?: Numbering;
  onPassage?: (passage: string | null) => void;
  editions?: ReaderNumbering["editions"];
  /** What the event box needs; absent where the highlight can't change. */
  event?: {
    people: string[];
    places: string[];
    citation: string;
    onSave: (changes: EventChanges) => void;
  };
  onOpenName?: (kind: "person" | "place", name: string) => void;
  highlight: Highlight;
  unit: Unit;
  /** Whether the file hasn't got the highlight's text where it says. */
  missing?: boolean;
  onOpen: () => void;
  onCategory: (category: Category) => void;
  onRemove: () => void;
  onAddToNotes: () => void;
  /** Every topic in the binder. */
  topics: string[];
  /** Puts the highlight on these topics; absent where topics can't be changed. */
  onTopics?: (topics: string[]) => void;
  onOpenTopic?: (topic: string) => void;
  dragData: () => { html: string; text: string };
  /** The highlight shows with its category, and nothing changes it. */
  readOnly?: boolean;
}) {
  const [eventAnchor, setEventAnchor] = useState<HTMLElement | null>(null);
  const [answering, setAnswering] = useState<HTMLElement | null>(null);
  const card = useRef<HTMLLIElement>(null);
  const canAnswer = Boolean(responding) || highlight.category === "response";
  const dated = parseDate(highlight.date);
  return (
    <li
      ref={card}
      className={cn("highlight-card", `card-${highlight.category}`)}
      draggable
      onDragStart={(event) => {
        const data = dragData();
        event.dataTransfer.setData("text/html", data.html);
        event.dataTransfer.setData("text/plain", data.text);
        event.dataTransfer.effectAllowed = "copy";
      }}
    >
      <div className="flex items-center gap-1 text-2xs text-muted-foreground">
        <GripVertical className="drag-grip size-3 flex-none" aria-hidden />
        <Select
          className="category-select"
          aria-label={t("Category")}
          disabled={readOnly}
          value={highlight.category}
          options={(canAnswer ? [...CATEGORIES, RESPONSE] : CATEGORIES).map(
            (category) => ({
              value: category.id,
              label: categoryLabel(category.id),
              icon: <span className={cn("category-dot", `dot-${category.id}`)} />,
            }),
          )}
          onChange={(category) => {
            // A response says what it does and to what: the box asks for that first.
            if (category !== "response") onCategory(category);
            else if (responding && card.current) setAnswering(card.current);
          }}
        />
        <PlaceMark highlight={highlight} unit={unit}>
          {numbering && onPassage && !readOnly && (
            <PassageField
              passage={highlight.ref}
              numbering={numbering}
              onChange={onPassage}
            />
          )}
        </PlaceMark>
        <span className="flex-1" />
        {highlight.ref &&
          editions?.map((edition) => (
            <button
              key={edition.title}
              type="button"
              className="card-button"
              aria-label={t("Open {passage} in “{title}”", {
                passage: highlight.ref ?? "",
                title: edition.title,
              })}
              title={t("Open {passage} in “{title}”", {
                passage: highlight.ref ?? "",
                title: edition.title,
              })}
              onClick={() => edition.onOpen(highlight.ref ?? "")}
            >
              <BookOpen className="size-3.5" aria-hidden />
            </button>
          ))}
        {!readOnly && (
          <>
            {event && (
              <button
                type="button"
                className="card-button"
                aria-label={highlight.date ? t("Edit event") : t("Put on the timeline")}
                title={highlight.date ? t("Edit event") : t("Put on the timeline")}
                onClick={(click) =>
                  setEventAnchor(eventAnchor ? null : click.currentTarget)
                }
              >
                <CalendarPlus className="size-3.5" aria-hidden />
              </button>
            )}
            <button
              type="button"
              className="card-button"
              aria-label={t("Add to notes")}
              title={t("Add to notes")}
              onClick={onAddToNotes}
            >
              <TextQuote className="size-3.5" aria-hidden />
            </button>
            <button
              type="button"
              className="card-button hover:text-destructive"
              aria-label={t("Delete highlight")}
              title={t("Delete highlight")}
              onClick={onRemove}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          </>
        )}
      </div>
      {dated && (
        <div className="flex items-center gap-1 pt-0.5 pl-4 text-2xs text-muted-foreground">
          <CalendarRange
            className="size-3 flex-none text-tint-foreground"
            aria-hidden
          />
          <span className="font-medium text-foreground tabular-nums">
            {dateText(dated)}
          </span>
          {highlight.event && <span className="truncate">· {highlight.event}</span>}
        </div>
      )}
      <ResponseLine
        highlight={highlight}
        find={responding?.find}
        onEdit={
          responding && !readOnly
            ? (anchor) => setAnswering(answering ? null : anchor)
            : undefined
        }
      />
      <button type="button" className="highlight-text" onClick={onOpen}>
        {highlight.text}
      </button>
      {missing && (
        <p className="pt-0.5 pl-4 text-2xs text-muted-foreground">
          {t("Not found in this file")}
        </p>
      )}
      <TopicField
        small
        className="pt-1 pl-4"
        chosen={highlight.topics ?? []}
        topics={topics}
        onChange={readOnly ? undefined : onTopics}
        onOpen={onOpenTopic}
      />
      {((highlight.people?.length ?? 0) > 0 || (highlight.places?.length ?? 0) > 0) && (
        <div className="flex flex-wrap items-center gap-1 pt-1 pl-4">
          {(highlight.people ?? []).map((name) => (
            <TopicChip
              key={`p:${name}`}
              kind="person"
              small
              name={name}
              onOpen={onOpenName ? () => onOpenName("person", name) : undefined}
            />
          ))}
          {(highlight.places ?? []).map((name) => (
            <TopicChip
              key={`l:${name}`}
              kind="place"
              small
              name={name}
              onOpen={onOpenName ? () => onOpenName("place", name) : undefined}
            />
          ))}
        </div>
      )}
      {answering && responding && (
        <ResponseDialog
          anchor={answering}
          from={responding.from}
          text={highlight.text}
          citation={responding.citation(highlight.page, highlight.ref)}
          response={highlight.response ?? null}
          topics={highlight.topics ?? []}
          works={responding.works}
          allTopics={topics}
          suggestion={highlight.response ? null : responding.suggest(highlight.text)}
          onSave={(changes) => responding.onChange(highlight.id, changes)}
          onClose={() => setAnswering(null)}
          onRemove={highlight.response ? () => onCategory("quote") : undefined}
        />
      )}
      {eventAnchor && event && (
        <EventDialog
          anchor={eventAnchor}
          highlight={highlight}
          citation={event.citation}
          people={event.people}
          places={event.places}
          topics={topics}
          onSave={event.onSave}
          onClose={() => setEventAnchor(null)}
        />
      )}
    </li>
  );
}

export interface ReaderProps {
  title: string;
  /** The source file, as a path in the binder. */
  file: string;
  readBytes: (path: string) => Promise<ArrayBuffer | null>;
  /** An interview's recording: where to play it from, above the transcript. */
  recording?: string | null;
  highlights: Highlight[];
  /** A line under the bar that says where the reader was opened from. */
  notice?: React.ReactNode;
  /** Highlights the assistant proposes, to keep or dismiss. */
  proposed: Highlight[];
  onKeepProposed: (ids: string[] | "all") => void;
  onDismissProposed: (id: string) => void;
  /** Names on the proposed events that may be someone in the binder already. */
  nameQuestions?: NameQuestion[];
  onAddHighlight: (highlight: Omit<Highlight, "id">) => void;
  onChangeHighlight: (id: string, category: Category) => void;
  /** Every topic in the binder, for the topics on the highlights. */
  topics: string[];
  /** Puts a highlight on these topics. */
  onHighlightTopics?: (id: string, topics: string[]) => void;
  onOpenTopic?: (topic: string) => void;
  /** Marks what a passage does with another work; absent where there is no debate view. */
  responding?: Responding;
  /** Every person and place in the binder, for the event box. */
  people?: string[];
  places?: string[];
  /** Where a highlight is, as the timeline cites it: “Bakker 2011, p. 7”. */
  citation?: (highlight: Highlight) => string;
  /** Puts a highlight on the timeline, or changes it there. */
  onHighlightEvent?: (id: string, changes: EventChanges) => void;
  onOpenName?: (kind: "person" | "place", name: string) => void;
  onRemoveHighlight: (id: string) => void;
  /** A highlight as a quote with a link back, for the notes. */
  quoteOf: (highlight: Highlight) => { html: string; text: string };
  onAddToNotes: (highlight: Highlight) => void;
  target: ReaderTarget | null;
  /** The page on screen, as the reader scrolls; a source without pages stays on 1. */
  onPlace?: (page: number) => void;
  onBack: () => void;
  backLabel: string;
  /** A line under the highlights, such as whose the topics on them are. */
  highlightsNote?: string;
  /** The notes on the item, shown next to the source. */
  notes: React.ReactNode;
  /** Saves the source with recognized text in it; without it, a scan is only read. */
  onSaveFile?: (bytes: Uint8Array) => Promise<void>;
  /** Whether Binder recognizes the text of scans by itself, in the background. */
  recognizesScans?: boolean;
  /**
   * Our server read the scan's text, without places for its words: the
   * device adds the text to the PDF when it opens, so it can be highlighted.
   */
  scanReadOnServer?: boolean;
  /** At the end of the bar, such as the Ask button. */
  actions?: React.ReactNode;
  /**
   * The binder was shared with you to read: the source and its highlights show, and
   * selecting text offers only Ask.
   */
  readOnly?: boolean;
  /** Asks the assistant about a selection: its words, its page and where it is on screen. */
  onAsk?: (selection: {
    text: string;
    page: number | null;
    left: number;
    top: number;
  }) => void;
  /** Maps the argument in a selection, in the notes next to the source. */
  onMapArgument?: (selection: { text: string; page: number | null }) => void;
  /** A claim of an argument map waits for its source: its number, as "(3)". */
  linking?: string | null;
  /** Makes a selection the source of the claim that waits for one. */
  onLink?: (selection: { text: string; page: number | null }) => void;
  /**
   * On a phone: the source fills the screen, without the highlights and notes beside it, find
   * or zoom; a selection offers its menu under it, clear of the system's own.
   */
  phone?: boolean;
  /** The numbers the work is cited by; absent when it is cited by its pages. */
  numbering?: ReaderNumbering;
  /** Puts a selection in the item's notes as a quote, without highlighting it. */
  onQuote?: (selection: { text: string; page: number | null }) => void;
}

/** A source to read and highlight, with the highlights and notes next to it. */
export function Reader(props: ReaderProps) {
  const { file, readBytes, highlights, proposed, target } = props;
  // The passage a link from the assistant's writing opened, marked until another is.
  const [passage, setPassage] = useState<{ page: number | null; text: string } | null>(
    null,
  );
  const marks = useMemo<Marked[]>(
    () => [
      ...highlights,
      ...proposed.map((h) => ({
        ...h,
        id: PROPOSED + h.id,
        className: `hl-mark hl-proposed hl-${h.category}`,
      })),
      ...(passage
        ? [
            {
              id: PASSAGE,
              category: "quote" as const,
              page: passage.page,
              text: passage.text,
              className: "hl-mark hl-passage",
            },
          ]
        : []),
    ],
    [highlights, proposed, passage],
  );
  const [bytes, setBytes] = useState<{ file: string; data: ArrayBuffer | null } | null>(
    null,
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const onPlace = useEffectEvent((at: number) => props.onPlace?.(at));
  useEffect(() => {
    if (pages > 0) onPlace(page);
  }, [page, pages]);
  const [query, setQuery] = useState(target?.find ?? "");
  const [texts, setTexts] = useState<string[] | null>(null);
  // In a transcript, the time of each turn whose text `texts` holds.
  const [turnTimes, setTurnTimes] = useState<Array<number | null>>([]);
  const [current, setCurrent] = useState(0);
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    /** The selection's lower edge, for the Ask menu under it. */
    bottom: number;
    text: string;
    page: number | null;
  } | null>(null);
  const [request, setRequest] = useState<Request | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const findInput = useRef<HTMLInputElement>(null);
  const player = useRef<PlayerControls>(null);
  // Where an interview's recording is, to the second, once it plays.
  const [playing, setPlaying] = useState<number | null>(null);
  const pdf = isPdf(file);
  const epub = isEpub(file);
  const paged = isPaged(file);
  const transcript = isTranscriptPath(file);
  const unit = unitOf(file);
  // The passage a topic is being chosen for, in a transcript: the topic makes it a highlight.
  const [topicFor, setTopicFor] = useState<{
    anchor: HTMLElement;
    text: string;
    page: number | null;
  } | null>(null);
  const [outline, setOutline] = useState<BookOutline | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PdfDocument | null>(null);

  useEffect(() => {
    let current = true;
    readBytes(file).then(
      (data) => current && setBytes({ file, data }),
      () => current && setBytes({ file, data: null }),
    );
    return () => {
      current = false;
    };
  }, [file, readBytes]);
  const data = bytes?.file === file ? bytes.data : undefined;
  const numbers = usePassageNumbers({
    file,
    data,
    doc: pdfDoc,
    source: props.numbering,
    highlights,
  });
  const [checking, setChecking] = useState(false);

  // The highlights the file doesn't have where they say, as after the file was replaced.
  const marksKey = highlights
    .map((h) => `${h.id}:${h.page ?? ""}:${h.text}`)
    .join("\n");
  const checks =
    Boolean(data) && !transcript && isReadable(file) && highlights.length > 0;
  const [checked, setChecked] = useState<{ key: string; missing: Set<string> } | null>(
    null,
  );
  const checkKey = `${file}\n${marksKey}`;
  const missing = checks && checked?.key === checkKey ? checked.missing : NONE_MISSING;
  useEffect(() => {
    if (!checks || !data) return;
    let cancelled = false;
    textOfBytes(file, data).then(
      (pages) =>
        !cancelled &&
        setChecked({ key: checkKey, missing: missingHighlights(highlights, pages) }),
      () => {},
    );
    return () => {
      cancelled = true;
    };
    // The highlights by what they say and where (the key), not by the array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checks, data, checkKey]);

  // The text of every page, for finding: read once, when first asked for.
  useEffect(() => {
    if (!query.trim() || texts || !data) return;
    let cancelled = false;
    void (async () => {
      if (epub) {
        if (!cancelled) setTexts(chapterTexts(openEpub(data)));
        return;
      }
      if (transcript) {
        const turns = readTranscript(new TextDecoder().decode(data)).turns;
        if (!cancelled) {
          setTurnTimes(turns.map((turn) => turn.time));
          setTexts(turns.map((turn) => turn.text));
        }
        return;
      }
      if (!pdf) {
        if (!cancelled) setTexts(htmlPages(new TextDecoder().decode(data)));
        return;
      }
      const doc = await openPdf(data);
      const found: string[] = [];
      for (let n = 1; n <= doc.numPages && !cancelled; n++)
        found.push(await pageText(doc, n));
      void doc.loadingTask.destroy();
      if (!cancelled) setTexts(found);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [query, texts, data, pdf, epub, transcript]);

  const matches = useMemo(() => {
    if (!texts || !query.trim()) return [];
    return texts.flatMap((text, i) =>
      matchesIn(text, query).map((_, nth) => ({
        page: transcript ? (turnTimes[i] ?? null) : paged ? i + 1 : null,
        nth,
      })),
    );
  }, [texts, query, paged, transcript, turnTimes]);
  const shownMatch = matches.length ? Math.min(current, matches.length - 1) : -1;
  const finding = useMemo<Finding | null>(
    () =>
      query.trim()
        ? {
            query: query.trim(),
            page: shownMatch >= 0 ? matches[shownMatch].page : null,
            nth: shownMatch >= 0 ? matches[shownMatch].nth : -1,
          }
        : null,
    [query, matches, shownMatch],
  );

  const go = (next: Pending) =>
    setRequest((current) => ({ ...next, id: (current?.id ?? 0) + 1 }));

  // A place asked for from outside: a link in a note, or a search result.
  const [seenTarget, setSeenTarget] = useState<number | null>(null);
  if (target && target.nonce !== seenTarget) {
    setSeenTarget(target.nonce);
    if (target.find) {
      setQuery(target.find);
      setCurrent(0);
    }
    if (target.passage) setPassage({ page: target.page, text: target.passage });
    go({
      page: target.page,
      highlight:
        target.highlight && highlights.some((h) => h.id === target.highlight)
          ? target.highlight
          : target.passage
            ? PASSAGE
            : null,
      find: Boolean(target.find),
    });
  }

  const showMatch = (index: number) => {
    if (!matches.length) return;
    const at = (index + matches.length) % matches.length;
    setCurrent(at);
    go({ page: matches[at].page, highlight: null, find: true });
  };
  /** Goes to one of the work's own numbers, and clears the find box. */
  const goNumber = (mark: Mark) => {
    setQuery("");
    go({ page: paged ? mark.page : null, highlight: numberId(mark), find: false });
  };
  const typedPassage = query.trim() ? numbers.find(query) : null;
  const [jumping, setJumping] = useState(true);
  // A passage asked for from outside, once the numbers are read.
  const [passageSeen, setPassageSeen] = useState<number | null>(null);
  const wanted = target?.ref && target.nonce !== passageSeen ? target.ref : null;
  if (wanted && target && numbers.marks.length) {
    setPassageSeen(target.nonce);
    const mark = numbers.find(wanted);
    if (mark) goNumber(mark);
  }
  // The first match is shown once the pages' text is read.
  const matchKey = matches.length ? `${query}|${matches.length}` : "";
  const [shownKey, setShownKey] = useState("");
  if (matchKey && matchKey !== shownKey && !(typedPassage && jumping)) {
    setShownKey(matchKey);
    go({ page: matches[0].page, highlight: null, find: true });
  }

  // Cmd/Ctrl + F finds in the source.
  useEffect(() => {
    const focus = () => {
      findInput.current?.focus();
      findInput.current?.select();
    };
    window.addEventListener("binder:find-in-source", focus);
    return () => window.removeEventListener("binder:find-in-source", focus);
  }, []);

  // A selection in the source offers the categories.
  const offer = () => {
    const selection = window.getSelection();
    const root = scroller.current;
    if (!selection || selection.isCollapsed || !root || !selection.rangeCount) {
      setMenu(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    const text = oneLine(selection.toString());
    if (text.length < 2) return;
    const start =
      range.startContainer instanceof Element
        ? range.startContainer
        : range.startContainer.parentElement;
    const shell = start?.closest<HTMLElement>("[data-page]");
    const rect = range.getBoundingClientRect();
    setMenu({
      x: Math.min(Math.max(rect.left + rect.width / 2, 140), window.innerWidth - 140),
      y: rect.top,
      bottom: rect.bottom,
      text,
      page:
        (paged || transcript) && shell?.dataset.page !== undefined
          ? Number(shell.dataset.page)
          : null,
    });
  };

  // On a phone, a selection is made and changed with its handles, without a pointer up: the
  // menu follows the selection once it rests.
  const offerLater = useRef(offer);
  useEffect(() => {
    offerLater.current = offer;
  });
  useEffect(() => {
    if (!props.phone) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => offerLater.current(), 350);
    };
    document.addEventListener("selectionchange", changed);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", changed);
    };
  }, [props.phone]);

  /** The selection a response is being made of. */
  const [answering, setAnswering] = useState<{
    anchor: DOMRect;
    text: string;
    page: number | null;
    suggestion: Suggestion | null;
  } | null>(null);
  const highlight = (category: Category) => {
    if (!menu) return;
    props.onAddHighlight({ category, page: menu.page, text: menu.text });
    window.getSelection()?.removeAllRanges();
    setMenu(null);
  };

  const sorted = useMemo(
    () =>
      highlights
        .map((h, order) => ({ h, order }))
        .sort((a, b) => (a.h.page ?? 0) - (b.h.page ?? 0) || a.order - b.order)
        .map(({ h }) => h),
    [highlights],
  );

  const zoomBy = (step: number) => {
    const at = ZOOMS.findIndex((z) => z >= zoom - 0.001);
    setZoom(ZOOMS[Math.min(Math.max((at < 0 ? 4 : at) + step, 0), ZOOMS.length - 1)]);
    setMenu(null);
  };

  // Before they are checked too, while the panel asks about them.
  const shownNumbers = numbers.checked || checking ? numbers.marks : undefined;
  const pagePassage = paged ? numbers.ofPage(page) : null;

  return (
    <div className="reader" data-phone={props.phone || undefined}>
      <div className="reader-bar" onPointerDown={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="grid size-6 flex-none place-items-center rounded-md hover:bg-muted hover:text-foreground"
          aria-label={props.backLabel}
          title={props.backLabel}
          onClick={props.onBack}
        >
          <ArrowLeft className="size-3.5" aria-hidden />
        </button>
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">
          {props.title}
        </span>
        <div className="reader-find">
          <Search className="size-3.5 flex-none text-muted-foreground" aria-hidden />
          <input
            ref={findInput}
            value={query}
            placeholder={t("Find in source")}
            aria-label={t("Find in source")}
            onChange={(event) => {
              setQuery(event.target.value);
              setCurrent(0);
              setJumping(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && typedPassage && jumping) {
                event.preventDefault();
                goNumber(typedPassage);
              } else if (event.key === "Enter") {
                event.preventDefault();
                showMatch(shownMatch + (event.shiftKey ? -1 : 1));
              } else if (event.key === "Escape") {
                setQuery("");
              }
            }}
          />
          {typedPassage && jumping && (
            <PassageJump
              text={query.trim()}
              place={paged ? placeMark(unit, typedPassage.page) : ""}
              matches={texts ? matches.length : null}
              onGo={() => goNumber(typedPassage)}
              onFind={() => setJumping(false)}
            />
          )}
          {query.trim() && (
            <>
              <span className="flex-none text-2xs text-muted-foreground tabular-nums">
                {!texts
                  ? "…"
                  : matches.length
                    ? `${shownMatch + 1} of ${matches.length}`
                    : t("None")}
              </span>
              <button
                type="button"
                className="card-button"
                aria-label={t("Previous match")}
                disabled={!matches.length}
                onClick={() => showMatch(shownMatch - 1)}
              >
                <ChevronUp className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                className="card-button"
                aria-label={t("Next match")}
                disabled={!matches.length}
                onClick={() => showMatch(shownMatch + 1)}
              >
                <ChevronDown className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                className="card-button"
                aria-label={t("Stop finding")}
                onClick={() => setQuery("")}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </>
          )}
        </div>
        {epub && outline && (
          <ContentsMenu
            outline={outline}
            chapter={page}
            onChapter={(chapter) => go({ page: chapter, highlight: null, find: false })}
          />
        )}
        {pagePassage &&
          (props.numbering?.onNumbers && !props.phone ? (
            <button
              type="button"
              className="flex-none rounded-[5px] px-1 font-medium text-foreground tabular-nums hover:bg-muted"
              title={t("Check the numbers")}
              onClick={() => setChecking(true)}
            >
              {pagePassage}
            </button>
          ) : (
            <span className="flex-none font-medium text-foreground tabular-nums">
              {pagePassage}
            </span>
          ))}
        {paged && pages > 0 && (
          <span className="flex-none tabular-nums" aria-live="polite">
            {epub
              ? t("ch. {chapter} of {chapters}", { chapter: page, chapters: pages })
              : t("p. {page} of {pages}", { page, pages })}
          </span>
        )}
        <div className="reader-zoom flex flex-none items-center">
          <button
            type="button"
            className="card-button"
            aria-label={t("Zoom out")}
            title={t("Zoom out")}
            disabled={zoom <= ZOOMS[0]}
            onClick={() => zoomBy(-1)}
          >
            <ZoomOut className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            className="w-10 text-center tabular-nums hover:text-foreground"
            title={t("Fit the width")}
            onClick={() => setZoom(1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="card-button"
            aria-label={t("Zoom in")}
            title={t("Zoom in")}
            disabled={zoom >= ZOOMS[ZOOMS.length - 1]}
            onClick={() => zoomBy(1)}
          >
            <ZoomIn className="size-3.5" aria-hidden />
          </button>
        </div>
        {props.actions}
      </div>
      {props.notice}
      <div className="reader-body">
        <div
          ref={scroller}
          className="reader-source"
          onPointerUp={() => setTimeout(offer)}
          onKeyUp={(event) => event.shiftKey && offer()}
          onScroll={() => menu && setMenu(null)}
        >
          {pdf && pdfDoc && data && props.onSaveFile && !props.readOnly && !problem && (
            <ScanBar
              doc={pdfDoc}
              bytes={data}
              background={Boolean(props.recognizesScans)}
              readOnServer={Boolean(props.recognizesScans && props.scanReadOnServer)}
              onSave={async (next) => {
                await props.onSaveFile!(next);
                setTexts(null);
                setBytes({ file, data: next.buffer as ArrayBuffer });
              }}
            />
          )}
          {props.numbering && !props.phone && !problem && !checking && (
            <NumbersBar
              numbers={numbers}
              source={props.numbering}
              pdf={pdf}
              onCheck={() => setChecking(true)}
            />
          )}
          {problem ? (
            <p className="p-6 text-[13px] text-muted-foreground">{problem}</p>
          ) : data === undefined ? (
            <p className="p-6 text-[13px] text-muted-foreground">
              {t("Opening the source…")}
            </p>
          ) : data === null ? (
            <p className="p-6 text-[13px] text-muted-foreground">
              {t("The file can't be read. It may have been moved or deleted.")}
            </p>
          ) : pdf ? (
            <PdfSource
              bytes={data}
              zoom={zoom}
              highlights={marks}
              numbers={shownNumbers}
              finding={finding}
              request={request}
              scroller={scroller}
              onPage={setPage}
              onPages={setPages}
              onError={setProblem}
              onDocument={setPdfDoc}
              gutter={props.phone ? 16 : 48}
            />
          ) : transcript ? (
            <>
              {props.recording && (
                <div className="transcript-player">
                  <AudioPlayer
                    ref={player}
                    src={props.recording}
                    onTime={(seconds) => setPlaying(Math.floor(seconds))}
                  />
                </div>
              )}
              <TranscriptSource
                bytes={data}
                zoom={zoom}
                highlights={marks}
                finding={finding}
                request={request}
                scroller={scroller}
                onPage={setPage}
                onPages={setPages}
                onError={setProblem}
                onOpenTopic={props.onOpenTopic}
                onPlayFrom={
                  props.recording
                    ? (seconds) => player.current?.playFrom(seconds)
                    : undefined
                }
                playing={props.recording ? playing : null}
              />
            </>
          ) : epub ? (
            <EpubSource
              bytes={data}
              zoom={zoom}
              highlights={marks}
              numbers={shownNumbers}
              finding={finding}
              request={request}
              scroller={scroller}
              onPage={setPage}
              onPages={setPages}
              onError={setProblem}
              onOutline={setOutline}
            />
          ) : (
            <HtmlSource
              bytes={data}
              zoom={zoom}
              highlights={marks}
              numbers={shownNumbers}
              finding={finding}
              request={request}
              scroller={scroller}
              onPage={setPage}
              onPages={setPages}
              onError={setProblem}
            />
          )}
        </div>
        {checking && props.numbering && numbers.marks.length > 0 && (
          <NumbersPanel
            numbers={numbers}
            source={props.numbering}
            doc={pdfDoc}
            unit={unit}
            paged={paged}
            onGo={goNumber}
            onClose={() => setChecking(false)}
          />
        )}
        <aside
          className="reader-panel"
          aria-label={t("Highlights and notes")}
          hidden={checking && numbers.marks.length > 0}
        >
          <section className="reader-highlights" aria-label={t("Highlights")}>
            <h2 className="panel-heading">
              {t("Highlights")}
              {highlights.length > 0 && (
                <span className="font-normal text-muted-foreground tabular-nums">
                  {highlights.length}
                </span>
              )}
            </h2>
            {sorted.length ? (
              <ul className="highlight-list">
                {sorted.map((h) => (
                  <HighlightCard
                    key={h.id}
                    highlight={h}
                    unit={unit}
                    missing={missing.has(h.id)}
                    onOpen={() => go({ page: h.page, highlight: h.id, find: false })}
                    onCategory={(category) => props.onChangeHighlight(h.id, category)}
                    onRemove={() => props.onRemoveHighlight(h.id)}
                    onAddToNotes={() => props.onAddToNotes(h)}
                    dragData={() => props.quoteOf(h)}
                    readOnly={props.readOnly}
                    topics={props.topics}
                    onTopics={
                      props.onHighlightTopics
                        ? (topics) => props.onHighlightTopics?.(h.id, topics)
                        : undefined
                    }
                    onOpenTopic={props.onOpenTopic}
                    event={
                      props.onHighlightEvent && !props.readOnly
                        ? {
                            people: props.people ?? [],
                            places: props.places ?? [],
                            citation: props.citation?.(h) ?? "",
                            onSave: (changes) =>
                              props.onHighlightEvent?.(h.id, changes),
                          }
                        : undefined
                    }
                    onOpenName={props.onOpenName}
                    numbering={props.numbering?.numbering}
                    onPassage={
                      props.numbering?.onPassage
                        ? (passage) => props.numbering?.onPassage?.(h.id, passage)
                        : undefined
                    }
                    editions={props.numbering?.editions}
                    responding={props.responding}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-4 pb-3 text-xs text-muted-foreground">
                {props.readOnly
                  ? t("No highlights in this source yet.")
                  : t(
                      "Select text in the source to highlight it as a claim, definition, method, finding or quote.",
                    )}
              </p>
            )}
            {props.highlightsNote && (
              <p className="px-4 pt-1 pb-3 text-2xs leading-[1.5] text-muted-foreground">
                {props.highlightsNote}
              </p>
            )}
          </section>
          {proposed.length > 0 && !props.readOnly && (
            <section className="reader-proposed" aria-label={t("Proposed highlights")}>
              <h2 className="panel-heading">
                <Sparkles className="size-3 text-tint" aria-hidden />
                {t("Proposed by the assistant")}
                <span className="flex-1" />
                <button
                  type="button"
                  className="h-6 rounded-[5px] px-1.5 text-xs font-medium text-tint-foreground hover:bg-tint-soft"
                  onClick={() => props.onKeepProposed("all")}
                >
                  {t("Keep all")}
                </button>
              </h2>
              {props.nameQuestions && props.nameQuestions.length > 0 && (
                <div className="px-3 pb-2">
                  <NameQuestions questions={props.nameQuestions} />
                </div>
              )}
              <ul className="highlight-list">
                {[...proposed]
                  .sort((a, b) => (a.page ?? 0) - (b.page ?? 0))
                  .map((h) => (
                    <ProposedCard
                      key={h.id}
                      highlight={h}
                      unit={unit}
                      onOpen={() =>
                        go({ page: h.page, highlight: PROPOSED + h.id, find: false })
                      }
                      onKeep={() => props.onKeepProposed([h.id])}
                      onDismiss={() => props.onDismissProposed(h.id)}
                      responding={props.responding}
                      topics={props.topics}
                    />
                  ))}
              </ul>
            </section>
          )}
          <section className="reader-notes" aria-label={t("Notes")}>
            <h2 className="panel-heading">
              {t("Notes")}
              {sorted.length > 0 && !props.readOnly && (
                <span className="font-normal text-muted-foreground">
                  {t("Drag a highlight here to quote it")}
                </span>
              )}
            </h2>
            {props.notes}
          </section>
        </aside>
      </div>
      {menu && !(props.readOnly && !props.onAsk) && (
        <div
          className="highlight-menu"
          role="toolbar"
          aria-label={t("Highlight as")}
          style={{
            left: props.phone ? "50%" : menu.x,
            top: props.phone ? menu.bottom : menu.y,
          }}
          onPointerDown={(event) => event.preventDefault()}
        >
          {props.linking && props.onLink && !props.readOnly && (
            <button
              type="button"
              className="highlight-link"
              onClick={() => {
                props.onLink?.({ text: menu.text, page: menu.page });
                setMenu(null);
              }}
            >
              <Link2 className="size-3 text-tint" aria-hidden />
              {t("Link to {label}", { label: props.linking })}
            </button>
          )}
          {transcript && !props.readOnly && props.onHighlightTopics && (
            <button
              type="button"
              className="highlight-topic"
              onClick={(event) =>
                setTopicFor({
                  anchor: event.currentTarget,
                  text: menu.text,
                  page: menu.page,
                })
              }
            >
              <Layers className="size-3 text-tint" aria-hidden />
              {t("Topic")}
            </button>
          )}
          {(props.readOnly ? [] : CATEGORIES).map((category) => (
            <button
              key={category.id}
              type="button"
              aria-label={categoryLabel(category.id)}
              title={categoryLabel(category.id)}
              onClick={() => highlight(category.id)}
            >
              <span className={cn("category-dot", `dot-${category.id}`)} />
              <span className="highlight-label">{categoryLabel(category.id)}</span>
            </button>
          ))}
          {props.responding && !props.readOnly && (
            <button
              type="button"
              aria-label={categoryLabel("response")}
              title={categoryLabel("response")}
              onClick={(event) => {
                setAnswering({
                  anchor: event.currentTarget.getBoundingClientRect(),
                  text: menu.text,
                  page: menu.page,
                  suggestion: props.responding!.suggest(menu.text),
                });
                setMenu(null);
              }}
            >
              <span className="category-dot dot-response" />
              <span className="highlight-label">{categoryLabel("response")}</span>
            </button>
          )}
          {props.onQuote && !props.readOnly && (
            <button
              type="button"
              className="highlight-ask"
              onClick={() => {
                props.onQuote?.({ text: menu.text, page: menu.page });
                window.getSelection()?.removeAllRanges();
                setMenu(null);
              }}
            >
              <NotebookPen className="size-3 text-tint" aria-hidden />
              {t("Note")}
            </button>
          )}
          {props.onAsk && (
            <button
              type="button"
              className="highlight-ask"
              onClick={() => {
                props.onAsk?.({
                  text: menu.text,
                  page: menu.page,
                  left: menu.x - 140,
                  top: menu.bottom + 8,
                });
                setMenu(null);
              }}
            >
              <Sparkles className="size-3 text-tint" aria-hidden />
              {t("Ask")}
            </button>
          )}
          {props.onMapArgument && !props.readOnly && !props.linking && (
            <button
              type="button"
              className="highlight-map"
              onClick={() => {
                props.onMapArgument?.({ text: menu.text, page: menu.page });
                setMenu(null);
              }}
            >
              <Network className="size-3 text-tint" aria-hidden />
              {t("Map argument")}
            </button>
          )}
        </div>
      )}
      {answering && props.responding && (
        <ResponseDialog
          anchor={answering.anchor}
          from={props.responding.from}
          text={answering.text}
          citation={props.responding.citation(answering.page)}
          response={null}
          topics={[]}
          works={props.responding.works}
          allTopics={props.topics}
          suggestion={answering.suggestion}
          onSave={({ response, topics }) => {
            props.onAddHighlight({
              category: "response",
              page: answering.page,
              text: answering.text,
              response,
              ...(topics.length ? { topics } : {}),
            });
            window.getSelection()?.removeAllRanges();
          }}
          onClose={() => setAnswering(null)}
        />
      )}
      {topicFor && (
        <TopicPicker
          anchor={topicFor.anchor}
          topics={props.topics}
          chosen={[]}
          onChange={(topics) => {
            if (topics.length)
              props.onAddHighlight({
                category: "quote",
                page: topicFor.page,
                text: topicFor.text,
                topics,
              });
            window.getSelection()?.removeAllRanges();
            setTopicFor(null);
            setMenu(null);
          }}
          onClose={() => setTopicFor(null)}
        />
      )}
    </div>
  );
}
