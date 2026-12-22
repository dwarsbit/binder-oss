import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@scholarkit/editor/lib/cn";
import { scrollNearEdge, startPointerDrag } from "@scholarkit/editor/lib/pointer-drag";
import { moved, placeAt } from "@/lib/reorder";

/** A group of the sidebar: its name closes and opens it, with its buttons at the end. */
export function SidebarGroup({
  title,
  label = title,
  count,
  open,
  onToggle,
  buttons,
  children,
}: {
  title: string;
  /** What the group is called to a screen reader, where that says more. */
  label?: string;
  /** How many rows it has, shown while it is closed. */
  count: number;
  open: boolean;
  onToggle: () => void;
  buttons?: React.ReactNode;
  children: React.ReactNode;
}) {
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <nav aria-label={label} className="mt-3 flex flex-col gap-px">
      <h2 className="flex h-7 items-center pr-1 pl-1 text-2xs font-normal text-muted-foreground">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex h-6 min-w-0 items-center gap-1 rounded-md px-1 hover:bg-accent hover:text-foreground"
        >
          <Chevron className="size-3 flex-none" aria-hidden />
          <span className="truncate">{title}</span>
          {!open && count > 0 && (
            <span className="ml-0.5 tabular-nums" aria-hidden>
              {count}
            </span>
          )}
        </button>
        <span className="flex-1" />
        {buttons}
      </h2>
      {open && children}
    </nav>
  );
}

/** A row that can be put in another place: by its name, among the rows of its group. */
interface OrderedRow {
  name: string;
  group?: string;
}

interface Lifted {
  name: string;
  /** The place it lands on when let go now. */
  to: number;
  left: number;
  top: number;
  width: number;
}

/**
 * Rows in an order of their own. A dragged row comes loose and follows the
 * pointer, and a dashed slot among the others shows where it lands.
 */
export function OrderedRows<T extends OrderedRow>({
  rows,
  onOrder,
  caption,
  children,
}: {
  rows: T[];
  /** Puts the rows in this order. Without it they stay as they are. */
  onOrder?: (names: string[]) => void;
  /** The line above the first row of a group. */
  caption?: (group: string) => React.ReactNode;
  children: (row: T) => React.ReactNode;
}) {
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const press = (index: number, event: React.PointerEvent<HTMLDivElement>) => {
    // A finger scrolls the sidebar.
    if (event.button !== 0 || event.pointerType === "touch") return;
    const container = box.current;
    if (!container) return;
    const { name, group } = rows[index];
    const row = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - row.left, event.clientY - row.top];
    // Measured from the container, so they hold while the sidebar scrolls.
    const origin = container.getBoundingClientRect().top;
    const tops = [...container.querySelectorAll("[data-row]")].map(
      (other) => other.getBoundingClientRect().top - origin,
    );
    const first = rows.findIndex((other) => other.group === group);
    let last = index;
    while (last + 1 < rows.length && rows[last + 1].group === group) last++;

    const at = (move: PointerEvent): Lifted => {
      const top = move.clientY - y;
      const place = top - container.getBoundingClientRect().top;
      return {
        name,
        to: placeAt(tops, place, first, last),
        left: move.clientX - x,
        top,
        width: row.width,
      };
    };
    startPointerDrag(event, {
      onStart: (move) => setLifted(at(move)),
      onMove: (move) => {
        scrollNearEdge(container.closest(".overflow-y-auto"), move.clientY);
        setLifted(at(move));
      },
      onDrop: (drop) => {
        const { to } = at(drop);
        if (to !== index) onOrder?.(moved(rows, index, to).map((other) => other.name));
      },
      onEnd: () => setLifted(null),
    });
  };

  const from = lifted ? rows.findIndex((row) => row.name === lifted.name) : -1;
  const shown = lifted && from >= 0 ? moved(rows, from, lifted.to) : rows;
  return (
    <div ref={box} className="flex flex-col gap-px">
      {shown.map((row, at) => (
        <Fragment key={row.name}>
          {caption && row.group !== shown[at - 1]?.group && caption(row.group ?? "")}
          <div
            data-row
            onPointerDown={
              onOrder && rows.length > 1
                ? (event) => press(rows.indexOf(row), event)
                : undefined
            }
            className={cn(
              row.name === lifted?.name &&
                "h-7 rounded-md border border-dashed border-tint/50 bg-tint-soft",
            )}
          >
            {row.name !== lifted?.name && children(row)}
          </div>
        </Fragment>
      ))}
      {lifted &&
        from >= 0 &&
        createPortal(
          <div
            inert
            className="popover pointer-events-none fixed z-50 text-xs"
            style={{ left: lifted.left, top: lifted.top, width: lifted.width }}
          >
            {children(rows[from])}
          </div>,
          document.body,
        )}
    </div>
  );
}
