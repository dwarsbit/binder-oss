import { ChevronDown, ChevronRight } from "lucide-react";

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
