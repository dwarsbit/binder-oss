import {
  extractPathOf,
  isPicturePath,
  readExtract,
  writeExtract,
} from "@scholarkit/search/extract";
import { extensionOf } from "./binder";
import { openPdf } from "./pdf";
import {
  RecognizeError,
  recognizePicture,
  recognizeText,
  scanStateOf,
  startWorker,
  type Recognizing,
} from "./ocr";
import { isPdf, type TextIndex } from "./text";

/**
 * Recognizing text in the background: every scanned PDF and every picture
 * in the binder, one at a time, on this device. A scan gets its text in
 * the PDF (as the reader's Recognize the text does); a picture gets it in
 * a file next to it, `<picture>.scholarkit-text.md` (see
 * `@scholarkit/search/extract`). Search and the assistant read both.
 */

/** Pictures the browser can draw: the ones Tesseract reads here. */
const DRAWN = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"];

/** A page with fewer characters than this has no text of its own (as in ocr.ts). */
const MIN_CHARACTERS = 20;

/** Whether a PDF's text, by page, looks like a scan's: half its pages or more have none. */
export function looksScanned(pages: string[]): boolean {
  if (!pages.length) return false;
  const empty = pages.filter(
    (page) => page.replace(/\s+/g, "").length < MIN_CHARACTERS,
  ).length;
  return empty * 2 >= pages.length;
}

/** A file whose text is still to be recognized, with the checksum it had. */
export interface RecognizeTodo {
  kind: "scan" | "picture";
  path: string;
  /** The checksum of its bytes, when the store knows it; empty when not. */
  hash: string;
}

/**
 * The files still to recognize, in the order of their paths: the PDFs
 * whose text looks like a scan's, and the pictures without a text file
 * for their bytes as they are now. `settled` holds what was tried already
 * (`path hash`), so a file that has no text to find is tried once.
 */
export function recognizeTodo(
  files: string[],
  text: TextIndex | null,
  pages: Record<string, string>,
  hashes: Record<string, string> | null,
  settled: ReadonlySet<string>,
): RecognizeTodo[] {
  const todo: RecognizeTodo[] = [];
  for (const path of [...files].sort()) {
    const hash = hashes?.[path] ?? "";
    if (settled.has(`${path} ${hash}`)) continue;
    if (isPdf(path)) {
      const known = text?.[path];
      // A PDF is looked at once its text is read, and only when it has none.
      if (known && (!hash || known.hash === hash) && looksScanned(known.pages))
        todo.push({ kind: "scan", path, hash });
    } else if (isPicturePath(path) && DRAWN.includes(extensionOf(path))) {
      const source = pages[extractPathOf(path)];
      const had = source === undefined ? null : readExtract(source);
      // Without checksums, a picture with a text file has been read.
      if (!had || (hash && had.sha256 !== hash))
        todo.push({ kind: "picture", path, hash });
    }
  }
  return todo;
}

/** What the background recognition is doing, for Settings and search. */
export interface RecognitionState {
  /** Files waiting, the one being read first. */
  waiting: RecognizeTodo[];
  /** The file being read, and how far it is. */
  current: { path: string; progress: Recognizing } | null;
  /** Files read since the binder opened. */
  read: number;
  /** Why it waits: you paused it, or the computer runs on its battery. */
  paused: "you" | "battery" | null;
  /** Why it stopped: the language files didn't download. */
  error: string | null;
}

export const IDLE: RecognitionState = {
  waiting: [],
  current: null,
  read: 0,
  paused: null,
  error: null,
};

/** What the recognizer needs from the app. */
export interface RecognizeWork {
  readBytes(path: string): Promise<ArrayBuffer | null>;
  /** Saves a PDF with its text in it. */
  saveScan(path: string, bytes: Uint8Array): Promise<void>;
  /** Writes a picture's text file. */
  savePicture(path: string, source: string): Promise<void>;
  /** The languages to read in, as Tesseract names them: "nld+eng". */
  languages(): string;
}

interface Battery extends EventTarget {
  charging: boolean;
}

/** Whether the computer runs on its battery now, where the browser says so. */
async function onBattery(): Promise<boolean> {
  const nav = navigator as Navigator & { getBattery?: () => Promise<Battery> };
  if (!nav.getBattery) return false;
  const battery = await nav.getBattery().catch(() => null);
  return battery ? !battery.charging : false;
}

const sha256 = async (bytes: ArrayBuffer) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Works through the files to recognize, one at a time, until there are
 * none left or it's stopped. Paused, it holds between pages and files.
 * It waits while the computer runs on its battery.
 */
export class Recognizer {
  private state: RecognitionState = IDLE;
  private todo: RecognizeTodo[] = [];
  private readonly settled = new Set<string>();
  private readonly listeners = new Set<(state: RecognitionState) => void>();
  private running: Promise<void> | null = null;
  private readonly stop = new AbortController();
  private userPaused = false;
  private wake: (() => void) | null = null;
  private pictures: Awaited<ReturnType<typeof startWorker>> | null = null;
  private picturesIn = "";

