import { X } from "lucide-react";
import { useState } from "react";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";

/** A box of chips with a field at its end: Enter or a comma adds what was typed. */
export function ChipBox({
  values,
  counts = null,
  unique,
  label,
  placeholder,
  struck = false,
  autoFocus = false,
  onChange,
}: {
  values: string[];
  /** How many uses each value finds, or keeps from counting; absent while Binder looks. */
  counts?: Record<string, number> | null;
  /** The values cleaned up, each kept once. */
  unique: (values: string[]) => string[];
  label: string;
  placeholder: string;
  /** Shown struck through: what is left out. */
  struck?: boolean;
  autoFocus?: boolean;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const next = unique([...values, ...draft.split(",")]);
    setDraft("");
    if (next.length !== values.length) onChange(next);
  };
  return (
    <div className="ct-box">
      {values.map((value) => (
        <span key={value} className={cn("ct-chip", struck && "out")}>
          {struck ? <s>“{value}”</s> : value}
          {counts && <b>{counts[value] ?? 0}</b>}
          <button
            type="button"
            className="x"
            aria-label={t("Take off {name}", { name: value })}
            title={t("Take off")}
            onClick={() => onChange(values.filter((other) => other !== value))}
          >
            <X className="size-3" aria-hidden />
          </button>
        </span>
      ))}
      <input
        autoFocus={autoFocus}
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        maxLength={80}
        onChange={(event) => {
          const typed = event.target.value;
          if (!typed.endsWith(",")) return setDraft(typed);
          const next = unique([...values, ...typed.split(",")]);
          setDraft("");
          if (next.length !== values.length) onChange(next);
        }}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          }
          if (event.key === "Backspace" && !draft && values.length)
            onChange(values.slice(0, -1));
        }}
      />
    </div>
  );
}
