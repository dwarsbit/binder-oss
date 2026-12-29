import { ArrowDownUp } from "lucide-react";
import { useState } from "react";
import { cn } from "@scholarkit/editor/lib/cn";
import { ContextMenu, type MenuAt } from "@scholarkit/editor/components/ContextMenu";
import { t } from "@scholarkit/i18n";

/** Says how a list's items are sorted, and changes it: the newest first, or in your own order. */
export function SortItems({
  byHand,
  onByHand,
  compact = false,
}: {
  byHand: boolean;
  /** Absent for a list that looks in other binders too: it has no order of its own. */
  onByHand?: (byHand: boolean) => void;
  /** Makes way for the other buttons next to it in a narrow window. */
  compact?: boolean;
}) {
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const label = byHand ? t("By hand") : t("Newest first");
  return (
    <>
      <button
        type="button"
        aria-label={t("Sort items: {order}", { order: label })}
        title={t("Sort items")}
        aria-haspopup="menu"
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setMenu({
            x: box.right - 168,
            y: box.bottom + 4,
            entries: [
              {
                label: t("Newest first"),
                checked: !byHand,
                onSelect: () => onByHand?.(false),
              },
              {
                label: t("By hand"),
                checked: byHand,
                disabled: !onByHand,
                onSelect: () => onByHand?.(true),
              },
            ],
          });
        }}
        className={cn(
          "inline-flex h-6 flex-none items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground",
          compact && "max-sm:hidden",
          menu && "bg-accent text-foreground",
        )}
      >
        <ArrowDownUp className="size-3.5" aria-hidden />
        {label}
      </button>
      {menu && <ContextMenu menu={menu} onClose={() => setMenu(null)} />}
    </>
  );
}
