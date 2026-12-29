import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { Select } from "@scholarkit/editor/components/Select";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import { Info } from "lucide-react";
import { useMemo, useState } from "react";
import {
  isOwnPage,
  naturalName,
  ownPagesText,
  readOwnPages,
  sameSpelling,
  type Author,
} from "@/lib/authors";
import type { Item, ItemChanges } from "@/lib/binder";
import { outsideText } from "@/lib/by-author";
import { uniqueForms, type ConceptSource, type Use } from "@/lib/concepts";
import { unitOf } from "@/lib/highlights";
import { languageOptions } from "@/lib/language-options";
import { isPaged } from "@/lib/text";
import { languageOfPages } from "@/lib/text-language";
import { ChipBox } from "./ChipBox";
import { KindIcon } from "./KindIcon";

interface Draft {
  item: Item;
  language: string;
  translators: string;
  from: string;
  to: string;
}

const draftOf = (item: Item): Draft => {
  const own = readOwnPages(item.authorPages);
  return {
    item,
    language: item.language,
    translators: item.translators.join("; "),
    from: own?.from ? String(own.from) : "",
    to: own?.to ? String(own.to) : "",
  };
};

const digits = (text: string) => text.replace(/\D/g, "").slice(0, 5);

/** The pages a draft says are the author's; null when the last is before the first. */
function pagesOf(draft: Draft): string | null {
  const text = ownPagesText({
    from: draft.from ? Number(draft.from) : null,
    to: draft.to ? Number(draft.to) : null,
  });
  return !text || readOwnPages(text) ? text : null;
}

const namesOf = (text: string) =>
  text
    .split(";")
    .map((name) => name.trim())
    .filter(Boolean);

/** What the dialog changes. */
export interface AuthorChanges {
  items: Array<{ path: string; changes: ItemChanges }>;
  /** Their other names; absent when they stay. */
  aka?: string[];
  /** The forms only they have for the open concept; absent when they stay. */
  forms?: string[];
}

/**
 * An author's sources: the language of each, who translated it and
 * which of its pages are the author's; the names that are them; and,
 * from a concept, the forms that count in their sources alone.
 */
