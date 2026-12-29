import { NoticePill, type PaperNotice } from "@scholarkit/assistant";
import { Check, FolderClosed, Library, Link2, Sparkles } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@scholarkit/editor/lib/cn";
import { startPointerDrag } from "@scholarkit/editor/lib/pointer-drag";
import {
  authorsShort,
  itemByline,
  kindLabel,
  statusLabel,
  type Item,
  type Status,
} from "@/lib/binder";
import { READING } from "@/lib/items";
import { KindIcon } from "./KindIcon";
import { OrderedRows } from "./OrderedRows";
import { t } from "@scholarkit/i18n";

/** Where an item of a list is that looks in other binders and Zotero too. */
export interface Whereabouts {
  /** The binders it is in, or Zotero, in one line; empty for this binder. */
  names: string;
  zotero: boolean;
  /** Adds it to this binder; absent when it is there, or when the binder can't change. */
  onAdd?: () => void;
  /** It is on its way to this binder. */
  adding: boolean;
}

/** Opens an item's right-click menu. */
export type ItemMenu = (event: React.MouseEvent, item: Item) => void;

function Row({
  item,
  selected,
  showStatus,
  proposal,
  reading,
  notice,
  alsoIn,
  where,
  onOpen,
  onMenu,
}: {
  item: Item;
  selected: boolean;
  showStatus: boolean;
  /** The assistant has a proposal for the item. */
  proposal: boolean;
  /** The assistant is reading the item. */
  reading: boolean;
  /** The paper was retracted, or its journal warns about it. */
  notice: PaperNotice | null;
  /** Your other binders the source is in; empty for most. */
  alsoIn: string;
  /** Where it is, in a list that looks further than this binder. */
  where: Whereabouts | null;
  onOpen: (path: string) => void;
  onMenu?: ItemMenu;
}) {
  const row = (
    <button
      type="button"
      className="item-row"
      aria-current={selected ? "true" : undefined}
      data-path={item.path}
      onClick={() => onOpen(item.path)}
      onContextMenu={onMenu ? (event) => onMenu(event, item) : undefined}
    >
      <KindIcon
        kind={item.kind}
        className="mt-0.5 size-4 flex-none text-muted-foreground"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="item-title line-clamp-2">{item.title}</span>
        <span className="item-meta truncate">{itemByline(item)}</span>
        {notice && (
          <span className="mt-1 flex">
            <NoticePill notice={notice} />
          </span>
        )}
        {where && (
          <span
            className={cn(
              "mt-0.5 flex min-w-0 items-center gap-1 text-2xs",
              // The place of the Add button, which lies over the row.
              where.onAdd && "pr-14",
              where.names ? "text-muted-foreground" : "text-tint-foreground",
            )}
          >
            {!where.names ? (
              <Check className="size-3 flex-none" aria-hidden />
            ) : where.zotero ? (
              <Library className="size-3 flex-none" aria-hidden />
            ) : (
              <FolderClosed className="size-3 flex-none" aria-hidden />
            )}
            <span className="truncate">{where.names || t("In this binder")}</span>
          </span>
        )}
      </span>
      {(proposal || reading) && (
        <Sparkles
          className={cn(
            "mt-1 size-3.5 flex-none text-tint",
            reading && "animate-pulse",
          )}
          aria-label={
            reading
              ? t("The assistant is reading it")
              : t("The assistant has a proposal")
          }
          data-tooltip={
            reading
              ? t("The assistant is reading it")
              : t("The assistant has a proposal")
          }
        />
      )}
      {alsoIn && !where?.names && (
        <Link2
          className="mt-1 size-3.5 flex-none text-muted-foreground"
          aria-label={t("Also in {binders}", { binders: alsoIn })}
          data-tooltip={t("Also in {binders}", { binders: alsoIn })}
        />
      )}
      {/* The status of a source elsewhere is that binder's. */}
      {showStatus && item.status && !where?.names && (
        <span
          className={cn("status-dot mt-1.5", `status-${item.status}`)}
          title={statusLabel(item.status)}
        />
      )}
    </button>
  );
  if (!where?.onAdd) return row;
  return (
    <div className="group relative">
      {row}
      <button
        type="button"
        className={cn(
          "absolute right-2.5 bottom-1.5 inline-flex h-6 items-center rounded-[5px] border bg-background px-2 text-2xs font-medium enabled:hover:bg-accent disabled:text-muted-foreground",
          !selected &&
            !where.adding &&
            "[@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100",
        )}
        aria-label={t("Add “{title}” to this binder", { title: item.title })}
        disabled={where.adding}
        onClick={where.onAdd}
      >
        {where.adding ? t("Adding…") : t("Add")}
      </button>
    </div>
  );
}

