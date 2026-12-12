import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";

/** A binder an item can move to: one in the account you can change. */
export interface MoveTarget {
  id: string;
  name: string;
  /** Whose it is, when someone shared it with you. */
  sharedBy?: string;
  updatedAt: string;
}

/** Moving items to another binder in the account, where the binder is in it too. */
export interface ItemMover {
  /** The account's binders you can change, but this one. */
  targets(): Promise<MoveTarget[]>;
  /** Moves the item at `path` to the binder `to`; gives the binder and its path there. */
  move(path: string, to: string): Promise<{ binder: string; item: string }>;
  /** Opens another binder of the account, at the item. */
  open(binder: string, item: string): void;
  /** Whether this is the binder Rapport saves new recordings in. */
  savesFromRapport(): Promise<boolean>;
}

/**
 * Move to another binder: the account's binders to choose from, then where the item went, with
 * a way there. `chosen` starts with a binder picked, as Move to Thesis does.
 */
export function MoveDialog({
  title,
  path,
  mover,
  chosen,
  onMoved,
  onClose,
}: {
  title: string;
  path: string;
  mover: ItemMover;
  chosen?: MoveTarget;
  /** The item left this binder. */
  onMoved: () => void;
  onClose: () => void;
}) {
  const [targets, setTargets] = useState<MoveTarget[] | null>(chosen ? [chosen] : null);
  const [to, setTo] = useState<string | null>(chosen?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [moved, setMoved] = useState<{ binder: string; item: string } | null>(null);

  useEffect(() => {
    if (chosen) return;
    let live = true;
    mover.targets().then(
      (found) => live && setTargets(found),
      (error: unknown) => {
        if (!live) return;
        setTargets([]);
        setProblem(messageOf(error));
      },
    );
    return () => {
      live = false;
    };
  }, [mover, chosen]);

  const target = targets?.find((binder) => binder.id === to) ?? null;

  const move = async () => {
    if (!to) return;
    setBusy(true);
    setProblem(null);
    try {
      setMoved(await mover.move(path, to));
      onMoved();
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (moved && target)
    return (
      <Dialog title={t("Moved to {binder}", { binder: target.name })} onClose={onClose}>
        <p className="mt-2 text-[13px] text-muted-foreground">
          {t("“{title}” is in {binder} now, with its files, highlights and topics.", {
            title,
            binder: target.name,
          })}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t("Stay here")}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => mover.open(moved.binder, moved.item)}
          >
            {t("Open {binder}", { binder: target.name })}
          </button>
        </div>
      </Dialog>
    );

  return (
    <Dialog title={t("Move to another binder")} onClose={onClose}>
      <p className="mt-2 text-[13px] text-muted-foreground">
        {chosen
          ? t(
              "“{title}” moves to {binder}, with its files, highlights and topics. It leaves this binder.",
              { title, binder: chosen.name },
            )
          : t(
              "“{title}” moves with its files, highlights and topics. It leaves this binder.",
              { title },
            )}
      </p>
      {!chosen && (
        <div className="mt-3 max-h-64 overflow-y-auto rounded-md border" role="listbox">
          {targets === null ? (
            <p className="px-3 py-2 text-[13px] text-muted-foreground">
              {t("Finding your binders…")}
            </p>
          ) : targets.length === 0 ? (
            <p className="px-3 py-2 text-[13px] text-muted-foreground">
              {problem
                ? t("Your binders can't be listed right now.")
                : t("There's no other binder in your account to move it to.")}
            </p>
          ) : (
            targets.map((binder) => (
              <button
                key={binder.id}
                type="button"
                role="option"
                aria-selected={to === binder.id}
                onClick={() => setTo(binder.id)}
                className={cn(
                  "flex h-7 w-full items-center gap-2 px-3 text-left text-[13px] hover:bg-muted",
                  to === binder.id && "bg-tint-soft text-tint-foreground",
                )}
              >
                <span className="size-2.5 flex-none rounded-[3px] bg-primary-fill" />
                <span className="min-w-0 flex-1 truncate">{binder.name}</span>
                {binder.sharedBy && (
                  <span className="flex-none truncate text-xs text-muted-foreground">
                    {t("Shared by {name}", { name: binder.sharedBy })}
                  </span>
                )}
                {to === binder.id && (
                  <Check className="size-3.5 flex-none" aria-hidden />
                )}
              </button>
            ))
          )}
        </div>
      )}
      {problem && targets !== null && targets.length > 0 && (
        <p className="mt-2 text-[13px] text-destructive">{problem}</p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={!to || busy}
          onClick={() => void move()}
        >
          {busy
            ? t("Moving…")
            : target
              ? t("Move to {binder}", { binder: target.name })
              : t("Move")}
        </button>
      </div>
    </Dialog>
  );
}
