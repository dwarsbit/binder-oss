import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import { t, tn } from "@scholarkit/i18n";
import { Loader2, UserPen } from "lucide-react";
import type { AuthorSummary } from "@/lib/by-author";
import { languageName } from "@/lib/text-language";
import { yearsText } from "./ConceptsPage";
import { NameQuestions, type NameQuestion } from "./NameQuestions";

/** How many concepts a row names, and how many questions on names show at once. */
const CONCEPTS = 5;
const QUESTIONS = 3;

/**
 * The authors of a binder: everyone who wrote a source in it, with when
 * they wrote, their languages and the concepts you follow in their work.
 */
export function AuthorsPage(props: {
  binder: string;
  authors: AuthorSummary[];
  /** Sources with at least one author. */
  sources: number;
  /** Binder is still looking for the concepts in the sources. */
  looking: boolean;
  /** Names that may be the same person. */
  questions: NameQuestion[];
  onOpen: (name: string) => void;
  /** List or Debate; absent where there is no debate view. */
  tabs?: React.ReactNode;
  start?: React.ReactNode;
  end?: React.ReactNode;
}) {
  const { authors, questions } = props;
  const concepts = authors.some((author) => author.concepts.length > 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs">
        {props.start}
        <UserPen className="size-4 flex-none text-tint-foreground" aria-hidden />
        <h1 className="truncate text-sm font-semibold">{t("Authors")}</h1>
        <span className="flex-1 truncate text-muted-foreground tabular-nums">
          {authors.length > 0 &&
            [
              tn(authors.length, "{count} author", "{count} authors"),
              tn(props.sources, "{count} source", "{count} sources"),
            ].join(" · ")}
        </span>
        {props.tabs}
        {props.end}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto" id="page-scroll">
        {authors.length === 0 ? (
          <EmptyState
            illustration="magnifier"
            title={t("No authors yet")}
            help={t(
              "Everyone who wrote a source in this binder shows here. Add a source, or fill in the authors in its details.",
            )}
          />
        ) : (
          <div className="ct-wrap wide">
            <p className="text-2xs text-muted-foreground">{props.binder}</p>
            <h2 className="topic-title">{t("Authors")}</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {t(
                "Everyone who wrote a source in this binder, and the concepts you follow in their work.",
              )}
            </p>
            {questions.length > 0 && (
              <div className="mt-4">
                <NameQuestions questions={questions.slice(0, QUESTIONS)} />
                {questions.length > QUESTIONS && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {tn(
                      questions.length - QUESTIONS,
                      "{count} more name to check after these.",
                      "{count} more names to check after these.",
                    )}
                  </p>
                )}
              </div>
            )}
            {props.looking && (
              <p
                className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground"
                role="status"
              >
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {t("Looking through your sources…")}
              </p>
            )}
            <table className="tl-table ct-table big ca-list mt-5">
              <thead>
                <tr>
                  <th>{t("Author")}</th>
                  <th>{t("Written")}</th>
                  <th className="n">{t("Sources")}</th>
                  <th>{t("Languages")}</th>
                  {concepts && <th>{t("Concepts")}</th>}
                </tr>
              </thead>
              <tbody>
                {authors.map((entry) => {
                  const { author } = entry;
                  return (
                    <tr
                      key={author.name}
                      tabIndex={0}
                      onClick={() => props.onOpen(author.name)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") props.onOpen(author.name);
                      }}
                    >
                      <td>
                        <span className="nm">
                          <UserPen
                            className="size-4 flex-none text-tint-foreground"
                            aria-hidden
                          />
                          <b>{author.name}</b>
                        </span>
                        {author.file?.about && (
                          <span className="ab">{author.file.about}</span>
                        )}
                      </td>
                      <td className="m tabular-nums">
                        {yearsText(entry.first, entry.last)}
                      </td>
                      <td className="n">{author.items.length}</td>
                      <td className="m">
                        {entry.languages.map(languageName).join(", ")}
                      </td>
                      {concepts && (
                        <td>
                          <span className="flex flex-wrap gap-1">
                            {entry.concepts.slice(0, CONCEPTS).map(({ name }) => (
                              <span className="ct-chip" key={name}>
                                {name}
                              </span>
                            ))}
                            {entry.concepts.length > CONCEPTS && (
                              <span className="self-center text-xs text-muted-foreground">
                                +{entry.concepts.length - CONCEPTS}
                              </span>
                            )}
                          </span>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
