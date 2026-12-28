import {
  askName,
  askNote,
  asksOf,
  couldAdd,
  dataOf,
  luckOf,
  NO_CHOICE,
  pWords,
  refusalWords,
  saidOf,
  samePeople,
  testName,
  testOf,
  testsFor,
  written,
  type Chart,
  type Column,
  type Result,
  type Said,
  type SaidCheck,
  type TestChoice,
  type Tried,
} from "@scholarkit/chart";
import { t, tn } from "@scholarkit/i18n";
import { showMenu, type MenuItem } from "@scholarkit/menu";
import {
  Check,
  ChevronDown,
  History,
  Info,
  Scale,
  TriangleAlert,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Chance } from "./Chance";
import { TypeIcon } from "./DataSheet";
import { ForPaper, Letters } from "./Letters";
import { MarginLine } from "./MarginLine";
import { Pick } from "./Pick";
import { chartWords, SAY } from "./words";

/** What an app with an assistant puts in the panel. */
export interface TestAssistant {
  /** What was asked and answered, in place of the numbers. Nothing while they show. */
  talk: ReactNode;
  /** The field to ask in, at the bottom. */
  bar: ReactNode;
}

export interface TestPanelProps {
  chart: Chart;
  choice: TestChoice;
  onChoice: (choice: TestChoice) => void;
  /** Shows rows in the table. */
  onRows: (rows: readonly number[]) => void;
  onClose: () => void;
  assistant?: TestAssistant;
}

/** The answer to what a chart asks: the test, what it says, and whether to trust it. */
export function TestPanel({
  chart,
  choice,
  onChoice,
  onRows,
  onClose,
  assistant,
}: TestPanelProps) {
  const result = useMemo(() => testOf(chart, choice), [chart, choice]);
  const said = useMemo(
    () => (result.is === "refusal" ? null : saidOf(chart, result, SAY)),
    [chart, result],
  );
  const change = (own: Partial<TestChoice>) => onChoice({ ...choice, ...own });
  const isChanged = Object.entries(NO_CHOICE).some(
    ([key, own]) =>
      JSON.stringify(own) !== JSON.stringify(choice[key as keyof TestChoice]),
  );

  return (
    <aside className="cht-test" aria-label={t("Test")}>
      <header>
        <Scale aria-hidden />
        <h2>{t("Test")}</h2>
        <button
          type="button"
          className="cht-icon"
          aria-label={t("Close the test")}
          title={t("Close the test")}
          onClick={onClose}
        >
          <X aria-hidden />
        </button>
      </header>
      <div className="cht-test-body">
        <Question chart={chart} choice={choice} said={said} onChange={change} />
        {result.is === "refusal" || !said ? (
          <>
            <p className="cht-test-none">
              {result.is === "refusal" && refusalWords(result, SAY)}
            </p>
            {isChanged && (
              <button
                type="button"
                className="cht-button"
                onClick={() => onChoice(NO_CHOICE)}
              >
                {t("Back to the usual test")}
              </button>
            )}
          </>
        ) : (
          <Answer
            chart={chart}
            choice={choice}
            result={result}
            said={said}
            onChange={change}
            onRows={onRows}
            isShort={Boolean(assistant?.talk)}
          />
        )}
        {assistant?.talk && <section>{assistant.talk}</section>}
      </div>
      {assistant && <div className="cht-ask-bar">{assistant.bar}</div>}
      <footer>
        <Info aria-hidden />
        {assistant
          ? t("The assistant explains. Chart does the calculations.")
          : t("The numbers are calculated, not written by AI.")}
      </footer>
    </aside>
  );
}

/** What is asked. A menu where the same chart can be asked more. */
function Question({
  chart,
  choice,
  said,
  onChange,
}: {
  chart: Chart;
  choice: TestChoice;
  said: Said | null;
  onChange: (choice: Partial<TestChoice>) => void;
}) {
  const asks = useMemo(() => asksOf(chart), [chart]);
  const now = choice.ask && asks.includes(choice.ask) ? choice.ask : asks[0];
  const nameOf = (ask: typeof now) =>
    askName(ask === "differ" && samePeople(chart, choice) ? "moments" : ask, SAY);
  const name = said?.question ?? (now ? nameOf(now) : "");
  if (asks.length < 2) return <p className="cht-question">{name}</p>;
  return (
    <button
      type="button"
      className="cht-question"
      aria-haspopup="menu"
      title={t("Ask something else")}
      onClick={(event) => {
        const { left, bottom } = event.currentTarget.getBoundingClientRect();
        showMenu({
          x: left,
          y: bottom + 4,
          entries: asks.map((ask) => ({
            label: nameOf(ask),
            checked: ask === now,
            onSelect: () => onChange({ ask, more: [], ranks: false }),
          })),
        });
      }}
    >
      {name}
      <ChevronDown aria-hidden />
    </button>
  );
}

