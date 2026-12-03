import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  CheckSquare,
  CircleDot,
  Ellipsis,
  EyeOff,
  FileText,
  Hash,
  Link,
  ListFilter,
  Plus,
  Quote,
  Search,
  Sigma,
  Table,
  Tag,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { formatNumber, t, tn } from "@scholarkit/i18n";
import { cn } from "../lib/cn";
import {
  FIELD_KINDS,
  OPTION_COLORS,
  TITLE,
  applyView,
  cellOf,
  cellText,
  fieldName,
  freeKey,
  isAutomatic,
  readValues,
  toCsv,
  viewFields,
  type CellValue,
  type DatabaseSettings,
  type Entry,
  type Field,
  type FieldKind,
  type FieldOption,
  type Filter,
  type FilterOp,
  type OptionColor,
  type Sort,
  type View,
} from "../lib/database";
import { ContextMenu, type MenuAt } from "./ContextMenu";
import { Select, type SelectOption } from "./Select";

export interface DatabaseViewProps {
  settings: DatabaseSettings;
  entries: Entry[];
  onSettings: (next: DatabaseSettings) => void;
  onSetValue: (entry: string, field: Field, value: CellValue) => void;
  /** Gives an entry a title, and its file the name that goes with it. */
  onRename: (entry: string, title: string) => void;
  /** Adds an entry with these values. Gives its path. */
  onCreate: (values: Record<string, CellValue>) => string | null;
  onOpen: (entry: string) => void;
  onDelete: (entry: string) => void;
  /** Adds the entries of a CSV file, with fields for columns the database doesn't have. */
  onImport?: (csv: string) => void;
  /** Saves a view's entries as a CSV file. */
  onExport?: (csv: string, name: string) => void;
}

const ICONS: Record<FieldKind, LucideIcon> = {
  text: Type,
  number: Hash,
  select: Tag,
  status: CircleDot,
  tags: Tag,
  date: Calendar,
  checkbox: CheckSquare,
  link: Link,
  citation: Quote,
  page: FileText,
  words: Sigma,
};

function kindLabel(kind: FieldKind): string {
  switch (kind) {
    case "text":
      return t("Text");
    case "number":
      return t("Number");
    case "select":
      return t("Select");
    case "status":
      return t("Status");
    case "tags":
      return t("Tags");
    case "date":
      return t("Date");
    case "checkbox":
      return t("Checkbox");
    case "link":
      return t("Link");
    case "citation":
      return t("Citation");
    case "page":
      return t("Page");
    case "words":
      return t("Word count");
  }
}

function opLabel(op: FilterOp): string {
  switch (op) {
    case "is":
      return t("is");
    case "is-not":
      return t("is not");
    case "contains":
      return t("contains");
    case "empty":
      return t("is empty");
    case "not-empty":
      return t("is not empty");
    case "at-least":
      return t("is at least");
    case "at-most":
      return t("is at most");
  }
}

/** The tests a filter on a field of this kind can make. */
function opsFor(kind: FieldKind | "title"): FilterOp[] {
  switch (kind) {
    case "number":
    case "words":
    case "date":
      return ["is", "at-least", "at-most", "empty", "not-empty"];
    case "select":
    case "status":
    case "tags":
      return ["is", "is-not", "empty", "not-empty"];
    case "checkbox":
      return ["is"];
    default:
      return ["contains", "is", "is-not", "empty", "not-empty"];
  }
}

const hasOptions = (kind: FieldKind) =>
  kind === "select" || kind === "status" || kind === "tags";

const COLOR_NEXT: Record<OptionColor, OptionColor> = Object.fromEntries(
  OPTION_COLORS.map((color, index) => [
    color,
    OPTION_COLORS[(index + 1) % OPTION_COLORS.length],
  ]),
) as Record<OptionColor, OptionColor>;

/** An option as a colored pill. */
function OptionPill({ option, name }: { option?: FieldOption; name: string }) {
  return <span className={cn("db-pill", `db-${option?.color ?? "gray"}`)}>{name}</span>;
}

