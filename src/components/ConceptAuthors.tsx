import { ContextMenu, type MenuAt } from "@scholarkit/editor/components/ContextMenu";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import { ChevronDown, ChevronUp, Loader2, MoreHorizontal, Plus, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  MOST_COLUMNS,
  outsideText,
  wordingLabel,
  wordsBy,
  type AuthorColumn,
} from "@/lib/by-author";
import type { ConceptUses, Sense, Use } from "@/lib/concepts";
import type { ConceptNote } from "@/lib/assistant/concepts";
import { useVocabulary } from "@/lib/use-concepts";
import {
  AssistantNote,
  AssistantRow,
  UseCard,
  type ConceptActions,
  type ConceptAssistant,
} from "./ConceptPage";
import { SenseBar, senseColor, yearsText } from "./ConceptsPage";

/** Your line on what a term means for an author: as high as it is long, saved when you leave it. */
export function MeansField({
  value,
  name,
  readOnly,
  onSave,
}: {
  value: string;
  /** The author's last name. */
  name: string;
  readOnly: boolean;
  onSave: (value: string) => void;
}) {
  const [typed, setTyped] = useState(value);
  const [seen, setSeen] = useState(value);
  const field = useRef<HTMLTextAreaElement>(null);
  if (seen !== value) {
    setSeen(value);
    setTyped(value);
  }
  // Where the browser can't size a field to its text, it is sized here.
  useLayoutEffect(() => {
    if (!field.current || CSS.supports("field-sizing", "content")) return;
    field.current.style.height = "auto";
    field.current.style.height = `${field.current.scrollHeight}px`;
  }, [typed]);
  if (readOnly) return <p className="ca-means">{value}</p>;
  return (
    <textarea
      ref={field}
      rows={1}
      className="ca-means"
      aria-label={t("What it means for {name}", { name })}
      placeholder={t("Write it in one line")}
      value={typed}
      maxLength={300}
      onChange={(event) => setTyped(event.target.value.replace(/\r?\n/g, " "))}
      onBlur={() => {
        const next = typed.replace(/\s+/g, " ").trim();
        if (next !== value) onSave(next);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") setTyped(value);
      }}
    />
  );
}

/** A form or a word with how often it is there. */
export const CountChip = ({ text, count }: { text: string; count: number }) => (
  <span className="ct-chip">
    <span className="truncate">{text}</span>
    <b>{count}</b>
  </span>
);

/** How many uses a column shows before “Show all”, and how many more each click shows. */
const FIRST = 2;
const MORE = 100;

/**
 * The uses a column opens with: one from each of the author's sources in
 * turn, so the original and a translation both show; the ones with a
 * sense go first.
 */
function firstUses(uses: Use[], most: number): Use[] {
  const lists = new Map<string, Use[]>();
  for (const use of uses) {
    const list = lists.get(use.source.item.path);
    if (list) list.push(use);
    else lists.set(use.source.item.path, [use]);
  }
  for (const list of lists.values())
    list.sort((a, b) => Number(b.sense !== null) - Number(a.sense !== null));
  const picked: Use[] = [];
  for (let at = 0; picked.length < Math.min(most, uses.length); at++)
    for (const list of lists.values())
      if (list[at] && picked.length < most) picked.push(list[at]);
  return picked;
}

/** The senses of one author as a bar, with the largest one named. */
function SenseShare({ column, senses }: { column: AuthorColumn; senses: Sense[] }) {
  const parts = [
    ...senses.map((sense) => ({
      sense: sense.name as string | null,
      count: column.senses.get(sense.name) ?? 0,
    })),
    { sense: null, count: column.senses.get(null) ?? 0 },
  ].filter((part) => part.count > 0);
  const top = parts
    .filter((part) => part.sense !== null)
    .sort((a, b) => b.count - a.count)[0];
  return (
    <>
      <SenseBar parts={parts} senses={senses.map((s) => s.name)} className="ca-bar" />
      <p className="ca-top">
        {top ? (
          <>
            <span
              className="ct-dot"
              style={senseColor(senses.findIndex((s) => s.name === top.sense))}
            />
            {t("{share}% {sense}", {
              share: Math.round((top.count / column.uses.length) * 100),
              sense: top.sense!,
            })}
          </>
        ) : (
          t("Not sorted yet")
        )}
      </p>
    </>
  );
}

/**
 * A concept by author: up to four authors side by side, with what the
 * term means for each, their words for it, its senses, the words it
 * appears with and the uses.
 */
