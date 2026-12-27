import {
  filledRows,
  deleteColumns,
  deleteRows,
  insertColumn,
  insertRows,
  isMissing,
  isStray,
  LIMITS,
  NAMES,
  rowCount,
  rowsIn,
  setCells,
  setType,
  textOf,
  type Column,
} from "@scholarkit/chart";
import { t, tn } from "@scholarkit/i18n";
import { showMenu, type MenuItem } from "@scholarkit/menu";
import { Calendar, Hash, Plus, Type } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { typeName } from "./words";

/** As in the CSS. */
const ROW = 26;
const HEAD = 32;
const SIDE = 46;
/** Rows drawn above and below what is in sight. */
const MORE = 12;
/** Empty rows to type in, under the table. */
const FREE = 12;
const LEAST = 40;

/** A block of cells: from where it began to where it goes. */
interface Block {
  row: number;
  at: number;
  toRow: number;
  toAt: number;
}
interface Editing {
  row: number;
  at: number;
  text: string;
  /** Someone began by typing, so the arrow keys go on to the next cell. */
  typed: boolean;
}

const cellAt = (row: number, at: number): Block => ({
  row,
  at,
  toRow: row,
  toAt: at,
});
const ordered = ({ row, at, toRow, toAt }: Block) => ({
  top: Math.min(row, toRow),
  bottom: Math.max(row, toRow),
  left: Math.min(at, toAt),
  right: Math.max(at, toAt),
});
const between = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));

export const TypeIcon = ({ type }: Pick<Column, "type">) =>
  type === "number" ? (
    <Hash aria-hidden />
  ) : type === "date" ? (
    <Calendar aria-hidden />
  ) : (
    <Type aria-hidden />
  );

/** As wide as most of what is in it. */
function widthOf({ name, cells }: Column): number {
  let letters = 0;
  for (const cell of cells.slice(0, 400)) letters = Math.max(letters, cell.length);
  return Math.round(
    between(Math.max(letters * 7.6 + 30, name.length * 7.6 + 48), 96, 260),
  );
}

const strayWords = (column: Column, cell: string): string =>
  column.type === "date"
    ? t("“{cell}” isn’t a date, so the chart leaves it out.", { cell })
    : t("“{cell}” isn’t a number, so the chart leaves it out.", { cell });

export interface DataSheetProps {
  columns: Column[];
  onChange: (columns: Column[], key?: string) => void;
  /** Of an empty table: what was pasted is a table of its own, with names. */
  onPasteTable: (text: string) => boolean;
  /** The columns in the chart. */
  used: ReadonlySet<string>;
  /** The rows of what someone clicked in the chart. */
  marked: readonly number[];
  label: string;
}

