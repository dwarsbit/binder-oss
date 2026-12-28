// Moving and zooming the canvas.

import type { Box, Point } from "@scholarkit/molecule";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

/** The canvas moved by x and y pixels, with k pixels to a bond. */
export interface View extends Point {
  k: number;
}
interface Size {
  width: number;
  height: number;
}

/** How long a bond is at the start. */
const LIFE = 60;
const LEAST = 6;
const MOST = 240;
const clamp = (k: number) => Math.min(MOST, Math.max(LEAST, k));

/** In a narrow window (see molecule.css) the tools are under the canvas, not on it. */
const NARROW = 720;
const roomOf = (width: number) =>
  width <= NARROW
    ? { left: 22, top: 70, right: 22, bottom: 54 }
    : { left: 100, top: 84, right: 48, bottom: 92 };

/** The view with all of a box in it, not larger than at the start. */
export function viewOf(box: Box | null, { width, height }: Size): View {
  const { left, top, right, bottom } = roomOf(width);
  const room = {
    width: Math.max(60, width - left - right),
    height: Math.max(60, height - top - bottom),
  };
  const middle = { x: left + room.width / 2, y: top + room.height / 2 };
  if (!box) return { ...middle, k: LIFE };
  // Letters stick out around the middles of the atoms.
  const [w, h] = [box.width + 1, box.height + 1];
  const k = clamp(Math.min(LIFE, room.width / w, room.height / h));
  return {
    k,
    x: Math.round(middle.x - (box.x + box.width / 2) * k),
    y: Math.round(middle.y - (box.y + box.height / 2) * k),
  };
}

export function zoomed({ x, y, k }: View, to: number, at: Point): View {
  const next = clamp(to);
  const change = next / k;
  return { k: next, x: at.x - (at.x - x) * change, y: at.y - (at.y - y) * change };
}

export interface Viewport {
  view: View;
  /** The latest view, for code that runs between renders. */
  latest: RefObject<View>;
  /** The place in the drawing under a point of the window. */
  at: (event: { clientX: number; clientY: number }) => Point;
  /** The middle of what is in view. */
  middle: () => Point;
  move: (view: View) => void;
  fit: () => void;
  zoom: (to: number, at?: Point) => void;
  /** Fits the drawing when this box isn't in view. */
  reveal: (box: Box) => void;
}

/**
 * It starts with the whole drawing in view, and after that only moves when someone moves it, so
 * what they draw doesn't slide away.
 */
export function useViewport(
  ref: RefObject<HTMLElement | null>,
  bounds: () => Box | null,
): Viewport {
  const [view, setView] = useState<View>({ x: 0, y: 0, k: LIFE });
  const latest = useRef(view);
  const known = useRef<Size | null>(null);
  const own = useRef(bounds);
  useEffect(() => {
    own.current = bounds;
  });

  const move = useCallback((next: View) => {
    latest.current = next;
    setView(next);
  }, []);
  /** The view and the drawing it was fitted to, until one of them changes. */
  const fitted = useRef<{ view: View; box: string } | null>(null);
  const fit = useCallback(() => {
    if (!known.current) return;
    const box = own.current();
    const next = viewOf(box, known.current);
    fitted.current = { view: next, box: JSON.stringify(box) };
    move(next);
  }, [move]);
  const zoom = useCallback(
    (to: number, at?: Point) => {
      const { width, height } = known.current ?? { width: 0, height: 0 };
      move(zoomed(latest.current, to, at ?? { x: width / 2, y: height / 2 }));
    },
    [move],
  );
  const reveal = useCallback(
    (box: Box) => {
      if (!known.current) return;
      const { x, y, k } = latest.current;
      const { width, height } = known.current;
      const room = roomOf(width);
      const seen =
        x + box.x * k > room.left / 2 &&
        y + box.y * k > room.top / 2 &&
        x + (box.x + box.width) * k < width - room.right / 2 &&
        y + (box.y + box.height) * k < height - room.bottom / 2;
      if (!seen) fit();
    },
    [fit],
  );

  useEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    const measured = ({ width, height }: Size) => {
      if (!width || !height) return;
      const before = known.current;
      known.current = { width, height };
      const box = own.current();
      const { view: as, box: of } = fitted.current ?? {};
      if (!before || (as === latest.current && of === JSON.stringify(box)))
        return fit();
      // A panel that opens beside or under it: what someone is drawing stays where it is, or
      // moves just enough to stay in sight.
      if (!box) return;
      const { x, y, k } = latest.current;
      const { right, bottom } = roomOf(width);
      const by = {
        x: Math.min(0, width - right - (x + (box.x + box.width) * k)),
        y: Math.min(0, height - bottom - (y + (box.y + box.height) * k)),
      };
      if (width >= before.width) by.x = 0;
      if (height >= before.height) by.y = 0;
      if (by.x || by.y) move({ k, x: x + by.x, y: y + by.y });
    };
    const watch = new ResizeObserver(([entry]) => measured(entry.contentRect));
    watch.observe(stage);
    // React's own wheel listener can't stop the page from scrolling.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const lines = event.deltaMode === 1 ? 16 : 1;
      const [dx, dy] = [event.deltaX * lines, event.deltaY * lines];
      const { x, y, k } = latest.current;
      if (event.ctrlKey || event.metaKey) {
        const rect = stage.getBoundingClientRect();
        // One notch of a mouse wheel is a step, not a leap.
        const by = Math.exp(-Math.max(-40, Math.min(40, dy)) * 0.01);
        zoom(k * by, { x: event.clientX - rect.left, y: event.clientY - rect.top });
      } else if (event.shiftKey && !dx) move({ x: x - dy, y, k });
      else move({ x: x - dx, y: y - dy, k });
    };
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => {
      watch.disconnect();
      stage.removeEventListener("wheel", wheel);
    };
  }, [ref, fit, move, zoom]);

  const at = useCallback(
    (event: { clientX: number; clientY: number }): Point => {
      const rect = ref.current?.getBoundingClientRect();
      const { x, y, k } = latest.current;
      return {
        x: (event.clientX - (rect?.left ?? 0) - x) / k,
        y: (event.clientY - (rect?.top ?? 0) - y) / k,
      };
    },
    [ref],
  );
  const middle = useCallback((): Point => {
    const { width, height } = known.current ?? { width: 0, height: 0 };
    const { x, y, k } = latest.current;
    return { x: (width / 2 - x) / k, y: (height / 2 - y) / k };
  }, []);

  return useMemo(
    () => ({ view, latest, at, middle, move, fit, zoom, reveal }),
    [view, at, middle, move, fit, zoom, reveal],
  );
}
