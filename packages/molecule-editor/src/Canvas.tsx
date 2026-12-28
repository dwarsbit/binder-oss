import {
  alongCurve,
  boxOf,
  curveWay,
  graphOf,
  labelOf,
  noteBox,
  SIZES,
  type Drawing,
  type Handed,
  type Ids,
  type Mistake,
  type Point,
} from "@scholarkit/molecule";
import { t } from "@scholarkit/i18n";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  pressed,
  turning,
  under,
  type Drag,
  type Hand,
  type Outcome,
  type Shown,
  type Under,
} from "./gestures";
import { FACE, useMarks } from "./Picture";
import type { Viewport } from "./viewport";

/** A press that moves less than this is a click, in pixels. */
const FAR = 4;
/** How far off a press may be, in pixels. */
const reach = (type: string) => (type === "touch" ? 20 : 9);

/** What someone is typing on the canvas: the letters of an atom, or a few words. */
export type Typing =
  { is: "atom"; id: string; first?: string } | { is: "note"; id?: string; at: Point };

export interface CanvasProps {
  drawing: Drawing;
  handed: (drawing: Drawing) => Handed;
  hand: Omit<Hand, "drawing" | "selected" | "wide">;
  selected: Ids;
  viewport: Viewport;
  stage: RefObject<HTMLDivElement | null>;
  onOutcome: (outcome: Outcome) => void;
  onSelect: (selected: Ids) => void;
  onHover: (over: Under | null) => void;
  onMenu: (at: { x: number; y: number }, on: Under | null) => void;
  typing: Typing | null;
  onTyping: (typing: Typing | null) => void;
  onTyped: (typing: Typing, text: string) => void;
  /** Atoms with something wrong, or right, such as in an answer. */
  bad?: Ids;
  good?: Ids;
  /** A mistake to explain at its atom. */
  mistake?: { mistake: Mistake; words: ReactNode } | null;
  onKeyDown: (event: React.KeyboardEvent) => void;
  children?: ReactNode;
}

