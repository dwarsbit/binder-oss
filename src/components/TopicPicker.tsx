import { Check, Layers, MapPin, Plus, Search, User, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@scholarkit/editor/lib/cn";
import { topicName } from "@/lib/topics";
import { msg, t } from "@scholarkit/i18n";

/** What a picker puts something on: topics, or the people or places it names. */
export type PickKind = "topic" | "person" | "place";

const ICONS = { topic: Layers, person: User, place: MapPin };

/** The words of each kind of picker and chip. */
const WORDS = {
  topic: {
    box: msg("Topics"),
    find: msg("Find or add a topic"),
    inBinder: msg("Topics in this binder"),
    add: msg("Add the topic “{name}”"),
    typeNew: msg("Type a new name to add a topic"),
    typeFirst: msg("Type a name to add your first topic"),
    open: msg("Open the topic"),
    remove: msg("Take off the topic {name}"),
    removeShort: msg("Take off topic"),
    button: msg("Topic"),
    buttonLong: msg("Add a topic"),
  },
  person: {
    box: msg("People"),
    find: msg("Find or add a person"),
    inBinder: msg("People in this binder"),
    add: msg("Add the person “{name}”"),
    typeNew: msg("Type a new name to add a person"),
    typeFirst: msg("Type a name to add the first person"),
    open: msg("Open the person's page"),
    remove: msg("Take off {name}"),
    removeShort: msg("Take off"),
    button: msg("Person"),
    buttonLong: msg("Add a person"),
  },
  place: {
    box: msg("Places"),
    find: msg("Find or add a place"),
    inBinder: msg("Places in this binder"),
    add: msg("Add the place “{name}”"),
    typeNew: msg("Type a new name to add a place"),
    typeFirst: msg("Type a name to add the first place"),
    open: msg("Open the place's page"),
    remove: msg("Take off {name}"),
    removeShort: msg("Take off"),
    button: msg("Place"),
    buttonLong: msg("Add a place"),
  },
};

/** Keeps the row the arrow keys moved to in sight. */
const scrollIntoView = (row: HTMLElement | null) =>
  row?.scrollIntoView?.({ block: "nearest" });

/**
 * The box that puts something on topics: find a topic and tick it, or
 * type a new name. Typing highlights the first match; the arrow keys move
 * through the matches and "Add …", and Enter takes the highlighted row.
 * It opens under the button that opened it, over whatever scrolls, and
 * closes on Escape and on a click elsewhere.
 */
export function TopicPicker({
  anchor,
  topics,
  chosen,
  onChange,
  onClose,
  kind = "topic",
}: {
  kind?: PickKind;
  /** The button that opened it. */
  anchor: HTMLElement;
  /** Every topic in the binder, in its order. */
  topics: string[];
  /** The topics the thing is on now. */
  chosen: string[];
  onChange: (topics: string[]) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [find, setFind] = useState("");
  // Typing highlights the best row (the topic of that name, else the first match), so Enter
  // takes a match rather than adding a new name. With nothing typed, no row is highlighted
  // until an arrow key is pressed.
  const [active, setActive] = useState<number | "best" | null>(null);
  const type = (text: string) => {
    setFind(text);
    setActive(text.trim() ? "best" : null);
  };
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  // The box is hidden until it is placed, and a hidden field can't take the focus.
  const placed = place !== null;
  useEffect(() => {
    if (placed) input.current?.focus();
  }, [placed]);

  useLayoutEffect(() => {
    const at = () => {
      const rect = anchor.getBoundingClientRect();
      const width = 256;
      const height = box.current?.offsetHeight ?? 240;
      const below = rect.bottom + 4;
      setPlace({
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
        top: below + height > window.innerHeight - 8 ? rect.top - height - 4 : below,
      });
    };
    at();
    window.addEventListener("resize", at);
    window.addEventListener("scroll", at, true);
    return () => {
      window.removeEventListener("resize", at);
      window.removeEventListener("scroll", at, true);
    };
  }, [anchor]);

  useEffect(() => {
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !anchor.contains(target)) onClose();
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [anchor, onClose]);

  const Icon = ICONS[kind];
  const wanted = topicName(find);
  const lower = find.trim().toLocaleLowerCase();
  const shown = topics.filter((topic) => topic.toLocaleLowerCase().includes(lower));
  const exact = topics.find(
    (topic) => topic.toLocaleLowerCase() === wanted.toLocaleLowerCase(),
  );
  const toggle = (topic: string) =>
    onChange(
      chosen.includes(topic)
        ? chosen.filter((name) => name !== topic)
        : [...chosen, topic],
    );
  const add = () => {
    if (exact) {
      if (!chosen.includes(exact)) onChange([...chosen, exact]);
    } else if (wanted) onChange([...chosen, wanted]);
    type("");
  };
  // The rows the arrow keys move through: the matches, then "Add …" when the name is new.
  const adds = Boolean(wanted && !exact);
  const rows = shown.length + (adds ? 1 : 0);
  const highlighted =
    active === null || rows === 0
      ? -1
      : active === "best"
        ? Math.max(exact ? shown.indexOf(exact) : 0, 0)
        : Math.min(active, rows - 1);
  const take = (row: number) => {
    if (row < shown.length) {
      const topic = shown[row]!;
      if (!chosen.includes(topic)) onChange([...chosen, topic]);
      type("");
    } else add();
  };

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={t(WORDS[kind].box)}
      className="popover fixed z-50 w-64 p-1 text-[13px] font-normal"
      style={place ?? { visibility: "hidden" }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <label className="mb-1 flex h-7 items-center gap-1.5 rounded-md border border-ring px-2">
        <Search className="size-3.5 flex-none text-muted-foreground" aria-hidden />
        <input
          ref={input}
          autoFocus
          value={find}
          aria-label={t(WORDS[kind].find)}
          placeholder={t(WORDS[kind].find)}
          maxLength={80}
          onChange={(event) => type(event.target.value)}
          aria-activedescendant={
            highlighted >= 0 ? `${listId}-${highlighted}` : undefined
          }
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              if (rows === 0) return;
              event.preventDefault();
              setActive(
                event.key === "ArrowDown"
                  ? (highlighted + 1) % rows
                  : (Math.max(highlighted, 0) - 1 + rows) % rows,
              );
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (highlighted >= 0) take(highlighted);
              else if (find.trim()) add();
              else onClose();
            }
          }}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
        />
      </label>
      {shown.length > 0 && (
        <div className="px-2 pt-1 pb-0.5 text-2xs text-muted-foreground">
          {t(WORDS[kind].inBinder)}
        </div>
      )}
      <div className="max-h-56 overflow-y-auto">
        {shown.map((topic, row) => {
          const on = chosen.includes(topic);
          return (
            <button
              key={topic}
              id={`${listId}-${row}`}
              ref={row === highlighted ? scrollIntoView : undefined}
              type="button"
              role="menuitemcheckbox"
              aria-checked={on}
              onClick={() => toggle(topic)}
              className={cn(
                "flex h-7 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-accent",
                row === highlighted && "bg-accent",
              )}
            >
              <span className="grid size-3.5 flex-none place-items-center">
                {on && <Check className="size-3.5 text-tint-foreground" aria-hidden />}
              </span>
              <Icon className="size-3.5 flex-none text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{topic}</span>
            </button>
          );
        })}
      </div>
      {adds ? (
        <button
          id={`${listId}-${shown.length}`}
          ref={highlighted === shown.length ? scrollIntoView : undefined}
          type="button"
          onClick={add}
          className={cn(
            "mt-1 flex h-7 w-full items-center gap-2 rounded-md border-t px-2 text-left hover:bg-accent",
            highlighted === shown.length && "bg-accent",
          )}
        >
          <Plus className="size-3.5 flex-none text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 truncate">
            {t(WORDS[kind].add, { name: wanted })}
          </span>
        </button>
      ) : (
        !find && (
          <div className="mt-1 border-t px-2 pt-1.5 pb-1 text-2xs text-muted-foreground">
            {topics.length ? t(WORDS[kind].typeNew) : t(WORDS[kind].typeFirst)}
          </div>
        )
      )}
    </div>,
    document.body,
  );
}

