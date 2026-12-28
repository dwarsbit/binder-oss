// A test's answer in words: what someone reads first, what the numbers mean, and the sentence for a
// paper. Every sentence is fixed. The app gives `t` and `tn`, so it comes in the reader's language,
// apart from the sentence for a paper: `fill` keeps that one English and out of the catalogs.

import { digitsFor, written } from "../cells.js";
import type { Chart, Column, NumberStyle } from "../model.js";
import { symbol } from "./pieces.js";
import type { Ask, Refusal, TestChoice } from "./question.js";
import {
  testsFor,
  type CellResult,
  type Check,
  type CountResult,
  type FitResult,
  type GroupResult,
  type LinkResult,
  type Result,
  type ScaleResult,
  type Strength,
  type TestName,
} from "./result.js";
import type { Effect } from "./tests.js";

type Values = Record<string, string | number | null | undefined>;
/** The words of a language, as `@scholarkit/i18n` gives them. */
export interface Say {
  t: (message: string, values?: Values) => string;
  tn: (count: number, one: string, other: string, values?: Values) => string;
  /** The language writes its nouns with a capital, as German does. */
  capitals?: boolean;
}

const fill = (message: string, values: Values = {}) =>
  message.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name] ?? "") : whole,
  );
/** Where no app gives its language: the server's tools and tests. */
export const IN_ENGLISH: Say = {
  t: fill,
  tn: (count, one, other, values) =>
    fill(count === 1 ? one : other, { count, ...values }),
};

export interface Fact {
  /** The number itself. */
  value: string;
  /** What it says. */
  text: string;
  /** The chance, which has an explanation of its own. */
  isChance?: boolean;
}
export interface SaidCheck {
  ok: boolean;
  /** Said first, and stronger. */
  title?: string;
  text: string;
  /** The rows of the table it is about. */
  rows?: number[];
  /** A choice that someone can make here. */
  offer?: { text: string; choice: Partial<TestChoice> };
}
export interface SaidPair {
  names: string;
  /** Empty where only the order counts. */
  gap: string;
  p: string;
  clear: boolean;
}
export interface SaidMargin {
  value: number;
  low: number;
  high: number;
  /** At 0. */
  none: string;
  /** The value with its unit, such as +2.2 g. */
  text: string;
  /** A tick along it. */
  tick: (at: number) => string;
}
export interface Said {
  question: string;
  answer: string;
  why: string;
  margin: SaidMargin | null;
  facts: Fact[];
  /** Above the pairs or the parts of the answer. */
  pairs: { title: string; list: SaidPair[] } | null;
  checks: SaidCheck[];
  better: { title: string; text: string; choice: Partial<TestChoice> } | null;
  /** What the test is called. */
  test: string;
  /** For a paper, with letters such as t and p marked. */
  paper: string;
  /** Rows that were left out. */
  out: string | null;
}

// ---------- Numbers ----------

const [M, SD, MDN, P] = ["M", "SD", "Mdn", "p"].map(symbol);

/** How numbers are written, for the digits that one number of a table asks for. */
class Pen {
  constructor(
    readonly style: NumberStyle,
    /** Digits that say something on the page. */
    readonly digits = 2,
    readonly unit = "",
  ) {}
  /** With the digits of the page. */
  short = (value: number): string => written(value, this.style, this.digits);
  /** With its unit. */
  full = (value: number): string => this.short(value) + this.behind;
  signed = (value: number): string =>
    `${value > 0 && /[1-9]/.test(this.short(value)) ? "+" : ""}${this.short(value)}`;
  get behind(): string {
    return this.unit === "%" ? "%" : this.unit && `\u00a0${this.unit}`;
  }
  /** For a paper: two digits, or more for small numbers. */
  exact = (value: number): string =>
    written(value, this.style, Math.max(2, this.digits));
  fixed = (value: number, digits = 2): string =>
    written(Number(value.toFixed(digits)) === 0 ? 0 : value, this.style, digits);
  /** Numbers that can't be above 1 have no 0 in front, where they are written with a point. */
  bare = (value: number, digits = 2): string => {
    const text = this.fixed(value, digits);
    return this.comma ? text : text.replace(/^(−?)0\./, "$1.");
  };
  get comma(): boolean {
    return this.style.endsWith(",5");
  }
  p = (value: number): string =>
    value < 0.001
      ? `${P} < ${this.bare(0.001, 3)}`
      : value >= 0.9995
        ? `${P} > ${this.bare(0.999, 3)}`
        : `${P} = ${this.bare(value, 3)}`;
  df = (value: number): string =>
    this.fixed(value, Math.abs(value - Math.round(value)) < 1e-9 ? 0 : 1);
  between = (low: string, high: string): string =>
    `[${low}${this.comma ? ";" : ","} ${high}]`;
  percent = (part: number): string => `${this.fixed(part * 100, 0)}%`;
}

/** “Mass (g)” is a mass in grams. */
export function namedOf(column: Pick<Column, "name">): { name: string; unit: string } {
  const found = /^(.*\S)\s*[([]([^()[\]\d]{1,16})[)\]]$/.exec(column.name.trim());
  return found
    ? { name: found[1], unit: found[2].trim() }
    : { name: column.name.trim(), unit: "" };
}

const penFor = (chart: Chart, spreads: number[], unit = ""): Pen => {
  const own = spreads.filter((one) => one > 0);
  return new Pen(
    chart.style.numbers,
    own.length ? digitsFor(Math.min(...own), 1) : 2,
    unit,
  );
};

// ---------- Names ----------

