import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  FileCheck,
  Link2,
  ListFilter,
  Lock,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@scholarkit/editor/components/ConfirmDialog";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { Editor } from "@scholarkit/editor/components/Editor";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatList, t, tn } from "@scholarkit/i18n";
import { BINDER_FILE, statusLabel, type Item } from "@/lib/binder";
import type { Elsewhere, HeldSources, SourceCopy } from "@/lib/elsewhere";
import { listsElsewhere } from "@/lib/lists";
import { sourceKeys } from "@/lib/same-source";
import type { BinderStore } from "@/lib/store";
import { LINK_BUTTON } from "./buttons";
import type { ItemMover, MoveTarget } from "./MoveDialog";

type Named = { id: string; name: string };

const BOX =
  "mt-3 flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs leading-[1.5]";

/** A sentence with the names in it in bold: "**It stays in Thesis**, with the PDF." */
function Strong({ children }: { children: React.ReactNode }) {
  return <b className="font-semibold">{children}</b>;
}

/** Over a source that is in several binders: which, and what they share. */
export function LinkedBanner({ binders }: { binders: Named[] }) {
  return (
    <div
      className="mb-3.5 flex items-start gap-2.5 rounded-lg border border-tint-edge bg-tint-soft px-3 py-2.5 text-xs leading-[1.5] text-tint-foreground"
      role="note"
    >
      <Link2 className="mt-0.5 size-3.5 flex-none" aria-hidden />
      <span>
        <Strong>
          {t("Also in {binders}.", {
            binders: formatList(binders.map((binder) => binder.name)),
          })}
        </Strong>{" "}
        {binders.length === 1
          ? t(
              "Details, PDF and highlights stay the same in both. Status, notes, tags and topics are this binder's own.",
            )
          : t(
              "Details, PDF and highlights stay the same in all of them. Status, notes, tags and topics are this binder's own.",
            )}
      </span>
    </div>
  );
}

