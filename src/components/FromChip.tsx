import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FolderClosed,
  Library,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@scholarkit/editor/lib/cn";
import { activeSources } from "@scholarkit/editor/references/sources";
import {
  librariesOf,
  listZoteroCollections,
  type ZoteroLibrary,
} from "@scholarkit/editor/references/zotero";
import { formatNumber, t } from "@scholarkit/i18n";
import { samePlace, togglePlace, type From } from "@/lib/from";
import { fromLabel } from "@/lib/outside";
import type { Outside } from "@/lib/use-outside";
import { shelves, type Shelf } from "@/lib/zotero-shelves";
import { Option, Popover } from "./FilterBar";

type ZoteroPlace = Extract<From, { kind: "zotero" }>;

const isGroup = (library: string) => library.startsWith("groups/");

/** Your own Zotero library has another ID in the Zotero app than at zotero.org. */
const isSame = (a: From, b: From) =>
  samePlace(a, b) ||
  (a.kind === "zotero" &&
    b.kind === "zotero" &&
    !isGroup(a.library) &&
    !isGroup(b.library) &&
    a.collection === b.collection);

const libraryName = (library: ZoteroLibrary) => library.group || t("My library");

/** Your own library once, also when both the Zotero app and zotero.org are on. */
function onceEach(libraries: ZoteroLibrary[]): ZoteroLibrary[] {
  const seen = new Set<string>();
  return libraries.filter((library) => {
    const key = library.group ? library.id : "own";
    return !seen.has(key) && seen.add(key);
  });
}

function Place({
  icon,
  name,
  count,
  depth = 0,
  on,
  onToggle,
}: {
  icon: React.ReactNode;
  name: string;
  count: number | null;
  /** How deep a collection sits in its library. */
  depth?: number;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <Option on={on} onClick={onToggle}>
      <span
        className="flex-none text-muted-foreground"
        style={depth ? { marginLeft: depth * 14 } : undefined}
        aria-hidden
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {count !== null && (
        <span className="text-2xs text-muted-foreground tabular-nums">
          {formatNumber(count)}
        </span>
      )}
    </Option>
  );
}

const Heading = ({ children }: { children: React.ReactNode }) => (
  <p className="px-2 pt-2 pb-1 text-2xs text-muted-foreground">{children}</p>
);

/** The collections of a library, once asked for. */
function Collections({
  library,
  row,
}: {
  library: ZoteroLibrary;
  row: (place: ZoteroPlace, depth: number) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Shelf[] | "failed" | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    listZoteroCollections(library).then(
      (collections) => live && setFound(shelves(collections)),
      () => live && setFound("failed"),
    );
    return () => {
      live = false;
    };
  }, [open, library]);
  return (
    <>
      <button
        type="button"
        className="filter-option text-muted-foreground"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="size-3.5 flex-none" />
        <ChevronRight
          className={cn("size-3.5 flex-none", open && "rotate-90")}
          aria-hidden
        />
        {t("Choose collections…")}
      </button>
      {open &&
        (Array.isArray(found) && found.length ? (
          found.map((shelf) =>
            row(
              {
                kind: "zotero",
                library: library.id,
                collection: shelf.key,
                name: shelf.name,
              },
              shelf.depth + 1,
            ),
          )
        ) : (
          <p className="py-1.5 pr-2 pl-12 text-xs text-muted-foreground" role="status">
            {found === null
              ? t("Finding your collections…")
              : found === "failed"
                ? t("Zotero can't be reached. Check that it is open, then try again.")
                : t("This library has no collections.")}
          </p>
        ))}
    </>
  );
}