export function testName(test: TestName, { t }: Say): string {
  switch (test) {
    case "welch":
      return t("Welch’s t-test");
    case "welch-anova":
      return t("Welch’s ANOVA");
    case "mann-whitney":
      return t("Mann-Whitney test");
    case "kruskal":
      return t("Kruskal-Wallis test");
    case "ancova":
      return t("ANCOVA");
    case "paired":
      return t("Paired t-test");
    case "repeated":
      return t("Repeated measures ANOVA");
    case "wilcoxon":
      return t("Wilcoxon signed-rank test");
    case "friedman":
      return t("Friedman test");
    case "two-way":
      return t("Two-way ANOVA");
    case "pearson":
      return t("Pearson correlation");
    case "spearman":
      return t("Spearman correlation");
    case "regression":
      return t("Multiple regression");
    case "chi-square":
      return t("Chi-square test");
    case "fisher":
      return t("Fisher’s exact test");
    case "alpha":
      return t("Cronbach’s alpha");
  }
}

export function askName(ask: Ask, { t }: Say): string {
  switch (ask) {
    case "differ":
      return t("Do the groups differ?");
    case "both":
      return t("Do both make a difference?");
    case "moments":
      return t("Did it change?");
    case "together":
    case "related":
      return t("Do they go together?");
    case "scale":
      return t("Do these questions measure one thing?");
  }
}

/** Beside the button that asks it. */
export function askNote(ask: Ask, { t }: Say): string {
  switch (ask) {
    case "scale":
      return t("Test if the answers belong together");
    case "together":
    case "related":
      return t("Test if the link could be chance");
    case "moments":
      return t("Test if the change could be chance");
    case "differ":
    case "both":
      return t("Test if the gap could be chance");
  }
}

function sizeName(size: Strength, { t }: Say): string {
  switch (size) {
    case "tiny":
      return t("very small");
    case "small":
      return t("small");
    case "medium":
      return t("medium");
    case "large":
      return t("large");
  }
}

// ---------- Sentences that more than one test says ----------

/** p = .010 is 1 in 100, and .004 is 4 in 1,000. */
function oftenOf(p: number, pen: Pen): { count: string; of: string } | null {
  if (p < 0.001) return null;
  const of = p < 0.0095 ? 1000 : 100;
  return { count: pen.fixed(Math.round(p * of), 0), of: pen.fixed(of, 0) };
}

function chanceWords(p: number, kind: "gap" | "link", pen: Pen, { t }: Say): string {
  const often = oftenOf(p, pen);
  if (kind === "gap")
    return often
      ? t(
          "If there were no real difference, a gap this large would still turn up in about {count} of {of} studies like this one.",
          often,
        )
      : t(
          "If there were no real difference, a gap this large would turn up in fewer than 1 of {of} studies like this one.",
          { of: pen.fixed(1000, 0) },
        );
  return often
    ? t(
        "If there were no real link, one this strong would still turn up in about {count} of {of} studies like this one.",
        often,
      )
    : t(
        "If there were no real link, one this strong would turn up in fewer than 1 of {of} studies like this one.",
        { of: pen.fixed(1000, 0) },
      );
}

function chanceFact(p: number, kind: "gap" | "link", pen: Pen, { t }: Say): Fact {
  const often = oftenOf(p, pen) ?? { count: "< 1", of: pen.fixed(1000, 0) };
  return {
    value: pen.p(p),
    text:
      kind === "gap"
        ? t("{count} in {of} if there were no real difference.", often)
        : t("{count} in {of} if there were no real link.", often),
    isChance: true,
  };
}

const listed = (names: string[], { t }: Say): string =>
  names.length < 2
    ? (names[0] ?? "")
    : t("{first} and {last}", {
        first: names.slice(0, -1).join(", "),
        last: names.at(-1),
      });

