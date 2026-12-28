import {
  ahead,
  allIds,
  bondFrom,
  boxOf,
  copied,
  drawn,
  fixed,
  flipped,
  isEmpty,
  keptOf,
  labelOf,
  LIMITS,
  mistakesOf,
  moleculesOf,
  moved,
  newId,
  nextAngle,
  stepsOf,
  turned,
  middleOf,
  unitOf,
  withAtom,
  withDrawing,
  without,
  factsOf,
  type Bond,
  type Box,
  type Drawing,
  type Handed,
  type Ids,
  type Order,
} from "@scholarkit/molecule";
import { handedOf, tidied } from "@scholarkit/molecule/chemistry";
import { t } from "@scholarkit/i18n";
import { showMenu, type MenuItem } from "@scholarkit/menu";
import { ChevronDown, Maximize, Undo2, WandSparkles } from "lucide-react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { Amounts } from "./Amounts";
import { Canvas, type Typing } from "./Canvas";
import { drawingFrom, FILE_END, readFile, smilesOf } from "./files";
import {
  BONDS,
  movable,
  stillThere,
  wholeOf,
  type Outcome,
  type Tool,
  type Under,
} from "./gestures";
import { Panel } from "./Panel";
import { Formula } from "./Picture";
import { fixed as digits, Search, type Lookup } from "./Search";
import { Start } from "./Start";
import { Elements, Tools } from "./Tools";
import { useViewport } from "./viewport";
import { fixText, mistakeText, mistakeWhy, saidOf } from "./words";

const NOTHING: Ids = new Set();
const LOCKED: ReadonlySet<Tool> = new Set(["curve", "erase"]);
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const inField = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest("input, textarea, [contenteditable=true]") !== null;
const MOVES: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** How much room a drawing takes with its letters, in bonds. */
function roomOf(drawing: Drawing): Box | null {
  if (isEmpty(drawing)) return null;
  const { box } = drawn(drawing);
  const unit = unitOf(drawing.look.style);
  return {
    x: box.x / unit,
    y: box.y / unit,
    width: box.width / unit,
    height: box.height / unit,
  };
}

export interface MoleculeViewProps {
  drawing: Drawing;
  /** Changes with the same key in a row are one step back. */
  onChange: (next: Drawing, key?: string) => void;
  /** Finds molecules by name. Without it, only the common ones are found. */
  lookup?: Lookup;
  /** More to start with, under the examples. */
  start?: ReactNode;
  /** Only the canvas, for a question that someone answers by drawing. */
  plain?: boolean;
  /** With `plain`: the tools that are there. */
  tools?: ReadonlySet<Tool>;
  /** Without the choices of style, where the drawing goes without them. */
  look?: boolean;
  /** Only curved arrows can be drawn and taken out; the molecules stay as they are. */
  locked?: boolean;
  /** A step back, where nothing around the drawing offers one. Null when there is none. */
  undo?: (() => void) | null;
  /** Atoms and bonds with something wrong, or right, in an answer. */
  bad?: Ids;
  good?: Ids;
  /** Whether the table of amounts starts open. With curved arrows it never does. */
  amounts?: boolean;
  /** Said when a file or what was pasted has no molecule in it. */
  onProblem?: (message: string) => void;
}

