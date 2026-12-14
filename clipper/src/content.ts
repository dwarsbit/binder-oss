import type { ClipHighlight } from "@scholarkit/contracts";
import { keepPage } from "../../src/lib/webpage";
import { detect } from "./detect";
import {
  CATEGORY_COLORS,
  hlKey,
  LS,
  newHighlightId,
  oneLine,
  type BgMessage,
  type Captured,
  type CategoryLabel,
  type ToBg,
} from "./shared";

/**
 * The content script, put into the active tab when the popup opens (activeTab): it reads the
 * page for the popup (its paper, its article as Binder keeps it) and, with highlighting on, is
 * the highlighter: select text, pick a category, and the highlight is kept for the page.
 *
 * Built as a classic script, and guarded so a second injection into the same page does nothing.
 */

/** CLIP_MAX_HTML in the contracts, written out so the page's script doesn't carry zod. */
const CLIP_MAX_HTML = 4_000_000;

declare global {
  interface Window {
    binderClipper?: true;
  }
}

if (!window.binderClipper) {
  window.binderClipper = true;
  start();
}

function start() {
  let labels: CategoryLabel[] = [];
  let highlightOn = false;
  let ready: Promise<void> | null = null;

  chrome.runtime.onMessage.addListener((message: BgMessage, _sender, sendResponse) => {
    if (!message || message.from !== "binder-clipper") return;
    if (message.type === "capture") {
      sendResponse(capture());
      return;
    }
    if (message.type === "highlight-mode") {
      labels = message.labels;
      highlightOn = message.on;
      if (highlightOn) ready ??= startHighlighter();
      else hideToolbar();
    }
  });

  /** The page as the popup needs it. */
  function capture(): Captured {
    const meta = (name: string) =>
      document
        .querySelector(`meta[name="${name}" i], meta[property="${name}" i]`)
        ?.getAttribute("content")
        ?.trim();
    const isPdf = document.contentType === "application/pdf";
    const url = location.href;
    let kept: string | undefined;
    if (!isPdf) {
      try {
        const page = keepPage(
          document.documentElement.outerHTML,
          url,
          new Date().toISOString().slice(0, 10),
        );
        if (page && page.html.length <= CLIP_MAX_HTML) kept = page.html;
      } catch {
        // A page the article reader can't take: saved without its text.
      }
    }
    const selection = window.getSelection()?.toString().trim();
    return {
      url,
      title: (meta("og:title") || document.title || "").replace(/\s+/g, " ").trim(),
      author: meta("author") || meta("article:author") || undefined,
      kept,
      selection: selection ? oneLine(selection).slice(0, 2000) : undefined,
      isPdf,
      detected: isPdf ? {} : detect(document, url),
    };
  }

  /** Selecting text with highlighting on offers the categories in a small toolbar. */
  async function startHighlighter() {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(
      Object.entries(CATEGORY_COLORS)
        .map(
          ([id, color]) =>
            `::highlight(binder-${id}), mark.binder-clip.binder-${id} { background-color: color-mix(in oklch, ${color} 45%, transparent); color: inherit; }`,
        )
        .join("\n"),
    );
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

    // Highlights made earlier on this page, shown again.
    for (const highlight of await stored()) addMark(highlight);

    document.addEventListener("mouseup", (event) => {
      if (!highlightOn) return;
      if ((event.target as Element | null)?.closest?.("#binder-clipper-toolbar"))
        return;
      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? "";
      if (!selection || selection.isCollapsed || !text || !labels.length) return;
      showToolbar(selection.getRangeAt(0), text);
    });
    document.addEventListener("mousedown", (event) => {
      if (!(event.target as Element | null)?.closest?.("#binder-clipper-toolbar"))
        hideToolbar();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") hideToolbar();
    });
  }

  async function stored(): Promise<ClipHighlight[]> {
    const key = hlKey(location.href);
    return ((await chrome.storage.local.get(key))[key] ?? []) as ClipHighlight[];
  }

  // The CSS Custom Highlight API (Chrome 105+, Firefox 140+); where it isn't there,
  // highlights are <mark> elements instead.
  const highlightApi = typeof Highlight !== "undefined" && "highlights" in CSS;
  const marks = new Map<string, Highlight>();

  /** Shows the highlight under its category, where the page has its text in one place. */
  function addMark(highlight: ClipHighlight) {
    const needle = highlight.text.slice(0, 2000);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let range: Range | null = null;
    for (
      let node = walker.nextNode() as Text | null;
      node;
      node = walker.nextNode() as Text | null
    ) {
      const text = node.data.replace(/\s+/g, " ");
      const at = text.indexOf(needle);
      if (at < 0 || text.length !== node.data.length) continue;
      range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + needle.length);
      break;
    }
    if (!range) return;
    if (highlightApi) {
      let mark = marks.get(highlight.category);
      if (!mark) {
        mark = new Highlight();
        marks.set(highlight.category, mark);
        CSS.highlights.set(`binder-${highlight.category}`, mark);
      }
      mark.add(range);
      return;
    }
    const mark = document.createElement("mark");
    mark.className = `binder-clip binder-${highlight.category}`;
    try {
      range.surroundContents(mark);
    } catch {
      // The range spans elements: show nothing rather than break the page.
    }
  }

  let toolbar: HTMLElement | null = null;

  function hideToolbar() {
    toolbar?.remove();
    toolbar = null;
  }

  function showToolbar(range: Range, text: string) {
    hideToolbar();
    const host = document.createElement("div");
    host.id = "binder-clipper-toolbar";
    const rect = range.getBoundingClientRect();
    const top = rect.top > 56 ? rect.top - 44 : rect.bottom + 8;
    host.style.cssText = `all:initial;position:fixed;left:${Math.max(8, rect.left)}px;top:${top}px;z-index:2147483647;`;
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      .bar { display: flex; gap: 2px; padding: 4px; border-radius: 9px; font: 12.5px/1 system-ui, sans-serif;
        background: #fff; color: #1b161c; box-shadow: 0 12px 32px rgb(27 22 28 / 16%), 0 0 0 1px #ebe7ec; }
      button { display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 9px; border: 0; border-radius: 6px;
        background: transparent; color: inherit; font: inherit; cursor: pointer; white-space: nowrap; }
      button:hover, button:focus-visible { background: #f4f2f4; outline: none; }
      i { width: 9px; height: 9px; border-radius: 3px; display: block; }
      @media (prefers-color-scheme: dark) {
        .bar { background: #2a2129; color: #fbfbfb; box-shadow: 0 12px 32px rgb(0 0 0 / 50%), 0 0 0 1px rgb(255 255 255 / 10%); }
        button:hover, button:focus-visible { background: #382d37; }
      }`;
    const bar = document.createElement("div");
    bar.className = "bar";
    bar.setAttribute("role", "toolbar");
    for (const category of labels) {
      const button = document.createElement("button");
      button.type = "button";
      const swatch = document.createElement("i");
      swatch.style.background = CATEGORY_COLORS[category.id];
      button.append(swatch, category.label);
      button.addEventListener("click", () => {
        void saveHighlight({
          id: newHighlightId(),
          category: category.id,
          text: oneLine(text).slice(0, 2000),
        });
        hideToolbar();
        window.getSelection()?.removeAllRanges();
      });
      bar.append(button);
    }
    shadow.append(style, bar);
    document.documentElement.append(host);
    toolbar = host;
  }

  async function saveHighlight(highlight: ClipHighlight) {
    const key = hlKey(location.href);
    const list = (await stored()).slice(-499);
    if (list.some((h) => oneLine(h.text) === highlight.text)) return;
    list.push(highlight);
    await chrome.storage.local.set({
      [key]: list,
      [LS.lastCategory]: highlight.category,
    });
    addMark(highlight);
    void chrome.runtime.sendMessage({
      type: "count",
      count: list.length,
    } satisfies ToBg);
  }
}