function checkWords(check: Check, pen: Pen, say: Say): SaidCheck {
  const { t, tn } = say;
  switch (check.is) {
    case "apart":
      return {
        ok: true,
        text: check.who
          ? t("Every {who} is in one group only.", { who: check.who })
          : t("Every row counts as someone else."),
        offer: {
          text: t("They are the same people"),
          choice: { same: true, more: [] },
        },
      };
    case "again":
      return {
        ok: false,
        title: t("The same ones are in more than one group."),
        text: t(
          "{who} says so, and this test expects others in every group. Compare one of the two at a time, or ask someone who knows mixed ANOVA.",
          { who: check.who },
        ),
      };
    case "pairs":
      return {
        ok: true,
        text: check.who
          ? t("Every {who} is compared with itself.", { who: check.who })
          : t("Every row is compared with itself."),
        offer: { text: t("They are different people"), choice: { same: false } },
      };
    case "enough":
      return {
        ok: true,
        text: check.each
          ? t("{n} values in the smallest group are enough for this test.", {
              n: pen.fixed(check.least, 0),
            })
          : t("{n} values are enough for this test.", { n: pen.fixed(check.least, 0) }),
      };
    case "few":
      return {
        ok: false,
        title: t("There are few values."),
        text: check.each
          ? tn(
              check.least,
              "The smallest group has {count}. Only a very large difference would show.",
              "The smallest group has {count}. Only a very large difference would show.",
            )
          : tn(
              check.least,
              "There is {count}, so only a very strong pattern would show.",
              "There are {count}, so only a very strong pattern would show.",
            ),
      };
    case "even":
      return { ok: true, text: t("No value lies far from the rest.") };
    case "far": {
      const rows = check.values.map(({ row }) => row);
      const [first] = check.values;
      return {
        ok: false,
        rows,
        title: tn(
          rows.length,
          "One value lies far from the rest.",
          "{count} values lie far from the rest.",
        ),
        text: [
          rows.length > 1
            ? t("They are in rows {rows}.", {
                rows: listed(
                  [
                    ...rows.slice(0, 5).map((row) => String(row + 1)),
                    ...(rows.length > 5 ? ["…"] : []),
                  ].filter((one, n, all) => one !== "…" || n === all.length - 1),
                  say,
                ),
              })
            : check.mean === null
              ? t("Row {row} has {value}.", {
                  row: first.row + 1,
                  value: pen.full(first.value),
                })
              : t("Row {row} has {value}, which pulls the average to {mean}.", {
                  row: first.row + 1,
                  value: pen.full(first.value),
                  mean: pen.full(check.mean),
                }),
          t(
            "Check if it was typed correctly. Don’t remove it only because it doesn’t fit.",
          ),
        ].join(" "),
      };
    }
    case "straight":
      return { ok: true, text: t("The points lie around a straight line.") };
    case "bends":
      return {
        ok: false,
        title: t("The points follow a bend."),
        text: t("This test looks for a straight line, so it misses part of the link."),
      };
    case "turned":
      return {
        ok: false,
        title: t("Within the groups it goes the other way."),
        text: t(
          "Look at {names} on their own. All rows together say something else, because the groups differ.",
          { names: listed(check.names, say) },
        ),
      };
    case "overlap":
      return {
        ok: false,
        title: t("Some columns say almost the same."),
        text: t(
          "{names} go together so closely that their own parts can’t be told apart. Leave one out.",
          { names: listed(check.names, say) },
        ),
      };
    case "sparse":
      return {
        ok: false,
        title: t("Some combinations are rare."),
        text: t(
          "Chance alone would give one of them fewer than 5 rows, which makes this test rough. Put small groups together.",
        ),
      };
    case "counts":
      return { ok: true, text: t("Every row counts once.") };
    case "reversed":
      return {
        ok: false,
        title: t("Is a question asked the other way around?"),
        text: t(
          "{names} goes down where the others go up. If a high answer means the opposite there, turn its numbers around first.",
          { names: listed(check.names, say) },
        ),
      };
  }
}

const outWords = (out: number, { tn }: Say): string | null =>
  out
    ? tn(
        out,
        "{count} row misses a value for this test and is left out.",
        "{count} rows miss a value for this test and are left out.",
      )
    : null;

// ---------- Each answer ----------

type Body = Pick<
  Said,
  "answer" | "why" | "margin" | "facts" | "pairs" | "better" | "paper"
> & { pen: Pen };

const lower = (text: string, say: Say) =>
  // “Score” becomes “score” in a sentence, and “IQ” and “pH” stay.
  !say.capitals && /^[A-Z][a-z]+(\s|$)/.test(text)
    ? text[0].toLowerCase() + text.slice(1)
    : text;

