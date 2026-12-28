import {
  LEVEL,
  pilesOf,
  shufflesOf,
  written,
  type NumberStyle,
  type Result,
  type Shuffles,
} from "@scholarkit/chart";
import { t } from "@scholarkit/i18n";
import { ticksOf } from "@scholarkit/plots";
import { Dices, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Letters } from "./Letters";

/** What a shuffle does with the table, in words. */
function shuffledWords({ of }: Shuffles, again: boolean, times: string): string {
  switch (of) {
    case "gap":
      return again
        ? t(
            "Suppose nothing really changed. Then everyone was as likely to go up as down. So we made each change a plus or a minus at random, {times} times, and took the average each time.",
            { times },
          )
        : t(
            "Suppose there is no real difference. Then it doesn’t matter who is in which group. So we shuffled the rows into two random groups, {times} times, and measured the gap each time.",
            { times },
          );
    case "spread":
      return again
        ? t(
            "Suppose nothing really changed. Then it is chance which value of someone came first. So we shuffled the values of each one, {times} times, and measured how far the averages lie apart.",
            { times },
          )
        : t(
            "Suppose there is no real difference. Then it doesn’t matter who is in which group. So we shuffled the rows into random groups, {times} times, and measured how far the groups lie apart.",
            { times },
          );
    case "link":
      return t(
        "Suppose there is no real link. Then any value of the one could go with any value of the other. So we shuffled them, {times} times, and measured the link each time.",
        { times },
      );
    case "parts":
      return t(
        "Suppose there is no real link. Then it doesn’t matter who is in which group. So we shuffled the rows into random groups, {times} times, and measured how much the parts differ.",
        { times },
      );
  }
}

const axisWords = ({ of, ranks }: Shuffles, again: boolean): string => {
  if (of === "link") return t("Link after shuffling, from −1 to 1");
  if (of === "parts") return t("How much the parts differ after shuffling");
  if (of === "spread") return t("How far the averages lie apart after shuffling");
  return ranks
    ? t("Gap in rank after shuffling")
    : again
      ? t("Average change with random signs")
      : t("Gap between two random groups");
};

/** What p means, shown with the table itself: how often shuffling it gives as much. */
export function Chance({
  result,
  numbers,
  p,
  onClose,
}: {
  result: Result;
  numbers: NumberStyle;
  /** As the answer writes it. */
  p: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [round, setRound] = useState(0);
  // Another round of the same shuffling.
  const shuffles = useMemo(
    () => (round < 0 ? null : shufflesOf(result)),
    [result, round],
  );
  const again = result.data.is === "moments";
  const whole = (value: number) => written(value, numbers, 0);
  const clear = result.p < LEVEL;
  const counts = shuffles && {
    as: whole(shuffles.as),
    times: whole(shuffles.found.length),
  };

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
  }, []);

  return (
    <dialog
      ref={dialog}
      className="cht-chance"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div>
        <header>
          <h3 id={titleId}>
            <Letters text={t("What does {p} mean?", { p })} />
          </h3>
          <button
            type="button"
            className="cht-icon"
            aria-label={t("Close")}
            title={t("Close")}
            onClick={onClose}
          >
            <X aria-hidden />
          </button>
        </header>
        {shuffles && counts ? (
          <>
            <p>{shuffledWords(shuffles, again, counts.times)}</p>
            <Piles shuffles={shuffles} numbers={numbers} again={again} />
            <p>
              <b>
                {shuffles.as === 0
                  ? t(
                      "None of the {times} shuffles gave as much as your table.",
                      counts,
                    )
                  : clear
                    ? t(
                        "Only {as} of {times} shuffles gave as much as your table, or more.",
                        counts,
                      )
                    : t(
                        "{as} of {times} shuffles gave as much as your table, or more.",
                        counts,
                      )}
              </b>{" "}
              <Letters
                text={t(
                  "The test calculates that part with a formula instead of shuffling, and gives {p}.",
                  { p },
                )}
              />{" "}
              {clear
                ? t("So chance alone is an unlikely explanation.")
                : t("So chance alone can explain it.")}
            </p>
          </>
        ) : (
          <p>
            <Letters
              text={t(
                "Suppose there is nothing real behind your numbers, only chance. Then {p} says in which part of all studies like this one you would still find as much as here, or more. The smaller it is, the less chance alone explains.",
                { p },
              )}
            />
          </p>
        )}
        <ul>
          <li>
            <X aria-hidden />
            {t("It is not the chance that you are wrong.")}
          </li>
          <li>
            <X aria-hidden />
            {t(
              "It doesn’t say how large or important something is. Look at the size for that.",
            )}
          </li>
          {!clear && (
            <li>
              <X aria-hidden />
              {t(
                "It doesn’t show that there is nothing. There may be too few values to tell.",
              )}
            </li>
          )}
        </ul>
        {shuffles && (
          <footer>
            <button
              type="button"
              className="cht-button"
              onClick={() => setRound((one) => one + 1)}
            >
              <Dices aria-hidden />
              {t("Shuffle again")}
            </button>
          </footer>
        )}
      </div>
    </dialog>
  );
}

/** How often the shuffles gave what, with those as large as the table's own in color. */
function Piles({
  shuffles,
  numbers,
  again,
}: {
  shuffles: Shuffles;
  numbers: NumberStyle;
  again: boolean;
}) {
  const piles = useMemo(() => pilesOf(shuffles), [shuffles]);
  const { own, of } = shuffles;
  const top = Math.max(...piles.map(({ less, as }) => less + as));
  const rungs = ticksOf(0, top * 1.05, 4);
  const [from, to] = [piles[0].from, piles.at(-1)!.to];
  const at = (value: number) => `${((value - from) / (to - from)) * 100}%`;
  const high = (count: number) => `${(count / (top * 1.05)) * 100}%`;
  // How far apart several groups lie has no unit that someone knows.
  const known = of === "gap" || of === "link";
  const marks = known
    ? ticksOf(from, to, 5).map((one) => ({
        at: one.at,
        label: written(one.at, numbers, (one.label.split(".")[1] ?? "").length),
      }))
    : [{ at: 0, label: "0" }];
  return (
    <figure className="cht-piles">
      <figcaption>
        <span>
          <i />
          {t("Less than your table")}
        </span>
        <span>
          <i data-as />
          {t("As much, or more")}
        </span>
      </figcaption>
      <div className="cht-piles-area" aria-hidden>
        <em>{t("How often")}</em>
        {rungs.map((rung) => (
          <u key={rung.at} style={{ bottom: high(rung.at) }}>
            <small>{written(rung.at, numbers, 0)}</small>
          </u>
        ))}
        <div>
          {piles.map((pile) => (
            <span key={pile.from}>
              <i data-as style={{ height: high(pile.as) }} />
              <i style={{ height: high(pile.less) }} />
            </span>
          ))}
          <s style={{ left: at(own) }}>
            <small data-left={own > (from + to) / 2 || undefined}>
              {t("Your table")}
            </small>
          </s>
        </div>
      </div>
      <div className="cht-piles-axis" aria-hidden>
        {marks.map((mark) => (
          <small key={mark.at} style={{ left: at(mark.at) }}>
            {mark.label}
          </small>
        ))}
      </div>
      <p aria-hidden>{axisWords(shuffles, again)}</p>
    </figure>
  );
}
