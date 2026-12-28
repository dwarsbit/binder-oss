import type { Chart } from "@scholarkit/chart";
import { t } from "@scholarkit/i18n";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ChartFiles, FileHere, Sentence, TableHere } from "./files";

// The dialog and the engine are large: they load when someone makes or opens a chart.
const parts = () => import("./lazy");
const Dialog = lazy(() =>
  parts().then(({ ChartDialog }) => ({ default: ChartDialog })),
);

export type { ChartFiles, FileHere, Sentence, TableHere } from "./files";

/** What Chart needs from an app and its project. */
export interface ChartHost {
  /** A chart's file. Rejects when it can't be read. */
  read: (path: string) => Promise<string | Uint8Array>;
  /**
   * Keeps a chart: at `path`, or as a new file. Gives its path. With `asCode` someone chose
   * LaTeX code over a picture.
   */
  save: (path: string | null, files: ChartFiles, asCode: boolean) => Promise<string>;
  /** A new chart can go into the document as LaTeX code too. */
  code?: boolean;
  /** The first name of someone else who has the chart open in the dialog now. */
  editing?: (path: string) => string | null;
  /** Tells the others which chart is open here; null once it closes. */
  onEditing?: (path: string | null) => void;
  /** A chart couldn't be opened. */
  onProblem: (message: string) => void;
}

interface Open {
  /** Null for a chart that isn't in the document yet. */
  path: string | null;
  chart: Chart;
  tables?: TableHere[];
  files?: FileHere[];
  /** With the chart once it is kept; with null when the dialog closes without. */
  done: (kept: KeptChart | null) => void;
}

/** A chart that the dialog kept, and where. */
export interface KeptChart {
  path: string;
  files: ChartFiles;
  /** What the document said of its test until now. */
  before: Sentence | null;
}

/** What a page says of a chart's test, before and after the chart was kept again. */
export const testedIn = (kept: KeptChart | null) =>
  kept && {
    before: kept.before?.pieces ?? null,
    after: kept.files.sentence?.pieces ?? null,
  };

export interface TableChange {
  /** Whether the document says something of its test, which is out of date too. */
  tested: boolean;
  /** Draws the chart again from the table as it is now. Null when that failed. */
  update: () => Promise<KeptChart | null>;
  /** Leaves the chart, and doesn't ask again for this version of the table. */
  keep: () => Promise<void>;
}

/** Chart in an app's documents: the dialog, what opens it, and what keeps up with a table. */
export function useChart(host: ChartHost): {
  /** A new chart of `table`, or of one that comes in the dialog. `tables` are offered there. */
  make: (start?: {
    table?: TableHere;
    tables?: TableHere[];
    /** Opens the dialog with the table in this file. */
    file?: FileHere;
    /** Files that are offered with the tables. */
    files?: FileHere[];
    name?: string;
  }) => Promise<KeptChart | null>;
  edit: (path: string) => Promise<KeptChart | null>;
  /** What to do about a chart whose table changed since it was made; null when it didn't. */
  changed: (path: string, tables: TableHere[]) => Promise<TableChange | null>;
  dialog: ReactNode;
} {
  const [open, setOpen] = useState<Open | null>(null);
  const latest = useRef(host);
  useEffect(() => {
    latest.current = host;
  });

  const make = useCallback(
    async ({
      table,
      tables,
      file,
      files,
      name = "",
    }: {
      table?: TableHere;
      tables?: TableHere[];
      file?: FileHere;
      files?: FileHere[];
      name?: string;
    } = {}) => {
      try {
        const { chartFrom, chartOf, emptyColumns, newChart, readFile } = await parts();
        let chart = table ? chartFrom(table, name) : null;
        if (file) {
          const read = await readFile(await file.read());
          if (read.is === "problem") {
            latest.current.onProblem(read.text);
            return null;
          }
          chart = chartOf(read)?.chart ?? null;
        }
        chart ??= newChart(name, emptyColumns());
        const start = { path: null, chart, tables, files };
        return await new Promise<KeptChart | null>((done) =>
          setOpen({ ...start, done }),
        );
      } catch {
        latest.current.onProblem(
          t("Chart couldn’t be opened. Check your connection and try again."),
        );
        return null;
      }
    },
    [],
  );

  const edit = useCallback(async (path: string) => {
    const { read, onEditing, onProblem } = latest.current;
    try {
      const [file, { chartIn }] = await Promise.all([read(path), parts()]);
      const chart = chartIn(file);
      if (!chart) throw new Error(path);
      onEditing?.(path);
      return await new Promise<KeptChart | null>((done) =>
        setOpen({ path, chart, done }),
      );
    } catch {
      onProblem(
        t("{name} can’t be opened. The file may be damaged or gone.", {
          name: path.slice(path.lastIndexOf("/") + 1),
        }),
      );
      return null;
    }
  }, []);

  const changed = useCallback(async (path: string, tables: TableHere[]) => {
    // Without the dialog: every page with a chart asks this.
    const [file, { changesIn }] = await Promise.all([
      latest.current.read(path),
      import("./changed"),
    ]);
    const found = changesIn(file, tables);
    if (!found) return null;
    const { before } = found;
    const keep = (make: () => ChartFiles) => async () => {
      const { save, onProblem } = latest.current;
      try {
        const files = make();
        return { path: await save(path, files, false), files, before };
      } catch (error) {
        onProblem(error instanceof Error ? error.message : String(error));
        return null;
      }
    };
    const leave = keep(found.kept);
    return {
      tested: before !== null,
      update: keep(found.updated),
      keep: async () => void (await leave()),
    };
  }, []);

  const close = () => {
    open?.done(null);
    setOpen(null);
    host.onEditing?.(null);
  };
  return {
    make,
    edit,
    changed,
    dialog: open && (
      <Suspense fallback={null}>
        <Dialog
          key={open.chart.id}
          chart={open.chart}
          tables={open.tables}
          files={open.files}
          code={host.code && !open.path}
          existing={open.path !== null}
          editing={open.path ? (host.editing?.(open.path) ?? null) : null}
          onSave={async (chart, made, asCode) => {
            const { chartFiles, sentenceBefore } = await parts();
            const files = chartFiles(chart, made);
            open.done({
              path: await host.save(open.path, files, asCode),
              files,
              before: sentenceBefore(open.chart),
            });
          }}
          onClose={close}
        />
      </Suspense>
    ),
  };
}