/** The table: cells to type in, to paste in and to copy from, as in a spreadsheet. */
export function DataSheet({
  columns,
  onChange,
  onPasteTable,
  used,
  marked,
  label,
}: DataSheetProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  const [own, setBlock] = useState<Block>(cellAt(0, 0));
  const [editing, setEditing] = useState<Editing | null>(null);
  const filled = useMemo(() => rowCount({ columns }), [columns]);
  // Under the last row with something in it nothing is missing: that is room to type.
  const lastRow = useMemo(() => filledRows(columns) - 1, [columns]);
  const rows = Math.min(LIMITS.rows, Math.max(LEAST, filled + FREE));
  const widths = useMemo(() => columns.map(widthOf), [columns]);
  const lights = useMemo(() => new Set(marked), [marked]);
  const last = columns.length - 1;
  // After undo there can be fewer columns than there were.
  const block = { ...own, at: Math.min(own.at, last), toAt: Math.min(own.toAt, last) };
  const chosen = ordered(block);
  const isChosen = (row: number, at: number) =>
    row >= chosen.top &&
    row <= chosen.bottom &&
    at >= chosen.left &&
    at <= chosen.right;

  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () =>
      setView((old) =>
        old.height === element.clientHeight
          ? old
          : { ...old, height: element.clientHeight },
      );
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  const showRow = (row: number) => {
    const element = box.current!;
    const top = row * ROW;
    if (row < 0) return;
    const room = element.clientHeight - HEAD - ROW;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top > element.scrollTop + room) element.scrollTop = top - room;
  };
  const showColumn = (at: number) => {
    const element = box.current!;
    const left = widths.slice(0, at).reduce((sum, one) => sum + one, 0);
    const right = left + (widths[at] ?? 0);
    if (left < element.scrollLeft) element.scrollLeft = left;
    else if (right > element.scrollLeft + element.clientWidth - SIDE)
      element.scrollLeft = Math.min(left, right - element.clientWidth + SIDE);
  };

  // What someone clicked in the chart comes into sight.
  const reveal = useEffectEvent((row: number) => showRow(row));
  useEffect(() => {
    if (marked.length) reveal(marked[0]);
  }, [marked]);

  /** The column where someone began to fill in a row with Tab: Enter goes back under it. */
  const begun = useRef<number | null>(null);
  const go = (row: number, at: number, extend = false) => {
    begun.current = null;
    const next = {
      row: between(row, NAMES, rows - 1),
      at: between(at, 0, last),
    };
    setBlock((old) =>
      extend ? { ...old, toRow: next.row, toAt: next.at } : cellAt(next.row, next.at),
    );
    showRow(next.row);
    showColumn(next.at);
  };
  const textAt = (row: number, at: number) =>
    row === NAMES ? columns[at].name : (columns[at].cells[row] ?? "");

  /** Whether what is in the field still counts: it loses the focus after it is kept too. */
  const typing = useRef(false);
  const edit = (row: number, at: number, text = textAt(row, at), typed = false) => {
    setBlock(cellAt(row, at));
    setEditing({ row, at, text, typed });
    typing.current = true;
  };
  const keep = () => {
    if (!typing.current) return;
    typing.current = false;
    if (editing && editing.text.trim() !== textAt(editing.row, editing.at))
      onChange(setCells(columns, editing.row, editing.at, [[editing.text]]));
    setEditing(null);
  };
  const back = () => box.current?.focus({ preventScroll: true });

  const clear = () => {
    const { top, bottom, left, right } = chosen;
    const end = Math.min(bottom, filled - 1);
    if (end < top) return;
    onChange(
      setCells(
        columns,
        top,
        left,
        Array.from({ length: end - top + 1 }, () =>
          Array.from({ length: right - left + 1 }, () => ""),
        ),
      ),
    );
  };
  const copied = (): string => {
    const { top, bottom, left, right } = chosen;
    const end = Math.max(top, Math.min(bottom, filled - 1));
    return textOf(
      Array.from({ length: end - top + 1 }, (_, n) =>
        Array.from({ length: right - left + 1 }, (_, m) => textAt(top + n, left + m)),
      ),
      "\t",
    );
  };
  const paste = (text: string) => {
    if (!text.trim() || onPasteTable(text)) return;
    const own = rowsIn(text).rows;
    // One value goes in every cell that is chosen.
    const { top, bottom, left, right } = chosen;
    const single = own.length === 1 && own[0].length === 1;
    const cells = single
      ? Array.from({ length: bottom - top + 1 }, () =>
          Array.from({ length: right - left + 1 }, () => own[0][0]),
        )
      : own;
    onChange(setCells(columns, top, left, cells));
    setBlock({
      row: top,
      at: left,
      toRow: top + cells.length - 1,
      toAt: Math.min(LIMITS.columns, left + cells[0].length) - 1,
    });
  };

  // On the document, not on the sheet: with no text selected, Firefox hands these to the page's
  // body. Safari only copies without a selection when it is told that it can.
  const clip = useEffectEvent((event: Event) => {
    if (document.activeElement !== box.current) return;
    event.preventDefault();
    const { clipboardData } = event as ClipboardEvent;
    if (!clipboardData || event.type.startsWith("before")) return;
    if (event.type === "paste") return paste(clipboardData.getData("text/plain"));
    clipboardData.setData("text/plain", copied());
    if (event.type === "cut") clear();
  });
  useEffect(() => {
    const kinds = ["copy", "cut", "paste", "beforecopy", "beforecut"];
    const listen = (event: Event) => clip(event);
    kinds.forEach((kind) => document.addEventListener(kind, listen));
    return () => kinds.forEach((kind) => document.removeEventListener(kind, listen));
  }, []);

  const rowItems = (from: number, bottom: number): MenuItem[] => {
    const top = Math.max(0, from);
    const count = bottom - top + 1;
    return [
      {
        label: t("Insert row above"),
        onSelect: () => onChange(insertRows(columns, top)),
      },
      {
        label: t("Insert row below"),
        onSelect: () => onChange(insertRows(columns, bottom + 1)),
      },
      {
        label: tn(count, "Delete row", "Delete {count} rows"),
        destructive: true,
        disabled: top >= filled,
        onSelect: () => onChange(deleteRows(columns, top, bottom)),
      },
    ];
  };
  const columnItems = (at: number): MenuItem[] => {
    const column = columns[at];
    const { id: own, type, written } = column;
    const as = (label: string, next: Column["type"], how?: Column["written"]) => ({
      label,
      checked: type === next && (next === "text" || written === how),
      onSelect: () => onChange(setType(columns, own, next, how)),
    });
    return [
      { label: t("Rename"), onSelect: () => edit(NAMES, at) },
      {
        label: t("Read as"),
        items: [
          as(t("Number, such as 1,234.5"), "number"),
          as(t("Number, such as 1.234,5"), "number", "comma"),
          as(t("Date, day first"), "date"),
          as(t("Date, month first"), "date", "month-first"),
          as(typeName("text"), "text"),
        ],
      },
      "separator",
      {
        label: t("Insert column before"),
        onSelect: () => onChange(insertColumn(columns, at)),
      },
      {
        label: t("Insert column after"),
        onSelect: () => onChange(insertColumn(columns, at + 1)),
      },
      {
        label: t("Delete column"),
        destructive: true,
        onSelect: () => onChange(deleteColumns(columns, at, at)),
      },
    ];
  };

  const itemsAt = (row: number, at: number): MenuItem[] => {
    if (row === NAMES) return columnItems(at);
    const [from, to] = isChosen(row, at) ? [chosen.top, chosen.bottom] : [row, row];
    return [...rowItems(from, to), "separator", ...columnItems(at).slice(-3)];
  };

  const onKey = (event: ReactKeyboardEvent) => {
    if (editing) return;
    const { key, shiftKey, altKey } = event;
    const mod = event.ctrlKey || event.metaKey;
    const [row, at] = shiftKey ? [block.toRow, block.toAt] : [block.row, block.at];
    const page = Math.max(1, Math.floor(view.height / ROW) - 2);
    const moves: Record<string, () => void> = {
      ArrowUp: () => go(mod ? 0 : row - 1, at, shiftKey),
      ArrowDown: () => go(mod ? Math.max(0, filled - 1) : row + 1, at, shiftKey),
      ArrowLeft: () => go(row, mod ? 0 : at - 1, shiftKey),
      ArrowRight: () => go(row, mod ? last : at + 1, shiftKey),
      PageUp: () => go(Math.max(0, row - page), at, shiftKey),
      PageDown: () => go(row + page, at, shiftKey),
      Home: () => go(mod ? 0 : row, 0, shiftKey),
      End: () => go(mod ? Math.max(0, filled - 1) : row, last, shiftKey),
      Enter: () => edit(block.row, block.at),
      F2: () => edit(block.row, block.at),
      Delete: clear,
      Backspace: clear,
    };
    const move = moves[key];
    if (altKey) return;
    if (move) {
      event.preventDefault();
      move();
    } else if (mod && key.toLowerCase() === "a") {
      event.preventDefault();
      setBlock({ row: NAMES, at: 0, toRow: Math.max(0, filled - 1), toAt: last });
    } else if (!mod && key.length === 1) {
      event.preventDefault();
      edit(block.row, block.at, key, true);
    }
  };
  const onFieldKey = (event: ReactKeyboardEvent) => {
    if (!editing) return;
    event.stopPropagation();
    const { row, at, typed } = editing;
    const leave = (nextRow: number, nextAt: number) => {
      event.preventDefault();
      keep();
      go(nextRow, nextAt);
      back();
    };
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "Enter":
        return leave(row + (event.shiftKey ? -1 : 1), begun.current ?? at);
      case "Tab": {
        const from = begun.current ?? at;
        leave(row, at + (event.shiftKey ? -1 : 1));
        begun.current = from;
        return;
      }
      case "Escape":
        event.preventDefault();
        typing.current = false;
        setEditing(null);
        return back();
      case "ArrowUp":
        return typed ? leave(row - 1, at) : undefined;
      case "ArrowDown":
        return typed ? leave(row + 1, at) : undefined;
      case "ArrowLeft":
        return typed ? leave(row, at - 1) : undefined;
      case "ArrowRight":
        return typed ? leave(row, at + 1) : undefined;
    }
  };

  const first = Math.max(0, Math.floor(view.top / ROW) - MORE);
  const end = Math.min(rows, Math.ceil((view.top + view.height) / ROW) + MORE);
  const grid = {
    gridTemplateColumns: `${SIDE}px ${widths.map((one) => `${one}px`).join(" ")} 34px`,
  };
  const wide = SIDE + widths.reduce((sum, one) => sum + one, 0) + 34;
  const cellId = (row: number, at: number) => `${id}${row}-${at}`;

  const press = (row: number, at: number) => ({
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button !== 0) return;
      begun.current = null;
      const again =
        event.pointerType === "touch" && block.row === row && block.at === at;
      if (editing) keep();
      if (again) {
        event.preventDefault();
        return edit(row, at);
      }
      setBlock((old) =>
        event.shiftKey ? { ...old, toRow: row, toAt: at } : cellAt(row, at),
      );
    },
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.buttons === 1 && event.pointerType === "mouse" && !editing)
        setBlock((old) => ({ ...old, toRow: row, toAt: at }));
    },
    onDoubleClick: () => edit(row, at),
    onContextMenu: (event: React.MouseEvent) => {
      event.preventDefault();
      if (!isChosen(row, at)) setBlock(cellAt(row, at));
      showMenu({
        x: event.clientX,
        y: event.clientY,
        entries: itemsAt(row, at),
      });
    },
  });
  const field = editing && (
    <input
      className="cht-cell-input"
      aria-label={
        editing.row === NAMES
          ? t("Name of column {n}", { n: editing.at + 1 })
          : t("Row {row}, column {n}", { row: editing.row + 1, n: editing.at + 1 })
      }
      value={editing.text}
      autoFocus
      onFocus={(event) => {
        if (!editing.typed) event.target.select();
      }}
      onChange={(event) => setEditing({ ...editing, text: event.target.value })}
      onKeyDown={onFieldKey}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={keep}
    />
  );
  const isEditing = (row: number, at: number) =>
    editing?.row === row && editing.at === at;

  return (
    <div
      ref={box}
      className="cht-sheet"
      role="grid"
      tabIndex={0}
      aria-label={label}
      aria-rowcount={rows + 1}
      aria-colcount={columns.length}
      aria-multiselectable
      aria-activedescendant={cellId(block.row, block.at)}
      onScroll={(event) => {
        const top = event.currentTarget.scrollTop;
        // Every fourth row or so is enough: more are drawn than show.
        if (Math.abs(top - view.top) > ROW * 4 || top === 0) setView({ ...view, top });
      }}
      onKeyDown={onKey}
      onContextMenu={(event) => {
        // From the keyboard: a mouse is on a cell.
        if (event.target !== box.current) return;
        event.preventDefault();
        const { left, bottom } = (
          document.getElementById(cellId(block.row, block.at)) ?? box.current
        ).getBoundingClientRect();
        showMenu({ x: left, y: bottom, entries: itemsAt(block.row, block.at) });
      }}
    >
      <div className="cht-rows" style={{ width: wide, height: HEAD + rows * ROW }}>
        <div className="cht-names" role="row" aria-rowindex={1} style={grid}>
          <span className="cht-corner" role="presentation" />
          {columns.map((column, at) => (
            <div
              key={column.id}
              id={cellId(NAMES, at)}
              role="columnheader"
              className="cht-name"
              aria-colindex={at + 1}
              aria-selected={isChosen(NAMES, at)}
              data-used={used.has(column.id) || undefined}
              data-on={(block.row === NAMES && block.at === at) || undefined}
              {...press(NAMES, at)}
            >
              <button
                type="button"
                tabIndex={-1}
                aria-label={t("Column {name}: {type}", {
                  name: column.name || at + 1,
                  type: typeName(column.type),
                })}
                title={t("{type}. Change how it is read, rename or delete it", {
                  type: typeName(column.type),
                })}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  const { left, bottom } = event.currentTarget.getBoundingClientRect();
                  setBlock(cellAt(NAMES, at));
                  showMenu({ x: left, y: bottom + 4, entries: columnItems(at) });
                }}
              >
                <TypeIcon type={column.type} />
              </button>
              <span data-empty={!column.name || undefined}>
                {column.name || t("Column {n}", { n: at + 1 })}
              </span>
              {isEditing(NAMES, at) && field}
            </div>
          ))}
          <button
            type="button"
            className="cht-add"
            aria-label={t("Add a column")}
            title={t("Add a column")}
            disabled={columns.length >= LIMITS.columns}
            onClick={() => {
              onChange(insertColumn(columns, columns.length));
              setBlock(cellAt(NAMES, columns.length));
              back();
            }}
          >
            <Plus aria-hidden />
          </button>
        </div>
        {Array.from({ length: Math.max(0, end - first) }, (_, n) => first + n).map(
          (row) => (
            <div
              key={row}
              className="cht-row"
              role="row"
              aria-rowindex={row + 2}
              data-marked={lights.has(row) || undefined}
              style={{ ...grid, top: HEAD + row * ROW }}
            >
              <div
                role="rowheader"
                className="cht-number"
                data-on={(row >= chosen.top && row <= chosen.bottom) || undefined}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  setBlock((old) =>
                    event.shiftKey
                      ? { ...old, at: 0, toRow: row, toAt: last }
                      : { row, at: 0, toRow: row, toAt: last },
                  );
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  const inside = row >= chosen.top && row <= chosen.bottom;
                  if (!inside) setBlock({ row, at: 0, toRow: row, toAt: last });
                  showMenu({
                    x: event.clientX,
                    y: event.clientY,
                    entries: inside
                      ? rowItems(chosen.top, chosen.bottom)
                      : rowItems(row, row),
                  });
                }}
              >
                {row + 1}
              </div>
              {columns.map((column, at) => {
                const cell = column.cells[row] ?? "";
                const missing = row <= lastRow && isMissing(cell);
                const stray = isStray(column, row);
                return (
                  <div
                    key={column.id}
                    id={cellId(row, at)}
                    role="gridcell"
                    className="cht-cell"
                    aria-colindex={at + 1}
                    aria-selected={isChosen(row, at)}
                    data-type={column.type}
                    data-used={used.has(column.id) || undefined}
                    data-missing={missing || undefined}
                    data-stray={stray || undefined}
                    data-on={(block.row === row && block.at === at) || undefined}
                    title={stray ? strayWords(column, cell) : undefined}
                    {...press(row, at)}
                  >
                    {isEditing(row, at) ? field : missing && !cell ? "–" : cell}
                  </div>
                );
              })}
              <span role="presentation" />
            </div>
          ),
        )}
      </div>
    </div>
  );
}