/** Your notes on a source in your other binders, under the ones you have here. To read only. */
export function OtherNotes({
  elsewhere,
  item,
  binders,
}: {
  elsewhere: Elsewhere;
  item: Item;
  binders: Named[];
}) {
  const [copies, setCopies] = useState<SourceCopy[] | null>(null);
  const [failed, setFailed] = useState(false);
  const where = binders.map((binder) => binder.id).join(" ");
  const { path, linked } = item;
  useEffect(() => {
    let live = true;
    elsewhere.copies(path).then(
      (found) => {
        if (!live) return;
        setCopies(found);
        setFailed(false);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [elsewhere, path, linked, where]);

  if (!copies)
    return failed ? (
      <p className="mt-6 text-xs text-muted-foreground" role="status">
        {t("Your notes in {binders} can't be read right now. Check your connection.", {
          binders: formatList(binders.map((binder) => binder.name)),
        })}
      </p>
    ) : null;
  return (
    <div className="mt-6 flex flex-col gap-2">
      {copies.map((copy) => (
        <OtherNote
          key={copy.binder}
          copy={copy}
          onOpen={() => elsewhere.open(copy.binder, copy.path)}
        />
      ))}
    </div>
  );
}

function OtherNote({ copy, onOpen }: { copy: SourceCopy; onOpen: () => void }) {
  const [shown, setShown] = useState(true);
  const focus = useRef<(() => void) | null>(null);
  const status = copy.status && statusLabel(copy.status);
  return (
    <section
      className="rounded-lg border"
      aria-label={t("Your notes in {binder}", { binder: copy.name })}
    >
      <div className="flex h-9 items-center gap-2 px-3 text-xs">
        {copy.notes ? (
          <button
            type="button"
            aria-expanded={shown}
            className="inline-flex min-w-0 items-center gap-2 font-medium"
            onClick={() => setShown(!shown)}
          >
            {shown ? (
              <ChevronDown
                className="size-3.5 flex-none text-muted-foreground"
                aria-hidden
              />
            ) : (
              <ChevronRight
                className="size-3.5 flex-none text-muted-foreground"
                aria-hidden
              />
            )}
            <span className="truncate">
              {t("Your notes in {binder}", { binder: copy.name })}
            </span>
          </button>
        ) : (
          <span className="min-w-0 truncate text-muted-foreground">
            {t("No notes in {binder}", { binder: copy.name })}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {[copy.notes && t("Only you see these"), status].filter(Boolean).join(" · ")}
        </span>
        <button
          type="button"
          className={LINK_BUTTON}
          aria-label={t("Open {binder}", { binder: copy.name })}
          onClick={onOpen}
        >
          {t("Open")}
          <ArrowUpRight className="size-3" aria-hidden />
        </button>
      </div>
      {copy.notes && shown && (
        <div className="other-notes border-t px-4 py-3">
          <Editor
            key={copy.notes}
            markdown={copy.notes}
            readOnly
            onChange={() => {}}
            focusRef={focus}
          />
        </div>
      )}
    </section>
  );
}

/** In the question before a source is deleted: the binders that keep it. */
export function StaysElsewhere({
  binders,
  here,
  file,
  notes,
}: {
  binders: Named[];
  here: string;
  /** Whether the source has a file, and notes in this binder. */
  file: boolean;
  notes: boolean;
}) {
  const names = formatList(binders.map((binder) => binder.name));
  return (
    <>
      <div className={cn(BOX, "border-tint-edge bg-tint-soft text-tint-foreground")}>
        <FileCheck className="mt-0.5 size-3.5 flex-none" aria-hidden />
        <span>
          <Strong>{t("It stays in {binders}.", { binders: names })}</Strong>{" "}
          {file && t("Its file and all highlights stay there.")}
        </span>
      </div>
      {notes && (
        <p className="mt-3 text-xs leading-[1.5] text-muted-foreground">
          {t("Your notes in {binder} aren't in {others}.", {
            binder: here,
            others: names,
          })}
        </p>
      )}
    </>
  );
}

/**
 * Before Share opens on a binder that is yours alone: its sources in your other binders become
 * copies of their own once others see it, and its lists look in this binder only. With nothing to
 * say, it goes on at once.
 */
export function ShareQuestion({
  elsewhere,
  store,
  name,
  onContinue,
  onCancel,
}: {
  elsewhere: Elsewhere;
  store: BinderStore;
  name: string;
  onContinue: () => void;
  onCancel: () => void;
}) {
  const [about, setAbout] = useState<{ sources: number; lists: string[] } | null>(null);
  const go = useRef(onContinue);
  useEffect(() => {
    go.current = onContinue;
  });
  useEffect(() => {
    let live = true;
    void (async () => {
      const [links, lists] = await Promise.all([
        elsewhere.links().catch(() => null),
        store.load().then(
          (binder) => listsElsewhere(binder.pages[BINDER_FILE]),
          () => [],
        ),
      ]);
      if (!live) return;
      const sources = links ? Object.keys(links.links).length : 0;
      if (links?.shared || (!sources && !lists.length)) go.current();
      else setAbout({ sources, lists });
    })();
    return () => {
      live = false;
    };
  }, [elsewhere, store]);
  if (!about) return null;
  return (
    <ConfirmDialog
      title={t("Share {binder}?", { binder: name })}
      body={
        about.sources
          ? tn(
              about.sources,
              "{count} source in this binder is also in your other binders.",
              "{count} sources in this binder are also in your other binders.",
            )
          : t("Lists in this binder look in your other binders.")
      }
      confirmLabel={t("Continue to sharing")}
      tone="go"
      onConfirm={onContinue}
      onCancel={onCancel}
    >
      {about.sources > 0 && (
        <div className={cn(BOX, "bg-muted")}>
          <Lock className="mt-0.5 size-3.5 flex-none" aria-hidden />
          <span>
            {t(
              "Once you share it, this binder gets copies of its own. Changes in {binder} don't reach your other binders, and changes there don't reach {binder}.",
              { binder: name },
            )}
          </span>
        </div>
      )}
      {about.lists.length > 0 && (
        <div className={cn(BOX, "mt-2 bg-muted")}>
          <ListFilter className="mt-0.5 size-3.5 flex-none" aria-hidden />
          <span>
            {about.lists.length === 1
              ? t(
                  "The list “{name}” looks outside this binder. In a shared binder it looks in this binder only.",
                  { name: about.lists[0] },
                )
              : t(
                  "The lists {names} look outside this binder. In a shared binder they look in this binder only.",
                  { names: formatList(about.lists.map((list) => `“${list}”`)) },
                )}
          </span>
        </div>
      )}
    </ConfirmDialog>
  );
}

/** Also use in another binder: a source that stays here and goes to one more binder. */
export function AlsoUseDialog({
  item,
  elsewhere,
  mover,
  shared,
  onAdded,
  onClose,
}: {
  item: Item;
  elsewhere: Elsewhere;
  /** Knows which binders you can change. */
  mover: Pick<ItemMover, "targets">;
  /** Whether others see this binder: the other one then gets a copy of its own. */
  shared: boolean;
  /** The source is in one more binder. */
  onAdded?: () => void;
  onClose: () => void;
}) {
  const [targets, setTargets] = useState<MoveTarget[] | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [held, setHeld] = useState<Map<string, HeldSources>>(new Map());
  const [highlights, setHighlights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [added, setAdded] = useState<{ item: string; inStep: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    mover.targets().then(
      (found) => {
        if (!live) return;
        setTargets(found);
        // Which of them have the source already.
        for (const { id } of found)
          elsewhere.sources(id).then(
            (sources) => live && setHeld((all) => new Map(all).set(id, sources)),
            () => {},
          );
      },
      (error: unknown) => {
        if (!live) return;
        setTargets([]);
        setProblem(messageOf(error));
      },
    );
    return () => {
      live = false;
    };
  }, [mover, elsewhere]);

  const keys = new Set(sourceKeys(item));
  const has = (id: string) =>
    Boolean(
      held
        .get(id)
        ?.sources.some(
          (source) =>
            (item.linked && source.linked === item.linked) ||
            sourceKeys(source).some((key) => keys.has(key)),
        ),
    );
  const target = targets?.find((binder) => binder.id === to) ?? null;
  const seen = Boolean(to && held.get(to)?.shared);

  const add = async () => {
    if (!to) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await elsewhere.add(elsewhere.here, [item.path], {
        to,
        highlights,
      });
      const [one] = answer.items;
      if (!one?.path)
        setProblem(
          t("This source isn't in this binder any more. Close this and look."),
        );
      else {
        setAdded({ item: one.path, inStep: answer.inStep });
        onAdded?.();
      }
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (added && target)
    return (
      <Dialog title={t("Also in {binder}", { binder: target.name })} onClose={onClose}>
        <p className="mt-2 text-[13px] text-muted-foreground">
          {added.inStep
            ? t(
                "“{title}” is in both binders now. Its details, PDF and highlights stay the same in them.",
                { title: item.title },
              )
            : t("“{title}” is in {binder} now, as a copy of its own.", {
                title: item.title,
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
            onClick={() => elsewhere.open(target.id, added.item)}
          >
            {t("Open {binder}", { binder: target.name })}
          </button>
        </div>
      </Dialog>
    );

  return (
    <Dialog title={t("Also use in another binder")} onClose={onClose}>
      <p className="mt-2 text-[13px] text-muted-foreground">
        {t("“{title}” stays here and goes to one more binder.", { title: item.title })}
      </p>
      <div className="mt-3 max-h-64 overflow-y-auto rounded-md border" role="listbox">
        {targets === null ? (
          <p className="px-3 py-2 text-[13px] text-muted-foreground">
            {t("Finding your binders…")}
          </p>
        ) : targets.length === 0 ? (
          <p className="px-3 py-2 text-[13px] text-muted-foreground">
            {problem
              ? t("Your binders can't be listed right now.")
              : t("There's no other binder in your account to use it in.")}
          </p>
        ) : (
          targets.map((binder) => {
            const there = has(binder.id);
            return (
              <button
                key={binder.id}
                type="button"
                role="option"
                aria-selected={to === binder.id}
                disabled={there}
                onClick={() => setTo(binder.id)}
                className={cn(
                  "flex h-7 w-full items-center gap-2 px-3 text-left text-[13px] enabled:hover:bg-muted",
                  to === binder.id && "bg-tint-soft text-tint-foreground",
                )}
              >
                <span className="size-2.5 flex-none rounded-[3px] bg-primary-fill" />
                <span className={cn("min-w-0 flex-1 truncate", there && "opacity-60")}>
                  {binder.name}
                </span>
                {there ? (
                  <span className="inline-flex flex-none items-center gap-1 text-xs text-muted-foreground">
                    <Check className="size-3" aria-hidden />
                    {t("In binder")}
                  </span>
                ) : (
                  binder.sharedBy && (
                    <span className="flex-none truncate text-xs text-muted-foreground">
                      {t("Shared by {name}", { name: binder.sharedBy })}
                    </span>
                  )
                )}
                {to === binder.id && (
                  <Check className="size-3.5 flex-none" aria-hidden />
                )}
              </button>
            );
          })
        )}
      </div>
      {target &&
        (seen || shared ? (
          <div className={cn(BOX, "border-tint-edge bg-muted")}>
            <Lock className="mt-0.5 size-3.5 flex-none" aria-hidden />
            <div>
              {seen
                ? t(
                    "Others see {binder} too, and will see this source and its PDF. It gets a copy of its own: changes in one binder don't reach the other.",
                    { binder: target.name },
                  )
                : t(
                    "Others see this binder, so {binder} gets a copy of its own: changes in one binder don't reach the other.",
                    { binder: target.name },
                  )}
              <label className="mt-1.5 flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-3.5 accent-[var(--tint)]"
                  checked={highlights}
                  onChange={(event) => setHighlights(event.target.checked)}
                />
                {t("Bring your highlights too")}
              </label>
            </div>
          </div>
        ) : (
          <p className="mt-3 flex items-start gap-2 text-xs leading-[1.5] text-muted-foreground">
            <Link2 className="mt-0.5 size-3.5 flex-none" aria-hidden />
            <span>
              {t(
                "Details, PDF and highlights stay the same in both binders. Status, notes, tags and topics start fresh there.",
              )}
            </span>
          </p>
        ))}
      {problem && targets !== null && targets.length > 0 && (
        <p className="mt-2 text-[13px] text-destructive" role="alert">
          {problem}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={!to || busy}
          onClick={() => void add()}
        >
          {busy
            ? t("Adding…")
            : target
              ? t("Add to {binder}", { binder: target.name })
              : t("Add")}
        </button>
      </div>
    </Dialog>
  );
}
