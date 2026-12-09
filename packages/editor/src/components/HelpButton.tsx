import { HelpMenu } from "@scholarkit/account-menu";
import { t } from "@scholarkit/i18n";
import { useState } from "react";
import { shortcut } from "../lib/platform";
import { Dialog } from "./Dialog";

/**
 * The help button at the foot of the sidebar: the app's page on the
 * website, its keyboard shortcuts and Contact support. Each shortcut is
 * a spec such as "Mod+N" and what it does.
 */
export function HelpButton({
  guide,
  shortcuts,
}: {
  guide: { label: string; url: string };
  shortcuts: Array<[keys: string, label: string]>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <HelpMenu guide={guide} onShortcuts={() => setOpen(true)} />
      {open && (
        <Dialog title={t("Keyboard shortcuts")} onClose={() => setOpen(false)}>
          <ul className="mt-3 divide-y rounded-lg border">
            {shortcuts.map(([keys, label]) => (
              <li
                key={keys}
                className="flex items-center justify-between gap-4 px-3 py-1.5 text-[13px]"
              >
                <span>{label}</span>
                <kbd className="flex-none rounded border bg-muted px-1.5 py-0.5 font-sans text-xs text-muted-foreground">
                  {shortcut(keys)}
                </kbd>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
