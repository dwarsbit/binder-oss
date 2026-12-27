import {
  layoutOf,
  written,
  type Paint,
  type Part,
  type Plan,
  type Style,
  type Words,
} from "@scholarkit/chart";
import { t } from "@scholarkit/i18n";
import { svgOf } from "@scholarkit/plots";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { digitsOf } from "./Numbers";

/** The page's font is this much wider than the one the widths are of. */
const WIDER = 1.04;
const TEXT = 12.5;

const PAINT = {
  ink: "var(--foreground)",
  quiet: "var(--muted-foreground)",
  grid: "var(--border)",
  paper: "var(--card, var(--background))",
};
const paintOf = (dark: boolean): Paint => ({ ...PAINT, dark });

const DARK_DEVICE = "(prefers-color-scheme: dark)";
/** The apps set a class. A student's page follows the device, and says so in its CSS. */
const isDark = () => {
  const root = document.documentElement;
  return (
    root.classList.contains("dark") ||
    (getComputedStyle(root).colorScheme === "light dark" &&
      matchMedia(DARK_DEVICE).matches)
  );
};

/** Whether the page is dark now. */
export function useDark(): boolean {
  const [dark, setDark] = useState(isDark);
  useLayoutEffect(() => {
    const look = () => setDark(isDark());
    look();
    const watcher = new MutationObserver(look);
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    const device = matchMedia(DARK_DEVICE);
    device.addEventListener("change", look);
    return () => {
      watcher.disconnect();
      device.removeEventListener("change", look);
    };
  }, []);
  return dark;
}

/** The chart on the page, as wide as there is room. Pointing at a part of it tells its numbers. */
export function Picture({
  plan,
  style,
  words,
  height,
  rowsAre,
  onRows,
}: {
  plan: Plan;
  style: Style;
  words: Words;
  /** Fits its width without it. */
  height?: number;
  /** What the rows of the table are, such as “Items”. */
  rowsAre?: string;
  /** Someone clicked a part: the rows it stands for. */
  onRows?: (rows: number[]) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const dark = useDark();
  const [width, setWidth] = useState(640);
  const [over, setOver] = useState<{ part: Part; x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => setWidth(Math.max(180, Math.round(element.clientWidth)));
    if (element.clientWidth) measure();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  const tall = height ?? Math.round(Math.min(440, Math.max(250, width * 0.56)));
  const drawn = useMemo(
    () =>
      layoutOf(
        plan,
        style,
        { width, height: tall, size: TEXT, face: "sans", wider: WIDER },
        paintOf(dark),
        words,
      ),
    [plan, style, width, tall, dark, words],
  );
  const inside = useMemo(
    () => svgOf(drawn.marks, { ...drawn, color: PAINT.paper }, `${id}area`),
    [drawn, id],
  );

  const partAt = (event: React.PointerEvent | React.MouseEvent) => {
    const { left, top } = box.current!.getBoundingClientRect();
    const [x, y] = [event.clientX - left, event.clientY - top];
    let best: Part | null = null;
    let least = Infinity;
    for (const spot of drawn.spots) {
      if (x < spot.left || x > spot.right || y < spot.top || y > spot.bottom) continue;
      const away = Math.hypot(
        x - (spot.left + spot.right) / 2,
        y - (spot.top + spot.bottom) / 2,
      );
      if (away < least) [best, least] = [spot.part, away];
    }
    return best && { part: best, x, y };
  };

  return (
    <div
      ref={box}
      className="cht-picture"
      style={{ height: tall }}
      data-over={over !== null || undefined}
      onPointerMove={(event) => setOver(partAt(event))}
      onPointerLeave={() => setOver(null)}
      onClick={(event) => {
        const found = partAt(event);
        if (found) onRows?.(found.part.rows);
      }}
    >
      <svg
        width={width}
        height={tall}
        role="img"
        aria-label={plan.alt}
        fontSize={TEXT}
        dangerouslySetInnerHTML={{ __html: inside }}
      />
      {over && (
        <div
          className="cht-tip"
          aria-hidden
          data-left={over.x > width * 0.6 || undefined}
          style={{ left: over.x, top: over.y }}
        >
          <PartWords
            part={over.part}
            plan={plan}
            style={style}
            rowsAre={rowsAre ?? t("Rows")}
            color={drawn.colors[over.part.color % drawn.colors.length]}
          />
        </div>
      )}
    </div>
  );
}

function PartWords({
  part,
  plan,
  style,
  rowsAre,
  color,
}: {
  part: Part;
  plan: Plan;
  style: Style;
  rowsAre: string;
  color: string;
}) {
  const digits = digitsOf(plan);
  const say = (value: number) => written(value, style.numbers, digits);
  const { summary, group, series, rows, value, x } = part;
  const name = [group, series].filter(Boolean).join(", ");
  const facts: Array<[string, string]> = [];
  if (x !== undefined) {
    facts.push(
      [plan.across.label, written(x, style.numbers, 3)],
      [plan.up.label, written(value, style.numbers, 3)],
      [t("Row"), String(rows[0] + 1)],
    );
  } else if (!summary) facts.push([rowsAre, written(value, style.numbers, 0)]);
  else if (summary.n === 1) facts.push([plan.up.label, say(value)]);
  else
    facts.push(
      ["n", written(summary.n, style.numbers, 0)],
      [t("Mean"), say(summary.mean)],
      ...(summary.sd === null
        ? []
        : [[t("SD"), say(summary.sd)] satisfies [string, string]]),
      [t("Median"), say(summary.median)],
    );
  return (
    <>
      {name && (
        <b>
          <i style={{ background: color }} />
          {name}
        </b>
      )}
      {facts.map(([what, own]) => (
        <span key={what}>
          <em>{what}</em> {own}
        </span>
      ))}
    </>
  );
}
