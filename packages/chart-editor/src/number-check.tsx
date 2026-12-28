/**
 * Check numbers: a tab of the Check panel in Cursive and Polemic, beside the citations and the
 * references. It reads the results of tests in a draft, works out each p again, and points at the
 * ones that can't be right. It uses the panel's styles, needs no account and changes nothing.
 */

import {
  checkTest,
  symbol,
  testsIn,
  type CheckedTest,
  type FoundTest,
  type Markup,
} from "@scholarkit/chart";
import { t, tn } from "@scholarkit/i18n";
import { Check, Info } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Letters } from "./Letters";

export { testsIn } from "@scholarkit/chart";

/** A result of the draft, with what came out when its p was worked out again. */
export interface NumberFound extends FoundTest, CheckedTest {
  file: string;
}

export interface NumberMark {
  found: NumberFound;
  tone: "bad" | "warn";
  selected: boolean;
}

// Only the text someone types in changes, so the others aren't read again at every key.
const lastRead = new Map<string, { source: string; found: NumberFound[] }>();

export function numbersIn(file: string, source: string, markup: Markup): NumberFound[] {
  const last = lastRead.get(file);
  if (last?.source === source) return last.found;
  const found = testsIn(source, markup).map((one) => ({
    ...one,
    ...checkTest(one, source),
    file,
  }));
  lastRead.set(file, { source, found });
  return found;
}

const keyOf = (project: string) => `scholarkit.number-check.${project}`;
/** The person's word holds for as long as the result reads the same. */
const nameOf = ({ file, said }: NumberFound) => `${file}\n${said}`;
const MOST_KEPT = 500;

function readRight(project: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(keyOf(project)) ?? "[]");
    return Array.isArray(value)
      ? value.filter((one): one is string => typeof one === "string")
      : [];
  } catch {
    return [];
  }
}

/** What the person said is right, kept on this device for each project. */
export function useNumbers(project: string, found: NumberFound[]) {
  const [right, setRight] = useState(() => ({ project, names: readRight(project) }));
  if (right.project !== project) setRight({ project, names: readRight(project) });
  const mark = useCallback(
    (one: NumberFound, on: boolean) =>
      setRight(({ names }) => {
        const rest = names.filter((name) => name !== nameOf(one));
        const next = on ? [...rest, nameOf(one)].slice(-MOST_KEPT) : rest;
        try {
          localStorage.setItem(keyOf(project), JSON.stringify(next));
        } catch {
          // Storage is full or off: it lasts until the app closes.
        }
        return { project, names: next };
      }),
    [project],
  );
  return useMemo(() => {
    const names = new Set(right.names);
    const wrong = found.filter((one) => !one.matches && !names.has(nameOf(one)));
    return {
      wrong,
      fine: found.filter((one) => !wrong.includes(one)),
      count: found.length,
      mark,
    };
  }, [found, right, mark]);
}

const LETTER = /(?<![\p{L}])(t|F|r|p|z|H|N|n|d|g|M|SD|[χηωφ])(?![\p{L}])/gu;
/** A result with its letters in italics, as papers print them. */
const Result = ({ text }: { text: string }) => (
  <Letters text={text.replace(LETTER, (letter) => symbol(letter))} />
);

/** What is wrong with a p, and what may explain it, in sentences that stand on their own. */
function whyOf(one: NumberFound): string[] {
  const p = symbol("p");
  const right = /^</.test(one.right) ? `${p} ${one.right}` : `${p} = ${one.right}`;
  return [
    t("These numbers give {result}.", { result: right }),
    ...(one.turns
      ? [
          one.turns === "clear"
            ? t("That is below .05, so this would be a clear result.")
            : t("That isn't below .05, so this would no longer be a clear result."),
        ]
      : []),
    ...(one.half
      ? [t("It is right for a one-sided test. If you did one, say so in your text.")]
      : []),
    ...(one.corrected
      ? [
          t(
            "Your text speaks of a correction for several tests. If you corrected this {p}, it is right.",
            { p },
          ),
        ]
      : []),
    ...(one.slip
      ? [
          t("With {test} it would match, so check if a digit is wrong.", {
            test: `${symbol(one.letter)} = ${one.slip}`,
          }),
        ]
      : []),
  ];
}