/** A drawing with everything to make it. Give it the id of the drawing as its key. */
export function MoleculeView({
  drawing,
  onChange,
  lookup,
  start,
  plain = false,
  locked = false,
  look = true,
  tools = locked ? LOCKED : undefined,
  undo,
  bad,
  good,
  amounts = true,
  onProblem,
}: MoleculeViewProps) {
  const stage = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const now = useRef(drawing);
  useEffect(() => {
    now.current = drawing;
  });
  const viewport = useViewport(
    stage,
    useCallback(() => roomOf(now.current), []),
  );
  const empty = isEmpty(drawing);
  const [tool, setTool] = useState<Tool>(locked ? "curve" : empty ? "one" : "select");
  const [el, setEl] = useState("C");
  const [corners, setCorners] = useState(5);
  const [chosen, setSelected] = useState<Ids>(NOTHING);
  const selected = useMemo(() => stillThere(drawing, chosen), [drawing, chosen]);
  const over = useRef<Under | null>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const [left, setLeft] = useState<Ids>(NOTHING);
  const [said, setSaid] = useState("");
  const [sheet, setSheet] = useState(false);
  const [tableOpen, setTableOpen] = useState<boolean | null>(null);
  const [stepAt, setStepAt] = useState(0);

  useEffect(() => {
    // Keys work at once, without a click first. A field that has the focus keeps it.
    if (!plain && !inField(document.activeElement))
      stage.current?.focus({ preventScroll: true });
  }, [plain]);

  const handed = useCallback(
    (one: Drawing): Handed => (one.look.stereo ? handedOf(one) : new Map()),
    [],
  );
  const mistakes = useMemo(() => mistakesOf(drawing), [drawing]);
  const steps = useMemo(() => stepsOf(drawing), [drawing]);
  const molecules = useMemo(() => moleculesOf(drawing), [drawing]);

  /* ---------- What is in the panel ---------- */

  const arrow =
    drawing.arrows.find(({ id }) => selected.has(id)) ??
    (drawing.arrows.length === 1 ? drawing.arrows[0] : null);
  const step =
    steps.find((one) => one.arrow === arrow) ??
    steps[Math.min(stepAt, steps.length - 1)] ??
    null;
  const curve =
    selected.size === 1
      ? (drawing.curves.find(({ id }) => selected.has(id)) ?? null)
      : null;
  const touched = molecules.filter((molecule) =>
    [...molecule.atoms, ...molecule.bonds].some(({ id }) => selected.has(id)),
  );
  const pointed = touched.length === 1 ? touched[0] : undefined;
  const molecule = pointed ?? (step || curve ? null : (molecules[0] ?? null));

  const key = (one: (typeof mistakes)[number]) => `${one.atom} ${one.has}`;
  const mistake = plain ? null : mistakes.find((one) => !left.has(key(one)));

  /* ---------- Changes ---------- */

  const change = (next: Drawing, name?: string) => {
    if (next.atoms.length > LIMITS.atoms || next.bonds.length > LIMITS.bonds) {
      onProblem?.(
        t("This is more than one drawing can hold. Start a new one for the rest."),
      );
      return;
    }
    if (next === drawing) return;
    if (!locked) onChange(next, name);
    // Taking out an atom takes its arrows along: then nothing changes at all.
    else if (
      next.atoms.length === drawing.atoms.length &&
      next.bonds.length === drawing.bonds.length
    )
      onChange({ ...drawing, curves: next.curves }, name);
  };
  const pick = (next: Tool) => {
    setTool(next);
    if (next !== "select") setSelected(NOTHING);
    if (BONDS[next] && next !== "atom") setEl("C");
    stage.current?.focus({ preventScroll: true });
  };
  const outcome = ({ drawing: next, selected: own, type }: Outcome) => {
    change(next);
    setSelected(own ?? NOTHING);
    if (type)
      setTyping(
        "at" in type
          ? { is: "note", at: type.at }
          : drawing.atoms.some(({ id }) => id === type.id)
            ? { is: "atom", id: type.id }
            : {
                is: "note",
                id: type.id,
                at: drawing.notes.find(({ id }) => id === type.id)!,
              },
      );
    // Nobody draws two of these in a row; what comes next is a molecule or its place.
    if (tool === "arrow" && own) setTool("select");
  };
  const typed = (at: Typing, text: string) => {
    const own = text.trim();
    stage.current?.focus({ preventScroll: true });
    if (at.is === "atom") {
      const label = labelOf(own);
      if (label) change(withAtom(drawing, at.id, { el: label }));
      return;
    }
    if (!own) {
      if (at.id) change(without(drawing, new Set([at.id])));
      return;
    }
    if (drawing.notes.length >= LIMITS.others && !at.id) return;
    const id = at.id ?? newId();
    const note = { id, x: at.at.x, y: at.at.y, text: own.slice(0, LIMITS.letters) };
    change({
      ...drawing,
      notes: at.id
        ? drawing.notes.map((one) => (one.id === id ? note : one))
        : [...drawing.notes, note],
    });
    setTool("select");
    setSelected(new Set([id]));
  };

  /** Puts a molecule or a whole drawing on the canvas, beside what is there. */
  const insert = (found: Drawing) => {
    if (locked) return;
    if (empty) {
      const next = {
        ...found,
        id: drawing.id,
        name: drawing.name || found.name,
        look: look ? found.look : drawing.look,
      };
      now.current = next;
      change(next);
      viewport.fit();
      setTool("select");
      requestAnimationFrame(() => stage.current?.focus({ preventScroll: true }));
      return;
    }
    const { drawing: next, added } = withDrawing(drawing, found);
    now.current = next;
    change(next);
    setTool("select");
    setSelected(added);
    const box = roomOf(next);
    if (box) viewport.reveal(box);
  };
  const remove = (ids: Ids) => {
    change(without(drawing, ids));
    setSelected(NOTHING);
  };
  const duplicate = () => {
    const box = boxOf(drawing, selected);
    if (!box) return;
    const middle = middleOf(box);
    const { drawing: next, added } = withDrawing(
      drawing,
      copied(drawing, whole(selected)),
      {
        x: middle.x + 0.8,
        y: middle.y + 0.8,
      },
    );
    change(next);
    setSelected(added);
  };
  /** Bonds with their ends. */
  const whole = (ids: Ids) => movable(drawing, ids);
  /** Molecules that have something selected, or all of them. */
  const layOut = () => {
    const own = molecules.filter(
      ({ atoms, bonds }) =>
        !selected.size || [...atoms, ...bonds].some(({ id }) => selected.has(id)),
    );
    let next = drawing;
    for (const one of own) {
      const { atoms, bonds } = tidied(one);
      const places = new Map(atoms.map((atom) => [atom.id, atom]));
      const ways = new Map(bonds.map((bond) => [bond.id, bond]));
      next = {
        ...next,
        atoms: next.atoms.map((atom) => places.get(atom.id) ?? atom),
        bonds: next.bonds.map((bond) => ways.get(bond.id) ?? bond),
      };
    }
    change(next);
  };
  const charged = (ids: Ids, by: number) =>
    change(
      drawing.atoms
        .filter(({ id }) => ids.has(id))
        .reduce(
          (next, { id, charge }) =>
            Math.abs(charge + by) > LIMITS.charge
              ? next
              : withAtom(next, id, { charge: charge + by }),
          drawing,
        ),
    );
  const turnAround = (ids: Ids, angle: number) => {
    const box = boxOf(drawing, whole(ids));
    if (box) change(turned(drawing, whole(ids), angle, middleOf(box)));
  };
  /** Another bond at a selected atom, to go on drawing with the keyboard. */
  const grow = (id: string, order: Order) => {
    const atom = drawing.atoms.find((one) => one.id === id)!;
    const next = bondFrom(drawing, atom, ahead(atom, nextAngle(drawing, id, order)), {
      order,
    });
    const last = next.bonds.at(-1)!;
    change(next);
    setSelected(new Set([last.a === id ? last.b : last.a]));
  };
  const pickElement = (next: string) => {
    const atoms = drawing.atoms.filter(({ id }) => selected.has(id));
    if (tool === "select" && atoms.length)
      return change(
        atoms.reduce((own, { id }) => withAtom(own, id, { el: next }), drawing),
      );
    setEl(next);
    setTool("atom");
    setSelected(NOTHING);
    stage.current?.focus({ preventScroll: true });
  };

  /* ---------- Copying ---------- */

  const onCopy = (event: ClipboardEvent, cut: boolean) => {
    if (!selected.size || !event.clipboardData || inField(event.target)) return;
    event.preventDefault();
    const own = copied(drawing, whole(selected));
    event.clipboardData.setData("text/plain", smilesOf(own) ?? "");
    event.clipboardData.setData("text/html", `<p data-molecule="${keptOf(own)}"></p>`);
    if (cut) remove(selected);
  };
  const openFile = async (file: File) => {
    const found = await readFile(file).catch(() => null);
    if (found) insert(found);
    else onProblem?.(t("There is no molecule in {name}.", { name: file.name }));
  };
  const paste = (text: string, html = "") => {
    const found = (html && drawingFrom(html)) || (text && drawingFrom(text));
    if (found) insert(found);
    return Boolean(found);
  };
  const clip = useEffectEvent((event: ClipboardEvent) => {
    // The page around the editor may copy and paste things of its own.
    event.stopPropagation();
    if (event.type === "paste") {
      if (!event.clipboardData || inField(event.target)) return;
      const [file] = event.clipboardData.files;
      if (file && FILE_END.test(file.name)) {
        event.preventDefault();
        return void openFile(file);
      }
      const text = event.clipboardData.getData("text/plain");
      if (paste(text, event.clipboardData.getData("text/html"))) event.preventDefault();
      else if (text.trim()) onProblem?.(t("There is no molecule in what you pasted."));
    } else if (event.type === "beforecopy" || event.type === "beforecut") {
      // Safari only copies without selected text when it is told that it can.
      if (selected.size && !inField(event.target)) event.preventDefault();
    } else onCopy(event, event.type === "cut");
  });
  useEffect(() => {
    const element = root.current!;
    const kinds = ["copy", "cut", "paste", "beforecopy", "beforecut"];
    const listen = (event: Event) => clip(event as ClipboardEvent);
    // With no text selected, Firefox hands these to the page's body instead of the drawing.
    const fromBody = (event: Event) => {
      if (event.target === document.body && element.contains(document.activeElement))
        clip(event as ClipboardEvent);
    };
    kinds.forEach((kind) => {
      element.addEventListener(kind, listen);
      document.addEventListener(kind, fromBody);
    });
    return () =>
      kinds.forEach((kind) => {
        element.removeEventListener(kind, listen);
        document.removeEventListener(kind, fromBody);
      });
  }, []);
  /* ---------- The keyboard ---------- */

  const press = (event: ReactKeyboardEvent) => {
    const mod = isMac() ? event.metaKey : event.ctrlKey;
    const { key: name, shiftKey } = event;
    const done = (act: () => void) => {
      event.preventDefault();
      event.stopPropagation();
      act();
    };
    if (mod) {
      if (undo && name === "z" && !shiftKey) return done(undo);
      if (name === "a")
        return done(() => (setTool("select"), setSelected(allIds(drawing))));
      if (name === "d" && selected.size) return done(duplicate);
      if (name === "0") return done(viewport.fit);
      if (name === "=" || name === "+")
        return done(() => viewport.zoom(viewport.view.k * 1.25));
      if (name === "-") return done(() => viewport.zoom(viewport.view.k / 1.25));
      return;
    }
    if (event.altKey) return;
    // What someone points at counts when nothing is selected.
    const target =
      selected.size === 1
        ? [...selected][0]
        : selected.size
          ? null
          : (over.current?.id ?? null);
    const atom = drawing.atoms.find(({ id }) => id === target);
    const bond = drawing.bonds.find(({ id }) => id === target);
    const note = drawing.notes.find(({ id }) => id === target);
    if (name === "Escape") {
      // A dialog around it closes with the same key, once there is nothing left to leave.
      if (selected.size) return done(() => setSelected(NOTHING));
      if (tool !== "select") return done(() => pick("select"));
      return;
    }
    if (name === "Delete" || name === "Backspace") {
      const ids = selected.size ? selected : target ? new Set([target]) : null;
      return ids && done(() => remove(ids));
    }
    if (locked && !MOVES[name] && name !== "Tab" && name !== "0") return;
    if (name === "Enter") {
      if (atom) return done(() => setTyping({ is: "atom", id: atom.id }));
      if (note) return done(() => setTyping({ is: "note", id: note.id, at: note }));
      return;
    }
    const by = MOVES[name];
    if (by)
      return done(() => {
        if (selected.size) {
          const far = shiftKey ? 0.5 : 0.1;
          const ids = whole(selected);
          change(moved(drawing, ids, { x: by.x * far, y: by.y * far }), "keys");
        } else {
          const { x, y, k } = viewport.latest.current;
          viewport.move({ x: x - by.x * 60, y: y - by.y * 60, k });
        }
      });
    if (name === "Tab") {
      const all = [...allIds(drawing)];
      const at = selected.size === 1 ? all.indexOf([...selected][0]) : -1;
      const next = shiftKey ? (at < 0 ? -1 : at - 1) : at + 1;
      // After the last one, the next thing on the page has its turn.
      if (next < 0 || next >= all.length) return setSelected(NOTHING);
      return done(() => {
        setTool("select");
        setSelected(new Set([all[next]]));
        setSaid(saidOf(drawing, all[next]));
      });
    }
    if (/^[123]$/.test(name)) {
      const order = Number(name) as Order;
      if (atom) return done(() => grow(atom.id, order));
      if (bond)
        return done(() =>
          change({
            ...drawing,
            bonds: drawing.bonds.map((one): Bond => {
              if (one.id !== bond.id) return one;
              const { wedge: _, ...own } = one;
              return { ...own, order };
            }),
          }),
        );
      return done(() => pick((["one", "two", "three"] as const)[order - 1]));
    }
    if (name === "0") return done(viewport.fit);
    if ((name === "+" || name === "-") && (atom || selected.size))
      return done(() =>
        charged(atom ? new Set([atom.id]) : selected, name === "+" ? 1 : -1),
      );
    if (/^[a-z]$/i.test(name) && atom)
      return done(() =>
        setTyping({ is: "atom", id: atom.id, first: name.toUpperCase() }),
      );
  };

  /* ---------- The menu ---------- */

  const menu = (at: { x: number; y: number }, on: Under | null) => {
    const ids: Ids = on && !selected.has(on.id) ? new Set([on.id]) : selected;
    const mod = isMac() ? "⌘" : "Ctrl+";
    const atoms = drawing.atoms.filter(({ id }) => ids.has(id));
    const clipboard = (kind: "cut" | "copy") => () => {
      stage.current?.focus({ preventScroll: true });
      document.execCommand(kind);
    };
    const pasting: MenuItem = {
      label: t("Paste"),
      shortcut: `${mod}V`,
      onSelect: () =>
        void navigator.clipboard
          .readText()
          .then((text) => {
            if (!paste(text))
              onProblem?.(t("There is no molecule in what you pasted."));
          })
          .catch(() =>
            onProblem?.(
              t("Press {keys} to paste.", { keys: isMac() ? "⌘V" : "Ctrl+V" }),
            ),
          ),
    };
    if (locked) {
      const curves = drawing.curves.filter(({ id }) => ids.has(id));
      return showMenu({
        ...at,
        entries: [
          { label: t("Show all of it"), shortcut: "0", onSelect: viewport.fit },
          "separator",
          {
            label: t("Delete"),
            destructive: true,
            disabled: !curves.length,
            onSelect: () => remove(new Set(curves.map(({ id }) => id))),
          },
        ],
      });
    }
    if (!ids.size)
      return showMenu({
        ...at,
        entries: [
          pasting,
          {
            label: t("Select all"),
            shortcut: `${mod}A`,
            disabled: empty,
            onSelect: () => (setTool("select"), setSelected(allIds(drawing))),
          },
          "separator",
          { label: t("Lay out again"), disabled: !molecules.length, onSelect: layOut },
          { label: t("Show all of it"), shortcut: "0", onSelect: viewport.fit },
        ],
      });
    const smiles = atoms.length ? smilesOf(copied(drawing, whole(ids))) : null;
    const entries: MenuItem[] = [
      { label: t("Cut"), shortcut: `${mod}X`, onSelect: clipboard("cut") },
      { label: t("Copy"), shortcut: `${mod}C`, onSelect: clipboard("copy") },
      pasting,
      { label: t("Duplicate"), shortcut: `${mod}D`, onSelect: duplicate },
      "separator",
    ];
    if (on && (on.is === "atom" || on.is === "bond"))
      entries.push({
        label: t("Select the molecule"),
        onSelect: () => (setTool("select"), setSelected(wholeOf(drawing, on))),
      });
    if (atoms.length === 1) {
      const [atom] = atoms;
      entries.push(
        {
          label: t("Change the element…"),
          shortcut: "Enter",
          onSelect: () => setTyping({ is: "atom", id: atom.id }),
        },
        {
          label: t("Charge"),
          items: [2, 1, 0, -1, -2].map((charge) => ({
            label: charge
              ? `${Math.abs(charge) > 1 ? 2 : ""}${charge > 0 ? "+" : "−"}`
              : t("None"),
            checked: atom.charge === charge,
            onSelect: () => change(withAtom(drawing, atom.id, { charge })),
          })),
        },
        {
          label: t("Show its lone pairs"),
          checked: Boolean(atom.pairs),
          onSelect: () => change(withAtom(drawing, atom.id, { pairs: !atom.pairs })),
        },
      );
    }
    if (atoms.length > 1)
      entries.push(
        {
          label: t("Turn"),
          items: [
            {
              label: t("90° to the right"),
              onSelect: () => turnAround(ids, Math.PI / 2),
            },
            {
              label: t("90° to the left"),
              onSelect: () => turnAround(ids, -Math.PI / 2),
            },
            { label: t("Upside down"), onSelect: () => turnAround(ids, Math.PI) },
          ],
        },
        {
          label: t("Flip left to right"),
          onSelect: () => change(flipped(drawing, whole(ids), "across")),
        },
        {
          label: t("Flip top to bottom"),
          onSelect: () => change(flipped(drawing, whole(ids), "down")),
        },
        { label: t("Lay out again"), onSelect: layOut },
      );
    if (smiles)
      entries.push({
        label: t("Copy as SMILES"),
        onSelect: () => void navigator.clipboard.writeText(smiles),
      });
    entries.push("separator", {
      label: t("Delete"),
      shortcut: isMac() ? "⌫" : "Del",
      destructive: true,
      onSelect: () => remove(ids),
    });
    showMenu({ ...at, entries });
  };

  const facts = molecule && !mistakes.length ? factsOf(molecule) : null;

  return (
    <div
      ref={root}
      className="mol"
      data-plain={plain || undefined}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        const [file] = event.dataTransfer.files;
        if (!file) return;
        event.preventDefault();
        void openFile(file);
      }}
    >
      <div className="mol-body">
        <div className="mol-main">
          <div className="mol-canvas">
            <Canvas
              drawing={drawing}
              handed={handed}
              hand={{
                // Nothing can move, so there is nothing to select for.
                tool: locked && tool === "select" ? "curve" : tool,
                el,
                corners,
              }}
              selected={selected}
              viewport={viewport}
              stage={stage}
              onOutcome={outcome}
              onSelect={(ids) => {
                setTool("select");
                setSelected(ids);
              }}
              onHover={(next) => {
                over.current = next;
              }}
              onMenu={menu}
              typing={typing}
              onTyping={setTyping}
              onTyped={typed}
              bad={bad}
              good={good}
              onKeyDown={press}
              mistake={
                mistake && {
                  mistake,
                  words: (
                    <>
                      <p>
                        <b>{mistakeText(mistake)}</b> {mistakeWhy(mistake)}
                      </p>
                      <span className="mol-fixes">
                        {mistake.fixes.slice(0, 2).map((fix, n) => (
                          <button
                            key={fix.is}
                            type="button"
                            className={n ? "mol-button" : "mol-button is-primary"}
                            onClick={() => change(fixed(drawing, fix))}
                          >
                            {fixText(fix)}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="mol-button is-quiet"
                          onClick={() => setLeft(new Set([...left, key(mistake)]))}
                        >
                          {t("Leave it")}
                        </button>
                      </span>
                    </>
                  ),
                }
              }
            />
            {empty && !plain && (
              <Start lookup={lookup} onFound={insert}>
                {start}
              </Start>
            )}
            {!empty && !plain && (
              <Search
                lookup={lookup}
                placeholder={t("Add another molecule by name")}
                onFound={insert}
              />
            )}
            <Tools
              tool={locked && tool === "select" ? "curve" : tool}
              corners={corners}
              only={tools}
              onPick={pick}
              onCorners={setCorners}
            />
            {!locked && <Elements el={el} on={tool === "atom"} onPick={pickElement} />}
            {(!empty || undo !== undefined) && (
              <div className="mol-float mol-view" role="group" aria-label={t("View")}>
                {undo !== undefined && (
                  <button
                    type="button"
                    title={t("Undo")}
                    aria-label={t("Undo")}
                    disabled={!undo}
                    onClick={() => undo?.()}
                  >
                    <Undo2 aria-hidden />
                  </button>
                )}
                {!locked && (
                  <button
                    type="button"
                    title={t("Lay out again")}
                    aria-label={t("Lay out again")}
                    disabled={!molecules.length}
                    onClick={layOut}
                  >
                    <WandSparkles aria-hidden />
                  </button>
                )}
                <button
                  type="button"
                  title={t("Show all of it")}
                  aria-label={t("Show all of it")}
                  onClick={viewport.fit}
                >
                  <Maximize aria-hidden />
                </button>
              </div>
            )}
            {!empty && !plain && (
              <button
                type="button"
                className="mol-float mol-peek"
                aria-expanded={sheet}
                onClick={() => setSheet(!sheet)}
              >
                {facts ? (
                  <>
                    <Formula counts={facts.counts} charge={facts.charge} />
                    <span>{digits(facts.mass, 2)}</span>
                  </>
                ) : (
                  t("Facts and checks")
                )}
              </button>
            )}
          </div>
          {!plain && step && step.before.length + step.after.length > 0 && (
            <Amounts
              drawing={drawing}
              step={step}
              open={tableOpen ?? (amounts && !drawing.curves.length)}
              onOpen={setTableOpen}
              onChange={change}
            />
          )}
        </div>
        {!empty && !plain && (
          <div className="mol-side" data-open={sheet || undefined}>
            <button
              type="button"
              className="mol-close"
              aria-label={t("Close")}
              onClick={() => setSheet(false)}
            >
              <ChevronDown aria-hidden />
            </button>
            {steps.length > 1 && (
              <div className="mol-steps" role="group" aria-label={t("Step")}>
                {steps.map((one, n) => (
                  <button
                    key={one.arrow.id}
                    type="button"
                    aria-pressed={one === step}
                    onClick={() => {
                      setStepAt(n);
                      setSelected(NOTHING);
                    }}
                  >
                    {t("Step {number}", { number: n + 1 })}
                  </button>
                ))}
              </div>
            )}
            <Panel
              drawing={drawing}
              molecule={molecule}
              step={pointed ? null : step}
              arrow={pointed ? null : (step?.arrow ?? arrow)}
              curve={curve}
              mistakes={mistakes}
              lookup={lookup}
              look={look}
              onChange={(next, name) => {
                change(next, name);
                // Names, numbers and words take room.
                const box = roomOf(next);
                if (box) viewport.reveal(box);
              }}
              onShow={(atom) => {
                setTool("select");
                setSelected(new Set([atom]));
                setLeft(NOTHING);
                setSheet(false);
              }}
            />
          </div>
        )}
      </div>
      <p className="mol-said" role="status">
        {said}
      </p>
    </div>
  );
}
