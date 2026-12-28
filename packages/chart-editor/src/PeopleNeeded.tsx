import {
  EFFECTS,
  peopleNeeded,
  power,
  STUDIES,
  symbol,
  written,
  type Study,
} from "@scholarkit/chart";
import { format, t } from "@scholarkit/i18n";
import { ticksOf } from "@scholarkit/plots";
import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { ForPaper } from "./Letters";
import { Pick } from "./Pick";
import { newChart } from "./read";

const OFTEN = [0.8, 0.9, 0.95];
const GROUPS = [3, 4, 5, 6];
/** A size that many studies stop at, to see what it is worth. */
const USUAL = 30;

const studyName = (study: Study): string => {
  switch (study) {
    case "two":
      return t("Do two groups differ?");
    case "same":
      return t("Do the same people change?");
    case "groups":
      return t("Do three or more groups differ?");
    case "link":
      return t("Do two things go together?");
  }
};

/** What small, medium and large come down to. */
const effectNames = (study: Study): [string, string, string] => {
  switch (study) {
    case "two":
      return [
        t("Small, a fifth of the usual spread"),
        t("Medium, half the usual spread"),
        t("Large, four fifths of the usual spread"),
      ];
    case "same":
      return [
        t("Small, a fifth of how much changes vary"),
        t("Medium, half of how much changes vary"),
        t("Large, four fifths of how much changes vary"),
      ];
    default:
      return [t("Small"), t("Medium"), t("Large")];
  }
};

interface Plan {
  study: Study;
  /** Small, medium or large. */
  size: 0 | 1 | 2;
  often: number;
  groups: number;
}

/** The answer, and what a smaller study would find. */
function answerOf({ study, groups }: Plan, need: number, count: (n: number) => string) {
  const people = { count: count(need) };
  switch (study) {
    case "two":
      return t("You need {count} people in each group, so {total} in total.", {
        ...people,
        total: count(need * 2),
      });
    case "groups":
      return t("You need {count} people in each group, so {total} in total.", {
        ...people,
        total: count(need * groups),
      });
    case "same":
      return t("You need {count} people, measured twice.", people);
    case "link":
      return t("You need {count} people.", people);
  }
}

/** The sentence for a paper is English in every language, as in the other apps. */
function paperOf(plan: Plan, need: string, effect: string, often: string): string {
  const own = { effect, power: often, count: need, t: symbol("t") };
  switch (plan.study) {
    case "two":
      return format(
        "To detect an effect of {effect} with {power} power at α = .05 in a two-sided {t}-test, we needed {count} participants per group.",
        own,
      );
    case "same":
      return format(
        "To detect an effect of {effect} with {power} power at α = .05 in a two-sided paired {t}-test, we needed {count} participants.",
        own,
      );
    case "groups":
      return format(
        "To detect an effect of {effect} with {power} power at α = .05 in a one-way ANOVA with {groups} groups, we needed {count} participants per group.",
        { ...own, groups: plan.groups },
      );
    case "link":
      return format(
        "To detect a correlation of {effect} with {power} power at α = .05 in a two-sided test, we needed {count} participants.",
        own,
      );
  }
}

const LETTER: Record<Study, string> = { two: "d", same: "d", groups: "f", link: "r" };

