import { showMenu, type MenuItem } from "@scholarkit/menu";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** A button that shows what is chosen, with a menu of what else there is. */
export function Pick({
  label,
  entries,
  hidden = false,
  children,
}: {
  label: string;
  entries: MenuItem[];
  /** Its label only for who can't see the row it is in. */
  hidden?: boolean;
  children: ReactNode;
}) {
  return (
    <span className="mol-field">
      {!hidden && <span aria-hidden>{label}</span>}
      <button
        type="button"
        className="mol-button mol-pick"
        aria-haspopup="menu"
        onClick={(event) => {
          const { left, bottom } = event.currentTarget.getBoundingClientRect();
          showMenu({ x: left, y: bottom + 4, entries });
        }}
      >
        <span className="mol-said">{label}: </span>
        <span className="mol-picked">{children}</span>
        <ChevronDown aria-hidden />
      </button>
    </span>
  );
}

/** One of a few, all in sight. */
export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; name: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <span className="mol-field">
      <span aria-hidden>{label}</span>
      <span className="mol-segments" role="group" aria-label={label}>
        {options.map((one) => (
          <button
            key={one.value}
            type="button"
            aria-pressed={one.value === value}
            onClick={() => onChange(one.value)}
          >
            {one.name}
          </button>
        ))}
      </span>
    </span>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="mol-toggle"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
    >
      <span>{label}</span>
      <i aria-hidden />
    </button>
  );
}