/** A box next to a button, closed by a click elsewhere or Escape. */
function Popover({
  anchor,
  onClose,
  children,
  className,
}: {
  anchor: HTMLElement;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const box = anchor.getBoundingClientRect();
    const own = ref.current?.getBoundingClientRect();
    const width = own?.width ?? 280;
    const height = own?.height ?? 200;
    const below = box.bottom + 4 + height < window.innerHeight;
    setPlace({
      // Under the button, or ending where it ends when there is no room on the right.
      left: Math.max(
        8,
        box.left + width + 8 <= window.innerWidth
          ? box.left
          : Math.min(box.right - width, window.innerWidth - width - 8),
      ),
      top: below ? box.bottom + 4 : Math.max(8, box.top - height - 4),
    });
  }, [anchor]);
  useEffect(() => {
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (ref.current?.contains(target) || anchor.contains(target)) return;
      // A list a Select opened from inside the box lives elsewhere in the page.
      if ((target as HTMLElement).closest?.("[role=listbox]")) return;
      onClose();
    };
    const key = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", key);
    };
  }, [anchor, onClose]);
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      className={cn("popover fixed z-50 p-2 text-[13px]", className)}
      style={{ left: place?.left ?? -9999, top: place?.top ?? -9999 }}
    >
      {children}
    </div>,
    document.body,
  );
}

/** A text field that keeps its own draft and hands it on when you leave it or press Enter. */
function DraftInput({
  value,
  onCommit,
  className,
  autoFocus,
  ...rest
}: {
  value: string;
  onCommit: (value: string) => void;
  className?: string;
  autoFocus?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const shown = editing ? draft : value;
  return (
    <input
      {...rest}
      autoFocus={autoFocus}
      value={shown}
      onFocus={() => {
        setDraft(value);
        setEditing(true);
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setEditing(false);
        if (draft !== value) onCommit(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setDraft(value);
          setEditing(false);
          requestAnimationFrame(() => event.currentTarget?.blur());
        }
      }}
      className={cn("db-input", className)}
    />
  );
}

/** One cell's value, edited in the field that fits its kind. */
function Cell({
  field,
  value,
  label,
  onChange,
}: {
  field: Field;
  value: CellValue;
  label: string;
  onChange: (value: CellValue) => void;
}) {
  switch (field.kind) {
    case "words":
      return (
        <span className="db-static tabular-nums">
          {typeof value === "number" ? formatNumber(value) : ""}
        </span>
      );
    case "checkbox":
      return (
        <input
          type="checkbox"
          checked={value === true}
          aria-label={label}
          onChange={(event) => onChange(event.target.checked)}
          className="prop-check ml-2.5"
        />
      );
    case "date":
      return (
        <input
          type="date"
          value={typeof value === "string" ? value : ""}
          aria-label={label}
          onChange={(event) => onChange(event.target.value || null)}
          className="db-input"
        />
      );
    case "select":
    case "status": {
      const current = typeof value === "string" ? value : "";
      const options: Array<SelectOption> = [
        { value: "", label: t("Empty") },
        ...(field.options ?? []).map((option) => ({
          value: option.name,
          label: option.name,
          icon: <span className={cn("db-dot", `db-${option.color}`)} />,
        })),
      ];
      if (current && !field.options?.some((option) => option.name === current))
        options.push({ value: current, label: current });
      return (
        <div className="db-select">
          <Select
            value={current}
            options={options}
            onChange={(next) => onChange(next || null)}
            aria-label={label}
            className="db-select-button"
          />
          {current && (
            <span className="db-select-pill" aria-hidden>
              <OptionPill
                option={field.options?.find((option) => option.name === current)}
                name={current}
              />
            </span>
          )}
        </div>
      );
    }
    case "tags":
      return <TagsCell field={field} value={value} label={label} onChange={onChange} />;
    case "number":
      return (
        <DraftInput
          value={cellText(value)}
          inputMode="decimal"
          aria-label={label}
          className="text-right tabular-nums"
          onCommit={(text) => onChange(text.trim() === "" ? null : text.trim())}
        />
      );
    default: {
      const Icon =
        field.kind === "citation" ? Quote : field.kind === "page" ? FileText : null;
      return (
        <span className={cn("flex min-w-0 items-center", Icon && "db-cite")}>
          {Icon && cellText(value) && (
            <Icon className="ml-2 size-3 flex-none" aria-hidden />
          )}
          <DraftInput
            value={cellText(value)}
            aria-label={label}
            type={field.kind === "link" ? "url" : "text"}
            onCommit={(text) => onChange(text.trim() === "" ? null : text)}
          />
        </span>
      );
    }
  }
}

function TagsCell({
  field,
  value,
  label,
  onChange,
}: {
  field: Field;
  value: CellValue;
  label: string;
  onChange: (value: CellValue) => void;
}) {
  const items = Array.isArray(value) ? value : value ? [cellText(value)] : [];
  const [draft, setDraft] = useState("");
  const add = () => {
    const item = draft.trim();
    setDraft("");
    if (item && !items.includes(item)) onChange([...items, item]);
  };
  return (
    <span className="db-tags">
      {items.map((item) => (
        <OptionPill
          key={item}
          name={item}
          option={field.options?.find((option) => option.name === item)}
        />
      ))}
      <input
        value={draft}
        aria-label={t("Add to {label}", { label })}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add();
          } else if (event.key === "Backspace" && !draft && items.length) {
            onChange(items.length > 1 ? items.slice(0, -1) : null);
          }
        }}
        className="db-input min-w-10 flex-1"
      />
    </span>
  );
}

