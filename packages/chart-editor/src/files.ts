import {
  columnsOf,
  dotsIn,
  keptOf,
  lostIn,
  piecesOf,
  saidOf,
  testOf,
  toLatex,
  made as madeOf,
  markOf,
  MOST_DOTS,
  texOf,
  toPdf,
  toSvg,
  type Chart,
  type Made,
  type Piece,
  type Source,
} from "@scholarkit/chart";
import { t } from "@scholarkit/i18n";
import { newChart } from "./read";
import { hasTests } from "./tests-on";
import { chartWords } from "./words";

/** What the test of a chart found, in one sentence for the text around it. */
export interface Sentence {
  /** With the letters that go in italics apart. */
  pieces: Piece[];
  /** For a paper in LaTeX. */
  tex: string;
}

/** A chart as files for a document. */
export interface ChartFiles {
  /** What someone called it, or else its first sentence, such as “Box plot of Mass by Species”. */
  name: string;
  /** A short name for its file: its own, or that of its table. */
  file: string;
  /** What the chart shows, for people who can't see it. */
  alt: string;
  /** In CSS pixels. */
  width: number;
  /** Holds the table, so that the chart can be changed again. */
  svg: string;
  /** For a paper, which goes to others: without the table. */
  pdf: () => Uint8Array;
  /** As pgfplots code; null with more dots than LaTeX draws. */
  tex: () => string | null;
  /** Letters that the PDF can't show. */
  lost: string[];
  /** Null without a test. */
  sentence: Sentence | null;
}

/** The answer of the test that a chart has open; null without one, or when it can't be done. */
function answerOf(chart: Chart): string | null {
  if (!hasTests || !chart.test) return null;
  const result = testOf(chart, chart.test);
  return result.is === "refusal" ? null : saidOf(chart, result).paper;
}
const sentenceOf = (said: string | null | undefined): Sentence | null =>
  said ? { pieces: piecesOf(said), tex: toLatex(said) } : null;

/** The sentence that went into the document when the chart was kept before. */
export const sentenceBefore = (chart: Chart): Sentence | null =>
  hasTests ? sentenceOf(chart.said) : null;

export function chartFiles(
  chart: Chart,
  own: Made | null = madeOf(chart, chartWords()),
): ChartFiles {
  if (!own)
    throw new Error(t("There is no chart yet. Add a table with numbers first."));
  const { said: _, ...rest } = chart;
  const said = answerOf(chart);
  return {
    name: chart.name.trim() || firstSentence(own.plan.alt),
    file: chart.name.trim() || chart.source?.name.trim() || firstSentence(own.plan.alt),
    alt: own.plan.alt,
    width: own.drawn.width,
    svg: toSvg(own, keptOf(said ? { ...rest, said } : rest)),
    pdf: () => toPdf(own),
    tex: () => (dotsIn(own.drawn) > MOST_DOTS ? null : texOf(own)),
    lost: lostIn(own),
    sentence: sentenceOf(said),
  };
}

const firstSentence = (text: string): string =>
  (/^.*?[.!?](?=\s|$)/s.exec(text)?.[0] ?? text).replace(/\.$/, "").slice(0, 120);

/** A table in a document, as rows of text. */
export interface TableHere {
  kind: Source["kind"];
  name: string;
  rows: string[][];
  /** Whether the first row holds the names; without it we look. */
  header?: boolean;
}

/** A file with a table beside the document, to start a chart with. */
export interface FileHere {
  name: string;
  read: () => Promise<File>;
}

export const sourceOf = ({ kind, name, rows }: TableHere): Source => ({
  kind,
  name,
  mark: markOf(rows),
});

/** A new chart of a table in a document; null when there is nothing in it. */
export function chartFrom(table: TableHere, name = ""): Chart | null {
  const read = columnsOf(table.rows, { header: table.header });
  return read && newChart(name, read.columns, sourceOf(table));
}
