import { t, tn } from "@scholarkit/i18n";
import { naturalName, type Author } from "@/lib/authors";
import type { Item } from "@/lib/binder";
import { languageName } from "@/lib/text-language";
import { KindIcon } from "./KindIcon";

/** “1762 · French”, “1762, this edition 1923 · English, translated by G. D. H. Cole”. */
function lineOf(item: Item, language: string): string {
  const year =
    item.dated && item.year && item.dated !== item.year
      ? t("{dated}, this edition {year}", { dated: item.dated, year: item.year })
      : item.dated || item.year;
  const by = item.translators.length
    ? t("translated by {names}", {
        names: item.translators.map(naturalName).join(", "),
      })
    : "";
  const read = language ? languageName(language) : "";
  return [year, [read, by].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
}

/** The sources an author wrote, on their page. */
export function AuthorWorks(props: {
  author: Author;
  /** The language of a source: as its item says, or as Binder reads it. */
  languageOf: (item: Item) => string;
  onOpen: (path: string) => void;
}) {
  const { author } = props;
  return (
    <>
      <div className="ct-sub">
        {t("Sources by {name}", { name: author.short })}
        <span className="line" />
        <span className="ct-hint">
          {tn(author.items.length, "{count} source", "{count} sources")}
        </span>
      </div>
      {author.items.map((item) => (
        <button
          type="button"
          key={item.path}
          className="tl-src-row w-full text-left hover:bg-accent"
          onClick={() => props.onOpen(item.path)}
        >
          <KindIcon
            kind={item.kind}
            className="size-4 flex-none text-muted-foreground"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{item.title}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {lineOf(item, props.languageOf(item))}
            </span>
          </span>
        </button>
      ))}
    </>
  );
}