/**
 * Items as a list, in the order given. With `groups`, the reading list: a
 * heading for each status and its items under it. With `onOrder`, dragging
 * an item puts it in another place, in its group.
 */
export function ItemList({
  items,
  selected,
  groups = false,
  showStatus = false,
  empty,
  onOpen,
  onMenu,
  proposals,
  reading = null,
  noticeOf,
  alsoIn,
  whereOf,
  onOrder,
}: {
  items: Item[];
  selected: string | null;
  groups?: boolean;
  showStatus?: boolean;
  empty: React.ReactNode;
  onOpen: (path: string) => void;
  /** An item's right-click menu. */
  onMenu?: ItemMenu;
  /** Items the assistant has a proposal for. */
  proposals?: Set<string>;
  /** The item the assistant is reading. */
  reading?: string | null;
  /** The retraction or concern to mark an item with. */
  noticeOf?: (item: Item) => PaperNotice | null;
  /** The names of your other binders an item is in, in one line. */
  alsoIn?: (item: Item) => string;
  /** Where an item is, in a list that looks further than this binder. */
  whereOf?: (item: Item) => Whereabouts;
  /** Puts these items, all of the list or of one group, in this order, by their paths. */
  onOrder?: (paths: string[]) => void;
}) {
  if (items.length === 0) {
    return <div className="px-2.5 py-2 text-[13px] text-muted-foreground">{empty}</div>;
  }
  const rows = (list: Item[], withStatus: boolean) => (
    <OrderedRows
      rows={list.map((item) => ({ name: item.path, item }))}
      onOrder={onOrder}
    >
      {({ item }) => (
        <Row
          item={item}
          selected={item.path === selected}
          showStatus={withStatus}
          proposal={proposals?.has(item.path) ?? false}
          reading={item.path === reading}
          notice={noticeOf?.(item) ?? null}
          alsoIn={alsoIn?.(item) ?? ""}
          where={whereOf?.(item) ?? null}
          onOpen={onOpen}
          onMenu={onMenu}
        />
      )}
    </OrderedRows>
  );
  if (!groups) return rows(items, showStatus);
  return (
    <div className="flex flex-col gap-3">
      {READING.map((status) => {
        const inStatus = items.filter((item) => item.status === status);
        if (!inStatus.length) return null;
        return (
          <section
            key={status}
            aria-label={statusLabel(status)}
            className="flex flex-col gap-px"
          >
            <h2 className="flex h-7 items-center gap-2 px-2.5 text-xs font-semibold">
              <span className={cn("status-dot", `status-${status}`)} />
              <span className="flex-1">{statusLabel(status)}</span>
              <span className="font-normal text-muted-foreground tabular-nums">
                {inStatus.length}
              </span>
            </h2>
            {rows(inStatus, false)}
          </section>
        );
      })}
    </div>
  );
}

