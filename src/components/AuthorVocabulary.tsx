import { t, tn } from "@scholarkit/i18n";
import { ArrowRight, Loader2, Plus } from "lucide-react";
import { wordingLabel, type AuthorColumn, type Wording } from "@/lib/by-author";
import type { ConceptFile } from "@/lib/concepts";
import { CountChip, MeansField } from "./ConceptAuthors";

/** A concept as one author uses it. */
export interface VocabularyRow {
  concept: ConceptFile;
  column: AuthorColumn;
  /** The other authors who use it, by their last names, the most uses first. */
  others: string[];
}

/** Languages with a column of their own; what is left goes in the last one. */
const LANGUAGES = 3;
/** Forms a cell shows. */
const FORMS = 6;

const keyOf = (wording: Wording) =>
  JSON.stringify([wording.language, wording.translators]);

/**
 * Your concepts as an author's own sources use them: the words in the
 * original and in each translation, and your line on what each means.
 */
export function AuthorVocabulary(props: {
  name: string;
  /** Null while Binder looks through the sources. */
  rows: VocabularyRow[] | null;
  /** How many concepts the binder follows. */
  concepts: number;
  /** Whether any of the author's sources has text Binder can read. */
  hasText: boolean;
  readOnly: boolean;
  onMeans: (concept: ConceptFile, means: string) => void;
  onOpenConcept: (name: string) => void;
  /** Opens the concept with this author beside the others. */
  onCompare: (name: string) => void;
  onTrack: () => void;
}) {
  const { rows, readOnly } = props;
  const wordings = rows?.[0]?.column.wordings ?? [];
  const own = wordings.length > LANGUAGES ? wordings.slice(0, LANGUAGES - 1) : wordings;
  const rest = new Set(wordings.slice(own.length).map(keyOf));
  const track = !readOnly && (
    <button type="button" className="ct-more mt-3" onClick={props.onTrack}>
      <Plus className="size-3.5" aria-hidden />
      {t("Track a term…")}
    </button>
  );
  const chips = (forms: Wording["forms"]) => (
    <span className="c">
      {forms.slice(0, FORMS).map(({ form, count }) => (
        <CountChip key={form} text={form} count={count} />
      ))}
      {forms.length > FORMS && (
        <span className="self-center text-xs text-muted-foreground">
          +{forms.length - FORMS}
        </span>
      )}
    </span>
  );
  return (
    <>
      <h3 className="ct-sub">
        {t("Vocabulary")}
        <span className="line" />
        <span className="ct-hint">
          {t("Your concepts, as {name} uses them", { name: props.name })}
        </span>
      </h3>
      {!rows ? (
        <p
          className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"
          role="status"
        >
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {t("Looking through your sources…")}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-3 text-[13px] text-muted-foreground">
          {!props.hasText
            ? t(
                "None of these sources has text yet. Add a PDF, an e-book or a web page to one, and its words show here.",
              )
            : props.concepts
              ? t("None of your concepts is in the text of these sources.")
              : t(
                  "Track a term, such as “freedom”, and the words {name} has for it show here.",
                  { name: props.name },
                )}
        </p>
      ) : (
        <div className="ca-voc-scroll">
          <table className="ca-voc">
            <colgroup>
              <col style={{ width: "22%" }} />
              {[...own.map(keyOf), ...(rest.size ? ["rest"] : [])].map((key) => (
                <col key={key} style={{ width: `${wordings.length > 1 ? 21 : 30}%` }} />
              ))}
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>{t("Concept")}</th>
                {own.map((wording) => (
                  <th key={keyOf(wording)}>{wordingLabel(wording)}</th>
                ))}
                {rest.size > 0 && <th>{t("Other texts")}</th>}
                <th>{t("What it means for {name}", { name: props.name })}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ concept, column, others }) => (
                <tr key={concept.path}>
                  <th scope="row">
                    <button
                      type="button"
                      className="ca-name"
                      onClick={() => props.onOpenConcept(concept.name)}
                    >
                      {concept.name}
                    </button>
                    {others.length > 0 && (
                      <button
                        type="button"
                        className="o"
                        onClick={() => props.onCompare(concept.name)}
                      >
                        <ArrowRight className="mt-[3px] size-3 flex-none" aria-hidden />
                        <span>
                          {others.length > 3
                            ? tn(
                                others.length,
                                "Compare with {count} other author",
                                "Compare with {count} other authors",
                              )
                            : t("Compare with {names}", { names: others.join(", ") })}
                        </span>
                      </button>
                    )}
                  </th>
                  {own.map((wording) => (
                    <td key={keyOf(wording)}>
                      {chips(
                        column.wordings.find((w) => keyOf(w) === keyOf(wording))
                          ?.forms ?? [],
                      )}
                    </td>
                  ))}
                  {rest.size > 0 && (
                    <td>
                      {chips(
                        column.wordings
                          .filter((w) => rest.has(keyOf(w)))
                          .flatMap((w) => w.forms),
                      )}
                    </td>
                  )}
                  <td>
                    <MeansField
                      value={column.note?.means ?? ""}
                      name={props.name}
                      readOnly={readOnly}
                      onSave={(means) => props.onMeans(concept, means)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows && track}
    </>
  );
}