  constructor(private readonly work: RecognizeWork) {}

  /** What was tried already, by `path hash`: for `recognizeTodo`. */
  get tried(): ReadonlySet<string> {
    return this.settled;
  }

  get now(): RecognitionState {
    return this.state;
  }

  subscribe(listener: (state: RecognitionState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(next: Partial<RecognitionState>) {
    this.state = { ...this.state, ...next };
    for (const listener of this.listeners) listener(this.state);
  }

  /** The files to recognize now; it starts on them when it isn't busy. */
  update(todo: RecognizeTodo[]) {
    if (this.stop.signal.aborted || this.state.error) return;
    const current = this.state.waiting.find(
      (file) => file.path === this.state.current?.path,
    );
    this.todo = todo.filter((file) => file.path !== current?.path);
    this.set({ waiting: current ? [current, ...this.todo] : this.todo });
    if (this.todo.length)
      this.running ??= this.run().finally(() => (this.running = null));
  }

  /** Holds the work, or lets it go on. */
  pause(paused: boolean) {
    this.userPaused = paused;
    this.set({ paused: paused ? "you" : null });
    if (!paused) this.wake?.();
  }

  /** Stops for good: the binder closed, or the setting was turned off. */
  close() {
    this.stop.abort();
    this.wake?.();
    void this.pictures?.worker.terminate();
    this.pictures = null;
    this.listeners.clear();
  }

  /** Waits while paused or on battery; checks the battery again every minute. */
  private async hold() {
    for (;;) {
      if (this.stop.signal.aborted) return;
      if (this.userPaused) {
        this.set({ paused: "you" });
        await new Promise<void>((resolve) => (this.wake = resolve));
        continue;
      }
      if (await onBattery()) {
        this.set({ paused: "battery" });
        await new Promise<void>((resolve) => {
          this.wake = resolve;
          setTimeout(resolve, 60_000);
        });
        continue;
      }
      if (this.state.paused) this.set({ paused: null });
      return;
    }
  }

  private async run() {
    while (this.todo.length && !this.stop.signal.aborted) {
      await this.hold();
      const file = this.todo.shift();
      if (!file || this.stop.signal.aborted) break;
      this.set({ current: { path: file.path, progress: { done: 0, total: 0 } } });
      try {
        const done =
          file.kind === "scan" ? await this.scan(file) : await this.picture(file);
        if (done) this.set({ read: this.state.read + 1 });
      } catch (problem) {
        if (problem instanceof RecognizeError) {
          // Without the language files nothing can be read: stop, and say why.
          this.set({ error: problem.message, current: null, waiting: [] });
          this.todo = [];
          break;
        }
        // A file that can't be read, such as a protected PDF, is left as it is.
      }
      this.settled.add(`${file.path} ${file.hash}`);
      this.set({
        current: null,
        waiting: this.state.waiting.filter((other) => other.path !== file.path),
      });
    }
    // Nothing left: the picture reader goes until there is more.
    void this.pictures?.worker.terminate();
    this.pictures = null;
  }

  private async scan(file: RecognizeTodo): Promise<boolean> {
    const bytes = await this.work.readBytes(file.path);
    if (!bytes) return false;
    const doc = await openPdf(bytes);
    try {
      const state = await scanStateOf(doc);
      // Text of its own, or recognized before: nothing to do.
      if (state.kind !== "scan") return false;
      const out = await recognizeText(doc, bytes, {
        languages: this.work.languages(),
        again: false,
        date: today(),
        signal: this.stop.signal,
        onProgress: (progress) => this.set({ current: { path: file.path, progress } }),
        beforePage: () => this.hold(),
      });
      // Stopped halfway, the pages done so far are left: the PDF is read
      // again, whole, next time.
      if (!out || this.stop.signal.aborted) return false;
      await this.work.saveScan(file.path, out);
      return true;
    } finally {
      void doc.loadingTask.destroy();
    }
  }

  private async picture(file: RecognizeTodo): Promise<boolean> {
    const bytes = await this.work.readBytes(file.path);
    if (!bytes) return false;
    const languages = this.work.languages();
    if (this.pictures && this.picturesIn !== languages) {
      void this.pictures.worker.terminate();
      this.pictures = null;
    }
    if (!this.pictures) {
      this.pictures = await startWorker(languages);
      this.picturesIn = languages;
    }
    this.set({ current: { path: file.path, progress: { done: 0, total: 1 } } });
    const text = await recognizePicture(bytes, this.pictures);
    if (this.stop.signal.aborted) return false;
    const name = file.path.slice(file.path.lastIndexOf("/") + 1);
    await this.work.savePicture(
      extractPathOf(file.path),
      writeExtract({
        of: name,
        sha256: await sha256(bytes),
        readBy: `tesseract ${languages}`,
        date: today(),
        text,
      }),
    );
    return true;
  }
}