function Answer({
  chart,
  choice,
  result,
  said,
  onChange,
  onRows,
  isShort,
}: {
  chart: Chart;
  choice: TestChoice;
  result: Result;
  said: Said;
  onChange: (choice: Partial<TestChoice>) => void;
  onRows: (rows: readonly number[]) => void;
  /** Only the answer itself, above what someone asked about it. */
  isShort: boolean;
}) {
  const [explained, setExplained] = useState(false);
  const chance = said.facts.find(({ isChance }) => isChance);
  // What needs a look comes first.
  const checks = [...said.checks].sort((a, b) => Number(a.ok) - Number(b.ok));
  return (
    <>
      <div role="status">
        <h3>{said.answer}</h3>
        <p className="cht-why">{said.why}</p>
      </div>
      {said.margin && <MarginLine margin={said.margin} />}
      {isShort ? null : (
        <>
          <dl className="cht-facts">
            {said.facts.map((fact, n) => (
              <div key={n}>
                <dt>
                  <Letters text={fact.value} />
                </dt>
                <dd>
                  <Letters text={fact.text} />{" "}
                  {fact.isChance && (
                    <button
                      type="button"
                      className="cht-explain"
                      onClick={() => setExplained(true)}
                    >
                      {t("What does this mean?")}
                    </button>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          {said.pairs && (
            <section>
              <h4>{said.pairs.title}</h4>
              <ul className="cht-pairs">
                {said.pairs.list.map((pair) => (
                  <li key={pair.names} data-clear={pair.clear || undefined}>
                    <span>{pair.names}</span>
                    {pair.gap && <b>{pair.gap}</b>}
                    <small>
                      {pair.clear ? t("A clear difference") : t("No clear difference")},{" "}
                      <Letters text={pair.p} />
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h4>{t("Can you trust it?")}</h4>
            <ul className="cht-checks">
              {checks.map((check, n) => (
                <CheckLine key={n} check={check} onChange={onChange} onRows={onRows} />
              ))}
            </ul>
            {said.out && <p className="cht-out">{said.out}</p>}
          </section>
          {said.better && (
            <div className="cht-better">
              <p>
                <b>{said.better.title}</b> {said.better.text}
              </p>
              <button
                type="button"
                className="cht-button is-primary"
                onClick={() => onChange(said.better!.choice)}
              >
                {t("Use this test")}
              </button>
            </div>
          )}
          <Choices chart={chart} choice={choice} result={result} onChange={onChange} />
          <ForPaper text={said.paper} />
        </>
      )}
      {explained && chance && (
        <Chance
          result={result}
          numbers={chart.style.numbers}
          p={chance.value}
          onClose={() => setExplained(false)}
        />
      )}
    </>
  );
}

function CheckLine({
  check,
  onChange,
  onRows,
}: {
  check: SaidCheck;
  onChange: (choice: Partial<TestChoice>) => void;
  onRows: (rows: readonly number[]) => void;
}) {
  const { ok, title, text, rows, offer } = check;
  return (
    <li data-ok={ok || undefined}>
      {ok ? <Check aria-hidden /> : <TriangleAlert aria-hidden />}
      <span>
        {!ok && <span className="cht-said">{t("Look at this:")} </span>}
        {title && <b>{title} </b>}
        {text}{" "}
        {rows && (
          <button type="button" className="cht-explain" onClick={() => onRows(rows)}>
            {tn(rows.length, "Show the row", "Show the rows")}
          </button>
        )}
        {offer && (
          <button
            type="button"
            className="cht-explain"
            onClick={() => onChange(offer.choice)}
          >
            {offer.text}
          </button>
        )}
      </span>
    </li>
  );
}

/** Which test, and which columns it uses beside those of the chart. */
function Choices({
  chart,
  choice,
  result,
  onChange,
}: {
  chart: Chart;
  choice: TestChoice;
  result: Result;
  onChange: (choice: Partial<TestChoice>) => void;
}) {
  const { data } = result;
  const { usual, ranks } = testsFor(data);
  const more = useMemo(() => couldAdd(chart, data), [chart, data]);
  const chosen =
    data.is === "items"
      ? data.columns
      : more.filter(({ id }) => choice.more.includes(id));
  const words = chartWords();
  const nameOf = (column: Column) =>
    column.name.trim() || words.column(chart.columns.indexOf(column) + 1);
  const columns: MenuItem[] = [
    ...(data.is === "items"
      ? []
      : [
          {
            label: t("Nothing else"),
            checked: !chosen.length,
            onSelect: () => onChange({ more: [] }),
          },
          "separator" as const,
        ]),
    ...more.map((column) => {
      const has = chosen.includes(column);
      return {
        label: nameOf(column),
        icon: <TypeIcon type={column.type} />,
        checked: has,
        // One question can't measure one thing together.
        disabled: has && data.is === "items" && chosen.length < 3,
        onSelect: () =>
          onChange({
            // From here on it stays what someone chose.
            ask: data.ask,
            more: (has
              ? chosen.filter((one) => one !== column)
              : [...chosen, column]
            ).map(({ id }) => id),
          }),
      };
    }),
  ];
  return (
    <section className="cht-choices">
      <Pick
        label={t("Test")}
        entries={[
          {
            label: testName(usual, SAY),
            checked: result.test !== ranks,
            onSelect: () => onChange({ ranks: false }),
          },
          ...(ranks
            ? [
                {
                  label: t("{test}, by order only", { test: testName(ranks, SAY) }),
                  checked: result.test === ranks,
                  onSelect: () => onChange({ ranks: true }),
                },
              ]
            : []),
        ]}
      >
        {testName(result.test, SAY)}
      </Pick>
      {more.length > 0 && (
        <Pick
          label={
            data.is === "items"
              ? t("Questions")
              : data.is === "moments"
                ? t("Other moments")
                : t("Take into account")
          }
          entries={columns}
        >
          {chosen.length
            ? chosen.map(nameOf).join(", ")
            : data.is === "moments"
              ? t("None")
              : t("Nothing else")}
        </Pick>
      )}
    </section>
  );
}

/** Under the numbers: what the chart can be asked, and why it can't. */
export function AskTest({
  chart,
  open,
  onOpen,
}: {
  chart: Chart;
  open: boolean;
  onOpen: () => void;
}) {
  const asked = useMemo(() => {
    const [ask] = asksOf(chart);
    if (!ask) return null;
    const data = dataOf(chart, NO_CHOICE);
    return data.is === "refusal" && data.why === "single"
      ? { ask: null, why: refusalWords(data, SAY) }
      : { ask: data.is === "moments" ? ("moments" as const) : ask, why: "" };
  }, [chart]);
  if (!asked) return null;
  if (!asked.ask) return <p className="cht-ask">{asked.why}</p>;
  return (
    <p className="cht-ask">
      <button type="button" aria-expanded={open} onClick={onOpen}>
        <Scale aria-hidden />
        {askName(asked.ask, SAY)}
      </button>
      <span>{askNote(asked.ask, SAY)}</span>
    </p>
  );
}

/** From this many tests on, luck is worth a word. */
const SEVERAL = 3;

/** How many tests someone did with a table, and what luck does with so many. */
export function TriedTests({
  tried,
  numbers,
}: {
  tried: readonly Tried[] | undefined;
  numbers: Chart["style"]["numbers"];
}) {
  const [open, setOpen] = useState(false);
  if (!tried || tried.length < SEVERAL) return null;
  const count = tried.length;
  return (
    <section className="cht-card cht-tried">
      <History aria-hidden />
      <div>
        <h4>
          {tn(
            count,
            "You have tested {count} thing in this table.",
            "You have tested {count} things in this table.",
          )}
        </h4>
        <p>
          {t(
            "With so many tests, there is about a {chance} chance that at least one looks real by luck. Say in your paper how many you did.",
            { chance: `${written(luckOf(count) * 100, numbers, 0)}%` },
          )}
        </p>
        {open && (
          <ul>
            {tried.map(({ key, what, p }) => (
              <li key={key}>
                <span>{what}</span>
                <span>
                  <Letters text={pWords(p, numbers)} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        className="cht-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? t("Hide them") : t("See all {count}", { count })}
      </button>
    </section>
  );
}
