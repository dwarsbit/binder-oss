import type { TagSort } from "./binder";
import { ASPECTS, FIRST_VIEW, type Aspect, type ListView } from "./list-view";

/** Small things this window remembers; the app works without them. */
function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is full or off.
  }
}

function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function forget(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is off.
  }
}

/** The binder folder the desktop app had open last. */
export const loadFolder = () => recall("binder.folder");
export const saveFolder = (path: string) => remember("binder.folder", path);
export const forgetFolder = () => forget("binder.folder");

/** The view a binder opened last: a list, or an item by its path. */
export const loadView = () => recall("binder.view");
export const saveView = (view: string) => remember("binder.view", view);

/** How the reading list shows: as a list or as a board. */
export const loadLayout = (): "list" | "board" =>
  recall("binder.layout") === "list" ? "list" : "board";
export const saveLayout = (layout: "list" | "board") =>
  remember("binder.layout", layout);

/** How a saved list shows: as a list or as a chart. */
export const loadListLayout = (): "list" | "chart" =>
  recall("binder.list-layout") === "chart" ? "chart" : "list";
export const saveListLayout = (layout: "list" | "chart") =>
  remember("binder.list-layout", layout);

/** What the chart of a list shows. */
export function loadListView(): ListView {
  try {
    const kept = JSON.parse(recall("binder.list-chart") ?? "null") as Partial<ListView>;
    const known = (aspect: unknown): aspect is Aspect =>
      ASPECTS.includes(aspect as Aspect);
    if (known(kept?.across) && (kept.color === null || known(kept.color)))
      return { across: kept.across, color: kept.color, shares: kept.shares === true };
  } catch {
    // Not ours, or cut short.
  }
  return FIRST_VIEW;
}
export const saveListView = (view: ListView) =>
  remember("binder.list-chart", JSON.stringify(view));

const SIDEBAR_WIDTH = 248;
export function loadSidebarWidth(): number {
  const width = Number(recall("binder.sidebar-width"));
  return Number.isFinite(width) && width > 0 ? width : SIDEBAR_WIDTH;
}
export const saveSidebarWidth = (width: number) =>
  remember("binder.sidebar-width", String(Math.round(width)));

/** The groups of the sidebar that can be closed. */
export type SidebarGroupId = "lists" | "topics" | "tags";
const GROUPS: SidebarGroupId[] = ["lists", "topics", "tags"];

/** The sidebar's closed groups. All are open at first. */
export function loadClosedGroups(): SidebarGroupId[] {
  const closed = recall("binder.sidebar-closed")?.split(",") ?? [];
  return GROUPS.filter((group) => closed.includes(group));
}
export const saveClosedGroups = (groups: SidebarGroupId[]) =>
  remember("binder.sidebar-closed", groups.join(","));

/** How the sidebar sorts the tags. From A to Z at first. */
export const loadTagSort = (): TagSort =>
  recall("binder.tag-sort") === "used" ? "used" : "name";
export const saveTagSort = (sort: TagSort) => remember("binder.tag-sort", sort);

/** The format the last export was in. */
export const loadExportFormat = () => recall("binder.export-format");
export const saveExportFormat = (format: string) =>
  remember("binder.export-format", format);

/** Whether Binder recognizes the text of scans and pictures by itself, in the background. On at first. */
export const loadRecognizeInBackground = () =>
  recall("binder.recognize-in-background") !== "off";
export const saveRecognizeInBackground = (on: boolean) =>
  remember("binder.recognize-in-background", on ? "on" : "off");

/** Whether our server reads scans and pictures, on Plus and Pro. On at first. */
export const loadRecognizeOnServer = () =>
  recall("binder.recognize-on-server") !== "off";
export const saveRecognizeOnServer = (on: boolean) =>
  remember("binder.recognize-on-server", on ? "on" : "off");

/** Whether search also finds passages by their meaning, on Plus and Pro. On at first. */
export const loadSearchByMeaning = () => recall("binder.search-by-meaning") !== "off";
export const saveSearchByMeaning = (on: boolean) =>
  remember("binder.search-by-meaning", on ? "on" : "off");

/** The languages text was last recognized in, as Tesseract names them: "nld+eng". */
export const loadTextLanguages = () => recall("binder.text-languages");
export const saveTextLanguages = (languages: string) =>
  remember("binder.text-languages", languages);

/** Whether works added from Zotero bring their PDFs along. On at first. */
export const loadZoteroFiles = () => recall("binder.zotero-files") !== "off";
export const saveZoteroFiles = (on: boolean) =>
  remember("binder.zotero-files", on ? "on" : "off");
