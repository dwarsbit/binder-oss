import { GROUPS, labelOf, wordRuns } from "@scholarkit/molecule";
import { t } from "@scholarkit/i18n";
import {
  CircleMinus,
  CirclePlus,
  Ellipsis,
  Eraser,
  MousePointer2,
  MoveRight,
  Type,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Tool } from "./gestures";
import { BondIcon } from "./icons";
import { Runs } from "./Picture";

interface One {
  tool: Tool;
  name: string;
  icon: ReactNode;
}
const tools = (): One[][] => [
  [{ tool: "select", name: t("Select and move"), icon: <MousePointer2 aria-hidden /> }],
  [
    { tool: "one", name: t("Single bond"), icon: BondIcon.one },
    { tool: "two", name: t("Double bond"), icon: BondIcon.two },
    { tool: "three", name: t("Triple bond"), icon: BondIcon.three },
    { tool: "up", name: t("Bond towards you"), icon: BondIcon.up },
    { tool: "down", name: t("Bond away from you"), icon: BondIcon.down },
    { tool: "chain", name: t("Chain"), icon: BondIcon.chain },
  ],
  [
    { tool: "benzene", name: t("Benzene ring"), icon: BondIcon.benzene },
    { tool: "ring", name: t("Ring"), icon: BondIcon.ring },
  ],
  [
    { tool: "plus", name: t("Charge up"), icon: <CirclePlus aria-hidden /> },
    { tool: "minus", name: t("Charge down"), icon: <CircleMinus aria-hidden /> },
    { tool: "pairs", name: t("Lone pairs"), icon: BondIcon.pairs },
    { tool: "curve", name: t("Curved arrow"), icon: BondIcon.curve },
    { tool: "arrow", name: t("Reaction arrow"), icon: <MoveRight aria-hidden /> },
    { tool: "text", name: t("Text or plus"), icon: <Type aria-hidden /> },
  ],
  [{ tool: "erase", name: t("Erase"), icon: <Eraser aria-hidden /> }],
];

const RINGS = [3, 4, 5, 6, 7, 8];

export function Tools({
  tool,
  corners,
  only,
  onPick,
  onCorners,
}: {
  tool: Tool;
  corners: number;
  /** The tools to show, for a canvas that needs few. */
  only?: ReadonlySet<Tool>;
  onPick: (tool: Tool) => void;
  onCorners: (corners: number) => void;
}) {
  return (
    <div className="mol-float mol-tools" role="toolbar" aria-label={t("Tools")}>
      {tools()
        .map((group) => group.filter((one) => !only || only.has(one.tool)))
        .filter((group) => group.length)
        .map((group) => (
          <div key={group[0].tool} role="group">
            {group.map((one) => (
              <button
                key={one.tool}
                type="button"
                title={one.name}
                aria-label={one.name}
                aria-pressed={tool === one.tool}
                onClick={() => onPick(one.tool)}
              >
                {one.icon}
              </button>
            ))}
          </div>
        ))}
      {tool === "ring" && (
        <div
          className="mol-float mol-rings"
          role="group"
          aria-label={t("Size of the ring")}
        >
          {RINGS.map((size) => (
            <button
              key={size}
              type="button"
              aria-label={t("Ring of {count}", { count: size })}
              title={t("Ring of {count}", { count: size })}
              aria-pressed={corners === size}
              onClick={() => onCorners(size)}
            >
              <Polygon corners={size} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Polygon({ corners }: { corners: number }) {
  // Flat at the bottom, as rings are drawn.
  const turn = -Math.PI / 2 + (corners % 2 ? 0 : corners === 6 ? 0 : Math.PI / corners);
  const points = Array.from({ length: corners }, (_, n) => {
    const angle = turn + (2 * Math.PI * n) / corners;
    return `${(10 + 7.2 * Math.cos(angle)).toFixed(2)},${(10 + 7.2 * Math.sin(angle)).toFixed(2)}`;
  });
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinejoin="round"
      aria-hidden
    >
      <polygon points={points.join(" ")} />
    </svg>
  );
}

const ELEMENTS = ["C", "N", "O", "S", "P", "F", "Cl", "Br", "I"];
const MORE_ELEMENTS = [
  ...["H", "D", "B", "Si", "Se", "Li", "Na", "K", "Mg", "Ca", "Al", "Mn"],
  ...["Fe", "Co", "Ni", "Cu", "Zn", "Ru", "Rh", "Pd", "Ag", "Sn", "Pt", "Hg"],
].filter((el) => labelOf(el));
const ANYTHING = ["R", "R1", "R2", "Ar", "X"];

export function Elements({
  el,
  on,
  onPick,
}: {
  el: string;
  /** Whether clicks put this element now; bonds end in it otherwise. */
  on: boolean;
  onPick: (el: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const own = ELEMENTS.includes(el) ? ELEMENTS : [...ELEMENTS, el];
  return (
    <div className="mol-float mol-elements" role="toolbar" aria-label={t("Elements")}>
      {own.map((one) => (
        <button
          key={one}
          type="button"
          aria-pressed={on && one === el}
          data-next={(!on && one === el) || undefined}
          onClick={() => onPick(one)}
        >
          <Runs runs={wordRuns(one)} />
        </button>
      ))}
      <i aria-hidden />
      <button
        type="button"
        aria-label={t("More elements and groups")}
        title={t("More elements and groups")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Ellipsis aria-hidden />
      </button>
      {open && (
        <More
          onClose={() => setOpen(false)}
          onPick={(one) => {
            setOpen(false);
            onPick(one);
          }}
        />
      )}
    </div>
  );
}

function More({
  onPick,
  onClose,
}: {
  onPick: (el: string) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const own = labelOf(text);
  useEffect(() => {
    const away = (event: Event) => {
      if (!box.current?.parentElement?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [onClose]);
  const list = (title: string, all: readonly string[]) => (
    <>
      <h3>{title}</h3>
      <div>
        {all.map((one) => (
          <button key={one} type="button" onClick={() => onPick(one)}>
            <Runs runs={wordRuns(one)} />
          </button>
        ))}
      </div>
    </>
  );
  return (
    <div
      ref={box}
      className="mol-float mol-more"
      role="dialog"
      aria-label={t("More elements and groups")}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (own) onPick(own);
        }}
      >
        <input
          className="mol-input"
          autoFocus
          value={text}
          maxLength={8}
          placeholder={t("Type one, such as Se or OMe")}
          aria-label={t("Element or group")}
          aria-invalid={text.trim() !== "" && !own}
          spellCheck={false}
          autoCapitalize="off"
          onChange={(event) => setText(event.target.value)}
        />
      </form>
      {list(t("Elements"), MORE_ELEMENTS)}
      {list(t("Groups"), [...GROUPS.keys()])}
      {list(t("Any group"), ANYTHING)}
    </div>
  );
}