export function ConceptAuthors(props: {
  /** Everyone with a use; null while Binder looks through the sources. */
  columns: AuthorColumn[] | null;
  /** The ones that show. */
  shown: AuthorColumn[];
  found: ConceptUses | null;
  senses: Sense[];
  note: ConceptNote | null;
  assistant?: ConceptAssistant;
  progress: { done: number; total: number };
  actions: ConceptActions;
  /** Picks the authors to compare, by name. */
  onPick: (names: string[]) => void;
  onMeans: (author: string, means: string) => void;
  onOpenAuthor: (name: string) => void;
  /** Opens the author's sources, names and forms, to change them. */
  onSources: (name: string) => void;
}) {
  const { columns, shown, senses, actions, note, assistant } = props;
  const { readOnly } = actions;
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [open, setOpen] = useState<Record<string, number>>({});
  const sources = useMemo(() => shown.flatMap((column) => column.sources), [shown]);
  const counted = useVocabulary(sources, shown.length > 0);
  const near = useMemo(
    () => (counted ? new Map(shown.map((c) => [c.author.name, wordsBy(c)])) : null),
    [counted, shown],
  );
  const scroller = useRef<HTMLDivElement>(null);
  const names = shown.map((column) => column.author.name);
  const count = names.length;
  useEffect(() => {
    // A new author stands at their date, which may be out of sight.
    scroller.current?.scrollTo({ left: 0 });
  }, [count]);

  if (!columns)
    return (
      <p className="ca-empty" role="status">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        {props.progress.total > 1
          ? t("Looking through your sources: {done} of {total}", props.progress)
          : t("Looking through your sources…")}
      </p>
    );
  if (!columns.length)
    return (
      <p className="ca-empty">
        {props.found?.uses.length
          ? t(
              "The sources that use this term have no authors yet. Add them in the details of each source.",
            )
          : t(
              "None of these forms is in the text of your sources. Change the forms, or add a source that uses the term.",
            )}
      </p>
    );

  const others = columns.filter((column) => !names.includes(column.author.name));
  const row = (
    label: string,
    cell: (column: AuthorColumn) => React.ReactNode,
    className?: string,
  ) => (
    <tr className={className}>
      <th scope="row">{label}</th>
      {shown.map((column) => (
        <td key={column.author.name}>{cell(column)}</td>
      ))}
    </tr>
  );

  return (
    <>
      <div className="ca-pick">
        <span className="text-muted-foreground">{t("Compare")}</span>
        {shown.map(({ author }) => (
          <span key={author.name} className="ca-on">
            <span className="truncate">{author.short}</span>
            {shown.length > 1 && (
              <button
                type="button"
                aria-label={t("Take off {name}", { name: author.name })}
                title={t("Take off")}
                onClick={() =>
                  props.onPick(names.filter((other) => other !== author.name))
                }
              >
                <X className="size-3" aria-hidden />
              </button>
            )}
          </span>
        ))}
        {others.length > 0 && (
          <button
            type="button"
            className="ca-on add"
            disabled={shown.length >= MOST_COLUMNS}
            title={
              shown.length >= MOST_COLUMNS
                ? t("Up to four authors stand side by side. Take one off first.")
                : undefined
            }
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              setMenu({
                x: box.left,
                y: box.bottom + 4,
                entries: [...others]
                  .sort((a, b) => b.uses.length - a.uses.length)
                  .slice(0, 40)
                  .map((column) => ({
                    label: `${column.author.name} · ${tn(column.uses.length, "{count} use", "{count} uses")}`,
                    onSelect: () => props.onPick([...names, column.author.name]),
                  })),
              });
            }}
          >
            <Plus className="size-3" aria-hidden />
            {t("Add author")}
          </button>
        )}
        <span className="flex-1" />
        {senses.length > 0 && (
          <span className="ca-legend">
            {senses.map((sense, i) => (
              <span key={sense.name} title={sense.about || undefined}>
                <span className="ct-dot" style={senseColor(i)} />
                {sense.name}
              </span>
            ))}
            <span className="text-muted-foreground">
              <span className="ct-dot" style={senseColor(-1)} />
              {t("Not sorted yet")}
            </span>
          </span>
        )}
      </div>
      {menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}
      {assistant && (assistant.running || assistant.error || assistant.note) && (
        <div className="ca-said">
          <AssistantRow assistant={assistant} offers={[]} />
        </div>
      )}
      {note && note.differ.length > 0 && (
        <AssistantNote
          kind="differ"
          title={t("How they differ")}
          sentences={note.differ}
          actions={actions}
          onAgain={
            assistant && !assistant.busy && !assistant.running && shown.length > 1
              ? () => assistant.onRun("differ")
              : undefined
          }
        />
      )}
      <div ref={scroller} className="ca-scroll">
        <table className="ca-table" style={{ minWidth: 84 + shown.length * 230 }}>
          <colgroup>
            <col className="w-[84px]" />
            {shown.map((column) => (
              <col key={column.author.name} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td />
              {shown.map((column) => (
                <th scope="col" key={column.author.name}>
                  <div className="flex items-start gap-1">
                    <span className="min-w-0 flex-1">
                      <button
                        type="button"
                        className="ca-name"
                        title={t("Open the author's page")}
                        onClick={() => props.onOpenAuthor(column.author.name)}
                      >
                        {column.author.name}
                      </button>
                      <span className="ca-when">
                        {[
                          yearsText(column.first, column.last),
                          tn(column.uses.length, "{count} use", "{count} uses"),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="ct-icon-btn -mr-1.5"
                      aria-label={t("Options for {name}", { name: column.author.name })}
                      title={t("Options")}
                      onClick={(event) => {
                        const box = event.currentTarget.getBoundingClientRect();
                        setMenu({
                          x: box.right - 200,
                          y: box.bottom + 4,
                          entries: [
                            {
                              label: t("Open the author's page"),
                              onSelect: () => props.onOpenAuthor(column.author.name),
                            },
                            ...(readOnly
                              ? []
                              : [
                                  {
                                    label: t("Sources, names and forms…"),
                                    onSelect: () => props.onSources(column.author.name),
                                  },
                                ]),
                            ...(shown.length > 1
                              ? [
                                  "separator" as const,
                                  {
                                    label: t("Take off"),
                                    onSelect: () =>
                                      props.onPick(
                                        names.filter((n) => n !== column.author.name),
                                      ),
                                  },
                                ]
                              : []),
                          ],
                        });
                      }}
                    >
                      <MoreHorizontal className="size-4" aria-hidden />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row(t("Means"), (column) => (
              <MeansField
                value={column.note?.means ?? ""}
                name={column.author.short}
                readOnly={readOnly}
                onSave={(means) => props.onMeans(column.author.name, means)}
              />
            ))}
            {row(t("Words"), (column) => (
              <div className="ca-words">
                {column.wordings
                  .filter((wording) => wording.forms.length > 0)
                  .map((wording) => (
                    <div key={wordingLabel(wording)}>
                      <span className="l">{wordingLabel(wording)}</span>
                      <span className="c">
                        {wording.forms.map(({ form, count: n }) => (
                          <CountChip key={form} text={form} count={n} />
                        ))}
                      </span>
                    </div>
                  ))}
              </div>
            ))}
            {senses.length > 0 &&
              row(t("Senses"), (column) => (
                <SenseShare column={column} senses={senses} />
              ))}
            {row(t("Appears with"), (column) => {
              if (!near)
                return (
                  <Loader2
                    className="size-3.5 animate-spin text-muted-foreground"
                    aria-label={t("Counting the words of your sources…")}
                  />
                );
              const words = near.get(column.author.name) ?? [];
              return words.length ? (
                <div className="ca-words">
                  {words.map((entry) => (
                    <span className="c" key={wordingLabel(entry.wording)}>
                      {entry.words.map((word) => (
                        <CountChip
                          key={word.word}
                          text={word.word}
                          count={word.count}
                        />
                      ))}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {t("Too few uses to tell")}
                </span>
              );
            })}
            {row(
              t("Uses"),
              (column) => {
                const { name, short } = column.author;
                const limit = open[name] ?? FIRST;
                const uses =
                  limit > FIRST
                    ? column.uses.slice(0, limit)
                    : firstUses(column.uses, FIRST);
                return (
                  <>
                    {uses.map((use) => (
                      <UseCard
                        key={use.id}
                        use={use}
                        // The words row says which forms were found.
                        main={use.form ?? ""}
                        actions={actions}
                        senses={senses}
                        cite="title"
                      />
                    ))}
                    {column.uses.length > limit && (
                      <button
                        type="button"
                        className="ct-more mr-3"
                        onClick={() =>
                          setOpen((now) => ({
                            ...now,
                            [name]: limit > FIRST ? limit + MORE : MORE,
                          }))
                        }
                      >
                        {limit > FIRST
                          ? tn(
                              Math.min(column.uses.length - limit, MORE),
                              "Show {count} more",
                              "Show {count} more",
                            )
                          : tn(
                              column.uses.length,
                              "Show all {count}",
                              "Show all {count}",
                            )}
                        <ChevronDown className="size-3" aria-hidden />
                      </button>
                    )}
                    {limit > FIRST && (
                      <button
                        type="button"
                        className="ct-more"
                        onClick={() => setOpen((now) => ({ ...now, [name]: FIRST }))}
                      >
                        {t("Show fewer")}
                        <ChevronUp className="size-3" aria-hidden />
                      </button>
                    )}
                    {column.outside > 0 && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {outsideText(column.outside, short)}
                      </p>
                    )}
                  </>
                );
              },
              cn("uses"),
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {t(
          "Words next to a term are those that stand in a sentence with it more often than elsewhere in the same author's text.",
        )}
      </p>
    </>
  );
}
