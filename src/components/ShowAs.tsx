import type { LucideIcon } from "lucide-react";
import { t } from "@scholarkit/i18n";
import { cn } from "@scholarkit/editor/lib/cn";

/** How a view shows its items: as a list, a board or a chart. */
export function ShowAs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ id: T; label: string; icon: LucideIcon }>;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={t("Show as")}
      className="inline-flex flex-none gap-0.5 rounded-[7px] bg-muted p-0.5"
    >
      {options.map((entry) => (
        <button
          key={entry.id}
          type="button"
          aria-pressed={value === entry.id}
          onClick={() => onChange(entry.id)}
          className={cn(
            "inline-flex h-6 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium",
            value === entry.id
              ? "bg-card text-foreground shadow-[0_1px_2px_oklch(0_0_0/8%),0_0_0_1px_var(--border)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <entry.icon className="size-3.5" aria-hidden />
          {entry.label}
        </button>
      ))}
    </div>
  );
}
