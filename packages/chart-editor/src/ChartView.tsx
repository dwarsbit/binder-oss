import {
  columnOf,
  filledRows,
  gathered,
  groupsAcross,
  isEmpty,
  markOf,
  MOST_COLORS,
  needsOf,
  NO_CHOICE,
  planOf,
  testOf,
  withData,
  withTable,
  withTried,
  type Chart,
  type Design,
  type TestChoice,
} from "@scholarkit/chart";
import { t, tn } from "@scholarkit/i18n";
import { ClipboardPaste, FileUp, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Controls } from "./Controls";
import { DataSheet } from "./DataSheet";
import { Look } from "./Look";
import { Numbers } from "./Numbers";
import { clipboardText, PasteBox } from "./PasteBox";
import { Picture } from "./Picture";
import {
  chartOf,
  columnsIn,
  cutWords,
  pasted,
  readFile,
  TABLES,
  workbookOf,
} from "./read";
import { AskTest, TestPanel, TriedTests, type TestAssistant } from "./TestPanel";
import { hasTests } from "./tests-on";
import { chartWords, SAY } from "./words";

export interface ChartViewProps {
  chart: Chart;
  /** Changes with the same key in a row are one step to undo. */
  onChange: (chart: Chart, key?: string) => void;
  /** Under the ways to start with a table, while there is none: examples. */
  start?: ReactNode;
  /** To ask about the test, in an app with an assistant. */
  assistant?: TestAssistant;
}

const NOTHING: readonly number[] = [];

/** With the test that a chart has now in the list of what was tested. */
export function withTested(chart: Chart): Chart {
  if (!hasTests || !chart.test) return chart;
  const result = testOf(chart, chart.test);
  if (result.is === "refusal") return chart;
  const tried = withTried(chart.tried, result, SAY);
  return tried.length ? { ...chart, tried } : chart;
}

/** Other columns ask something else, for which the choices of a test may not fit. */
const designed = (chart: Chart, design: Partial<Design>): Chart => {
  const asksElse = (["x", "y", "color"] as const).some(
    (key) => key in design && design[key] !== chart.design[key],
  );
  return {
    ...chart,
    design: { ...chart.design, ...design },
    ...(chart.test && asksElse ? { test: NO_CHOICE } : {}),
  };
};

/** The ways a whole table comes in: from the clipboard and from a file. */
function useTables({ chart, onChange }: ChartViewProps) {
  const [note, setNote] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);

  /** The chart stays as it is where the names of the columns do. */
  const take = (text: string): boolean => {
    const read = pasted(text);
    if (!read) return false;
    onChange(withData(chart, read.columns));
    setNote(cutWords(read.cut));
    setPasting(false);
    return true;
  };
  const paste = async () => {
    const text = await clipboardText();
    if (text === null) setPasting(true);
    else if (!take(text))
      setNote(t("There is no table on your clipboard. Copy one first."));
  };
  const open = async (file: File) => {
    const read = await readFile(file);
    if (read.is === "problem") return setNote(read.text);
    const next = chartOf(read, chart);
    if (!next) return setNote(t("“{name}” has no table in it.", { name: file.name }));
    // The chart in a file comes in whole, but stays this document.
    onChange({
      ...next.chart,
      id: chart.id,
      name:
        read.is === "tables" && !chart.name.trim()
          ? read.name
          : chart.name || next.chart.name,
    });
    setNote(next.note);
  };
  return { note, setNote, pasting, setPasting, take, paste, open };
}
type Tables = ReturnType<typeof useTables>;

/** A button that asks for a file with a table. */
function OpenTable({
  onFile,
  className,
  children,
}: {
  onFile: (file: File) => Promise<void>;
  className: string;
  children: ReactNode;
}) {
  return (
    <label className={`cht-button ${className}`} title={t("Open a CSV or Excel file")}>
      <FileUp aria-hidden />
      {children}
      <input
        type="file"
        className="cht-said"
        accept={TABLES}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          if (file) void onFile(file);
          // The same file again is a change too.
          event.target.value = "";
        }}
      />
    </label>
  );
}