export function NumberTab({
  numbers: { wrong, fine, count, mark },
  where,
  scope,
  place,
  onShow,
  onMarks,
}: {
  numbers: ReturnType<typeof useNumbers>;
  /** Where they are, after the count: "on this page", "in main.tex". */
  where: string;
  scope: {
    options: { id: string; label: string }[];
    value: string;
    onChange: (id: string) => void;
  };
  /** What the button to a result says: "Go to line 77". */
  place: (found: NumberFound) => string;
  onShow: (found: NumberFound) => void;
  onMarks: (marks: NumberMark[]) => void;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const idOf = (one: NumberFound) => `${nameOf(one)}\n${one.nth}`;

  useEffect(() => {
    onMarks(
      wrong.map((found) => ({
        found,
        tone: found.turns ? "bad" : "warn",
        selected: idOf(found) === shown,
      })),
    );
  }, [wrong, shown, onMarks]);
  useEffect(() => () => onMarks([]), [onMarks]);

  const show = (one: NumberFound) => {
    setShown(idOf(one));
    onShow(one);
  };
  const p = symbol("p");

  return (
    <>
      <div className="citation-summary">
        <div className="citation-summary-line">
          <span>
            {tn(count, "{count} test result", "{count} test results")} {where}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label={t("What to check")}
          className="assistant-segmented reference-scope"
        >
          {scope.options.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={option.id === scope.value}
              onClick={() => scope.onChange(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <div className="citation-list">
        {count === 0 ? (
          <p className="citation-none">
            <Letters
              text={t(
                "We look for the result of a test with its {p}, such as {example}, and work out the {p} again.",
                {
                  p,
                  example: `${symbol("t")}(38) = 2.31, ${p} = .026`,
                },
              )}
            />
          </p>
        ) : (
          <p className="citation-none number-intro">
            <Letters
              text={`${tn(
                count,
                "We worked out its {p} again.",
                "We worked out each {p} again.",
                { p },
              )} ${
                wrong.length
                  ? tn(
                      wrong.length,
                      "{count} doesn't match its test.",
                      "{count} don't match their tests.",
                    )
                  : t("Nothing to look at.")
              }`}
            />
          </p>
        )}
        {wrong.map((one) => (
          <div
            key={idOf(one)}
            className="citation-card number-card"
            data-tone={one.turns ? "bad" : "warn"}
            data-open={idOf(one) === shown || undefined}
          >
            <div className="citation-section" data-first>
              <div className="number-title">
                <Letters text={t("This {p} doesn't match its test.", { p })} />
              </div>
              <div className="number-result">
                <Result text={one.said} />
              </div>
              <div className="citation-why">
                <span>
                  <Letters text={whyOf(one).join(" ")} />
                </span>
              </div>
            </div>
            <div className="citation-card-foot">
              <button
                type="button"
                className="assistant-button"
                onClick={() => show(one)}
              >
                {place(one)}
              </button>
              <button
                type="button"
                className="assistant-button"
                data-variant="ghost"
                onClick={() => mark(one, true)}
              >
                {t("It is right")}
              </button>
            </div>
          </div>
        ))}
        {fine.length > 0 && (
          <ul className="number-fine">
            {fine.map((one) => (
              <li key={idOf(one)}>
                <button type="button" onClick={() => show(one)} title={place(one)}>
                  <Check size={14} aria-hidden />
                  <span>
                    <Result text={one.said} />
                    {!one.matches && <small>{t("You said this is right.")}</small>}
                  </span>
                </button>
                {!one.matches && (
                  <button
                    type="button"
                    className="citation-link"
                    onClick={() => mark(one, false)}
                  >
                    {t("Undo")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="citation-foot">
        <span className="citation-foot-line">
          <Info size={12} />
          <span>
            <Letters
              text={t("Reads {letters}. No AI, on every plan.", {
                letters: ["t", "F", "r", "χ²", "H", "z"].map(symbol).join(", "),
              })}
            />
          </span>
        </span>
      </div>
    </>
  );
}