function groupWords(chart: Chart, result: GroupResult, say: Say): Body {
  const { t } = say;
  const { data, parts, test, margin, size, statistic, p, clear, pairs, share } = result;
  const { name: what, unit } = data.measure
    ? {
        ...namedOf(data.measure),
        ...(chart.labels.y?.trim() ? namedOf({ name: chart.labels.y }) : {}),
      }
    : { name: "", unit: sharedUnit(parts.map(({ name }) => name)) };
  const names = parts.map(({ name }) => (data.measure ? name : namedOf({ name }).name));
  const pen = penFor(
    chart,
    parts.map(({ sd }) => sd),
    unit,
  );
  const again = data.is === "moments";
  const ranks = ["mann-whitney", "kruskal", "wilcoxon", "friedman"].includes(test);
  const middle = (at: number) =>
    result.adjusted?.[at] ?? (ranks ? parts[at].median : parts[at].mean);
  const by = parts.map((_, at) => at).sort((a, b) => middle(b) - middle(a));
  // For the same people, what comes later is compared with what came first.
  const up = again ? middle(1) >= middle(0) : middle(0) >= middle(1);
  const [one, other] = again ? [names[1], names[0]] : [names[0], names[1]];
  const statistics = parts.map((part, at) =>
    result.adjusted
      ? fill("adjusted {mean}", { mean: `${M} = ${pen.exact(result.adjusted[at])}` })
      : ranks
        ? `${MDN} = ${pen.exact(part.median)}`
        : `${M} = ${pen.exact(part.mean)}, ${SD} = ${pen.exact(part.sd)}`,
  );
  const [statsOne, statsOther] = again
    ? [statistics[1], statistics[0]]
    : [statistics[0], statistics[1]];
  const chance = chanceWords(p, "gap", pen, say);

  if (parts.length > 2) return severalWords();
  const gap = margin ? Math.abs(margin.value) : Math.abs(middle(0) - middle(1));
  const gapText = pen.full(gap);
  // Beside a margin, which has a sign too.
  const signedGap = margin ? pen.full(margin.value) : gapText;
  const values = { what: lower(what, say), What: what, one, other, gap: gapText };
  const letters: Partial<Record<TestName, string>> = {
    "mann-whitney": symbol("U"),
    wilcoxon: symbol("V"),
  };
  const sizeText = sizeName(size.words, say);
  const adjusted = data.is === "groups" ? data.others : [];
  const withOthers = listed(
    adjusted.map(({ column }) => lower(namedOf(column).name, say)),
    say,
  );
  // “Score is 2.2 higher for A than for B” and, of two columns, “After is 2.2 higher than before”.
  const headline = what
    ? ranks
      ? up
        ? t("{What} is usually higher for {one} than for {other}.", values)
        : t("{What} is usually lower for {one} than for {other}.", values)
      : up
        ? t("{What} is {gap} higher for {one} than for {other}.", values)
        : t("{What} is {gap} lower for {one} than for {other}.", values)
    : ranks
      ? up
        ? t("{one} is usually higher than {other}.", values)
        : t("{one} is usually lower than {other}.", values)
      : up
        ? t("{one} is {gap} higher than {other}.", values)
        : t("{one} is {gap} lower than {other}.", values);
  const few = Math.min(...parts.map(({ n }) => n)) < 30;
  const unclear = [
    margin
      ? t("In this table the gap is {gap}, but the margin runs from {low} to {high}.", {
          gap: signedGap,
          low: pen.short(margin.low),
          high: pen.short(margin.high),
        })
      : t("In this table the middle values are {a} and {b}.", {
          a: pen.full(middle(0)),
          b: pen.full(middle(1)),
        }),
    few
      ? t(
          "That doesn’t show that there is no difference: there may be too few values to tell.",
        )
      : t("That doesn’t show that there is no difference."),
  ].join(" ");
  const statisticText = letters[test]
    ? `${letters[test]} = ${pen.fixed(statistic.value, Number.isInteger(statistic.value) ? 0 : 1)}`
    : test === "ancova"
      ? `${symbol("F")}${dfs(statistic.df, pen)} = ${pen.fixed(statistic.value)}`
      : `${symbol("t")}${dfs(statistic.df, pen)} = ${pen.fixed(statistic.value)}`;
  const letter = test === "welch" ? "g" : test === "paired" ? "d" : ranks ? "r" : "";
  const sizeValue =
    test === "ancova"
      ? `${symbol("η²")}ₚ = ${pen.bare(size.value)}`
      : `${symbol(letter)} = ${ranks ? pen.bare(size.value) : pen.fixed(size.value)}`;
  const tail = [
    statisticText,
    pen.p(p),
    ...(margin
      ? [`95% CI ${pen.between(pen.exact(margin.low), pen.exact(margin.high))}`]
      : []),
    sizeValue,
  ].join(", ");
  const paperValues = { ...values, statsOne, statsOther, tail, others: withOthers };
  const paper = !clear
    ? what
      ? fill(
          "We found no clear difference in {what} between {one} ({statsOne}) and {other} ({statsOther}), {tail}.",
          paperValues,
        )
      : fill(
          "We found no clear difference between {one} ({statsOne}) and {other} ({statsOther}), {tail}.",
          paperValues,
        )
    : what
      ? up
        ? fill(
            "{What} was higher for {one} ({statsOne}) than for {other} ({statsOther}), {tail}.",
            paperValues,
          )
        : fill(
            "{What} was lower for {one} ({statsOne}) than for {other} ({statsOther}), {tail}.",
            paperValues,
          )
      : up
        ? fill(
            "{one} ({statsOne}) was higher than {other} ({statsOther}), {tail}.",
            paperValues,
          )
        : fill(
            "{one} ({statsOne}) was lower than {other} ({statsOther}), {tail}.",
            paperValues,
          );
  return {
    pen,
    answer: clear ? headline : t("There is no clear difference."),
    why: clear ? chance : unclear,
    margin: margin && {
      value: margin.value,
      low: margin.low,
      high: margin.high,
      none: t("No difference"),
      text: pen.signed(margin.value) + pen.behind,
      tick: (at) => ticked(at, pen.style),
    },
    facts: [
      margin
        ? {
            value: signedGap,
            text: adjusted.length
              ? t("The difference, if {others} were the same for everyone.", {
                  others: withOthers,
                })
              : t("The difference: {a} on average for {one}, {b} for {other}.", {
                  one,
                  other,
                  a: pen.short(again ? middle(1) : middle(0)),
                  b: pen.short(again ? middle(0) : middle(1)),
                }),
          }
        : {
            value: pen.percent(share ?? 0),
            text: again
              ? t("How many of the people went up.")
              : t("How often one of {one} is higher than one of {other}.", {
                  one,
                  other,
                }),
          },
      ...(margin
        ? [
            {
              value: t("{low} to {high}", {
                low: pen.short(margin.low),
                high: pen.short(margin.high),
              }),
              text: t("The 95% margin. The real difference probably lies in here."),
            },
          ]
        : []),
      chanceFact(p, "gap", pen, say),
      {
        value: sizeValue,
        text: ranks
          ? again
            ? t(
                "The size: {size}. At 1 or −1 everyone changed in the same direction.",
                {
                  size: sizeText,
                },
              )
            : t(
                "The size: {size}. At 1 or −1 every value of one is above all of the other.",
                { size: sizeText },
              )
          : test === "ancova"
            ? t("The size: {size}, as a part of what is left to explain.", {
                size: sizeText,
              })
            : t("The size: {size}, compared with how much values differ anyway.", {
                size: sizeText,
              }),
      },
    ],
    pairs: null,
    better: betterWords(result, say),
    paper: adjusted.length
      ? `${paper.replace(/\.$/, "")} ${fill("({others} taken into account).", { others: withOthers })}`
      : paper,
  };

  function severalWords(): Body {
    const [top, last] = [by[0], by.at(-1)!];
    const letter: Partial<Record<TestName, string>> = {
      kruskal: symbol("H"),
      friedman: symbol("χ²"),
    };
    const statisticText = `${letter[test] ?? symbol("F")}${dfs(statistic.df, pen)} = ${pen.fixed(statistic.value)}`;
    const sizeValue =
      test === "kruskal"
        ? `${symbol("ε²")} = ${pen.bare(size.value)}`
        : test === "friedman"
          ? `${symbol("W")} = ${pen.bare(size.value)}`
          : `${symbol("η²")}${test === "welch-anova" ? "" : "ₚ"} = ${pen.bare(size.value)}`;
    const extremes = {
      top: names[top],
      last: names[last],
      high: pen.full(middle(top)),
      low: pen.full(middle(last)),
    };
    const clearPairs = pairs.filter((pair) => pair.p < 0.05);
    const pairName = ({ a, b }: { a: number; b: number }) => {
      const [x, y] = middle(a) >= middle(b) ? [a, b] : [b, a];
      return t("{one} and {other}", { one: names[x], other: names[y] });
    };
    const values = { What: what, what: lower(what, say) };
    const stats = names.map((name, at) => `${name} (${statistics[at]})`);
    const paperValues = {
      ...values,
      tail: [statisticText, pen.p(p), sizeValue].join(", "),
      groups: listed(stats, say),
    };
    const paper = clear
      ? again
        ? fill("There were clear differences between {groups}, {tail}.", paperValues)
        : fill("{What} differed between {groups}, {tail}.", paperValues)
      : what
        ? fill(
            "We found no clear difference in {what} between {groups}, {tail}.",
            paperValues,
          )
        : fill("We found no clear difference between {groups}, {tail}.", paperValues);
    const after = !clear
      ? ""
      : clearPairs.length
        ? fill("The differences were between {pairs} ({how}).", {
            how: howOfPairs(test),
            pairs: listed(
              clearPairs.map((pair) => `${pairName(pair)} (${pen.p(pair.p)})`),
              say,
            ),
          })
        : fill("No two of them differed clearly on their own ({how}).", {
            how: howOfPairs(test),
          });
    return {
      pen,
      answer: clear
        ? what
          ? again
            ? t("{What} changed.", values)
            : t("{What} differs between the groups.", values)
          : t("There are clear differences.")
        : t("There is no clear difference."),
      why: [
        t("{top} is highest with {high}, and {last} lowest with {low}.", extremes),
        clear ? chance : t("Chance alone could give a gap like that."),
        ...(clear ? [] : [t("That doesn’t show that there is no difference.")]),
      ].join(" "),
      margin: null,
      facts: [
        {
          value: `${symbol(letterOf(statisticText))} = ${pen.fixed(statistic.value)}`,
          text: again
            ? t("How much the moments differ, compared with what chance would give.")
            : t(
                "How much the groups differ, compared with how much values differ within them.",
              ),
        },
        chanceFact(p, "gap", pen, say),
        {
          value: sizeValue,
          text:
            test === "friedman"
              ? t("The size: {size}. At 1 the order is the same for everyone.", {
                  size: sizeName(size.words, say),
                })
              : again
                ? t(
                    "The size: {size}. The moments explain {part} of how much each one changes.",
                    { size: sizeName(size.words, say), part: pen.percent(size.value) },
                  )
                : result.adjusted
                  ? t(
                      "The size: {size}. The groups explain {part} of what is left to explain.",
                      {
                        size: sizeName(size.words, say),
                        part: pen.percent(size.value),
                      },
                    )
                  : t(
                      "The size: {size}. The groups explain {part} of the differences.",
                      {
                        size: sizeName(size.words, say),
                        part: pen.percent(size.value),
                      },
                    ),
        },
      ],
      pairs: {
        title: again ? t("Which moments differ?") : t("Which groups differ?"),
        list: pairs.map((pair) => ({
          names: pairName(pair),
          gap: pair.diff === null ? "" : pen.full(Math.abs(pair.diff)),
          p: pen.p(pair.p),
          clear: pair.p < 0.05,
        })),
      },
      better: betterWords(result, say),
      paper: [paper, after].filter(Boolean).join(" "),
    };
  }
}

