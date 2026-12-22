import { AssistantError } from "@scholarkit/assistant";
import { t } from "@scholarkit/i18n";
import type { Project } from "@scholarkit/editor/lib/paths";
import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import { lookUp } from "@scholarkit/editor/references/lookup";
import { withAiConsent } from "@scholarkit/mobile";
import {
  BINDER_FILE,
  itemsOf,
  NO_QUESTION,
  readBinderInfo,
  readItem,
  setProperties,
  TIMELINE_FORMAT,
  TOPICS_FORMAT,
  writeBinderFormat,
  type ItemChanges,
} from "./binder";
import {
  highlightsPathOf,
  newHighlightId,
  readHighlights,
  unitOf,
  writeHighlights,
  type Highlight,
} from "./highlights";
import type { ChatHost } from "./assistant/chat";
import { withEvents, type PropertyChange } from "./assistant/tools";
import { nameInfos } from "./people";
import type { BinderAdder } from "./phone-add";
import type { BinderStore } from "./store";
import { isReadable, readText } from "./text";
import { topicFiles, topicsIn } from "./topics";

/**
 * The assistant's host on the phone: the binder it reads and the cards it changes, answered by
 * our model through the account. The computer's (in `App.tsx`) adds the background reader and
 * a model of your own.
 */
export function phoneChatHost({
  store,
  current,
  write,
  adder,
  readOnly,
}: {
  store: BinderStore;
  /** The binder now. */
  current: () => Project | null;
  /** Writes a page: shown at once, saved in the store. */
  write: (path: string, source: string) => void;
  adder: BinderAdder;
  readOnly: () => boolean;
}): ChatHost {
  const texts = new Map<string, Promise<string[] | null>>();
  // Nothing goes to the model before the person allows it, once.
  const send =
    store.assistantTurn &&
    withAiConsent(
      store.assistantTurn,
      () => new AssistantError("not_allowed", "Sending to Mistral isn't allowed."),
    );

  const changeHighlights = (
    itemPath: string,
    change: (list: Highlight[]) => Highlight[],
  ) => {
    const now = current();
    const source = now?.pages[itemPath];
    if (!now || source === undefined) return;
    const path = highlightsPathOf(itemPath);
    const before = now.pages[path];
    write(
      path,
      writeHighlights(
        itemPath,
        change(readHighlights(before).highlights),
        before,
        unitOf(readItem(itemPath, source).file),
      ),
    );
  };

  const changeItem = (path: string, changes: ItemChanges) => {
    const source = current()?.pages[path];
    if (source === undefined) throw new Error(t("The item is gone."));
    write(path, setProperties(source, changes));
  };

  const applyProperties = (path: string, changes: PropertyChange[]) => {
    const source = current()?.pages[path];
    if (source === undefined) throw new Error(t("The item is gone."));
    const entry = readItem(path, source);
    const next: ItemChanges = {};
    for (const change of changes) {
      if (change.field === "kind") next.kind = change.after;
      else if (change.field === "authors")
        next.authors = change.after.split(/\s*;\s*/).filter(Boolean);
      else if (change.field === "year") next.year = change.after;
      else if (change.field === "publishedIn") next["published-in"] = change.after;
      else if (change.field === "publisher") next.publisher = change.after;
      else if (change.field === "doi") next.doi = change.after;
      else if (change.field === "tags")
        next.tags = [
          ...new Set([...entry.tags, ...change.after.split(/\s*,\s*/).filter(Boolean)]),
        ];
    }
    if (Object.keys(next).length) changeItem(path, next);
    const title = changes.find((change) => change.field === "title")?.after;
    const now = current()?.pages[path];
    if (title && now !== undefined) write(path, writePage({ ...readPage(now), title }));
  };

  return {
    items: () => {
      const now = current();
      return now ? itemsOf(now) : [];
    },
    allowed: (entry) => {
      const now = current();
      return Boolean(now && readBinderInfo(now).assistant) && entry.assistant;
    },
    about: () => {
      const now = current();
      return now ? readBinderInfo(now) : NO_QUESTION;
    },
    highlights: (path) =>
      readHighlights(current()?.pages[highlightsPathOf(path)]).highlights,
    topics: () => {
      const now = current();
      if (!now) return [];
      const files = topicFiles(now);
      return topicsIn(now, itemsOf(now)).map(({ name }) => {
        const file = files.find((entry) => entry.name === name);
        return { name, about: file?.about ?? "", notes: file?.markdown ?? "" };
      });
    },
    // The text of a source, read on the phone once and kept while the binder is open.
    pagesOf: (entry) => {
      const file = entry.file;
      if (!file || !isReadable(file) || !(current()?.files ?? []).includes(file))
        return Promise.resolve(null);
      let text = texts.get(file);
      if (!text) {
        text = readText(store, file).catch(() => null);
        texts.set(file, text);
      }
      return text;
    },
    searchPapers: store.searchPapers,
    lookUp: (kind, id) => lookUp({ kind, id }, []),
    freePdfs: store.openAccessPdfs,
    // The phone has no background reader: the computer reads new sources.
    canRead: () => false,
    send: () => send ?? null,
    ours: () => true,
    openItem: () => null,
    readOnly,
    applyProperties,
    addArgumentMap: (path, argdown) => {
      const source = current()?.pages[path];
      if (source === undefined) throw new Error(t("The item is gone."));
      const page = readPage(source);
      const block = `\`\`\`argdown\n${argdown}\n\`\`\`\n`;
      const markdown = page.markdown.trim()
        ? `${page.markdown.trimEnd()}\n\n${block}`
        : block;
      write(path, writePage({ ...page, markdown }));
    },
    saveNote: (title, markdown) => adder.addItem({ title, kind: "note", markdown }),
    keepHighlights: (path, kept) =>
      changeHighlights(path, (list) => {
        const taken = list.map((h) => h.id);
        const added = kept.map((h) => {
          const id = newHighlightId(taken);
          taken.push(id);
          return { ...h, id };
        });
        return [...list, ...added];
      }),
    keepEvents: (path, events) => {
      // A binder with a timeline is a version 5 binder.
      const before = current()?.pages[BINDER_FILE];
      const marked = writeBinderFormat(before, TIMELINE_FORMAT);
      if (marked !== before) write(BINDER_FILE, marked);
      changeHighlights(path, (list) => withEvents(list, events));
    },
    names: (kind) => {
      const now = current();
      return now ? nameInfos(now, itemsOf(now), kind) : [];
    },
    applyTopics: (entries) => {
      // A binder with topics is a version 2 binder.
      const before = current()?.pages[BINDER_FILE];
      const marked = writeBinderFormat(before, TOPICS_FORMAT);
      if (marked !== before) write(BINDER_FILE, marked);
      for (const entry of entries) {
        const source = current()?.pages[entry.path];
        if (source === undefined) continue;
        if (entry.highlight) {
          const id = entry.highlight.id;
          changeHighlights(entry.path, (list) =>
            list.map((h) =>
              h.id === id
                ? { ...h, topics: [...new Set([...(h.topics ?? []), ...entry.topics])] }
                : h,
            ),
          );
        } else {
          const now = readItem(entry.path, source).topics;
          changeItem(entry.path, { topics: [...new Set([...now, ...entry.topics])] });
        }
      }
    },
    addPaper: async (paper) => {
      await adder.addPaper(paper);
    },
    savePdf: async (path, doi) => {
      if (!(await adder.savePdf(path, doi)))
        throw new Error(
          t("The free PDF couldn't be saved: the publisher may block downloads."),
        );
    },
    readInBackground: () => {},
    usage: store.usage,
    memory: store.assistantMemory,
  };
}