/** Before someone collects data: how many people it takes to find a difference that is there. */
export function PeopleNeeded({ onBack }: { onBack: () => void }) {
  const [plan, setPlan] = useState<Plan>({
    study: "two",
    size: 1,
    often: OFTEN[0],
    groups: GROUPS[0],
  });
  const { study, size, often, groups } = plan;
  const change = (own: Partial<Plan>) => setPlan({ ...plan, ...own });
  const [numbers] = useState(() => newChart("", []).style.numbers);
  const count = (n: number) => written(n, numbers, 0);
  const percent = (part: number) => `${written(part * 100, numbers, 0)}%`;
  const effect = EFFECTS[study][size];
  // Never null: the smallest effect here takes under 2,000 people.
  const need = useMemo(
    () => peopleNeeded(study, effect, often, groups) ?? 0,
    [study, effect, often, groups],
  );
  const few = need > USUAL * 1.2 ? USUAL : Math.max(4, Math.round(need / 2));
  const fewFind = percent(power(study, effect, few, groups));
  const inGroups = study === "two" || study === "groups";
  const names = effectNames(study);

  return (
    <section className="cht-people" aria-labelledby="cht-people-title">
      <div>
        <button type="button" className="cht-button is-quiet" onClick={onBack}>
          <ArrowLeft aria-hidden />
          {t("Back")}
        </button>
        <h2 id="cht-people-title">{t("How many people do you need?")}</h2>
        <p>
          {t(
            "With too few people, a real difference can go unnoticed. Work this out before you collect data.",
          )}
        </p>
        <div className="cht-people-picks">
          <Pick
            label={t("Your question")}
            entries={STUDIES.map((one) => ({
              label: studyName(one),
              checked: one === study,
              onSelect: () => change({ study: one }),
            }))}
          >
            {studyName(study)}
          </Pick>
          {study === "groups" && (
            <Pick
              label={t("Groups")}
              entries={GROUPS.map((one) => ({
                label: String(one),
                checked: one === groups,
                onSelect: () => change({ groups: one }),
              }))}
            >
              {groups}
            </Pick>
          )}
          <Pick
            label={
              study === "link"
                ? t("The link you expect")
                : t("The difference you expect")
            }
            entries={([0, 1, 2] as const).map((one) => ({
              label: names[one],
              checked: one === size,
              onSelect: () => change({ size: one }),
            }))}
          >
            {names[size]}
          </Pick>
          <Pick
            label={t("Chance to find it, if it is real")}
            entries={OFTEN.map((one) => ({
              label: percent(one),
              checked: one === often,
              onSelect: () => change({ often: one }),
            }))}
          >
            {percent(often)}
          </Pick>
        </div>
        <p className="cht-people-tip">
          {study === "link"
            ? t(
                "Not sure what to expect? Take the weakest link that would matter to you.",
              )
            : t(
                "Not sure what to expect? Take the smallest difference that would matter to you.",
              )}
        </p>
        <div role="status">
          <h3>{answerOf(plan, need, count)}</h3>
          <p>
            {inGroups
              ? t(
                  "With {count} in each group, you would find it in only about {chance} of studies.",
                  { count: count(few), chance: fewFind },
                )
              : t(
                  "With {count} people, you would find it in only about {chance} of studies.",
                  { count: count(few), chance: fewFind },
                )}{" "}
            {t("Some people drop out, so ask a few more.")}
          </p>
        </div>
        <Curve
          label={inGroups ? t("People in each group") : t("People")}
          chance={(n) => power(study, effect, n, groups)}
          marks={[few, need]}
          said={(n) =>
            t("{count} people: {chance}", {
              count: count(n),
              chance: percent(power(study, effect, n, groups)),
            })
          }
          count={count}
          percent={percent}
        />
        <ForPaper
          text={paperOf(
            plan,
            count(need),
            `${symbol(LETTER[study])} = ${study === "link" ? written(effect, numbers, 1).slice(1) : written(effect, numbers, study === "groups" ? 2 : 1)}`,
            percent(often),
          )}
        />
      </div>
    </section>
  );
}

const POINTS = 80;

/** The chance to find it, for more and more people. The words above it say the same. */
function Curve({
  label,
  chance,
  marks: [few, need],
  said,
  count,
  percent,
}: {
  label: string;
  chance: (n: number) => number;
  marks: [number, number];
  said: (n: number) => string;
  count: (n: number) => string;
  percent: (part: number) => string;
}) {
  const end = Math.max(20, need * 1.9);
  const start = Math.min(4, few);
  const x = (n: number) => ((n - start) / (end - start)) * 100;
  const line = Array.from({ length: POINTS + 1 }, (_, i) => {
    const n = start + ((end - start) * i) / POINTS;
    return `${x(n).toFixed(2)} ${(100 - chance(n) * 100).toFixed(2)}`;
  });
  return (
    <figure className="cht-people-curve" aria-hidden>
      <em>{t("Chance to find it")}</em>
      <div>
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((part) => (
          <u key={part} style={{ bottom: `${part * 100}%` }}>
            <small>{percent(part)}</small>
          </u>
        ))}
        {[few, need].map((n) => (
          <s key={n} style={{ left: `${x(n)}%`, height: `${chance(n) * 100}%` }} />
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d={`M${line.join("L")}`} />
        </svg>
        {[few, need].map((n) => (
          <i
            key={n}
            data-need={n === need || undefined}
            style={{ left: `${x(n)}%`, bottom: `${chance(n) * 100}%` }}
          >
            <b>{said(n)}</b>
          </i>
        ))}
        {ticksOf(start, end, 6).map((one) => (
          <small key={one.at} style={{ left: `${x(one.at)}%` }}>
            {count(one.at)}
          </small>
        ))}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
