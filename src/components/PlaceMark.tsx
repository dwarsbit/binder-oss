import { useState } from "react";
import { t } from "@scholarkit/i18n";
import { hasPlace, placeMark, type Highlight, type Unit } from "@/lib/highlights";
import { exampleOf, isPassage, tidyPassage, type Numbering } from "@/lib/numbering";

/** Where a highlight is: “514a · p. 223”, the work's own number before the edition's page. */
export function PlaceMark({
  highlight,
  unit,
  children,
}: {
  highlight: Pick<Highlight, "page" | "ref">;
  unit: Unit;
  /** In the passage's place: a field to change it. */
  children?: React.ReactNode;
}) {
  const place = hasPlace(highlight.page, unit) ? placeMark(unit, highlight.page) : "";
  const passage =
    children ??
    (highlight.ref ? (
      <span className="font-medium text-tint-foreground">{highlight.ref}</span>
    ) : null);
  if (!passage && !place) return null;
  return (
    <span className="flex min-w-0 items-center gap-1 whitespace-nowrap tabular-nums">
      {passage}
      {highlight.ref && place && <span aria-hidden>·</span>}
      {place && <span>{place}</span>}
    </span>
  );
}

/**
 * A highlight's passage, to change or fill in: a button with it, and a field once clicked.
 * What is typed is written the scheme's way; what isn't a passage doesn't save.
 */
export function PassageField({
  passage,
  numbering,
  onChange,
}: {
  passage: string | undefined;
  numbering: Numbering;
  onChange: (passage: string | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null)
    return (
      <button
        type="button"
        className={
          passage
            ? "rounded-[4px] px-0.5 font-medium text-tint-foreground hover:bg-tint-soft"
            : "passage-add rounded-[4px] px-0.5 hover:bg-muted hover:text-foreground"
        }
        title={passage ? t("Change the passage") : t("Add the passage")}
        onClick={() => setDraft(passage ?? "")}
      >
        {passage ?? t("Add passage")}
      </button>
    );
  const wrong =
    Boolean(draft.trim()) && !isPassage(numbering, tidyPassage(numbering, draft));
  return (
    <input
      autoFocus
      className="passage-input"
      aria-label={t("Passage")}
      aria-invalid={wrong}
      title={
        wrong
          ? t("Not a passage in this numbering, such as {example}", {
              example: exampleOf(numbering),
            })
          : undefined
      }
      placeholder={exampleOf(numbering)}
      value={draft}
      maxLength={60}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const next = tidyPassage(numbering, draft);
        if (!wrong && next !== (passage ?? "")) onChange(next || null);
        setDraft(null);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setDraft(null);
      }}
    />
  );
}
