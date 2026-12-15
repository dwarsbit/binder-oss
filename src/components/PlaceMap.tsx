import { Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  clampSpan,
  fitView,
  loadEarth,
  pathOf,
  pixelOf,
  type Earth,
  type MapView,
} from "@/lib/map";
import type { Location } from "@/lib/people";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";

/** A place on the map: where it is, and how many events it has (its dot's size). */
export interface MapPlace {
  name: string;
  location: Location;
  events: number;
  /** Drawn faded: none of its events is in the years shown. */
  faded?: boolean;
}

const radiusOf = (events: number) => 5 + Math.sqrt(Math.max(events, 0)) * 4.2;

/**
 * Places on a map of the land, lakes and rivers: dots sized by their
 * events, labelled, to click. Drag to move, scroll or the buttons to zoom.
 */
export function PlaceMap({
  places,
  selected,
  onSelect,
  height = 460,
  interactive = true,
  className,
}: {
  places: MapPlace[];
  selected?: string | null;
  onSelect?: (name: string) => void;
  height?: number;
  interactive?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [earth, setEarth] = useState<Earth | null>(null);
  const [failed, setFailed] = useState(false);
  // The view moved or zoomed by hand, for these places at this size; else all of them are shown.
  const [own, setOwn] = useState<{ key: string; view: MapView } | null>(null);
  const drag = useRef<{ x: number; y: number; view: MapView; moved: boolean } | null>(
    null,
  );
  const fitKey = `${width}x${height}:${places.map((place) => place.name).join("\n")}`;
  const fitted = useMemo(
    () =>
      width
        ? fitView(
            places.map((place) => place.location),
            width / height,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fitKey],
  );
  const view = own?.key === fitKey ? own.view : fitted;
  const setView = (next: (before: MapView | null) => MapView | null) => {
    const moved = next(view);
    if (moved) setOwn({ key: fitKey, view: moved });
  };

  useEffect(() => {
    let live = true;
    loadEarth().then(
      (loaded) => live && setEarth(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    setWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  const paths = useMemo(() => {
    if (!earth || !view || !width) return null;
    return {
      land: pathOf(earth.land, view, width, height, true),
      lakes: pathOf(earth.lakes, view, width, height, true),
      rivers: view.span < 30 ? pathOf(earth.rivers, view, width, height, false) : "",
    };
  }, [earth, view, width, height]);

  const zoom = (factor: number, at?: [number, number]) =>
    setView((before) => {
      if (!before || !width) return before;
      const span = clampSpan(before.span * factor);
      if (!at) return { ...before, span };
      // Keep the point under the pointer where it is.
      const k0 = width / before.span;
      const k1 = width / span;
      const dx = at[0] - width / 2;
      const dy = at[1] - height / 2;
      return {
        span,
        x: before.x + dx / k0 - dx / k1,
        y: before.y - dy / k0 + dy / k1,
      };
    });

  // Scrolling zooms; React's wheel listener is passive, so this one is the element's own.
  useEffect(() => {
    const element = box.current;
    if (!element || !interactive) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoom(Math.exp(event.deltaY * 0.002), [
        event.clientX - rect.left,
        event.clientY - rect.top,
      ]);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive, width, height]);

  const dots = view && width ? [...places].sort((a, b) => b.events - a.events) : [];
  // Labels go right of their dot, else left; one that would cover another is left out, and
  // shows when its dot is hovered. Busier places are labelled first.
  const labels = new Map<string, "right" | "left" | null>();
  if (view && width) {
    const taken: Array<[number, number, number, number]> = [];
    const free = (box: [number, number, number, number]) =>
      taken.every(
        ([x0, y0, x1, y1]) => box[2] < x0 || box[0] > x1 || box[3] < y0 || box[1] > y1,
      );
    for (const place of dots) {
      const [x, y] = pixelOf(place.location, view, width, height);
      const r = radiusOf(place.events);
      taken.push([x - r, y - r, x + r, y + r]);
    }
    for (const place of dots) {
      const [x, y] = pixelOf(place.location, view, width, height);
      const r = radiusOf(place.events);
      const w = place.name.length * 6.4 + 4;
      const right: [number, number, number, number] = [
        x + r + 2,
        y - 8,
        x + r + 4 + w,
        y + 6,
      ];
      const left: [number, number, number, number] = [
        x - r - 4 - w,
        y - 8,
        x - r - 2,
        y + 6,
      ];
      const side = free(right) ? right : free(left) ? left : null;
      if (side) taken.push(side);
      labels.set(place.name, side === right ? "right" : side === left ? "left" : null);
    }
  }

  return (
    <div
      ref={box}
      className={cn("mp-card", interactive && "cursor-grab", className)}
      style={{ height }}
      onPointerDown={(event) => {
        if (!interactive || !view || event.button !== 0) return;
        drag.current = { x: event.clientX, y: event.clientY, view, moved: false };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || !width) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (!start.moved && Math.hypot(dx, dy) < 4) return;
        if (!start.moved) event.currentTarget.setPointerCapture(event.pointerId);
        start.moved = true;
        const k = width / start.view.span;
        setView(() => ({
          ...start.view,
          x: start.view.x - dx / k,
          y: start.view.y + dy / k,
        }));
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
    >
      {view && width > 0 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t("Map of the places")}
        >
          {paths && (
            <>
              <path className="mp-land" fillRule="evenodd" d={paths.land} />
              <path className="mp-water" d={paths.lakes} />
              <path className="mp-river" d={paths.rivers} />
            </>
          )}
          {dots.map((place) => {
            const [x, y] = pixelOf(place.location, view, width, height);
            if (x < -40 || y < -40 || x > width + 40 || y > height + 40) return null;
            const r = radiusOf(place.events);
            const on = place.name === selected;
            return (
              <g
                key={place.name}
                className={cn("mp-place", place.faded && "faded", on && "on")}
                role={onSelect ? "button" : undefined}
                tabIndex={onSelect ? 0 : undefined}
                aria-label={place.name}
                aria-pressed={onSelect ? on : undefined}
                onClick={() => {
                  if (!drag.current?.moved) onSelect?.(place.name);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect?.(place.name);
                  }
                }}
              >
                <circle className="mp-dot" cx={x} cy={y} r={r} />
                {place.events > 1 && (
                  <text className="mp-n" x={x} y={y + 3.5}>
                    {place.events}
                  </text>
                )}
                <title>{place.name}</title>
                <text
                  className={cn("mp-lbl", !labels.get(place.name) && "hidden")}
                  x={labels.get(place.name) === "left" ? x - r - 4 : x + r + 4}
                  y={y + 4}
                  textAnchor={labels.get(place.name) === "left" ? "end" : "start"}
                >
                  {place.name}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {failed && (
        <p className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">
          {t("The map didn't load.")}
        </p>
      )}
      {interactive && (
        <div className="mp-zoom" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" aria-label={t("Zoom in")} onClick={() => zoom(1 / 1.6)}>
            <Plus className="size-3.5" aria-hidden />
          </button>
          <button type="button" aria-label={t("Zoom out")} onClick={() => zoom(1.6)}>
            <Minus className="size-3.5" aria-hidden />
          </button>
        </div>
      )}
      <div className="mp-credit">{t("Today's coastline · Natural Earth")}</div>
    </div>
  );
}
