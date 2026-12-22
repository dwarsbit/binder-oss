import { Check, CircleCheck, Hash, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  gapsIn,
  passageAt,
  placeOf,
  readAnchor,
  readMarks,
  toCheck,
  writeAnchor,
  type Anchor,
  type Box,
  type Candidate,
  type Mark,
  type PrintedScheme,
} from "@scholarkit/passages/margins";
import { t, tn } from "@scholarkit/i18n";
import {
  exampleOf,
  isPassage,
  NO_NUMBERS,
  numbersLabel,
  tidyPassage,
  type Numbering,
} from "@/lib/numbering";
import { placeMark, type Highlight, type Unit } from "@/lib/highlights";
import type { Recognizing } from "@/lib/ocr";
import {
  candidatesInMargins,
  candidatesOfPdf,
  candidatesOfTexts,
  isScanned,
  piecesOf,
  placesIn,
  placesOn,
  wordsAround,
} from "@/lib/page-numbers";
import type { PdfDocument } from "@/lib/pdf";
import { isPdf, normalize, textOfBytes } from "@/lib/text";

/** What the reader knows of the numbers the source is cited by. */
export interface ReaderNumbering {
  numbering: Numbering;
  /** The scheme, when editions print it on their pages; null when passages are typed. */
  scheme: PrintedScheme | null;
  /** The item's checked numbers. */
  numbers: string[];
  /** Saves the numbers you checked; absent where the binder can't be changed. */
  onNumbers?: (numbers: string[]) => void;
  /** Gives highlights the passages they are in. */
  onPassages?: (passages: Record<string, string>) => void;
  /** Changes a highlight's passage by hand. */
  onPassage?: (id: string, passage: string | null) => void;
  /** Where the numbers of a scan are kept, once read. */
  readCache?: (size: number) => Promise<Candidate[] | null>;
  writeCache?: (size: number, found: Candidate[]) => void;
  /** Other editions of the work in the binder, with numbers of their own. */
  editions: Array<{ title: string; onOpen: (passage: string) => void }>;
}

/** What was found in the file, before any of it is checked. */
interface Found {
  data: ArrayBuffer;
  candidates: Candidate[];
  scan: boolean;
  /** Whether the margins of a scan had their second look. */
  looked: boolean;
  /** The pages of a file with running text; null of a PDF. */
  texts: string[] | null;
}

/** With more numbers missing than this, a scan's margins need a second look. */
const SPARSE = 0.1;

/** A web page is one page; a highlight in it has none. */
const pageOf = (page: number | null) => page ?? 1;