/** A property's name, kind and options, and what a view does with it. */
function FieldMenu({
  field,
  view,
  onChange,
  onView,
  onHide,
  onDelete,
}: {
  field: Field;
  view: View;
  onChange: (next: Field) => void;
  onView: (next: View) => void;
  onHide: () => void;
  onDelete: () => void;
}) {
  const [option, setOption] = useState("");
  const sorted = view.sort?.find((sort) => sort.key === field.key);
  const sortBy = (descending: boolean) =>
    onView({
      ...view,
      sort: [{ key: field.key, ...(descending ? { descending } : {}) }],
    });
  const addOption = () => {
    const name = option.trim();
    setOption("");
    if (!name || field.options?.some((other) => other.name === name)) return;
    const used = new Set(field.options?.map((other) => other.color));
    const color = OPTION_COLORS.find((c) => !used.has(c)) ?? "gray";
    onChange({ ...field, options: [...(field.options ?? []), { name, color }] });
  };
  return (
    <div className="flex w-64 flex-col gap-1.5">
      <DraftInput
        value={fieldName(field)}
        aria-label={t("Property name")}
        autoFocus
        className="db-field"
        onCommit={(name) =>
          onChange({
            ...field,
            name: name.trim() && name.trim() !== field.key ? name.trim() : undefined,
          })
        }
      />
      <Select
        value={field.kind}
        aria-label={t("Kind")}
        options={FIELD_KINDS.map((kind) => {
          const Icon = ICONS[kind];
          return {
            value: kind,
            label: kindLabel(kind),
            icon: <Icon className="size-3.5" aria-hidden />,
          };
        })}
        onChange={(kind) =>
          onChange({
            ...field,
            kind,
            ...(hasOptions(kind)
              ? { options: field.options ?? [] }
              : { options: undefined }),
          })
        }
      />
      {hasOptions(field.kind) && (
        <div className="flex flex-col gap-0.5 border-t pt-1.5">
          <span className="px-1 text-2xs text-muted-foreground">{t("Options")}</span>
          {(field.options ?? []).map((item, index) => (
            <div key={item.name} className="flex h-7 items-center gap-1.5 px-1">
              <button
                type="button"
                title={t("Change color")}
                aria-label={t("Change the color of {name}", { name: item.name })}
                onClick={() =>
                  onChange({
                    ...field,
                    options: field.options?.map((other, at) =>
                      at === index
                        ? { ...other, color: COLOR_NEXT[other.color] }
                        : other,
                    ),
                  })
                }
                className={cn("db-dot size-3 cursor-pointer", `db-${item.color}`)}
              />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <button
                type="button"
                aria-label={t("Remove {item}", { item: item.name })}
                onClick={() =>
                  onChange({
                    ...field,
                    options: field.options?.filter((_, at) => at !== index),
                  })
                }
                className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" aria-hidden />
              </button>
            </div>
          ))}
          <input
            value={option}
            placeholder={t("Add an option")}
            aria-label={t("Add an option")}
            onChange={(event) => setOption(event.target.value)}
            onBlur={addOption}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addOption();
              }
            }}
            className="db-field"
          />
        </div>
      )}
      <div className="flex flex-col border-t pt-1.5">
        <button type="button" className="db-menu-item" onClick={() => sortBy(false)}>
          <ArrowUp className="size-3.5" aria-hidden />
          {t("Sort ascending")}
          {sorted && !sorted.descending && <span className="ml-auto text-tint">•</span>}
        </button>
        <button type="button" className="db-menu-item" onClick={() => sortBy(true)}>
          <ArrowDown className="size-3.5" aria-hidden />
          {t("Sort descending")}
          {sorted?.descending && <span className="ml-auto text-tint">•</span>}
        </button>
        <button type="button" className="db-menu-item" onClick={onHide}>
          <EyeOff className="size-3.5" aria-hidden />
          {t("Hide in this view")}
        </button>
        <button
          type="button"
          className="db-menu-item text-destructive"
          onClick={onDelete}
        >
          <Trash2 className="size-3.5" aria-hidden />
          {t("Delete property")}
        </button>
      </div>
    </div>
  );
}