/** What a card on the board says. */
function CardText({ item, notice }: { item: Item; notice: PaperNotice | null }) {
  return (
    <>
      <span className="item-title">{item.title}</span>
      <span className="item-meta">
        {[kindLabel(item.kind), authorsShort(item.authors), item.year]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {notice && (
        <span className="flex">
          <NoticePill notice={notice} />
        </span>
      )}
      {item.tags.length > 0 && (
        <span className="flex flex-wrap gap-1">
          {item.tags.map((tag) => (
            <span key={tag} className="chip">
              {tag}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

/**
 * The status of the column the pointer is in, also in the space below its cards.
 * Between two columns it is the nearest one, and outside the board there is none.
 */
const columnAt = (x: number, y: number): Status | null => {
  const board = document.elementFromPoint(x, y)?.closest(".board");
  if (!board) return null;
  let nearest: Status | null = null;
  let distance = Infinity;
  for (const column of board.querySelectorAll<HTMLElement>("[data-status]")) {
    const { left, right } = column.getBoundingClientRect();
    const away = Math.max(left - x, x - right, 0);
    if (away < distance) {
      nearest = column.dataset.status as Status;
      distance = away;
    }
  }
  return nearest;
};

interface LiftedCard {
  path: string;
  over: Status | null;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The reading list as a board: a column for each status. Dragging a card changes its
 * status, where the binder can be changed. The dragged card comes loose and follows the
 * pointer, and a dashed slot shows where it lands.
 */
export function Board({
  items,
  onOpen,
  onStatus,
  onMenu,
  arrange = (list) => list,
  noticeOf,
}: {
  items: Item[];
  onOpen: (path: string) => void;
  onStatus?: (path: string, status: Status) => void;
  onMenu?: ItemMenu;
  /** Puts items in the order the board shows them, for a card on its way to another column. */
  arrange?: (items: Item[]) => Item[];
  /** The retraction or concern to mark an item with. */
  noticeOf?: (item: Item) => PaperNotice | null;
}) {
  const [lifted, setLifted] = useState<LiftedCard | null>(null);

  const press = (event: React.PointerEvent, item: Item) => {
    if (!onStatus || event.button !== 0 || event.pointerType === "touch") return;
    const card = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - card.left, event.clientY - card.top];
    const at = (move: PointerEvent): LiftedCard => ({
      path: item.path,
      over: columnAt(move.clientX, move.clientY),
      left: move.clientX - x,
      top: move.clientY - y,
      width: card.width,
      height: card.height,
    });
    startPointerDrag(event, {
      onMove: (move) => setLifted(at(move)),
      onDrop: (drop) => {
        const { over } = at(drop);
        if (over && over !== item.status) onStatus(item.path, over);
      },
      onEnd: () => setLifted(null),
    });
  };

  const dragged = lifted && items.find((item) => item.path === lifted.path);
  // The dragged card's slot is where it lands when let go now.
  const over = lifted?.over;
  const shown =
    dragged && over && over !== dragged.status
      ? arrange(
          items.map((item) => (item === dragged ? { ...item, status: over } : item)),
        )
      : items;
  return (
    <div className="board">
      {READING.map((status) => {
        const inStatus = shown.filter((item) => item.status === status);
        return (
          <section
            key={status}
            aria-label={statusLabel(status)}
            className="board-column"
            data-status={status}
            data-over={lifted?.over === status ? "true" : undefined}
          >
            <h2 className="flex h-6 items-center gap-2 px-1 text-xs font-semibold">
              <span className={cn("status-dot", `status-${status}`)} />
              <span className="flex-1">{statusLabel(status)}</span>
              <span className="font-normal text-muted-foreground tabular-nums">
                {inStatus.length}
              </span>
            </h2>
            {inStatus.map((item) =>
              item.path === dragged?.path ? (
                <div
                  key={item.path}
                  className="flex-none rounded-lg border border-dashed border-tint/50 bg-tint-soft"
                  style={{ height: lifted?.height }}
                />
              ) : (
                <button
                  key={item.path}
                  type="button"
                  className="board-card"
                  onPointerDown={(event) => press(event, item)}
                  onClick={() => onOpen(item.path)}
                  onContextMenu={onMenu ? (event) => onMenu(event, item) : undefined}
                >
                  <CardText item={item} notice={noticeOf?.(item) ?? null} />
                </button>
              ),
            )}
          </section>
        );
      })}
      {lifted &&
        dragged &&
        createPortal(
          <div
            inert
            className="board-card board-card-lifted"
            style={{ left: lifted.left, top: lifted.top, width: lifted.width }}
          >
            <CardText item={dragged} notice={noticeOf?.(dragged) ?? null} />
          </div>,
          document.body,
        )}
    </div>
  );
}