/** A chart with everything to make it: its table at the left, and the chart with its numbers. */
export function ChartView(props: ChartViewProps) {
  const { chart, start } = props;
  const onChange = (next: Chart, key?: string) => props.onChange(withTested(next), key);
  const [tab, setTab] = useState<"data" | "chart" | "test">("chart");
  // The choices of a test that was closed, for when it opens again.
  const [closed, setClosed] = useState<TestChoice>(NO_CHOICE);
  const [marked, setMarked] = useState<readonly number[]>(NOTHING);
  const [look, setLook] = useState(false);
  const words = useMemo(() => chartWords(), []);
  const plan = useMemo(() => planOf(chart, words), [chart, words]);
  const tables = useTables({ ...props, onChange });
  const empty = isEmpty(chart);
  const test = hasTests && !empty && plan ? chart.test : undefined;

  return (
    <div
      className="cht"
      data-tab={tab === "test" && !test ? "chart" : tab}
      data-testing={test ? true : undefined}
    >
      <div className="cht-tabs" role="group" aria-label={t("What to show")}>
        <button
          type="button"
          aria-pressed={tab === "data"}
          onClick={() => setTab("data")}
        >
          {t("Data")}
        </button>
        <button
          type="button"
          aria-pressed={tab === "chart"}
          onClick={() => setTab("chart")}
        >
          {t("Chart")}
        </button>
        {test && (
          <button
            type="button"
            aria-pressed={tab === "test"}
            onClick={() => setTab("test")}
          >
            {t("Test")}
          </button>
        )}
      </div>
      <DataPanel
        chart={chart}
        marked={marked}
        tables={tables}
        onChange={(next, key) => {
          setMarked(NOTHING);
          onChange(next, key);
        }}
      />
      <section className="cht-side" aria-label={t("Chart")}>
        {empty ? (
          <div className="cht-start">
            <h2>{t("Make a chart from your data")}</h2>
            <p>
              {t("Paste a table from Excel or Google Sheets, or drop a file here.")}
            </p>
            {tables.pasting ? (
              <PasteBox
                onText={(text) => {
                  if (!tables.take(text))
                    tables.setNote(t("There is no table in that. Copy one first."));
                }}
                onClose={() => tables.setPasting(false)}
              />
            ) : (
              <div className="cht-start-ways">
                <button
                  type="button"
                  className="cht-button is-primary"
                  onClick={() => void tables.paste()}
                >
                  <ClipboardPaste aria-hidden />
                  {t("Paste a table")}
                </button>
                <OpenTable className="" onFile={tables.open}>
                  {t("Open a CSV or Excel file")}
                </OpenTable>
              </div>
            )}
            {tables.note && (
              <p className="cht-note" role="status">
                {tables.note}
              </p>
            )}
            {start}
          </div>
        ) : (
          <>
            <Controls
              chart={chart}
              look={look}
              onLook={() => setLook(!look)}
              onChange={(design, key) => onChange(designed(chart, design), key)}
            />
            {plan && look && <Look chart={chart} plan={plan} onChange={onChange} />}
            {plan ? (
              <>
                {plan.colors > MOST_COLORS && chart.style.palette === "colors" && (
                  <p className="cht-note">
                    {t(
                      "There are only {most} colors that everyone can tell apart, and this chart needs {count}. Choose another column for Color, or Tints.",
                      { most: MOST_COLORS, count: plan.colors },
                    )}
                  </p>
                )}
                <section className="cht-card">
                  <Picture
                    plan={plan}
                    style={chart.style}
                    words={words}
                    onRows={setMarked}
                  />
                </section>
                <Numbers chart={chart} plan={plan}>
                  {hasTests && (
                    <AskTest
                      chart={chart}
                      open={test !== undefined}
                      onOpen={() => {
                        if (!test) onChange({ ...chart, test: closed });
                        setTab("test");
                      }}
                    />
                  )}
                </Numbers>
                {hasTests && (
                  <TriedTests tried={chart.tried} numbers={chart.style.numbers} />
                )}
              </>
            ) : (
              <p className="cht-nothing">{missingWords(chart)}</p>
            )}
          </>
        )}
      </section>
      {test && (
        <TestPanel
          chart={chart}
          choice={test}
          assistant={props.assistant}
          onChoice={(choice) => onChange({ ...chart, test: choice })}
          onRows={(rows) => {
            setMarked(rows);
            setTab("data");
          }}
          onClose={() => {
            const { test: _, ...rest } = chart;
            setClosed(test);
            setTab("chart");
            props.onChange(rest);
          }}
        />
      )}
    </div>
  );
}