export function Canvas({
  drawing: own,
  handed,
  hand,
  selected,
  viewport,
  stage,
  onOutcome,
  onSelect,
  onHover,
  onMenu,
  typing,
  onTyping,
  onTyped,
  bad,
  good,
  mistake,
  onKeyDown,
  children,
}: CanvasProps) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [over, setOver] = useState<Under | null>(null);
  const [panning, setPanning] = useState(false);
  const { track, fingers } = useDrag(viewport, setShown);
  const space = useRef(false);
  const { view } = viewport;
  const drawing = shown?.drawing ?? own;
  const chosen = shown?.selected ?? selected;

  const look = useMemo(() => handed(drawing), [handed, drawing]);
  const { html } = useMarks(drawing, { handed: look, unit: view.k });

  const hover = (next: Under | null) => {
    if (next?.id === over?.id) return;
    setOver(next);
    onHover(next);
  };
  const press = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (fingers(event)) return;
    const middle = event.button === 1 || (event.button === 0 && space.current);
    if (event.button !== 0 && !middle) return;
    // The browser would start to select the text around the canvas.
    event.preventDefault();
    if (typing) (document.activeElement as HTMLElement | null)?.blur();
    stage.current?.focus({ preventScroll: true });
    if (middle) {
      const from = { ...viewport.latest.current };
      const { clientX, clientY } = event;
      setPanning(true);
      track(event, {
        raw: (now) =>
          viewport.move({
            k: from.k,
            x: from.x + now.clientX - clientX,
            y: from.y + now.clientY - clientY,
          }),
        end: () => setPanning(false),
      });
      return;
    }
    const wide = reach(event.pointerType) / viewport.latest.current.k;
    const drag = pressed(
      { ...hand, drawing: own, selected, wide },
      viewport.at(event),
      event,
    );
    track(event, { drag, done: onOutcome });
  };

  const box = useMemo(() => {
    const atoms = own.atoms.filter(({ id }) => selected.has(id)).length;
    return atoms > 1 ? boxOf(own, selected) : null;
  }, [own, selected]);
  const wrong = mistake && drawing.atoms.find(({ id }) => id === mistake.mistake.atom);

  return (
    <div
      ref={stage}
      className="mol-stage"
      role="application"
      aria-label={t("Drawing")}
      tabIndex={0}
      data-tool={hand.tool}
      data-over={(over && hand.tool === "select") || undefined}
      data-panning={panning || undefined}
      style={{
        backgroundPosition: `${view.x}px ${view.y}px`,
        backgroundSize: `${gridOf(view.k)}px ${gridOf(view.k)}px`,
      }}
      onPointerDown={press}
      onPointerMove={(event) => {
        if (shown || event.pointerType === "touch") return;
        hover(under(own, viewport.at(event), reach(event.pointerType) / view.k));
      }}
      onPointerLeave={() => !shown && hover(null)}
      onDoubleClick={(event) => {
        if (hand.tool !== "select") return;
        const found = under(own, viewport.at(event), 9 / view.k);
        if (found?.is === "atom") onTyping({ is: "atom", id: found.id });
        const note = own.notes.find(({ id }) => id === found?.id);
        if (note) onTyping({ is: "note", id: note.id, at: note });
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        const found = under(own, viewport.at(event), 9 / view.k);
        if (found && !selected.has(found.id)) onSelect(new Set([found.id]));
        onMenu({ x: event.clientX, y: event.clientY }, found);
      }}
      onKeyDown={(event) => {
        if (event.key === " ") {
          space.current = true;
          event.preventDefault();
        } else onKeyDown(event);
      }}
      onKeyUp={(event) => {
        if (event.key === " ") space.current = false;
      }}
      onBlur={() => {
        space.current = false;
      }}
    >
      <svg className="mol-svg" fontFamily={FACE} aria-hidden>
        <g transform={`translate(${view.x} ${view.y})`}>
          <Marked drawing={drawing} ids={good} className="mol-good" k={view.k} />
          <Marked drawing={drawing} ids={bad} className="mol-bad" k={view.k} />
          <Marked drawing={drawing} ids={chosen} className="mol-chosen" k={view.k} />
          <Marked
            drawing={drawing}
            ids={useOne(shown ? shown.target : over)}
            className="mol-over"
            k={view.k}
          />
          {wrong && !shown && (
            <circle
              className="mol-wrong"
              cx={wrong.x * view.k}
              cy={wrong.y * view.k}
              r={0.36 * view.k}
            />
          )}
          <g dangerouslySetInnerHTML={{ __html: html }} />
          {shown?.marquee && (
            <rect
              className="mol-marquee"
              x={shown.marquee.x * view.k}
              y={shown.marquee.y * view.k}
              width={shown.marquee.width * view.k}
              height={shown.marquee.height * view.k}
            />
          )}
        </g>
      </svg>
      {box && !shown && hand.tool === "select" && (
        <button
          type="button"
          className="mol-turn"
          tabIndex={-1}
          aria-label={t("Turn")}
          title={t("Turn")}
          style={{
            left: view.x + (box.x + box.width / 2) * view.k,
            top: view.y + (box.y - 0.6) * view.k - 18,
          }}
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
            const start = viewport.at(event);
            track(event, {
              drag: turning(own, selected, middle, start),
              done: onOutcome,
            });
          }}
        />
      )}
      {shown?.tip && <output className="mol-count">{shown.tip}</output>}
      {typing && (
        <TypeBox
          key={"id" in typing && typing.id ? typing.id : "new"}
          drawing={own}
          typing={typing}
          viewport={viewport}
          onDone={(text) => {
            onTyping(null);
            if (text !== null) onTyped(typing, text);
          }}
        />
      )}
      {wrong && !shown && !typing && (
        <div
          className="mol-wrong-words"
          role="group"
          aria-label={t("Check")}
          style={{
            left: `clamp(10px, ${view.x + wrong.x * view.k - 60}px, calc(100% - 330px))`,
            top: `min(${view.y + (wrong.y + 0.5) * view.k + 6}px, calc(100% - 150px))`,
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          {mistake.words}
        </div>
      )}
      {children}
    </div>
  );
}