export function AuthorDialog({
  author,
  texts,
  concept,
  onSave,
  onClose,
}: {
  author: Author;
  /** The text of the sources that have any, by the item's path. */
  texts: Map<string, ConceptSource>;
  /** The concept it was opened from, with its uses and the author's own forms. */
  concept?: { name: string; uses: Use[]; forms: string[] };
  onSave: (changes: AuthorChanges) => void;
  onClose: () => void;
}) {
  const [drafts, setDrafts] = useState(() => author.items.map(draftOf));
  const before = useMemo(() => author.file?.aka ?? [], [author]);
  const [aka, setAka] = useState(before);
  const [forms, setForms] = useState(concept?.forms ?? []);
  const change = (path: string, changes: Partial<Draft>) =>
    setDrafts((now) =>
      now.map((draft) => (draft.item.path === path ? { ...draft, ...changes } : draft)),
    );
  const wrong = drafts.some((draft) => pagesOf(draft) === null);
  const usesBy = useMemo(() => {
    const uses = new Map<string, Use[]>();
    for (const use of concept?.uses ?? []) {
      const list = uses.get(use.source.item.path);
      if (list) list.push(use);
      else uses.set(use.source.item.path, [use]);
    }
    return uses;
  }, [concept]);
  const outside = drafts.reduce((sum, draft) => {
    const item = { ...draft.item, authorPages: pagesOf(draft) ?? "" };
    return (
      sum +
      (usesBy.get(item.path) ?? []).filter((use) => !isOwnPage(item, use.page)).length
    );
  }, 0);
  // What the sources call them, when it isn't one of the names below.
  const spellings = [...new Set(author.spellings.map(naturalName))].filter(
    (name) => ![author.name, ...aka].some((other) => sameSpelling(other, name)),
  );

  const save = () => {
    if (wrong) return;
    const items = drafts.flatMap((draft) => {
      const { item } = draft;
      const changes: ItemChanges = {};
      if (draft.language !== item.language) changes.language = draft.language || null;
      const translators = namesOf(draft.translators);
      if (translators.join("\n") !== item.translators.join("\n"))
        changes.translators = translators;
      const pages = pagesOf(draft) ?? "";
      if (pages !== item.authorPages) changes["author-pages"] = pages || null;
      return Object.keys(changes).length ? [{ path: item.path, changes }] : [];
    });
    onSave({
      items,
      ...(aka.join("\n") !== before.join("\n") ? { aka } : {}),
      ...(concept && forms.join("\n") !== concept.forms.join("\n") ? { forms } : {}),
    });
  };

  return (
    <Dialog
      title={t("Sources by {name}", { name: author.name })}
      onClose={onClose}
      className="ct-dialog ca-dialog"
    >
      <p className="mt-1 text-xs text-muted-foreground">
        {t("Binder reads the language from the text. Change what is wrong.")}
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {drafts.map((draft) => {
          const { item } = draft;
          const text = texts.get(item.path);
          const uses = usesBy.get(item.path)?.length ?? 0;
          const paged = Boolean(item.file && isPaged(item.file));
          return (
            <section key={item.path} className="ca-src" aria-label={item.title}>
              <div className="flex items-center gap-2">
                <KindIcon
                  kind={item.kind}
                  className="size-4 flex-none text-muted-foreground"
                />
                <b className="min-w-0 flex-1 truncate" title={item.title}>
                  {item.title}
                </b>
                {concept && uses > 0 && (
                  <span className="flex-none text-xs text-muted-foreground tabular-nums">
                    {tn(uses, "{count} use", "{count} uses")}
                  </span>
                )}
              </div>
              <div className="ca-src-grid">
                <span>{t("Language")}</span>
                <Select
                  className="tl-filter h-7 justify-self-start"
                  aria-label={t("Language of {title}", { title: item.title })}
                  value={draft.language}
                  options={languageOptions(
                    draft.language,
                    text ? languageOfPages(text.pages) : "",
                  )}
                  onChange={(language) => change(item.path, { language })}
                />
                <label htmlFor={`tr:${item.path}`}>{t("Translated by")}</label>
                <input
                  id={`tr:${item.path}`}
                  className="event-input h-7 text-xs"
                  placeholder={t("Nobody: it is the original")}
                  value={draft.translators}
                  maxLength={300}
                  onChange={(event) =>
                    change(item.path, { translators: event.target.value })
                  }
                />
                {paged && (
                  <>
                    <span>
                      {unitOf(item.file) === "chapter"
                        ? t("Chapters by {name}", { name: author.short })
                        : t("Pages by {name}", { name: author.short })}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <input
                        className="event-input h-7 w-16 text-xs tabular-nums"
                        inputMode="numeric"
                        aria-label={t("First page of the author's text")}
                        aria-invalid={pagesOf(draft) === null || undefined}
                        placeholder={t("first")}
                        value={draft.from}
                        onChange={(event) =>
                          change(item.path, { from: digits(event.target.value) })
                        }
                      />
                      {t("to")}
                      <input
                        className="event-input h-7 w-16 text-xs tabular-nums"
                        inputMode="numeric"
                        aria-label={t("Last page of the author's text")}
                        aria-invalid={pagesOf(draft) === null || undefined}
                        placeholder={t("last")}
                        value={draft.to}
                        onChange={(event) =>
                          change(item.path, { to: digits(event.target.value) })
                        }
                      />
                    </span>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <p className="ca-hint">
        <Info className="mt-0.5 size-3.5 flex-none text-tint" aria-hidden />
        <span>
          {concept && outside > 0
            ? outsideText(outside, author.short)
            : t(
                "Leave out an introduction or notes by someone else: only the pages {name} wrote count. The pages are those of the file, as Binder numbers them.",
                { name: author.short },
              )}
        </span>
      </p>
      <div className="fl">
        {t("Other names of the same person")}
        {spellings.length > 0 && (
          <span className={cn("m min-w-0 flex-1 truncate")}>
            {t("In your sources: {names}", { names: spellings.join(", ") })}
          </span>
        )}
      </div>
      <ChipBox
        values={aka}
        unique={(values) =>
          [...new Set(values.map((value) => value.replace(/\s+/g, " ").trim()))].filter(
            Boolean,
          )
        }
        label={t("Another name")}
        placeholder={t("Another name")}
        onChange={setAka}
      />
      {concept && (
        <>
          <div className="fl">
            {t("Extra forms, only in {name}", { name: author.short })}
            <span className="m">
              {t("They count for “{concept}” in these sources alone", {
                concept: concept.name,
              })}
            </span>
          </div>
          <ChipBox
            values={forms}
            unique={uniqueForms}
            label={t("Add a form")}
            placeholder={t("Add a form")}
            onChange={setForms}
          />
        </>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={wrong}
          onClick={save}
        >
          {t("Save")}
        </button>
      </div>
    </Dialog>
  );
}
