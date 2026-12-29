import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { mainAnswer, worksIn, type DebateLink } from "@/lib/debate";
import { BOX_HEIGHT, laneMap } from "@/lib/debate-lanes";
import type { Does } from "@/lib/highlights";
import { DoesMark, doesTo, namedTimes, workLabel } from "./DebateParts";

export type DebatePick =
  { kind: "work"; path: string } | { kind: "link"; key: string } | null;

/** How wide the column of names is, which stays in view. */
const NAMES = 96;

const STANCES: Array<Does | "named"> = [
  "objects",
  "agrees",
  "builds",
  "discusses",
  "named",
];

/** What a line says, for its label's title and a screen reader. */
function linkText(link: DebateLink): string {
  const does = [...new Set(link.answers.map((answer) => answer.does))];
  return `${workLabel(link.from)}: ${[
    ...does.map((entry) => doesTo(entry, workLabel(link.to))),
    ...(link.named.length
      ? [`${workLabel(link.to)}, ${namedTimes(link.named.length)}`]
      : []),
  ].join("; ")}`;
}

/**
 * The debate as lanes: an author a row, a year with works a column, and a
 * line from each work to the ones it answers.
 */
export function DebateLanes({
  links,
  lifted,
  names,
  picked,
  onPick,
}: {
  links: DebateLink[];
  /** Nothing is marked yet: the lines with only names carry the view. */
  lifted: boolean;
  /** Each author's name in short. */
  names: Map<string, string>;
  picked: DebatePick;
  onPick: (pick: DebatePick) => void;
}) {
  const id = useId();
  const frame = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(900);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => element.clientWidth && setRoom(element.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const map = useMemo(() => laneMap(links, worksIn(links), room), [links, room]);

  // A narrow window scrolls to what you picked, clear of the names at the left.
  const pickedAt = !picked
    ? null
    : picked.kind === "work"
      ? picked.path
      : (links
          .filter((link) => link.key === picked.key)
          .map((link) => `${link.from.path}\n${link.to.path}`)[0] ?? null);
  useEffect(() => {
    const element = frame.current;
    const paths = pickedAt?.split("\n") ?? [];
    const lefts = map.works
      .filter(({ work }) => paths.includes(work.path))
      .map((box) => box.left);
    if (!element || !lefts.length) return;
    const from = Math.min(...lefts) - NAMES;
    const to = Math.max(...lefts) + map.boxWidth + 24 - element.clientWidth;
    if (element.scrollLeft > from) element.scrollLeft = from;
    else if (element.scrollLeft < to) element.scrollLeft = Math.min(to, from);
  }, [pickedAt, map]);

  const isOn = (link: DebateLink) =>
    !picked ||
    (picked.kind === "link"
      ? link.key === picked.key
      : link.from.path === picked.path || link.to.path === picked.path);
  const near = new Set(
    links.filter(isOn).flatMap((link) => [link.from.path, link.to.path]),
  );
  return (
    <div ref={frame} className="dv-scroll">
      <div className="dv-map" style={{ width: map.width, height: map.height }}>
        {map.lanes.map((lane) => (
          <div
            key={lane.name}
            className="dv-lane"
            style={{ top: lane.top, height: lane.height }}
          >
            <div className="dv-who" title={lane.name}>
              {names.get(lane.name) ?? lane.name}
              <span>{tn(lane.works, "{count} source", "{count} sources")}</span>
            </div>
          </div>
        ))}
        {map.columns.map((column) => (
          <div key={String(column.year)}>
            {column.gap !== null && (
              <span className="dv-gap" style={{ left: column.gap }} aria-hidden>
                ⋯
              </span>
            )}
            <span className="dv-year" style={{ left: column.x }}>
              {column.year ?? t("No date")}
            </span>
          </div>
        ))}
        <svg
          className="dv-lines"
          width={map.width}
          height={map.height}
          aria-hidden="true"
        >
          <defs>
            {STANCES.map((stance) => (
              <marker
                key={stance}
                id={`${id}-${stance}`}
                className={`dv-${stance}`}
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="7"
                markerHeight="7"
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M0 0.6L8 4L0 7.4z" fill="var(--dv)" />
              </marker>
            ))}
          </defs>
          {map.links.map(({ link, path }) => {
            const main = mainAnswer(link);
            const stance = main?.does ?? "named";
            const chosen = picked?.kind === "link" && picked.key === link.key;
            return (
              <g key={link.key} className={cn(`dv-${stance}`, !isOn(link) && "dim")}>
                <path
                  d={path}
                  fill="none"
                  stroke="var(--dv)"
                  strokeWidth={
                    chosen
                      ? 2.8
                      : main
                        ? 1.6
                        : lifted
                          ? 0.8 + Math.sqrt(link.named.length) * 0.36
                          : 1.2
                  }
                  strokeDasharray={
                    main?.proposed ? "5 4" : !main && !lifted ? "2 4" : undefined
                  }
                  markerEnd={`url(#${id}-${stance})`}
                />
                <path
                  d={path}
                  className="hit"
                  fill="none"
                  onClick={() =>
                    onPick(chosen ? null : { kind: "link", key: link.key })
                  }
                />
              </g>
            );
          })}
        </svg>
        {map.works.map(({ work, left, top }) => {
          const on = picked?.kind === "work" && picked.path === work.path;
          return (
            <button
              key={work.path}
              type="button"
              className={cn(
                "dv-work",
                on && "on",
                picked && !near.has(work.path) && "dim",
              )}
              style={{ left, top, width: map.boxWidth, height: BOX_HEIGHT }}
              aria-pressed={on}
              title={work.item.title}
              onClick={() => onPick(on ? null : { kind: "work", path: work.path })}
            >
              <span>{work.item.title}</span>
            </button>
          );
        })}
        {map.links.map(({ link, x, y }) => {
          const main = mainAnswer(link);
          const chosen = picked?.kind === "link" && picked.key === link.key;
          return (
            <button
              key={link.key}
              type="button"
              className={cn("dv-label", !isOn(link) && "dim", chosen && "on")}
              style={{ left: x, top: y }}
              aria-pressed={chosen}
              aria-label={linkText(link)}
              title={linkText(link)}
              onClick={() => onPick(chosen ? null : { kind: "link", key: link.key })}
            >
              {main ? (
                <DoesMark does={main.does} />
              ) : (
                <i className="dv-n">{link.named.length}</i>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
