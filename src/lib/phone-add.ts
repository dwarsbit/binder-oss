import { t } from "@scholarkit/i18n";
import { baseName, type Project } from "@scholarkit/editor/lib/paths";
import {
  foundWork,
  lookUp,
  lookupOf,
  paperDetails,
  type FoundPaper,
  type FoundWork,
} from "@scholarkit/editor/references/lookup";
import {
  extensionOf,
  freeItemPath,
  ITEMS,
  itemsOf,
  kindOfFile,
  newItemSource,
  readItem,
  setProperties,
  thoughtTitle,
  titleOfFile,
  today,
  type NewItem,
  type Status,
} from "./binder";
import { authorsOf, openEpub } from "./epub";
import { firstPdf } from "./free-pdf";
import { itemOfReference, sameWork, titleOfUrl, urlOf } from "./items";
import type { BinderStore } from "./store";
import { isEpub, isReadable } from "./text";
import { keepPage } from "./webpage";

/**
 * What a typed or shared text adds to the binder: a work its DOI, ISBN, arXiv or PubMed ID
 * names, looked up; a link; or a thought.
 */
export type ToAdd =
  | { kind: "work"; work: FoundWork }
  | { kind: "link"; url: string; title: string }
  | { kind: "thought"; text: string };

/** What the person chose on the way in: the item's status and a note under it. */
export interface AddOptions {
  status?: Status | null;
  note?: string;
}

/** The binder that is added to: its store, the binder as it is now, and showing a change. */
export interface AddHost {
  store: BinderStore;
  /** The binder now, with what was added. */
  project(): Project | null;
  /** Shows the binder with what was just added. */
  commit(next: Project): void;
  /** Your name, in a binder others work in too: new items say who added them. */
  addedBy?: () => string | undefined;
}

/** A link shared from a page often has the page's title before it: the link is the last word. */
export function linkIn(text: string): string | null {
  const words = text.trim().split(/\s+/);
  const last = words[words.length - 1] ?? "";
  return urlOf(last);
}

/** The text before a shared link, when there is some: the page's title. */
function titleBefore(text: string, url: string): string {
  const words = text.trim().split(/\s+/);
  return words.length > 1
    ? text
        .trim()
        .slice(0, text.trim().lastIndexOf(words.at(-1)!))
        .trim()
    : titleOfUrl(url);
}

/** The thought's title and the rest, as Add to binder writes it on the computer. */
export function thoughtParts(text: string): { title: string; markdown: string } {
  const title = thoughtTitle(text);
  const lines = text.trim().split(/\r?\n/);
  const rest = title.endsWith("…") ? text.trim() : lines.slice(1).join("\n").trim();
  return { title, markdown: rest ? `${rest}\n` : "" };
}

/** Adds what the person typed with a note under it, where they gave one. */
const withNote = (markdown: string | undefined, note: string | undefined) => {
  const extra = note?.trim();
  if (!extra) return markdown;
  return markdown?.trim() ? `${markdown.trim()}\n\n${extra}\n` : `${extra}\n`;
};

/**
 * Adding to a binder on the phone: what the computer's Add to binder adds (a DOI or other ID,
 * a link, a found paper, a file, a thought), with the open-access PDF fetched for a work.
 * `App.tsx` keeps its own, which also attaches a PDF to the item that waits for it.
 */