/** Why there is no chart yet, and what to do. */
function missingWords(chart: Chart): string {
  const [need] = needsOf(chart);
  const numbers = chart.columns.some(({ type }) => type === "number");
  if (need && !numbers)
    return t(
      "This chart needs a column with numbers. If one of yours has them, choose how it is read above its name.",
    );
  if (need === "y") return t("Choose the column with numbers under Up.");
  if (need)
    return chart.design.kind === "histogram"
      ? t("Choose the column with numbers under Values.")
      : t("Choose a column under Across.");
  return t("No row has a value in every column that this chart uses.");
}

function DataPanel({
  chart,
  marked,
  tables,
  onChange,
}: ChartViewProps & { marked: readonly number[]; tables: Tables }) {
  const { columns, design } = chart;
  const { note, setNote, pasting, setPasting, take } = tables;
  const [aside, setAside] = useState(false);
  const rows = useMemo(() => filledRows(columns), [columns]);
  const across = useMemo(
    () => (aside ? null : groupsAcross(columns)),
    [aside, columns],
  );
  const empty = isEmpty(chart);
  const book = workbookOf(chart);

  const used = useMemo(() => {
    const ids = [
      design.x,
      design.y,
      design.color,
      design.error === "column" ? design.errorColumn : null,
    ];
    return new Set(ids.flatMap((id) => columnOf({ columns }, id)?.id ?? []));
  }, [design, columns]);

  return (
    <section className="cht-data" aria-label={t("Data")}>
      <header>
        <b>{t("Data")}</b>
        <span>
          {empty
            ? t("Click a cell and type, or paste a table")
            : t("{rows}, {columns}", {
                rows: tn(rows, "{count} row", "{count} rows"),
                columns: tn(columns.length, "{count} column", "{count} columns"),
              })}
        </span>
        {!empty && (
          <>
            <button
              type="button"
              className="cht-button is-quiet"
              title={t("Replace the table with the one you copied")}
              onClick={() => void tables.paste()}
            >
              <ClipboardPaste aria-hidden />
              {t("Paste")}
            </button>
            <OpenTable className="is-quiet" onFile={tables.open}>
              {t("Open")}
            </OpenTable>
          </>
        )}
      </header>
      {note && !empty && (
        <p className="cht-note" role="status">
          <span>{note}</span>
          <button type="button" aria-label={t("Close")} onClick={() => setNote(null)}>
            <X aria-hidden />
          </button>
        </p>
      )}
      {book && (
        <p className="cht-note">
          <span>{t("Sheet in {name}:", { name: book.file })}</span>
          {book.tables.slice(0, 12).map((table) => (
            <button
              key={table.name}
              type="button"
              className="cht-link"
              aria-pressed={chart.source?.mark === markOf(table.rows)}
              onClick={() => {
                const read = columnsIn(table, book.file);
                if (!read) return;
                onChange(withData(chart, read.columns, read.source));
                setNote(cutWords(read.cut));
              }}
            >
              {table.name}
            </button>
          ))}
        </p>
      )}
      {across && !empty && (
        <p className="cht-note">
          <span>
            {t(
              "Is each column a group, such as a year? Put them under each other to compare them.",
            )}
          </span>
          <button
            type="button"
            className="cht-link"
            onClick={() =>
              onChange(
                withData(
                  chart,
                  gathered(columns, across, { group: t("Group"), value: t("Value") }),
                ),
              )
            }
          >
            {t("Turn columns into rows")}
          </button>
          <button type="button" aria-label={t("Close")} onClick={() => setAside(true)}>
            <X aria-hidden />
          </button>
        </p>
      )}
      {pasting && !empty ? (
        <PasteBox
          onText={(text) => {
            if (!take(text)) setNote(t("There is no table in that. Copy one first."));
          }}
          onClose={() => setPasting(false)}
        />
      ) : (
        <DataSheet
          columns={columns}
          used={used}
          marked={marked}
          label={t("Data")}
          onChange={(next, key) => onChange(withTable(chart, next), key)}
          onPasteTable={(text) => {
            // More than one cell in an empty table is a table.
            if (!empty || !/[\t\n;,]/.test(text.trim())) return false;
            return take(text);
          }}
        />
      )}
    </section>
  );
}