/** The dots behind the drawing keep a distance that is easy on the eyes. */
function gridOf(k: number): number {
  let own = k / 2;
  while (own < 16) own *= 2;
  while (own > 40) own /= 2;
  return own;
}

const NOTHING: Ids = new Set();
function useOne(one: Under | null | undefined): Ids {
  const id = one?.id;
  return useMemo(() => (id ? new Set([id]) : NOTHING), [id]);
}

/** A soft shape under atoms, bonds and the rest, to show what is meant. */
function Marked({
  drawing,
  ids,
  className,
  k,
}: {
  drawing: Drawing;
  ids: Ids | undefined;
  className: string;
  k: number;
}) {
  if (!ids?.size) return null;
  const { atoms } = graphOf(drawing);
  const way = (points: readonly Point[]) =>
    points.map(({ x, y }) => `${x * k},${y * k}`).join(" ");
  return (
    <g className={className}>
      {drawing.bonds.map(({ id, a, b }) =>
        ids.has(id) ? (
          <polyline
            key={id}
            points={way([atoms.get(a)!, atoms.get(b)!])}
            strokeWidth={0.34 * k}
          />
        ) : null,
      )}
      {drawing.atoms.map(({ id, x, y }) =>
        ids.has(id) ? <circle key={id} cx={x * k} cy={y * k} r={0.3 * k} /> : null,
      )}
      {drawing.arrows.map(({ id, from, to }) =>
        ids.has(id) ? (
          <polyline key={id} points={way([from, to])} strokeWidth={0.4 * k} />
        ) : null,
      )}
      {drawing.curves.map((curve) => {
        const points = ids.has(curve.id) && curveWay(drawing, curve, 1);
        return points ? (
          <polyline
            key={curve.id}
            points={way(alongCurve(points))}
            strokeWidth={0.26 * k}
          />
        ) : null;
      })}
      {drawing.notes.map((note) => {
        if (!ids.has(note.id)) return null;
        const { x, y, width, height } = noteBox(note, drawing.look.style);
        return (
          <rect
            key={note.id}
            x={(x - 0.1) * k}
            y={(y - 0.05) * k}
            width={(width + 0.2) * k}
            height={(height + 0.1) * k}
            rx={5}
          />
        );
      })}
    </g>
  );
}

/** A field at an atom or in the open. Enter keeps what is in it, Escape doesn't. */
function TypeBox({
  drawing,
  typing,
  viewport: { view },
  onDone,
}: {
  drawing: Drawing;
  typing: Typing;
  viewport: Viewport;
  onDone: (text: string | null) => void;
}) {
  const isAtom = typing.is === "atom";
  const atom = isAtom ? drawing.atoms.find(({ id }) => id === typing.id) : null;
  const note = isAtom ? null : drawing.notes.find(({ id }) => id === typing.id);
  const [text, setText] = useState(
    (isAtom && typing.first) ||
      (atom ? (atom.el === "C" ? "" : atom.el) : (note?.text ?? "")),
  );
  const field = useRef<HTMLTextAreaElement>(null);
  const closed = useRef(false);
  const done = (value: string | null) => {
    if (closed.current) return;
    closed.current = true;
    onDone(value);
  };
  useEffect(() => {
    const element = field.current!;
    element.focus({ preventScroll: true });
    // The letter that opened it stays; words that were there are ready to be typed over.
    if (isAtom && typing.first) element.setSelectionRange(1, 1);
    else element.select();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  }, []);

  const wrong = isAtom && text.trim() !== "" && labelOf(text) === null;
  const at = atom ?? note ?? (isAtom ? { x: 0, y: 0 } : typing.at);
  const lines = text.split("\n");
  const size = Math.max(
    13,
    (SIZES[drawing.look.style].letters / SIZES[drawing.look.style].bond) * view.k,
  );
  return (
    <div
      className="mol-type"
      style={{ left: view.x + at.x * view.k, top: view.y + at.y * view.k }}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
    >
      <textarea
        ref={field}
        rows={lines.length}
        cols={Math.max(3, ...lines.map((line) => line.length + 1))}
        value={text}
        maxLength={isAtom ? 8 : 200}
        aria-label={isAtom ? t("Element or group") : t("Text")}
        aria-invalid={wrong}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        style={{ fontFamily: FACE, fontSize: size }}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => done(wrong ? null : text)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") done(null);
          else if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (!wrong) done(text);
          }
        }}
      />
      {wrong && (
        <p role="status">
          {t("{text} isn’t an element or a group that Molecule knows.", {
            text: text.trim(),
          })}
        </p>
      )}
    </div>
  );
}