const letterOf = (statistic: string) =>
  /\uE000([^\uE001]*)/.exec(statistic)?.[1] ?? "F";

const dfs = (df: number[], pen: Pen): string =>
  `(${df.map(pen.df).join(pen.comma ? "; " : ", ")})`;

/** How pairs are compared after a test of several groups. */
function howOfPairs(test: TestName): string {
  switch (test) {
    case "welch-anova":
      return fill("Games-Howell");
    case "kruskal":
      return fill("Dunn’s test with Holm’s correction");
    default:
      return fill("Holm’s correction");
  }
}

/** The unit of every column, when they share one. */
function sharedUnit(names: string[]): string {
  const units = new Set(names.map((name) => namedOf({ name }).unit));
  return units.size === 1 ? [...units][0] : "";
}

/** A tick without the digits it doesn't need. */
const ticked = (at: number, style: NumberStyle): string => {
  const value = Number(at.toPrecision(6));
  const digits = (String(Math.abs(value)).split(".")[1] ?? "").length;
  return `${value > 0 ? "+" : ""}${written(value, style, digits)}`;
};

function betterWords(result: Result, say: Say): Said["better"] {
  const { t } = say;
  if (!result.better) return null;
  const { ranks } = testsFor(result.data);
  return {
    title: t("Another test fits better here."),
    text: t(
      "The {test} only looks at which values are higher, not by how much. So an extreme value matters less, and answers on a scale are fine.",
      { test: testName(ranks!, say) },
    ),
    choice: { ranks: true },
  };
}