/** The filters of a view, each a field, a test and a value. */
function FilterMenu({
  view,
  fields,
  onView,
}: {
  view: View;
  fields: Field[];
  onView: (next: View) => void;
}) {
  const filters = view.filter ?? [];
  const keys: Array<SelectOption> = [
    { value: TITLE, label: t("Title") },
    ...fields.map((field) => ({ value: field.key, label: fieldName(field) })),
  ];
  const kindOf = (key: string) =>
    key === TITLE
      ? "title"
      : (fields.find((field) => field.key === key)?.kind ?? "text");
  const set = (index: number, next: Filter | null) =>
    onView({
      ...view,
      filter: filters.flatMap((filter, at) =>
        at === index ? (next ? [next] : []) : [filter],
      ),
    });
  return (
    <div className="flex w-[440px] flex-col gap-1.5">
      {filters.length === 0 && (
        <p className="px-1 py-1 text-muted-foreground">
          {t("No filters. Every entry shows.")}
        </p>
      )}
      {filters.map((filter, index) => {
        const kind = kindOf(filter.key);
        const field = fields.find((other) => other.key === filter.key);
        const noValue = filter.op === "empty" || filter.op === "not-empty";
        return (
          <div key={index} className="flex items-center gap-1.5">
            <Select
              value={filter.key}
              options={keys}
              aria-label={t("Property")}
              className="w-32"
              onChange={(key) =>
                set(index, { key, op: opsFor(kindOf(key))[0], value: undefined })
              }
            />
            <Select
              value={filter.op}
              options={opsFor(kind).map((op) => ({ value: op, label: opLabel(op) }))}
              aria-label={t("Condition")}
              className="w-32"
              onChange={(op) => set(index, { ...filter, op })}
            />
            {noValue ? (
              <span className="flex-1" />
            ) : kind === "checkbox" ? (
              <Select
                value={filter.value === "true" ? "true" : "false"}
                options={[
                  { value: "true", label: t("Checked") },
                  { value: "false", label: t("Not checked") },
                ]}
                aria-label={t("Value")}
                className="flex-1"
                onChange={(value) => set(index, { ...filter, value })}
              />
            ) : field && hasOptions(field.kind) ? (
              <Select
                value={filter.value ?? ""}
                options={(field.options ?? []).map((option) => ({
                  value: option.name,
                  label: option.name,
                  icon: <span className={cn("db-dot", `db-${option.color}`)} />,
                }))}
                placeholder={t("Choose")}
                aria-label={t("Value")}
                className="flex-1"
                onChange={(value) => set(index, { ...filter, value })}
              />
            ) : (
              <DraftInput
                value={filter.value ?? ""}
                type={kind === "date" ? "date" : "text"}
                aria-label={t("Value")}
                className="db-field flex-1"
                onCommit={(value) => set(index, { ...filter, value })}
              />
            )}
            <button
              type="button"
              aria-label={t("Remove filter")}
              onClick={() => set(index, null)}
              className="grid size-6 flex-none place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        className="db-menu-item text-muted-foreground"
        onClick={() =>
          onView({
            ...view,
            filter: [...filters, { key: TITLE, op: "contains", value: "" }],
          })
        }
      >
        <Plus className="size-3.5" aria-hidden />
        {t("Add a filter")}
      </button>
    </div>
  );
}

/** The sorts of a view, the first one first. */
function SortMenu({
  view,
  fields,
  onView,
}: {
  view: View;
  fields: Field[];
  onView: (next: View) => void;
}) {
  const sorts = view.sort ?? [];
  const keys: Array<SelectOption> = [
    { value: TITLE, label: t("Title") },
    ...fields.map((field) => ({ value: field.key, label: fieldName(field) })),
  ];
  const set = (index: number, next: Sort | null) =>
    onView({
      ...view,
      sort: sorts.flatMap((sort, at) => (at === index ? (next ? [next] : []) : [sort])),
    });
  return (
    <div className="flex w-80 flex-col gap-1.5">
      {sorts.length === 0 && (
        <p className="px-1 py-1 text-muted-foreground">
          {t("No sorts. Entries show in the order you put them in.")}
        </p>
      )}
      {sorts.map((sort, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <Select
            value={sort.key}
            options={keys}
            aria-label={t("Property")}
            className="flex-1"
            onChange={(key) => set(index, { ...sort, key })}
          />
          <Select
            value={sort.descending ? "descending" : "ascending"}
            options={[
              { value: "ascending", label: t("Ascending") },
              { value: "descending", label: t("Descending") },
            ]}
            aria-label={t("Direction")}
            className="w-32"
            onChange={(direction) =>
              set(index, {
                key: sort.key,
                ...(direction === "descending" ? { descending: true } : {}),
              })
            }
          />
          <button
            type="button"
            aria-label={t("Remove sort")}
            onClick={() => set(index, null)}
            className="grid size-6 flex-none place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="db-menu-item text-muted-foreground"
        onClick={() => onView({ ...view, sort: [...sorts, { key: TITLE }] })}
      >
        <Plus className="size-3.5" aria-hidden />
        {t("Add a sort")}
      </button>
    </div>
  );
}

/** What a chip says about a filter: "Year is at least 2000". */
function filterText(filter: Filter, fields: Field[]): string {
  const field = fields.find((other) => other.key === filter.key);
  const name = field ? fieldName(field) : t("Title");
  const noValue = filter.op === "empty" || filter.op === "not-empty";
  if (field?.kind === "checkbox")
    return filter.value === "true"
      ? t("{name} is checked", { name })
      : t("{name} is not checked", { name });
  return noValue
    ? `${name} ${opLabel(filter.op)}`
    : `${name} ${opLabel(filter.op)} ${filter.value ?? ""}`.trim();
}

/** The values a new entry starts with, so it shows in a view filtered on them. */
function valuesFor(view: View, fields: Field[]): Record<string, CellValue> {
  const values: Record<string, CellValue> = {};
  for (const filter of view.filter ?? []) {
    const field = fields.find((other) => other.key === filter.key);
    if (!field || filter.op !== "is" || !filter.value) continue;
    values[field.key] =
      field.kind === "checkbox"
        ? filter.value === "true"
        : field.kind === "tags"
          ? [filter.value]
          : field.kind === "number"
            ? Number(filter.value)
            : filter.value;
  }
  return values;
}

type Open =
  | { kind: "field"; key: string; anchor: HTMLElement }
  | { kind: "filter" | "sort"; anchor: HTMLElement };

/**
 * A database's entries in a table, with the database's views as tabs
 * above it. Every cell writes its entry's front matter; the title
 * opens the entry's page.
 */
export function DatabaseView({
  settings,
  entries,
  onSettings,
  onSetValue,
  onRename,
  onCreate,
  onOpen,
  onDelete,
  onImport,
  onExport,
}: DatabaseViewProps) {
  const [viewIndex, setViewIndex] = useState(0);
  const [search, setSearch] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [renamingView, setRenamingView] = useState<number | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const index = Math.min(viewIndex, settings.views.length - 1);
  const view = settings.views[index];
  const fields = settings.properties;
  const columns = viewFields(view, fields);
  const shown = useMemo(
    () => applyView(entries, view, fields, search ?? ""),
    [entries, view, fields, search],
  );

  const setView = (next: View) =>
    onSettings({
      ...settings,
      views: settings.views.map((other, at) => (at === index ? next : other)),
    });
  const hide = (key: string) => {
    setOpen(null);
    setView({
      ...view,
      columns: (view.columns ?? fields.map((field) => field.key)).filter(
        (k) => k !== key,
      ),
    });
  };
  const setField = (key: string, next: Field) =>
    onSettings({
      ...settings,
      properties: fields.map((field) => (field.key === key ? next : field)),
    });
  const deleteField = (key: string) => {
    setOpen(null);
    onSettings({
      properties: fields.filter((field) => field.key !== key),
      views: settings.views.map((other) => ({
        ...other,
        ...(other.columns
          ? { columns: other.columns.filter((column) => column !== key) }
          : {}),
        ...(other.filter ? { filter: other.filter.filter((f) => f.key !== key) } : {}),
        ...(other.sort ? { sort: other.sort.filter((s) => s.key !== key) } : {}),
      })),
    });
  };
  const addField = (anchor: HTMLElement) => {
    const field: Field = { key: freeKey(t("Property"), fields), kind: "text" };
    if (fieldName(field) !== t("Property")) field.name = t("Property");
    onSettings({
      properties: [...fields, field],
      views: settings.views.map((other, at) =>
        at === index && other.columns
          ? { ...other, columns: [...other.columns, field.key] }
          : other,
      ),
    });
    setOpen({ kind: "field", key: field.key, anchor });
  };
  const addView = () => {
    const names = new Set(settings.views.map((other) => other.name));
    let name = t("Table");
    for (let n = 2; names.has(name); n++) name = `${t("Table")} ${n}`;
    onSettings({ ...settings, views: [...settings.views, { name, type: "table" }] });
    setViewIndex(settings.views.length);
  };
  const create = () => {
    const path = onCreate(valuesFor(view, fields));
    if (path) setFocus(path);
  };
  const hiddenCount = fields.length - columns.length;

  return (
    <section className="database" aria-label={t("Database")}>
      <div className="db-bar">
        <div
          role="tablist"
          aria-label={t("Views")}
          className="flex min-w-0 items-center gap-0.5"
        >
          {settings.views.map((other, at) =>
            renamingView === at ? (
              <DraftInput
                key={at}
                value={other.name}
                autoFocus
                aria-label={t("View name")}
                className="db-field w-32"
                onCommit={(name) => {
                  setRenamingView(null);
                  if (!name.trim()) return;
                  onSettings({
                    ...settings,
                    views: settings.views.map((v, i) =>
                      i === at ? { ...v, name: name.trim() } : v,
                    ),
                  });
                }}
                onBlur={() => setRenamingView(null)}
              />
            ) : (
              <button
                key={at}
                type="button"
                role="tab"
                aria-selected={at === index}
                className={cn("db-tab", at === index && "db-tab-on")}
                onClick={() => setViewIndex(at)}
                onDoubleClick={() => setRenamingView(at)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setMenu({
                    x: event.clientX,
                    y: event.clientY,
                    entries: [
                      { label: t("Rename…"), onSelect: () => setRenamingView(at) },
                      {
                        label: t("Duplicate"),
                        onSelect: () => {
                          onSettings({
                            ...settings,
                            views: [
                              ...settings.views.slice(0, at + 1),
                              {
                                ...other,
                                name: t("{name} copy", { name: other.name }),
                              },
                              ...settings.views.slice(at + 1),
                            ],
                          });
                          setViewIndex(at + 1);
                        },
                      },
                      ...(settings.views.length > 1
                        ? [
                            "separator" as const,
                            {
                              label: t("Delete"),
                              destructive: true,
                              onSelect: () => {
                                onSettings({
                                  ...settings,
                                  views: settings.views.filter((_, i) => i !== at),
                                });
                                setViewIndex(0);
                              },
                            },
                          ]
                        : []),
                    ],
                  });
                }}
              >
                <Table className="size-3.5" aria-hidden />
                {other.name}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label={t("Add view")}
            title={t("Add view")}
            className="db-icon-button"
            onClick={addView}
          >
            <Plus className="size-3.5" aria-hidden />
          </button>
        </div>
        <span className="flex-1" />
        {search === null ? (
          <button
            type="button"
            aria-label={t("Search entries")}
            title={t("Search entries")}
            className="db-icon-button"
            onClick={() => setSearch("")}
          >
            <Search className="size-3.5" aria-hidden />
          </button>
        ) : (
          <input
            autoFocus
            value={search}
            placeholder={t("Search entries")}
            aria-label={t("Search entries")}
            onChange={(event) => setSearch(event.target.value)}
            onBlur={() => !search && setSearch(null)}
            onKeyDown={(event) => event.key === "Escape" && setSearch(null)}
            className="db-field w-44"
          />
        )}
        <button
          type="button"
          className="db-tool"
          onClick={(event) => setOpen({ kind: "filter", anchor: event.currentTarget })}
        >
          <ListFilter className="size-3.5" aria-hidden />
          {t("Filter")}
        </button>
        <button
          type="button"
          className="db-tool"
          onClick={(event) => setOpen({ kind: "sort", anchor: event.currentTarget })}
        >
          <ArrowUpDown className="size-3.5" aria-hidden />
          {t("Sort")}
        </button>
        {(onImport || onExport) && (
          <button
            type="button"
            aria-label={t("More")}
            title={t("More")}
            className="db-icon-button"
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              setMenu({
                x: box.left,
                y: box.bottom + 4,
                entries: [
                  ...(onImport
                    ? [
                        {
                          label: t("Import CSV…"),
                          onSelect: () => importInput.current?.click(),
                        },
                      ]
                    : []),
                  ...(onExport
                    ? [
                        {
                          label: t("Export this view as CSV"),
                          onSelect: () =>
                            onExport(toCsv(shown, columns, t("Title")), view.name),
                        },
                      ]
                    : []),
                ],
              });
            }}
          >
            <Ellipsis className="size-3.5" aria-hidden />
          </button>
        )}
        <button type="button" className="db-new" onClick={create}>
          <Plus className="size-3.5" aria-hidden />
          {t("New")}
        </button>
        {onImport && (
          <input
            ref={importInput}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void file.text().then(onImport);
            }}
          />
        )}
      </div>

      {((view.filter?.length ?? 0) > 0 || (view.sort?.length ?? 0) > 0) && (
        <div className="db-chips">
          {(view.filter ?? []).map((filter, at) => (
            <button
              key={`f${at}`}
              type="button"
              className="db-chip"
              onClick={(event) =>
                setOpen({ kind: "filter", anchor: event.currentTarget })
              }
            >
              <ListFilter className="size-3" aria-hidden />
              {filterText(filter, fields)}
            </button>
          ))}
          {(view.sort ?? []).map((sort, at) => {
            const field = fields.find((other) => other.key === sort.key);
            const name = field ? fieldName(field) : t("Title");
            return (
              <button
                key={`s${at}`}
                type="button"
                className="db-chip"
                onClick={(event) =>
                  setOpen({ kind: "sort", anchor: event.currentTarget })
                }
              >
                <ArrowUpDown className="size-3" aria-hidden />
                {sort.descending
                  ? t("{name}, descending", { name })
                  : t("{name}, ascending", { name })}
              </button>
            );
          })}
        </div>
      )}

      <div className="db-scroll">
        <table className="db-table">
          <colgroup>
            <col style={{ width: 300 }} />
            {columns.map((field) => (
              <col
                key={field.key}
                style={{
                  width:
                    field.kind === "checkbox"
                      ? 96
                      : field.kind === "number" || field.kind === "words"
                        ? 110
                        : field.kind === "tags"
                          ? 220
                          : 170,
                }}
              />
            ))}
            <col style={{ width: 44 }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">
                <span className="db-th">
                  <Type className="size-3.5" aria-hidden />
                  {t("Title")}
                </span>
              </th>
              {columns.map((field) => {
                const Icon = ICONS[field.kind];
                return (
                  <th key={field.key} scope="col">
                    <button
                      type="button"
                      className="db-th"
                      onClick={(event) =>
                        setOpen({
                          kind: "field",
                          key: field.key,
                          anchor: event.currentTarget,
                        })
                      }
                    >
                      <Icon className="size-3.5 flex-none" aria-hidden />
                      <span className="truncate">{fieldName(field)}</span>
                    </button>
                  </th>
                );
              })}
              <th>
                <button
                  type="button"
                  aria-label={t("Add a property")}
                  title={t("Add a property")}
                  className="db-icon-button"
                  onClick={(event) => addField(event.currentTarget)}
                >
                  <Plus className="size-3.5" aria-hidden />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => (
              <tr
                key={entry.path}
                onContextMenu={(event) => {
                  if ((event.target as HTMLElement).closest("input")) return;
                  event.preventDefault();
                  setMenu({
                    x: event.clientX,
                    y: event.clientY,
                    entries: [
                      { label: t("Open"), onSelect: () => onOpen(entry.path) },
                      "separator",
                      {
                        label: t("Delete"),
                        destructive: true,
                        onSelect: () => onDelete(entry.path),
                      },
                    ],
                  });
                }}
              >
                <td className="db-title">
                  <span className="flex items-center">
                    <DraftInput
                      value={entry.title}
                      autoFocus={focus === entry.path}
                      placeholder={t("Untitled")}
                      aria-label={t("Title")}
                      className="font-medium"
                      onCommit={(title) => onRename(entry.path, title.trim())}
                    />
                    <button
                      type="button"
                      className="db-open"
                      aria-label={t("Open {title}", {
                        title: entry.title || t("Untitled"),
                      })}
                      title={t("Open")}
                      onClick={() => onOpen(entry.path)}
                    >
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </button>
                  </span>
                </td>
                {columns.map((field) => (
                  <td
                    key={field.key}
                    className={cn(isAutomatic(field.kind) && "db-auto")}
                  >
                    <Cell
                      field={field}
                      value={cellOf(entry, field.key, field.kind)}
                      label={`${fieldName(field)}, ${entry.title || t("Untitled")}`}
                      onChange={(value) => onSetValue(entry.path, field, value)}
                    />
                  </td>
                ))}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="db-foot">
        <button type="button" className="db-menu-item w-auto" onClick={create}>
          <Plus className="size-3.5" aria-hidden />
          {t("New entry")}
        </button>
        <span className="flex-1" />
        {hiddenCount > 0 && (
          <button
            type="button"
            className="db-menu-item w-auto"
            onClick={() => setView({ ...view, columns: undefined })}
          >
            {tn(
              hiddenCount,
              "Show {count} hidden property",
              "Show {count} hidden properties",
              {
                count: hiddenCount,
              },
            )}
          </button>
        )}
        <span className="tabular-nums">
          {shown.length === entries.length
            ? tn(entries.length, "{count} entry", "{count} entries", {
                count: formatNumber(entries.length),
              })
            : t("{shown} of {total} entries", {
                shown: formatNumber(shown.length),
                total: formatNumber(entries.length),
              })}
        </span>
      </div>

      {open?.kind === "field" &&
        (() => {
          const field = fields.find((other) => other.key === open.key);
          if (!field) return null;
          return (
            <Popover anchor={open.anchor} onClose={() => setOpen(null)}>
              <FieldMenu
                field={field}
                view={view}
                onChange={(next) => setField(field.key, next)}
                onView={setView}
                onHide={() => hide(field.key)}
                onDelete={() => deleteField(field.key)}
              />
            </Popover>
          );
        })()}
      {open?.kind === "filter" && (
        <Popover anchor={open.anchor} onClose={() => setOpen(null)}>
          <FilterMenu view={view} fields={fields} onView={setView} />
        </Popover>
      )}
      {open?.kind === "sort" && (
        <Popover anchor={open.anchor} onClose={() => setOpen(null)}>
          <SortMenu view={view} fields={fields} onView={setView} />
        </Popover>
      )}
      {menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}
    </section>
  );
}

/** An entry's values at the top of its page, each edited as in its database's table. */
export function EntryProperties({
  fields,
  properties,
  words,
  onSetValue,
}: {
  fields: Field[];
  /** The entry's front matter lines of these fields. */
  properties: string;
  words: number;
  onSetValue: (field: Field, value: CellValue) => void;
}) {
  const values = readValues(properties);
  if (fields.length === 0) return null;
  return (
    <div className="props db-entry-props">
      <dl>
        {fields.map((field) => {
          const Icon = ICONS[field.kind];
          const label = fieldName(field);
          return (
            <div key={field.key} className="prop-row">
              <dt>
                <Icon className="size-3.5 flex-none" aria-hidden />
                <span className="truncate">{label}</span>
              </dt>
              <dd>
                <Cell
                  field={field}
                  value={field.kind === "words" ? words : (values[field.key] ?? null)}
                  label={label}
                  onChange={(value) => onSetValue(field, value)}
                />
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
