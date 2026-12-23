import { accountPage, projectPage } from "@scholarkit/account-menu/addresses";
import type {
  ClipCategory,
  ClipHighlight,
  ClipMatch,
  ClipperBinder,
  ClipResponse,
  ClipStatus,
  LookedUpWork,
} from "@scholarkit/contracts";

/**
 * What the clipper's parts share: the storage keys, the messages between the popup, the
 * background worker and the content script, and the address a page's highlights are kept under.
 */

/** Where the Scholarkit server runs, unless the user sets another in the settings. */
export const DEFAULT_ORIGIN = "https://api.scholarkit.app";

/** Binder's page for a binder, or for the item at `item` in it, for the server at `origin`. */
export const binderPage = (origin: string, binder: string, item = ""): string =>
  projectPage("binder", binder, origin) +
  (item ? `?${new URLSearchParams({ item }).toString()}` : "");

/** A page of the account (sign-in, the Allow page), for the server at `origin`. */
export const accountAddress = (origin: string, path: string): string =>
  accountPage(path, origin);

/** Keys in chrome.storage.local. */
export const LS = {
  origin: "origin",
  /** The bearer token from the sign-in, and who it is for. */
  token: "token",
  user: "user",
  /** The binder saved to last, and the status chosen last. */
  binder: "binder",
  status: "status",
  highlightMode: "highlightMode",
  lastCategory: "lastCategory",
} as const;

export interface SignedInUser {
  name: string;
  email: string;
}

/** What the page is, as the content script read it. */
export interface Detected {
  /** Identifiers the page gives, the strongest first: a DOI, an arXiv ID, a PubMed ID. */
  doi?: string;
  arxiv?: string;
  pmid?: string;
  /** A paper's details from the page's citation tags, when it has them. */
  work?: LookedUpWork;
  /** The PDF the page links to as the paper's, from its citation_pdf_url tag. */
  pdfUrl?: string;
}

/** The page as the content script captures it. */
export interface Captured {
  url: string;
  title: string;
  author?: string;
  /** The page's article, as Binder keeps a web page; missing when it has too little text. */
  kept?: string;
  /** The selected text, when there is a selection. */
  selection?: string;
  /** The tab shows a PDF. */
  isPdf: boolean;
  detected: Detected;
}

/** Where a page's PDF would come from, when the popup offers to save it. */
export type PdfSource =
  | { from: "tab"; url: string }
  | { from: "page"; url: string }
  | { from: "open-access"; url: string };

/** What the popup shows for the active tab. */
export type PageReport =
  | { ok: false; reason: "signed-out" | "page" | "offline" }
  | {
      ok: true;
      url: string;
      title: string;
      author?: string;
      /** The paper the page is, as our API looked it up or the page described it. */
      work?: LookedUpWork;
      /** How the details were found. */
      foundBy?: "doi" | "arxiv" | "pubmed" | "page";
      kept: boolean;
      pdf?: PdfSource;
      isPdf: boolean;
      matches: ClipMatch[];
      /** The highlights made on this page in this browser. */
      highlights: ClipHighlight[];
      highlightMode: boolean;
      binders: ClipperBinder[];
      binder: string | null;
      status: ClipStatus;
    };

/** What the popup asks the background worker to save. */
export interface SaveRequest {
  binder: string;
  status: ClipStatus;
  tags: string[];
  note: string;
  pdf: boolean;
}

export type SaveAnswer =
  { ok: true; clip: ClipResponse; origin: string } | { ok: false; message: string };

/** A message from the background worker to a content script. */
export type BgMessage =
  | { from: "binder-clipper"; type: "capture" }
  | {
      from: "binder-clipper";
      type: "highlight-mode";
      on: boolean;
      labels: CategoryLabel[];
    };

/** A message to the background worker. */
export type ToBg =
  | { type: "state" }
  | { type: "sign-in"; create: boolean }
  | { type: "sign-out" }
  | { type: "inspect" }
  | { type: "save"; request: SaveRequest }
  | { type: "add-highlights"; binder: string }
  | { type: "highlight-mode"; on: boolean }
  | { type: "count"; count: number }
  | { type: "new-binder"; name: string };

/** What making a binder from the popup answers. */
export type NewBinderAnswer =
  { ok: true; binder: ClipperBinder } | { ok: false; message: string };

export interface ClipperState {
  origin: string;
  user: SignedInUser | null;
}

/** A highlight category with its label, as the toolbar shows it. */
export interface CategoryLabel {
  id: ClipCategory;
  label: string;
}

/** The categories' colors, as Binder shows them. */
export const CATEGORY_COLORS: Record<ClipCategory, string> = {
  claim: "oklch(80% 0.15 80)",
  definition: "oklch(72% 0.12 245)",
  method: "oklch(68% 0.14 300)",
  finding: "oklch(74% 0.15 155)",
  quote: "oklch(70% 0.12 20)",
};

/** The address as a page's highlights are kept under it: no fragment, no trailing slash. */
export function clipUrlKey(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/** The highlights of a page, under their storage key. */
export const hlKey = (url: string) => `hl:${clipUrlKey(url)}`;

/** One line of text: what a highlight keeps of a selection. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** A new id for a highlight: six letters and digits, as Binder's. */
export function newHighlightId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes]
    .map((byte) => "abcdefghijklmnopqrstuvwxyz0123456789"[byte % 36])
    .join("");
}

/** The highlights made here that the binder's item doesn't have yet, by their text. */
export function newHighlights(
  local: ClipHighlight[],
  saved: ClipHighlight[],
): ClipHighlight[] {
  const known = new Set(saved.map((highlight) => oneLine(highlight.text)));
  return local.filter((highlight) => !known.has(oneLine(highlight.text)));
}

export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  const all = await chrome.storage.local.get(key);
  return (all[key] as T | undefined) ?? fallback;
}

export async function setJSON(key: string, value: unknown): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}
