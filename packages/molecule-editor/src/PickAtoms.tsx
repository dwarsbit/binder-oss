import type { Drawing, Handed } from "@scholarkit/molecule";
import { t } from "@scholarkit/i18n";
import type { CSSProperties } from "react";
import { FACE, useMarks } from "./Picture";
import { saidOf } from "./words";

/** How an atom shows: chosen, or right or wrong after it was checked. */
export type PickLook = "on" | "good" | "bad";

/**
 * A molecule with a button on each atom, to point some of them out. Each button says which atom it
 * is, so it works with the keyboard and with a screen reader as well.
 */
export function PickAtoms({
  drawing,
  handed,
  picked,
  letters,
  label,
  most = 46,
  onPick,
}: {
  drawing: Drawing;
  handed?: Handed;
  picked: ReadonlyMap<string, PickLook>;
  /** What stands at a chosen atom, such as R. */
  letters?: ReadonlyMap<string, string>;
  label: string;
  /** Pixels to a bond, where there is room. */
  most?: number;
  /** Without it, the atoms can't be chosen. */
  onPick?: (id: string) => void;
}) {
  const { html, box, unit } = useMarks(drawing, { handed });
  // Room for the rings around the outer atoms, and for their letters.
  const edge = unit * 0.6;
  const [x, y] = [box.x - edge, box.y - edge];
  const [width, height] = [box.width + 2 * edge, box.height + 2 * edge];
  const place = (atom: { x: number; y: number }): CSSProperties => ({
    left: `${(((atom.x * unit - x) / width) * 100).toFixed(3)}%`,
    top: `${(((atom.y * unit - y) / height) * 100).toFixed(3)}%`,
    width: `${(((unit * 0.76) / width) * 100).toFixed(3)}%`,
  });
  return (
    <div
      className="mol-atoms"
      role="group"
      aria-label={label}
      style={{ width: (width / unit) * most, aspectRatio: `${width} / ${height}` }}
    >
      <svg
        className="mol-picture"
        viewBox={`${x} ${y} ${width} ${height}`}
        fontFamily={FACE}
        aria-hidden
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {drawing.atoms.map((atom) => {
        const look = picked.get(atom.id);
        const letter = letters?.get(atom.id);
        if (atom.el === "H" || (!onPick && !look)) return null;
        const name = saidOf(drawing, atom.id);
        return (
          <button
            key={atom.id}
            type="button"
            style={place(atom)}
            data-look={look}
            disabled={!onPick}
            aria-pressed={look !== undefined}
            aria-label={
              letter ? t("{atom}: {side}", { atom: name, side: letter }) : name
            }
            onClick={() => onPick?.(atom.id)}
          >
            {letter && <span aria-hidden>{letter}</span>}
          </button>
        );
      })}
    </div>
  );
}