/** A topic as a chip, in the tint; with a cross where it can be taken off. */
export function TopicChip({
  name,
  small = false,
  onOpen,
  onRemove,
  kind = "topic",
}: {
  name: string;
  kind?: PickKind;
  small?: boolean;
  /** Opens the topic's page. */
  onOpen?: () => void;
  onRemove?: () => void;
}) {
  const Icon = ICONS[kind];
  return (
    <span
      className={cn(
        "topic-chip",
        kind !== "topic" && "name-chip",
        small && "topic-chip-small",
        onRemove && "pr-0.5",
      )}
    >
      <button
        type="button"
        className="inline-flex min-w-0 items-center gap-1"
        title={onOpen ? t(WORDS[kind].open) : undefined}
        disabled={!onOpen}
        onClick={onOpen}
      >
        <Icon className={small ? "size-2.5" : "size-3"} aria-hidden />
        <span className="truncate">{name}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label={t(WORDS[kind].remove, { name })}
          title={t(WORDS[kind].removeShort)}
          onClick={onRemove}
          className="grid size-4 place-items-center rounded-full hover:bg-tint/15"
        >
          <X className={small ? "size-2.5" : "size-3"} aria-hidden />
        </button>
      )}
    </span>
  );
}

/** Topic chips with a "+ Topic" button that opens the picker. */
export function TopicField({
  chosen,
  topics,
  small = false,
  onChange,
  onOpen,
  className,
  kind = "topic",
}: {
  kind?: PickKind;
  chosen: string[];
  topics: string[];
  small?: boolean;
  /** Absent where nothing can change: the chips alone. */
  onChange?: (topics: string[]) => void;
  onOpen?: (topic: string) => void;
  className?: string;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (!onChange && chosen.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {chosen.map((name) => (
        <TopicChip
          key={name}
          kind={kind}
          name={name}
          small={small}
          onOpen={onOpen ? () => onOpen(name) : undefined}
          onRemove={
            onChange ? () => onChange(chosen.filter((n) => n !== name)) : undefined
          }
        />
      ))}
      {onChange && (
        <button
          type="button"
          aria-expanded={anchor !== null}
          onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
          className={cn(
            "topic-add",
            small && "topic-chip-small",
            anchor && "bg-muted text-foreground",
          )}
        >
          <Plus className={small ? "size-2.5" : "size-3"} aria-hidden />
          {chosen.length || small ? t(WORDS[kind].button) : t(WORDS[kind].buttonLong)}
        </button>
      )}
      {anchor && onChange && (
        <TopicPicker
          kind={kind}
          anchor={anchor}
          topics={topics}
          chosen={chosen}
          onChange={onChange}
          onClose={() => setAnchor(null)}
        />
      )}
    </div>
  );
}