function cellWords(chart: Chart, result: CellResult, say: Say): Body {
  const { t } = say;
  const { data, effects } = result;
  const what = {
    ...namedOf(data.measure),
    ...(chart.labels.y?.trim() ? namedOf({ name: chart.labels.y }) : {}),
  };
  const [a, b] = data.factors.map((column) => namedOf(column).name);
  const flat = data.cells.flat().flat();
  const pen = penFor(chart, [spreadOf(flat)], what.unit);
  const parts: Array<[string, Effect]> = [
    [a, effects.first],
    [b, effects.second],
    [t("{a} and {b} together", { a, b: lower(b, say) }), effects.both],
  ];
  const [first, second, both] = parts.map(([, effect]) => effect.p < 0.05);
  const values = {
    What: what.name,
    what: lower(what.name, say),
    a: lower(a, say),
    A: a,
    b: lower(b, say),
  };
  const answer = both
    ? t("What {a} does depends on {b}.", values)
    : first && second
      ? t("Both {a} and {b} make a difference.", values)
      : first
        ? t("{A} makes a difference, and there is no clear one for {b}.", values)
        : second
          ? t("{A} makes a difference, and there is no clear one for {b}.", {
              A: b,
              b: lower(a, say),
            })
          : t("There is no clear difference.");
  const why = both
    ? t(
        "So look at each combination in the chart. A single sentence about {a} alone would leave out the most important part.",
        values,
      )
    : first || second
      ? t("There is no sign that the one changes what the other does.")
      : t("That doesn’t show that there is no difference.");
  const effectText = (effect: Effect) =>
    [
      `${symbol("F")}${dfs([effect.df1, effect.df2], pen)} = ${pen.fixed(effect.f)}`,
      pen.p(effect.p),
      `${symbol("η²")}ₚ = ${pen.bare(effect.part)}`,
    ].join(", ");
  const said = (clear: boolean) =>
    clear ? t("a clear difference") : t("no clear difference");
  return {
    pen,
    answer,
    why,
    margin: null,
    facts: parts.map(([name, effect]) => ({
      value: pen.p(effect.p),
      text:
        effect === effects.both
          ? effect.p < 0.05
            ? t("The one changes what the other does.")
            : t("No sign that the one changes what the other does.")
          : t("{name}: {said}. It explains {part} of what is left.", {
              name,
              said: said(effect.p < 0.05),
              part: pen.percent(effect.part),
            }),
    })),
    pairs: null,
    better: null,
    paper: fill(
      "A two-way ANOVA of {what} gave {first} for {a}, {firstStats}, {second} for {b}, {secondStats}, and {both} between the two, {bothStats}.",
      {
        ...values,
        first: said(first),
        second: said(second),
        both: both ? fill("an interaction") : fill("no clear interaction"),
        firstStats: effectText(effects.first),
        secondStats: effectText(effects.second),
        bothStats: effectText(effects.both),
      },
    ),
  };
}

const spreadOf = (values: number[]) => {
  const mean = values.reduce((sum, one) => sum + one, 0) / values.length;
  return Math.sqrt(
    values.reduce((sum, one) => sum + (one - mean) ** 2, 0) / (values.length - 1),
  );
};

function linkWords(chart: Chart, result: LinkResult, say: Say): Body {
  const { t } = say;
  const { data, r, df, p, clear, margin, test, words } = result;
  const pen = penFor(chart, [spreadOf(data.values)], namedOf(data.y).unit);
  const [x, y] = [data.x[0], data.y].map((column) => namedOf(column).name);
  const letter = test === "spearman" ? `${symbol("r")}ₛ` : symbol("r");
  const value = `${letter} = ${pen.bare(r)}`;
  const values = { x: lower(x, say), y: lower(y, say) };
  const tail = [
    `${letter}(${pen.df(df)}) = ${pen.bare(r)}`,
    pen.p(p),
    ...(margin
      ? [`95% CI ${pen.between(pen.bare(margin.low), pen.bare(margin.high))}`]
      : []),
  ].join(", ");
  return {
    pen,
    answer: clear
      ? r > 0
        ? t("Higher {x} goes with higher {y}.", values)
        : t("Higher {x} goes with lower {y}.", values)
      : t("There is no clear link."),
    why: clear
      ? chanceWords(p, "link", pen, say)
      : t(
          "Chance alone could give a link like this. That doesn’t show that there is none.",
        ),
    margin: margin && {
      value: r,
      low: margin.low,
      high: margin.high,
      none: t("No link"),
      text: `${r > 0 ? "+" : ""}${pen.bare(r)}`,
      tick: (at) => ticked(at, pen.style),
    },
    facts: [
      {
        value,
        text: t(
          "How closely they go together: {size}. 0 is no link, and 1 or −1 a perfect one.",
          { size: sizeName(words, say) },
        ),
      },
      ...(margin
        ? [
            {
              value: t("{low} to {high}", {
                low: pen.bare(margin.low),
                high: pen.bare(margin.high),
              }),
              text: t("The 95% margin. The real link probably lies in here."),
            },
          ]
        : []),
      chanceFact(p, "link", pen, say),
      ...(test === "pearson"
        ? [
            {
              value: pen.percent(r * r),
              text: t(
                "How much of the differences in {y} goes along with {x}.",
                values,
              ),
            },
          ]
        : []),
    ],
    pairs: null,
    better: betterWords(result, say),
    paper: clear
      ? r > 0
        ? fill("Higher {x} went with higher {y}, {tail}.", { ...values, tail })
        : fill("Higher {x} went with lower {y}, {tail}.", { ...values, tail })
      : fill("We found no clear link between {x} and {y}, {tail}.", {
          ...values,
          tail,
        }),
  };
}