/** The numbers on the pages of the open file, and what they say of its highlights. */
export function usePassageNumbers({
  file,
  data,
  doc,
  source,
  highlights,
}: {
  file: string;
  data: ArrayBuffer | null | undefined;
  /** The file as the reader has it open, when it is a PDF. */
  doc: PdfDocument | null;
  source: ReaderNumbering | undefined;
  highlights: Highlight[];
}) {
  const [found, setFound] = useState<Found | null>(null);
  const [progress, setProgress] = useState<Recognizing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  const scheme = source?.scheme ?? null;
  const skipped = source?.numbers.includes(NO_NUMBERS) ?? true;
  const reads = Boolean(scheme) && !skipped;
  const pdf = isPdf(file);
  const latest = useRef(source);
  useEffect(() => {
    latest.current = source;
  });

  useEffect(() => {
    if (!reads || !data || (pdf && !doc)) return;
    let cancelled = false;
    void (async () => {
      const texts = pdf ? null : await textOfBytes(file, data);
      const scan = doc ? await isScanned(doc) : false;
      const cached = scan
        ? await latest.current?.readCache?.(data.byteLength).catch(() => null)
        : null;
      const candidates =
        pdf && doc
          ? await candidatesOfPdf(doc, () => cancelled)
          : candidatesOfTexts(texts ?? []);
      if (!cancelled)
        setFound({
          data,
          candidates: [...candidates, ...(cached ?? [])],
          scan,
          looked: Boolean(cached),
          texts,
        });
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [reads, data, doc, file, pdf]);
  useEffect(() => () => stop.current?.abort(), [data]);

  const open = found && found.data === data && reads ? found : null;
  const options = source?.numbering.options;
  const volume = options?.volume;
  const range = options?.range;
  const rangeKey = JSON.stringify(range ?? null);
  const read = useCallback(
    (anchors: Anchor[]): Mark[] =>
      open && scheme
        ? readMarks(open.candidates, scheme, {
            volume,
            range: JSON.parse(rangeKey) as typeof range,
            anchors,
            scan: open.scan,
          })
        : [],
    [open, scheme, volume, rangeKey],
  );
  const numbersKey = source?.numbers.join("\n") ?? "";
  const anchors = useMemo(
    () =>
      numbersKey
        .split("\n")
        .map(readAnchor)
        .filter((anchor) => anchor !== null),
    [numbersKey],
  );
  const marks = useMemo(() => read(anchors), [read, anchors]);
  const checked = anchors.length > 0;

  /** The second look at a scan's margins, page by page. */
  const look = async () => {
    if (!doc || !open || !data) return;
    const controller = new AbortController();
    stop.current = controller;
    setError(null);
    setProgress({ done: 0, total: doc.numPages });
    try {
      const more = await candidatesInMargins(doc, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (controller.signal.aborted) return;
      latest.current?.writeCache?.(data.byteLength, more);
      setFound({
        ...open,
        candidates: [...open.candidates, ...more],
        looked: true,
      });
    } catch (problem) {
      if (!controller.signal.aborted)
        setError(
          t("The numbers weren't read. {error}", {
            error: problem instanceof Error ? problem.message : String(problem),
          }),
        );
    } finally {
      if (stop.current === controller) {
        stop.current = null;
        setProgress(null);
      }
    }
  };

  // Highlights without a passage get the one they are in, once the numbers are checked.
  const tried = useRef({ marks, ids: new Set<string>() });
  useEffect(() => {
    const onPassages = latest.current?.onPassages;
    if (!checked || !open || !scheme || !marks.length || !onPassages) return;
    if (tried.current.marks !== marks) tried.current = { marks, ids: new Set() };
    const { ids } = tried.current;
    const todo = highlights.filter((h) => !h.ref && !ids.has(h.id));
    if (!todo.length) return;
    let cancelled = false;
    void (async () => {
      const passages: Record<string, string> = {};
      for (const h of todo) {
        const page = pageOf(h.page);
        const places = open.texts
          ? placesIn(open.texts[page - 1] ?? "", page, h.text)
          : doc && page <= doc.numPages
            ? placesOn(await piecesOf(doc, page), h.text)
            : null;
        const passage = places && passageAt(marks, scheme, ...places);
        if (passage) passages[h.id] = passage;
      }
      if (cancelled) return;
      for (const h of todo) ids.add(h.id);
      if (Object.keys(passages).length) latest.current?.onPassages?.(passages);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [checked, open, scheme, marks, highlights, doc]);

  return {
    scheme,
    found: open,
    marks,
    checked,
    read,
    anchors,
    look,
    progress,
    error,
    stop: () => {
      stop.current?.abort();
      setProgress(null);
    },
    /** The passages on a page, from its first line to its last. */
    ofPage: (page: number): string | null => {
      if (!checked || !scheme) return null;
      const first = marks.find((m) => m.page === page);
      // A number on the page's first lines is where the page starts.
      const top = first && first.at < (open?.texts ? 0.002 : 0.16) ? first.at : 0;
      return passageAt(marks, scheme, { page, at: top }, { page, at: 1.9999 });
    },
    /** Where a passage someone typed is; null when the file doesn't have it. */
    find: (text: string): Mark | null =>
      checked &&
      scheme &&
      source &&
      isPassage(source.numbering, tidyPassage(source.numbering, text))
        ? placeOf(marks, scheme, tidyPassage(source.numbering, text), { volume })
        : null,
  };
}

export type PassageNumbers = ReturnType<typeof usePassageNumbers>;

/** The id a number's mark on the page goes by. */
export const numberId = (mark: Mark) => `number:${mark.text}`;

const PRIMARY =
  "inline-flex h-6 flex-none items-center gap-1.5 rounded-[5px] border border-primary-edge bg-primary-fill px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary-fill/85 disabled:opacity-50";

/** Above the source: the numbers Binder read in it, to check; or the offer to look for them. */
export function NumbersBar({
  numbers,
  source,
  pdf,
  onCheck,
}: {
  numbers: PassageNumbers;
  source: ReaderNumbering;
  pdf: boolean;
  onCheck: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  const { scheme, found, marks, checked, progress, error } = numbers;
  if (!scheme || !found || !source.onNumbers) return null;
  const later = (
    <button type="button" className="scan-button" onClick={() => setDismissed(true)}>
      {t("Not now")}
    </button>
  );
  const row = (children: React.ReactNode) => (
    <div className="scan-bar" role="status">
      <Hash className="size-3.5 flex-none text-muted-foreground" aria-hidden />
      {children}
    </div>
  );
  if (progress)
    return row(
      <>
        <span className="flex-none">
          {t("Reading the numbers in the margins… page {done} of {total}", {
            done: Math.min(progress.done + 1, progress.total),
            total: progress.total,
          })}
        </span>
        <span className="scan-progress" aria-hidden>
          <span
            style={{ width: `${(100 * progress.done) / Math.max(1, progress.total)}%` }}
          />
        </span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {t("On this device. You can keep reading.")}
        </span>
        <button type="button" className="scan-button" onClick={numbers.stop}>
          {t("Stop")}
        </button>
      </>,
    );
  if (checked || dismissed) return null;
  const missing = gapsIn(marks, scheme).reduce((sum, gap) => sum + gap.count, 0);
  if (
    found.scan &&
    !found.looked &&
    (marks.length < 3 || missing > SPARSE * (marks.length + missing))
  )
    return row(
      <>
        <span className="min-w-0 flex-1">
          {error ??
            t(
              "This PDF is a scan. Binder can look in its margins for the numbers this work is cited by, such as {example}.",
              { example: exampleOf(source.numbering) },
            )}
        </span>
        <button type="button" className={PRIMARY} onClick={() => void numbers.look()}>
          {t("Look for the numbers")}
        </button>
        {later}
      </>,
    );
  if (marks.length < 3)
    return row(
      <>
        <span className="min-w-0 flex-1 text-muted-foreground">
          {t(
            "Binder found no numbers such as {example} in this file. You can add a passage to a highlight yourself.",
            { example: exampleOf(source.numbering) },
          )}
        </span>
        <button
          type="button"
          className="scan-button"
          onClick={() => source.onNumbers?.([NO_NUMBERS])}
        >
          {t("OK")}
        </button>
      </>,
    );
  return row(
    <>
      <span className="min-w-0 flex-1">{readLine(marks, pdf)}</span>
      <button type="button" className={PRIMARY} onClick={onCheck}>
        {t("Check two…")}
      </button>
      {later}
    </>,
  );
}

/** “Binder read 1,471 numbers in this PDF, from 327a to 621d.” */
const readLine = (marks: Mark[], pdf: boolean) => {
  const values = {
    count: marks.length.toLocaleString(),
    first: marks[0].text,
    last: marks[marks.length - 1].text,
  };
  return pdf
    ? t("Binder read {count} numbers in this PDF, from {first} to {last}.", values)
    : t("Binder read {count} numbers in this text, from {first} to {last}.", values);
};

const SAME_LINE = 0.008;
const isAt = (a: { page: number; at: number }, b: { page: number; at: number }) =>
  a.page === b.page && Math.abs(a.at - b.at) < SAME_LINE;

/** How many of the missing numbers are shown to fill in at once. */
const SHOWN = 5;

/** Next to the source: two of the numbers Binder read to check, and those it missed. */
export function NumbersPanel({
  numbers,
  source,
  doc,
  unit,
  paged,
  onGo,
  onClose,
}: {
  numbers: PassageNumbers;
  source: ReaderNumbering;
  doc: PdfDocument | null;
  unit: Unit;
  /** Whether the file has pages or chapters to name. */
  paged: boolean;
  /** Shows a number on its page. */
  onGo: (mark: Mark) => void;
  onClose: () => void;
}) {
  const { scheme, found, read } = numbers;
  // What was checked, corrected or filled in, here or before.
  const [fixed, setFixed] = useState<Anchor[]>(numbers.anchors);
  const marks = useMemo(() => read(fixed), [read, fixed]);
  // The two to check stay the same while you check them.
  const [checks] = useState(() =>
    (numbers.anchors.length
      ? toCheck(numbers.marks).map(
          (mark) => numbers.anchors.find((a) => isAt(a, mark)) ?? mark,
        )
      : toCheck(numbers.marks)
    ).map(({ page, at }) => ({ page, at })),
  );
  const gaps = useMemo(
    () => (scheme && found ? gapsIn(marks, scheme, found.candidates) : []),
    [marks, scheme, found],
  );
  if (!scheme || !found || !marks.length) return null;
  const fix = (anchor: Anchor) =>
    setFixed((list) => [...list.filter((other) => !isAt(other, anchor)), anchor]);
  const isChecked = (place: { page: number; at: number }) =>
    fixed.some((anchor) => isAt(anchor, place));
  // Checked before, nothing has to be checked again.
  const done = numbers.checked ? checks.length : checks.filter(isChecked).length;
  const missing = gaps.reduce((sum, gap) => sum + gap.count, 0);
  const fillable = gaps.filter((gap) => gap.candidate).slice(0, SHOWN);
  const save = () => {
    const all = [...fixed];
    // The first and the last too: the item shows from where to where the numbers go.
    for (const mark of [marks[0], marks[marks.length - 1]])
      if (!all.some((anchor) => isAt(anchor, mark))) all.push(mark);
    source.onNumbers?.(
      all.sort((a, b) => a.page - b.page || a.at - b.at).map(writeAnchor),
    );
    onClose();
  };
  const pageLabel = (page: number) => (paged ? placeMark(unit, page) : "");
  const page = marks.find((m) => m.point.at.length > 1)?.point.at[0];
  return (
    <section className="numbers-panel" aria-label={numbersLabel(scheme)}>
      <h2 className="panel-heading">
        {numbersLabel(scheme)}
        <span className="flex-1" />
        <button
          type="button"
          className="card-button"
          aria-label={t("Close")}
          title={t("Close")}
          onClick={onClose}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </h2>
      <div className="numbers-body">
        <p>
          {readLine(marks, Boolean(doc))}{" "}
          {!numbers.checked &&
            t("Check two of them, and highlights and citations use them.")}
        </p>
        {checks.map((place) => {
          const mark = marks.find((m) => isAt(m, place));
          return (
            <NumberCard
              key={`${place.page}:${place.at}`}
              numbering={source.numbering}
              text={mark?.text ?? ""}
              place={pageLabel(place.page)}
              checked={isChecked(place)}
              crop={
                <Crop
                  doc={doc}
                  texts={found.texts}
                  place={place}
                  box={mark?.box}
                  onOpen={mark ? () => onGo(mark) : undefined}
                />
              }
              onSave={(text) => fix({ ...place, text })}
            />
          );
        })}
        {missing > 0 && (
          <>
            <h3 className="numbers-missing">
              <TriangleAlert className="size-3.5 text-warning" aria-hidden />
              {tn(missing, "{count} number missing", "{count} numbers missing")}
            </h3>
            {fillable.map(({ after, text, candidate }) => (
              <NumberCard
                key={`${candidate!.page}:${candidate!.at}`}
                numbering={source.numbering}
                text={text}
                place={
                  paged
                    ? t("{page}, after {number}", {
                        page: pageLabel(candidate!.page),
                        number: after.text,
                      })
                    : t("After {number}", { number: after.text })
                }
                missing
                checked={false}
                crop={
                  <Crop
                    doc={doc}
                    texts={found.texts}
                    place={candidate!}
                    box={candidate!.box}
                  />
                }
                onSave={(filled) =>
                  fix({ page: candidate!.page, at: candidate!.at, text: filled })
                }
              />
            ))}
            <p className="text-muted-foreground">
              {(scheme === "stephanus" || scheme === "bekker") && page
                ? t(
                    "Where one is missing, a passage says only what is sure, such as {example}.",
                    { example: scheme === "bekker" ? `${page}a` : String(page) },
                  )
                : t("Where one is missing, you can add the passage yourself.")}
            </p>
          </>
        )}
        {(scheme === "stephanus" || scheme === "bekker") && (
          <p className="text-xs text-muted-foreground">
            {t("List of works · Perseus Digital Library, CC BY-SA 4.0")}
          </p>
        )}
      </div>
      <footer className="numbers-foot">
        <span className="min-w-0 flex-1 text-muted-foreground">
          {!numbers.checked &&
            t("{done} of {total} checked", { done, total: checks.length })}
        </span>
        <button type="button" className="scan-button" onClick={onClose}>
          {numbers.checked ? t("Cancel") : t("Not now")}
        </button>
        <button
          type="button"
          className={PRIMARY}
          disabled={done < checks.length || !source.onNumbers}
          onClick={save}
        >
          {numbers.checked ? t("Save") : t("Use these numbers")}
        </button>
      </footer>
    </section>
  );
}

/** One number: what the page shows, what Binder read, and Right or Change. */
function NumberCard({
  numbering,
  text,
  place,
  crop,
  checked,
  missing = false,
  onSave,
}: {
  numbering: Numbering;
  text: string;
  place: string;
  crop: React.ReactNode;
  checked: boolean;
  /** Nothing was read: the field is open, with the number it should be. */
  missing?: boolean;
  onSave: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(missing ? text : null);
  const typed = tidyPassage(numbering, draft ?? "");
  const wrong = !isPassage(numbering, typed);
  const save = () => {
    if (wrong) return;
    onSave(typed);
    setDraft(null);
  };
  return (
    <div className="number-card">
      {crop}
      <div className="number-row">
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {!missing && (
            <span className="mr-1.5 font-medium text-tint-foreground tabular-nums">
              {text}
            </span>
          )}
          {place}
        </span>
        {draft !== null ? (
          <>
            <input
              autoFocus={!missing}
              className="passage-input"
              aria-label={t("Number")}
              aria-invalid={Boolean(draft.trim()) && wrong}
              value={draft}
              maxLength={20}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") save();
                if (event.key === "Escape" && !missing) setDraft(null);
              }}
            />
            <button
              type="button"
              className="scan-button"
              disabled={wrong}
              onClick={save}
            >
              {t("Save")}
            </button>
          </>
        ) : checked ? (
          <span className="inline-flex items-center gap-1 text-tint-foreground">
            <CircleCheck className="size-3.5" aria-hidden />
            {t("Right")}
          </span>
        ) : (
          <>
            <button
              type="button"
              className="scan-button"
              onClick={() => setDraft(text)}
            >
              {t("Change…")}
            </button>
            <button
              type="button"
              className="scan-button number-right"
              onClick={() => onSave(text)}
            >
              <Check className="size-3.5" aria-hidden />
              {t("Right")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** How much of a page's width a crop shows, and how many of its points high it is. */
const CROP_SHARE = 0.62;
const CROP_HEIGHT = 20;

/** The line of the page a number stands on, with the number in a frame. */
function Crop({
  doc,
  texts,
  place,
  box,
  onOpen,
}: {
  doc: PdfDocument | null;
  texts: string[] | null;
  place: { page: number; at: number };
  box?: Box;
  onOpen?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState<React.CSSProperties | null>(null);
  const boxKey = JSON.stringify(box ?? null);
  useEffect(() => {
    const element = canvas.current;
    if (!doc || !element) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    void (async () => {
      const at = JSON.parse(boxKey) as Box | null;
      const page = await doc.getPage(place.page);
      if (cancelled) return;
      const natural = page.getViewport({ scale: 1 });
      const shown = element.clientWidth || 320;
      const scale = shown / (natural.width * CROP_SHARE);
      const dpr = window.devicePixelRatio || 1;
      const middle = at ? at.left + at.width / 2 : place.at >= 1 ? 1 : 0;
      // The crop ends a little past the number, at the side it is on.
      const left = Math.min(
        Math.max(
          middle > 0.5
            ? (at ? at.left + at.width : 1) + 0.03 - CROP_SHARE
            : (at?.left ?? 0) - 0.03,
          0,
        ),
        1 - CROP_SHARE,
      );
      const line = (place.at % 1) * natural.height;
      const top = line - CROP_HEIGHT * 0.68;
      const viewport = page.getViewport({
        scale: scale * dpr,
        offsetX: -left * natural.width * scale * dpr,
        offsetY: -top * scale * dpr,
      });
      element.width = Math.round(shown * dpr);
      element.height = Math.round(CROP_HEIGHT * scale * dpr);
      element.style.height = `${CROP_HEIGHT * scale}px`;
      const render = page.render({ canvas: element, viewport });
      task = render;
      await render.promise;
      if (!cancelled && at)
        setFrame({
          left: (at.left - left) * natural.width * scale - 5,
          top: (at.top * natural.height - top) * scale - 4,
          width: at.width * natural.width * scale + 10,
          height: at.height * natural.height * scale + 7,
        });
    })().catch(() => {});
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, place.page, place.at, boxKey]);
  const words = texts ? wordsAround(texts[place.page - 1] ?? "", place) : null;
  return (
    <button
      type="button"
      className="number-crop"
      title={onOpen ? t("Show on the page") : undefined}
      disabled={!onOpen}
      onClick={onOpen}
    >
      {words ? (
        <span className="number-words">
          {words.before}
          <mark>{words.number}</mark>
          {words.after}
        </span>
      ) : (
        <>
          <canvas ref={canvas} aria-hidden />
          {frame && <span className="number-frame" style={frame} aria-hidden />}
        </>
      )}
    </button>
  );
}

/** Under the find box: going to a passage, or finding what was typed in the text. */
export function PassageJump({
  text,
  place,
  matches,
  onGo,
  onFind,
}: {
  text: string;
  /** Where it is, as “p. 229”; empty on a web page. */
  place: string;
  /** How often the text has it; null while it is read. */
  matches: number | null;
  onGo: () => void;
  onFind: () => void;
}) {
  return (
    <div className="passage-jump popover" role="listbox" aria-label={t("Go to")}>
      <button
        type="button"
        role="option"
        aria-selected
        onPointerDown={(event) => event.preventDefault()}
        onClick={onGo}
      >
        <Hash className="size-3.5 flex-none" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          {t("Go to {passage}", { passage: text })}
        </span>
        {place && <small>{place}</small>}
      </button>
      <button
        type="button"
        role="option"
        aria-selected={false}
        onPointerDown={(event) => event.preventDefault()}
        onClick={onFind}
      >
        <span className="size-3.5 flex-none" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          {t("Find “{text}” in the text", { text: normalize(text) })}
        </span>
        <small>
          {matches === null
            ? "…"
            : matches === 0
              ? t("None")
              : matches.toLocaleString()}
        </small>
      </button>
    </div>
  );
}
