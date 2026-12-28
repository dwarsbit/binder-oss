import {
  altOf,
  drawn,
  formulaRuns,
  type Count,
  type Drawing,
  type Handed,
  type Inks,
  type Run,
} from "@scholarkit/molecule";
import { svgOf } from "@scholarkit/plots";
import { useId, useMemo } from "react";

/** The colors of the page, so that a drawing follows dark mode. */
export const ON_SCREEN: Inks = {
  ink: "var(--foreground)",
  quiet: "var(--muted-foreground)",
  curve: "var(--mol-curve, var(--tint))",
  paper: "var(--background)",
  atoms: Object.fromEntries(
    ["O", "N", "S", "P", "F", "Cl", "Br", "I"].map((el) => [
      el,
      `var(--mol-${el.toLowerCase()})`,
    ]),
  ),
};
/** The letters that the widths in the engine are of. */
export const FACE = "Arial, 'Liberation Sans', Helvetica, sans-serif";

/** Everything in a drawing as the inside of an SVG, with `unit` pixels to a bond. */
export function useMarks(
  drawing: Drawing,
  { handed, unit }: { handed?: Handed; unit?: number } = {},
) {
  const id = useId();
  return useMemo(() => {
    const own = drawn(drawing, { inks: ON_SCREEN, handed, unit });
    const { x, y, width, height } = own.box;
    const area = { left: x, top: y, right: x + width, bottom: y + height };
    return { ...own, html: svgOf(own.marks, { width, height, area }, `${id}mol`) };
  }, [drawing, handed, unit, id]);
}

/** A drawing on the page, as large as there is room but not larger than `most` pixels to a bond. */
export function Picture({
  drawing,
  handed,
  width,
  height,
  most = 40,
  label,
}: {
  drawing: Drawing;
  handed?: Handed;
  width: number;
  height: number;
  most?: number;
  /** What is in it, for who can't see it. Empty where the words beside it say so. */
  label?: string;
}) {
  const { html, box, unit } = useMarks(drawing, { handed });
  const own = label ?? altOf(drawing);
  const scale = Math.min(
    most / unit,
    width / (box.width + 2),
    height / (box.height + 2),
  );
  return (
    <svg
      className="mol-picture"
      width={Math.ceil((box.width + 2) * scale)}
      height={Math.ceil((box.height + 2) * scale)}
      viewBox={`${box.x - 1} ${box.y - 1} ${box.width + 2} ${box.height + 2}`}
      fontFamily={FACE}
      {...(own ? { role: "img", "aria-label": own } : { "aria-hidden": true })}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function Runs({ runs }: { runs: readonly Run[] }) {
  return runs.map(({ text, is }, n) =>
    is === "sub" ? (
      <sub key={n}>{text}</sub>
    ) : is === "sup" ? (
      <sup key={n}>{text}</sup>
    ) : (
      <span key={n}>{text}</span>
    ),
  );
}
export const Formula = ({
  counts,
  charge = 0,
}: {
  counts: Count[];
  charge?: number;
}) => (
  <span className="mol-formula">
    <Runs runs={formulaRuns(counts, charge)} />
  </span>
);