/** Where a saved list looks: this binder, your other binders and Zotero. The first chip of its bar. */
export function FromChip({
  from,
  here,
  outside,
  open,
  onOpen,
  onChange,
}: {
  from: From[] | undefined;
  /** How many items this binder has. */
  here: number;
  outside: Outside;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (from: From[] | undefined) => void;
}) {
  const [libraries, setLibraries] = useState<ZoteroLibrary[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    activeSources().then(
      (sources) => live && setLibraries(onceEach(sources.flatMap(librariesOf))),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [open]);

  const places = from ?? [{ kind: "here" as const }];
  const chosen = (place: From) => places.find((other) => isSame(other, place));
  const toggle = (place: From) => onChange(togglePlace(from, chosen(place) ?? place));
  const binders = outside.binders ?? [];
  const zoteroRow = (place: ZoteroPlace, depth = 0) => (
    <Place
      key={`${place.library}/${place.collection ?? ""}`}
      icon={
        place.collection ? (
          <FolderClosed className="size-3.5" />
        ) : (
          <Library className="size-3.5" />
        )
      }
      name={place.name || "Zotero"}
      count={outside.countOf(chosen(place) ?? place)}
      depth={depth}
      on={Boolean(chosen(place))}
      onToggle={() => toggle(place)}
    />
  );
  const wholes = (libraries ?? []).map((library): ZoteroPlace => ({
    kind: "zotero",
    library: library.id,
    collection: null,
    name: libraryName(library),
  }));
  // What the list has that isn't among the choices: a binder that is gone, a chosen collection,
  // a library this device doesn't have. It stays on show, to take it out.
  const gone = places.filter(
    (place) =>
      place.kind === "binder" &&
      outside.binders !== null &&
      !binders.some((binder) => binder.id === place.id),
  );
  const otherZotero = places.filter(
    (place): place is ZoteroPlace =>
      place.kind === "zotero" && !wholes.some((whole) => isSame(whole, place)),
  );

  return (
    <span className="relative">
      <button
        type="button"
        aria-expanded={open}
        className={cn(
          "inline-flex h-6 max-w-72 items-center gap-1 rounded-md border bg-background pr-1 pl-2 text-xs",
          open && "border-ring",
        )}
        onClick={() => onOpen(!open)}
      >
        <span className="flex-none text-muted-foreground">{t("From")}</span>
        <span className="truncate font-medium">{fromLabel(from, outside.nameOf)}</span>
        <ChevronDown className="size-3 flex-none text-muted-foreground" aria-hidden />
      </button>
      {open && (
        <Popover onClose={() => onOpen(false)} className="w-72">
          <div className="max-h-96 overflow-y-auto">
            <Place
              icon={<BookOpen className="size-3.5" />}
              name={t("This binder")}
              count={here}
              on={Boolean(chosen({ kind: "here" }))}
              onToggle={() => toggle({ kind: "here" })}
            />
            {(binders.length > 0 || gone.length > 0) && (
              <Heading>{t("Your other binders")}</Heading>
            )}
            {binders.map((binder) => {
              const place: From = { kind: "binder", id: binder.id, name: binder.name };
              return (
                <Place
                  key={binder.id}
                  icon={<FolderClosed className="size-3.5" />}
                  name={
                    binder.sharedBy
                      ? t("{binder}, shared by {name}", {
                          binder: binder.name,
                          name: binder.sharedBy,
                        })
                      : binder.name
                  }
                  count={outside.countOf(place)}
                  on={Boolean(chosen(place))}
                  onToggle={() => toggle(place)}
                />
              );
            })}
            {gone.map((place) => (
              <Place
                key={place.kind === "binder" ? place.id : ""}
                icon={<FolderClosed className="size-3.5" />}
                name={t("{binder}, no longer in your account", {
                  binder: outside.nameOf(place),
                })}
                count={null}
                on
                onToggle={() => toggle(place)}
              />
            ))}
            <Heading>{t("Zotero")}</Heading>
            {libraries?.length === 0 && (
              <p className="px-2 pb-1.5 text-xs text-muted-foreground">
                {t("Turn on Zotero in Settings to look there too.")}
              </p>
            )}
            {otherZotero.map((place) => zoteroRow(place))}
            {wholes.map((place, at) => (
              <div key={place.library} className="contents">
                {zoteroRow(place)}
                <Collections
                  library={libraries![at]}
                  row={(collection, depth) =>
                    chosen(collection) ? null : zoteroRow(collection, depth)
                  }
                />
              </div>
            ))}
          </div>
        </Popover>
      )}
    </span>
  );
}