export function binderAdder(host: AddHost) {
  const { store } = host;

  const items = () => {
    const now = host.project();
    return now ? itemsOf(now) : [];
  };

  const inBinder = (kind: "doi" | "arxiv" | "pubmed" | "isbn", id: string) => {
    const there = id ? sameWork(items(), kind, id) : undefined;
    if (there)
      throw new Error(
        t("This work is in the binder already: “{title}”.", { title: there.title }),
      );
  };

  /** Writes the item, with its file next to it; its path. */
  const addItem = async (
    entry: NewItem,
    options: { data?: Blob; download?: string; extension?: string } = {},
  ): Promise<string> => {
    const current = host.project();
    if (!current) throw new Error(t("The binder isn't open yet."));
    const { path, file } = freeItemPath(current, entry.title, options.extension ?? "");
    let saved = false;
    if (options.data && file) {
      await store.writeFile(file, options.data);
      saved = true;
    } else if (options.download && file && store.download) {
      await store.download(options.download, file);
      saved = true;
    }
    const text = newItemSource({
      ...entry,
      file: saved && file ? baseName(file) : entry.file,
      addedBy: entry.addedBy ?? host.addedBy?.(),
    });
    const latest = host.project() ?? current;
    host.commit({
      ...latest,
      folders: latest.folders.includes(ITEMS)
        ? latest.folders
        : [...latest.folders, ITEMS],
      pages: { ...latest.pages, [path]: text },
      files: saved && file ? [...(latest.files ?? []), file].sort() : latest.files,
    });
    await store.writePage(path, text);
    return path;
  };

  /** A web address as the binder keeps it: the page's article, or its PDF. */
  const fetchForBinder = async (url: string) => {
    if (!store.fetchWeb) return null;
    const fetched = await store.fetchWeb(url);
    if (fetched.contentType === "application/pdf")
      return { kind: "pdf" as const, url: fetched.url };
    if (!fetched.html) return null;
    const kept = keepPage(fetched.html, fetched.url, today());
    return kept ? { kind: "page" as const, title: kept.title, html: kept.html } : null;
  };

  /** The first open-access PDF of a work that can be fetched; null when there is none. */
  const freePdf = async (doi: string): Promise<string | null> => {
    if (!doi || !store.openAccessPdfs || !store.download) return null;
    return firstPdf(await store.openAccessPdfs(doi), fetchForBinder).catch(() => null);
  };

  /** Saves a work's free PDF next to its item, once the item is there. */
  const attachPdf = async (path: string, pdf: string) => {
    if (!store.download) return;
    const source = host.project()?.pages[path];
    if (source === undefined || readItem(path, source).file) return;
    const file = path.replace(/\.md$/i, ".pdf");
    await store.download(pdf, file);
    const latest = host.project();
    const now = latest?.pages[path];
    if (!latest || now === undefined) return;
    const next = setProperties(now, { file: baseName(file) });
    host.commit({
      ...latest,
      pages: { ...latest.pages, [path]: next },
      files: [...new Set([...(latest.files ?? []), file])].sort(),
    });
    await store.writePage(path, next);
  };

  /** What a text adds, looked up where it names a work. Throws when the work is there already. */
  const prepare = async (text: string): Promise<ToAdd> => {
    const lookup = lookupOf(text) ?? lookupOf(linkIn(text) ?? "");
    if (lookup) {
      inBinder(lookup.kind, lookup.id);
      const work = await lookUp(lookup, []);
      if (!work)
        throw new Error(
          {
            doi: t(
              "Crossref knows no work with this DOI. Check it, or add the work as a link.",
            ),
            isbn: t(
              "Open Library knows no book with this ISBN. Check it, or add the book as a note.",
            ),
            arxiv: t(
              "arXiv knows no preprint with this ID. Check it, or add the preprint as a link.",
            ),
            pubmed: t(
              "PubMed knows no article with this ID. Check it, or add the article as a link.",
            ),
          }[lookup.kind],
        );
      inBinder("doi", work.doi);
      inBinder("arxiv", work.arxiv);
      inBinder("pubmed", work.pmid);
      return { kind: "work", work };
    }
    const url = linkIn(text);
    if (url) return { kind: "link", url, title: titleBefore(text, url) };
    return { kind: "thought", text };
  };

  /** Adds what `prepare` found; the new item's path. A work's free PDF follows, when it has one. */
  const add = async (
    what: ToAdd,
    options: AddOptions & { pdf?: string | null } = {},
  ): Promise<string> => {
    const status = options.status;
    if (what.kind === "work") {
      const entry = itemOfReference(what.work);
      const path = await addItem({
        ...entry,
        ...(status !== undefined && { status }),
        markdown: withNote(entry.markdown, options.note),
      });
      const doi = what.work.doi;
      // Looked up already for the share sheet, or looked up now, without holding the item up.
      void (async () => {
        const pdf = options.pdf === undefined ? await freePdf(doi) : options.pdf;
        if (pdf) await attachPdf(path, pdf);
      })().catch(() => {});
      return path;
    }
    if (what.kind === "link") {
      const found = await fetchForBinder(what.url).catch(() => null);
      const base = {
        url: what.url,
        ...(status !== undefined && { status }),
        markdown: withNote("", options.note),
      };
      if (found?.kind === "page")
        return addItem(
          { ...base, title: found.title || what.title, kind: "webpage" },
          { data: new Blob([found.html], { type: "text/html" }), extension: ".html" },
        );
      if (found?.kind === "pdf")
        return addItem(
          { ...base, title: what.title, kind: "article" },
          { download: found.url, extension: ".pdf" },
        ).catch(() => addItem({ ...base, title: what.title, kind: "webpage" }));
      return addItem({ ...base, title: what.title, kind: "webpage" });
    }
    const parts = thoughtParts(what.text);
    return addItem({
      ...parts,
      markdown: withNote(parts.markdown, options.note),
      kind: "thought",
      ...(status !== undefined && { status }),
    });
  };

  /** Adds a paper a search found, with its free PDF where there is one. */
  const addPaper = async (paper: FoundPaper): Promise<string> => {
    inBinder("doi", paper.doi);
    inBinder("arxiv", paper.arxiv);
    inBinder("pubmed", paper.pmid);
    const work = await paperDetails(paper);
    if (work.pmid !== paper.pmid) inBinder("pubmed", work.pmid);
    return add({ kind: "work", work: foundWork(work, []) });
  };

  /** Adds a PDF or EPUB as an item, with what an EPUB says about itself. */
  const addFile = async (file: File, options: AddOptions = {}): Promise<string> => {
    let book: Partial<NewItem> = {};
    if (isEpub(file.name)) {
      try {
        const opened = openEpub(await file.arrayBuffer());
        book = {
          authors: authorsOf(opened),
          year: opened.year,
          publisher: opened.publisher,
          isbn: opened.isbn,
          ...(opened.title && { title: opened.title }),
        };
      } catch {
        // Added by its file name.
      }
    }
    return addItem(
      {
        title: titleOfFile(file.name) || t("Untitled"),
        kind: kindOfFile(file.name),
        ...book,
        ...(options.status !== undefined && { status: options.status }),
        markdown: withNote("", options.note),
      },
      { data: file, extension: extensionOf(file.name) },
    );
  };

  /** Adds a note of the person's own: a thought, with the first line as its title. */
  const addNote = (text: string) => add({ kind: "thought", text });

  /** Saves the free PDF of a work next to its item; false when none could be saved. */
  const savePdf = async (path: string, doi: string): Promise<boolean> => {
    const pdf = await freePdf(doi);
    if (!pdf) return false;
    await attachPdf(path, pdf);
    return true;
  };

  return {
    prepare,
    add,
    addPaper,
    addFile,
    addNote,
    freePdf,
    savePdf,
    /** Adds an item as it is given, such as a note the assistant wrote. */
    addItem: (entry: NewItem) => addItem(entry),
  };
}

export type BinderAdder = ReturnType<typeof binderAdder>;

/** Whether the phone can add this file: a PDF or an EPUB, which it reads. */
export const takesShared = (name: string) =>
  isReadable(name) && /\.(pdf|epub)$/i.test(name);