function fitWords(chart: Chart, result: FitResult, say: Say): Body {
  const { t } = say;
  const { data, terms, p, clear, r2, adjusted, f, df } = result;
  const y = namedOf(data.y);
  const pen = penFor(chart, [spreadOf(data.values)], y.unit);
  const names = data.x.map((column) => namedOf(column).name);
  const all = listed(
    names.map((name, at) => (at ? lower(name, say) : name)),
    say,
  );
  /** As many digits for a slope and its margin as the margin has a use for. */
  const slope = (value: number, { low, high }: { low: number; high: number }) =>
    pen.fixed(value, Math.max(2, digitsFor(high - low)));
  const found = names.filter((_, at) => terms[at].p < 0.05);
  const values = {
    all,
    y: lower(y.name, say),
    part: pen.percent(r2),
    found: listed(found, say),
    count: names.length,
  };
  return {
    pen,
    answer: clear
      ? t("{all} together explain {part} of the differences in {y}.", values)
      : t("Together they say nothing clear about {y}.", values),
    why: clear
      ? found.length === names.length
        ? t("Each of them adds something the others don’t say.")
        : found.length
          ? t("{found} adds something the others don’t say.", values)
          : t("No single one of them stands out, because they say much of the same.")
      : t(
          "Chance alone could give a link like this. That doesn’t show that there is none.",
        ),
    margin: null,
    facts: [
      {
        value: `${symbol("R")}² = ${pen.bare(r2)}`,
        text: t("The part they explain together. For new people, count on {part}.", {
          part: pen.percent(Math.max(0, adjusted)),
        }),
      },
      chanceFact(p, "link", pen, say),
      ...terms.map((term, at) => ({
        value: `${symbol("b")} = ${slope(term.diff, term)}`,
        text:
          term.p < 0.05
            ? t(
                "When {x} goes up by 1 and the rest stays the same, {y} changes by this much.",
                { x: lower(names[at], say), y: values.y },
              )
            : t("{x}: nothing clear beside the others ({p}).", {
                x: names[at],
                p: pen.p(term.p),
              }),
      })),
    ],
    pairs: null,
    better: null,
    paper: [
      clear
        ? fill("{all} together explained {part} of the variance in {y}, {tail}.", {
            ...values,
            tail: `${symbol("R")}² = ${pen.bare(r2)}, ${symbol("F")}${dfs(df, pen)} = ${pen.fixed(f)}, ${pen.p(p)}`,
          })
        : fill("{all} did not clearly explain {y}, {tail}.", {
            ...values,
            tail: `${symbol("R")}² = ${pen.bare(r2)}, ${symbol("F")}${dfs(df, pen)} = ${pen.fixed(f)}, ${pen.p(p)}`,
          }),
      `${terms
        .map(
          (term, at) =>
            `${names[at]}: ${symbol("b")} = ${slope(term.diff, term)}, 95% CI ${pen.between(slope(term.low, term), slope(term.high, term))}, ${symbol("t")}(${pen.df(term.df)}) = ${pen.fixed(term.t)}, ${pen.p(term.p)}`,
        )
        .join("; ")}.`,
    ].join(" "),
  };
}

function countWords(chart: Chart, result: CountResult, say: Say): Body {
  const { t } = say;
  const { data, x, df, p, clear, size, margin, n, test } = result;
  const pen = new Pen(chart.style.numbers, 0);
  const [a, b] = data.factors.map((column) => namedOf(column).name);
  const { counts, names } = data;
  const parts = counts.map((row) => row[0] / row.reduce((sum, one) => sum + one, 0));
  const shares = listed(
    names[0].map((name, at) =>
      t("{part} for {name}", { part: pen.percent(parts[at]), name }),
    ),
    say,
  );
  const values = {
    a: lower(a, say),
    A: a,
    b: lower(b, say),
    first: names[1][0],
    shares,
  };
  const sizeValue = `${symbol("V")} = ${pen.bare(size.value)}`;
  const tail = [
    ...(test === "fisher"
      ? [fill("Fisher’s exact test")]
      : [
          `${symbol("χ²")}(${df}, ${symbol("N")} = ${pen.fixed(n, 0)}) = ${pen.fixed(x)}`,
        ]),
    pen.p(p),
    sizeValue,
  ].join(", ");
  return {
    pen,
    answer: clear
      ? t("{A} and {b} go together.", values)
      : t("There is no clear link."),
    why: [
      t("{first}: {shares}.", values),
      clear
        ? chanceWords(p, "link", pen, say)
        : t(
            "Chance alone could give a link like this. That doesn’t show that there is none.",
          ),
    ].join(" "),
    margin: margin && {
      value: margin.value * 100,
      low: margin.low * 100,
      high: margin.high * 100,
      none: t("No difference"),
      text: `${pen.signed(margin.value * 100)}%`,
      tick: (at) => `${ticked(at, pen.style)}%`,
    },
    facts: [
      ...(margin
        ? [
            {
              value: t("{low} to {high}", {
                low: pen.short(margin.low * 100),
                high: `${pen.short(margin.high * 100)}%`,
              }),
              text: t(
                "The 95% margin of the gap between the two parts, in percentage points.",
              ),
            },
          ]
        : []),
      chanceFact(p, "link", pen, say),
      {
        value: sizeValue,
        text: t("The size: {size}. 0 is no link, and 1 a perfect one.", {
          size: sizeName(size.words, say),
        }),
      },
    ],
    pairs: null,
    better: null,
    paper: clear
      ? fill("{A} and {b} went together ({first}: {shares}), {tail}.", {
          ...values,
          tail,
        })
      : fill(
          "We found no clear link between {a} and {b} ({first}: {shares}), {tail}.",
          {
            ...values,
            tail,
          },
        ),
  };
}

