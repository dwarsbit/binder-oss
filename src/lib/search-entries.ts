import { searchText } from "@scholarkit/editor/lib/page-entries";
import type { SearchEntry } from "@scholarkit/search";
import type { Project } from "@scholarkit/editor/lib/paths";
import { t } from "@scholarkit/i18n";
import {
  isOwnWriting,
  itemByline,
  itemsOf,
  kindLabel,
  statusLabel,
  type Item,
} from "./binder";
import {
  extractPathOf,
  isPicturePath,
  readExtract,
  withExtractPages,
} from "@scholarkit/search/extract";
import { highlightsPathOf, readHighlights, unitOf } from "./highlights";
import { isTranscriptPath, readTranscript } from "./transcript";
import { isEpub, isPdf, normalize, type FileText, type TextIndex } from "./text";
import { topicFiles } from "./topics";

/**
 * A binder as entries for search (see `@scholarkit/search`):
 * each item's details and notes, each page of its file, the text read
 * from its picture, each highlight, and each topic's page. The API makes the same entries for the web
 * (apps/api/src/search/entries.ts): change both.
 */

/** A file's pages as search reads them, worked out once per file text. */
const normalized = new WeakMap<FileText, string[]>();
const pagesOf = (file: FileText) => {
  let pages = normalized.get(file);
  if (!pages) {
    pages = file.pages.map((words) => normalize(words));
    normalized.set(file, pages);
  }
  return pages;
};

const yearOf = (item: Item) => {
  const year = Number.parseInt(item.year, 10);
  return Number.isFinite(year) ? year : null;
};

/** The details of an item as one line of words: journal, DOI, tags… */
function detailsLine(item: Item): string {
  return [
    item.year,
    item.publishedIn,
    item.publisher,
    item.doi,
    item.isbn,
    item.arxiv,
    item.pmid,
    item.url,
    kindLabel(item.kind),
    item.status ? statusLabel(item.status) : "",
    item.tags.join(", "),
    item.topics.join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function searchEntries(project: Project, text: TextIndex | null): SearchEntry[] {
  const entries: SearchEntry[] = [];
  for (const item of itemsOf(project)) {
    const own = isOwnWriting(item.kind);
    const base = {
      item: item.path,
      title: item.title,
      byline: item.authors.join("; "),
      meta: itemByline(item),
      kind: item.kind,
      ...(item.status ? { status: item.status } : {}),
      tags: item.tags,
      year: yearOf(item),
    };
    const notes = searchText(item.markdown);
    if (own) {
      entries.push({
        ...base,
        id: item.path,
        scope: "notes",
        place: { kind: "notes" },
        text: [notes, item.tags.join(", "), item.topics.join(", ")]
          .filter(Boolean)
          .join("\n"),
      });
      continue;
    }
    entries.push({
      ...base,
      id: item.path,
      scope: "sources",
      place: { kind: "details" },
      text: detailsLine(item),
    });
    if (notes)
      entries.push({
        ...base,
        id: `${item.path}#notes`,
        scope: "notes",
        place: { kind: "notes" },
        text: notes,
      });
    const unit = unitOf(item.file);
    for (const mark of readHighlights(project.pages[highlightsPathOf(item.path)])
      .highlights)
      entries.push({
        ...base,
        id: `${item.path}#highlight=${mark.id}`,
        scope: "highlights",
        place: { kind: "highlight", id: mark.id, n: mark.page, unit },
        text: mark.text,
      });
    const picture =
      item.file && isPicturePath(item.file)
        ? readExtract(project.pages[extractPathOf(item.file)] ?? "")
        : null;
    if (picture?.text)
      entries.push({
        ...base,
        id: `${item.path}#picture`,
        scope: "sources",
        place: { kind: "picture" },
        text: normalize(picture.text),
      });
    if (item.file && isTranscriptPath(item.file)) {
      readTranscript(project.pages[item.file]).turns.forEach((turn, at) => {
        if (!turn.text) return;
        entries.push({
          ...base,
          id: `${item.path}#turn=${at}`,
          scope: "sources",
          place: { kind: "transcript", n: turn.time },
          text: normalize(turn.speaker ? `${turn.speaker}: ${turn.text}` : turn.text),
        });
      });
      continue;
    }
    if (!item.file) continue;
    const file = text?.[item.file];
    const pdf = isPdf(item.file);
    const epub = isEpub(item.file);
    // A scan read on our server has its text in a file next to it.
    const scan = pdf
      ? readExtract(project.pages[extractPathOf(item.file)] ?? "")
      : null;
    const pages = withExtractPages(
      file ? pagesOf(file) : undefined,
      scan?.pages?.map((page) => normalize(page)),
    );
    pages?.forEach((words, at) => {
      if (!words) return;
      entries.push({
        ...base,
        id: `${item.path}#page=${at + 1}`,
        scope: "sources",
        place: pdf
          ? { kind: "page", n: at + 1 }
          : epub
            ? { kind: "chapter", n: at + 1 }
            : { kind: "webpage" },
        text: words,
      });
    });
  }
  for (const topic of topicFiles(project))
    entries.push({
      id: topic.path,
      item: topic.path,
      scope: "topics",
      place: { kind: "topic", name: topic.name },
      title: topic.name,
      byline: "",
      meta: t("Topic"),
      text: [topic.about, searchText(topic.markdown)].filter(Boolean).join("\n"),
    });
  return entries;
}