type Tracked =
  | { drag: Drag; done: (outcome: Outcome) => void }
  | { raw: (event: PointerEvent) => void; end: () => void };

/** Follows a pointer from press to release, and lets two fingers move and zoom the canvas. */
function useDrag(viewport: Viewport, setShown: (shown: Shown | null) => void) {
  const stop = useRef<(() => void) | null>(null);
  const touches = useRef(new Map<number, Point>());
  useEffect(() => () => stop.current?.(), []);

  const track = useCallback(
    (event: ReactPointerEvent, what: Tracked) => {
      stop.current?.();
      const { pointerId, clientX, clientY } = event;
      let went = false;
      let latest: PointerEvent | null = null;
      let waiting = 0;
      const apply = () => {
        waiting = 0;
        if (!latest) return;
        if ("raw" in what) what.raw(latest);
        else setShown(what.drag.move(viewport.at(latest), latest));
      };
      const move = (now: PointerEvent) => {
        if (now.pointerId !== pointerId) return;
        if (!went && Math.hypot(now.clientX - clientX, now.clientY - clientY) < FAR)
          return;
        went = true;
        latest = now;
        // A mouse can move more often than the screen shows.
        waiting ||= requestAnimationFrame(apply);
      };
      const up = (now: PointerEvent) => {
        if (now.pointerId !== pointerId) return;
        end();
        if ("drag" in what) what.done(what.drag.done(viewport.at(now), went, now));
      };
      const lost = (now: PointerEvent) => {
        if (now.pointerId === pointerId) end();
      };
      const key = (now: KeyboardEvent) => {
        if (now.key === "Escape" && went) {
          now.preventDefault();
          now.stopImmediatePropagation();
          end();
        } else if (
          ["Shift", "Control", "Meta"].includes(now.key) &&
          latest &&
          "drag" in what
        )
          // Holding a key changes the drag at once, not at the next move.
          setShown(what.drag.move(viewport.at(latest), now));
      };
      const end = () => {
        cancelAnimationFrame(waiting);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", lost);
        window.removeEventListener("keydown", key, true);
        window.removeEventListener("keyup", key, true);
        stop.current = null;
        setShown(null);
        if ("end" in what) what.end();
      };
      stop.current = end;
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", lost);
      window.addEventListener("keydown", key, true);
      window.addEventListener("keyup", key, true);
    },
    [viewport, setShown],
  );

  /** True when this press is a second finger: what the first one did stops. */
  const fingers = useCallback(
    (event: ReactPointerEvent) => {
      if (event.pointerType !== "touch") return false;
      const all = touches.current;
      all.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (all.size === 1) {
        const lift = (now: PointerEvent) => {
          all.delete(now.pointerId);
          if (all.size) return;
          window.removeEventListener("pointerup", lift);
          window.removeEventListener("pointercancel", lift);
        };
        window.addEventListener("pointerup", lift);
        window.addEventListener("pointercancel", lift);
        return false;
      }
      if (all.size > 2) return true;
      stop.current?.();
      const spread = () => {
        const [a, b] = [...all.values()] as [Point, Point];
        return {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          apart: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        };
      };
      const rect = event.currentTarget.getBoundingClientRect();
      let before = spread();
      const move = (now: PointerEvent) => {
        if (!all.has(now.pointerId) || all.size !== 2) return;
        all.set(now.pointerId, { x: now.clientX, y: now.clientY });
        const next = spread();
        const { x, y, k } = viewport.latest.current;
        viewport.move({ x: x + next.x - before.x, y: y + next.y - before.y, k });
        viewport.zoom((k * next.apart) / before.apart, {
          x: next.x - rect.left,
          y: next.y - rect.top,
        });
        before = next;
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
      return true;
    },
    [viewport],
  );
  return { track, fingers };
}