function scaleWords(chart: Chart, result: ScaleResult, say: Say): Body {
  const { t } = say;
  const { alpha, without, data, n } = result;
  const pen = new Pen(chart.style.numbers, 2);
  const names = data.columns.map((column) => namedOf(column).name);
  const value = `${symbol("α")} = ${pen.bare(alpha)}`;
  const best = without.reduce((top, one, at) => (one > without[top] ? at : top), 0);
  const count = pen.fixed(names.length, 0);
  return {
    pen,
    answer:
      alpha >= 0.8
        ? t("Yes, these questions measure one thing well.")
        : alpha >= 0.7
          ? t("Yes, these questions measure one thing well enough.")
          : alpha >= 0.6
            ? t("That is doubtful: these questions only partly belong together.")
            : t("No, these questions don’t measure one thing."),
    why:
      alpha >= 0.7
        ? t("So you can take their average as one score for each person.")
        : t("So one average of them would mix different things."),
    margin: null,
    facts: [
      {
        value,
        text: t(
          "How much the answers go up and down together. From .70 it is usually enough.",
        ),
      },
      ...(without.length && without[best] > alpha + 0.01
        ? [
            {
              value: pen.bare(without[best]),
              text: t("What it would be without {name}, which fits least.", {
                name: names[best],
              }),
            },
          ]
        : without.length
          ? [
              {
                value: pen.bare(Math.max(...without)),
                text: t(
                  "The most it would be without one of them, so every question helps.",
                ),
              },
            ]
          : []),
    ],
    pairs: null,
    better: null,
    paper: fill(
      "The scale of {count} questions ({names}) had a Cronbach’s {alpha} (N = {n}).",
      { count, names: listed(names, say), alpha: value, n: pen.fixed(n, 0) },
    ),
  };
}

function bodyOf(chart: Chart, result: Result, say: Say): Body {
  switch (result.is) {
    case "groups":
      return groupWords(chart, result, say);
    case "cells":
      return cellWords(chart, result, say);
    case "link":
      return linkWords(chart, result, say);
    case "fit":
      return fitWords(chart, result, say);
    case "counts":
      return countWords(chart, result, say);
    case "scale":
      return scaleWords(chart, result, say);
  }
}

/** Everything an answer says, in words. */
export function saidOf(chart: Chart, result: Result, say: Say = IN_ENGLISH): Said {
  const { pen, ...rest } = bodyOf(chart, result, say);
  const again = result.is === "groups" && result.data.is === "moments";
  return {
    question: askName(again ? "moments" : result.data.ask, say),
    ...rest,
    // What goes into someone's file is English in every language, as in the other apps.
    paper: bodyOf(chart, result, IN_ENGLISH).paper,
    checks: result.checks
      .map((check) => checkWords(check, pen, say))
      .map((check) =>
        // Two columns of one row are always the same person.
        again && result.data.ask === "moments" ? { ...check, offer: undefined } : check,
      ),
    test: testName(result.test, say),
    out: outWords(result.out, say),
  };
}

/** Why there is no answer, and what to do about it. */
export function refusalWords({ why, names }: Refusal, say: Say = IN_ENGLISH): string {
  const { t } = say;
  const [first = "", second = ""] = names;
  switch (why) {
    case "nothing":
      return t(
        "This chart asks nothing that can be tested. Choose a column with groups, or a second column with numbers.",
      );
    case "single":
      return t(
        "This table has one number for each group. A test needs the values behind it, one in each row.",
      );
    case "few":
      return names.length
        ? t("{name} has too few values. A test needs at least two in each group.", {
            name: listed(names, say),
          })
        : t("There are too few values for a test. Add more rows.");
    case "groups":
      return t("{name} has more than 12 groups. Put some of them together first.", {
        name: first || t("This chart"),
      });
    case "same":
      return t("{one} and {other} hold the same values, so nothing changed.", {
        one: first,
        other: second,
      });
    case "equal":
      return t("Every value of {name} is the same, so there is nothing to compare.", {
        name: first,
      });
    case "empty":
      return t(
        "There are no values for {a} with {b}. This test needs some for every combination.",
        { a: first, b: second },
      );
    case "pairs":
      return t(
        "To compare the same people, the table needs a column that says who is who, such as a number for each person.",
      );
    case "overlap":
      return t("{names} say exactly the same. Leave one of them out.", {
        names: listed(names, say),
      });
  }
}

/** What a test is about, to list it: “Score by Method”. */
export function aboutOf(result: Result, say: Say = IN_ENGLISH): string {
  const { t } = say;
  const by = (what: string, of: string) => t("{what} by {by}", { what, by: of });
  const name = (column: Column) => namedOf(column).name;
  const and = (list: Column[]) => listed(list.map(name), say);
  switch (result.is) {
    case "groups":
      return result.data.is === "groups"
        ? by(name(result.data.measure), name(result.data.factor))
        : result.data.measure
          ? by(name(result.data.measure), listed(result.data.names, say))
          : listed(result.data.names, say);
    case "cells":
      return by(name(result.data.measure), and(result.data.factors));
    case "link":
    case "fit":
      return by(name(result.data.y), and(result.data.x));
    case "counts":
      return and(result.data.factors);
    case "scale":
      return and(result.data.columns);
  }
}

/** A p on its own, as an answer writes it. */
export const pWords = (p: number, style: NumberStyle): string => new Pen(style).p(p);
