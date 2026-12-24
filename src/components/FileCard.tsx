import { BookOpen, Ellipsis, ExternalLink, FileText } from "lucide-react";
import { madeIn } from "@scholarkit/account-menu/work";
import { baseName } from "@scholarkit/editor/lib/paths";
import { t, tn } from "@scholarkit/i18n";
import { showMenu, type MenuItem } from "@scholarkit/menu";
import type { Item } from "@/lib/binder";
import { LINK_BUTTON } from "./buttons";

/** How much of a name's end stays when the name is too long, before its extension. */
const KEPT = 5;

/**
 * A file's name in two parts: a long one is cut before the second, so that its
 * extension, and the end that tells it from its neighbors, always show.
 */
export function splitName(name: string): [head: string, tail: string] {
  // Composed first, as macOS names files with their accents apart.
  const letters = Array.from(name.normalize("NFC"));
  const dot = letters.lastIndexOf(".");
  const end = dot > 0 && letters.length - dot <= 6 ? dot : letters.length;
  const cut = Math.max(0, end - KEPT);
  return [letters.slice(0, cut).join(""), letters.slice(cut).join("")];
}

/** What sort of file it is, for a reader: "PDF", "Web page". */
function sortOf(item: Item, name: string): string {
  if (item.kind === "interview") return t("Transcript");
  const app = madeIn(name);
  if (app) return t("Made in {app}", { app: app.name });
  const extension = /[^.]\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toLowerCase();
  if (!extension) return t("File");
  return extension === "html" || extension === "htm"
    ? t("Web page")
    : extension.toUpperCase();
}

/** The item's own file, under its title: what it is, and what you can do with it. */
export function FileCard({
  item,
  file,
  highlights,
  picture,
  onOpen,
  onOpenWork,
  onRead,
  onEditInRapport,
  onReplace,
  onRemove,
}: {
  item: Item;
  /** The path of the item's file. */
  file: string;
  highlights: number;
  /** The file's address, when it is a picture to show. */
  picture?: string | null;
  /** Opens the file in another app, or in a tab. */
  onOpen: () => void;
  /** Opens the file in the small app it was made in, instead of as a picture. */
  onOpenWork?: () => void;
  onRead?: () => void;
  onEditInRapport?: () => void;
  /** Absent, with `onRemove`, where the file can't change. */
  onReplace?: () => void;
  onRemove?: () => void;
}) {
  const name = baseName(file);
  const [head, tail] = splitName(name);
  const app = madeIn(name);
  const about = [
    sortOf(item, name),
    highlights > 0 && tn(highlights, "{count} highlight", "{count} highlights"),
  ].filter(Boolean);
  const entries: MenuItem[] = [
    ...(onReplace ? [{ label: t("Replace…"), onSelect: onReplace }] : []),
    ...(onRemove ? [{ label: t("Remove…"), onSelect: onRemove }] : []),
  ];
  const button = (label: string, icon: React.ReactNode, onClick: () => void) => (
    <button
      type="button"
      className={LINK_BUTTON}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {icon}
      <span className="file-card-label">{label}</span>
    </button>
  );
  return (
    <div className="file-card" role="group" aria-label={t("File")}>
      {picture && (
        <div className="file-card-picture">
          <img src={picture} alt="" draggable={false} />
        </div>
      )}
      <div className="file-card-row">
        <span className="file-card-icon" aria-hidden>
          <FileText className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="file-card-name" title={name}>
            <span>{head}</span>
            <span>{tail}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {about.join(" · ")}
          </div>
        </div>
        {item.kind === "interview" ? (
          <>
            {onRead &&
              button(t("Read"), <BookOpen className="size-3" aria-hidden />, onRead)}
            {onEditInRapport &&
              button(
                t("Edit in Rapport"),
                <ExternalLink className="size-3" aria-hidden />,
                onEditInRapport,
              )}
          </>
        ) : (
          button(
            app && onOpenWork ? t("Open in {app}", { app: app.name }) : t("Open"),
            <ExternalLink className="size-3" aria-hidden />,
            onOpenWork ?? onOpen,
          )
        )}
        {entries.length > 0 && (
          <button
            type="button"
            className="grid size-6 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-haspopup="menu"
            aria-label={t("More for this file")}
            title={t("More for this file")}
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              showMenu({ x: box.right, y: box.bottom + 4, end: true, entries });
            }}
          >
            <Ellipsis className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
