import {
  amountsOf,
  chargeOf,
  countsOf,
  measuredWith,
  type Amount,
  type Drawing,
  type Measured,
  type Step,
  withPart,
} from "@scholarkit/molecule";
import { formatNumber, t } from "@scholarkit/i18n";
import { ChevronDown, ChevronUp, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { Formula } from "./Picture";
import { fixed } from "./Search";
import { nameFor } from "./words";

/** As many digits as a balance or a pipette gives: 2.00, 0.0154, 125. */
export function amountText(value: number): string {
  if (value === 0) return "0";
  const size = Math.floor(Math.log10(Math.abs(value)));
  return fixed(value, Math.max(0, Math.min(6, 2 - size)));
}
/** A number as people type it, with a point or a comma. */
export function numberIn(text: string): number | null | undefined {
  const own = text.trim().replace(/\s/g, "").replace(",", ".");
  if (!own) return null;
  const value = Number(own);
  return Number.isFinite(value) && value >= 0 && value < 1e9 ? value : undefined;
}

const COLUMNS = ["mass", "volume", "density", "moles"] as const;
const titles = () => ({
  mass: t("Mass (g)"),
  volume: t("Volume (mL)"),
  density: t("Density (g/mL)"),
  moles: t("Amount (mmol)"),
});

/** The table of amounts of one step. What someone typed is in boxes, what follows from it isn't. */
export function Amounts({
  drawing,
  step,
  open,
  onOpen,
  onChange,
}: {
  drawing: Drawing;
  step: Step;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (next: Drawing, key?: string) => void;
}) {
  const { rows, limiting } = useMemo(() => amountsOf(step), [step]);
  const [copied, setCopied] = useState(false);
  const names = titles();
  const first = rows.find(({ molecule }) => molecule === limiting);
  const [main] = rows.filter(({ side, most }) => side === "after" && most !== null);

  const put = (row: Amount, key: keyof Measured, value: number | null) => {
    const { part } = row.molecule;
    onChange(
      withPart(drawing, part.atom, {
        measured: measuredWith(part.measured, key, value),
      }),
      `${part.atom}${key}`,
    );
  };
  const copy = async () => {
    const lines = [
      [
        "",
        t("Molar mass (g/mol)"),
        ...COLUMNS.map((key) => names[key]),
        t("Equivalents"),
        t("Yield"),
      ],
      ...rows.map((row) => [
        nameFor(row.molecule),
        row.molar === null ? "" : fixed(row.molar, 2),
        ...COLUMNS.map((key) => (row[key] === null ? "" : amountText(row[key]))),
        row.equivalents === null ? "" : fixed(row.equivalents, 2),
        row.yield === null ? "" : percent(row.yield),
      ]),
    ];
    await navigator.clipboard.writeText(
      lines.map((line) => line.join("\t")).join("\n"),
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="mol-amounts" aria-label={t("Amounts")}>
      <header>
        <button type="button" aria-expanded={open} onClick={() => onOpen(!open)}>
          {open ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />}
          <b>{t("Amounts")}</b>
        </button>
        <span>{open && t("Fill in what you weighed, and the rest follows")}</span>
        {open && (
          <button type="button" className="mol-button" onClick={() => void copy()}>
            <Copy aria-hidden />
            {copied ? t("Copied") : t("Copy as a table")}
          </button>
        )}
      </header>
      {open && (
        <>
          <div className="mol-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="mol-said">{t("Molecule")}</span>
                  </th>
                  <th scope="col">{t("Formula")}</th>
                  <th scope="col">{t("Molar mass (g/mol)")}</th>
                  {COLUMNS.map((key) => (
                    <th key={key} scope="col">
                      {names[key]}
                    </th>
                  ))}
                  <th scope="col">{t("Equivalents")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const { molecule, molar, side, equivalents } = row;
                  const counts = countsOf(molecule);
                  return (
                    <tr key={molecule.part.atom} data-side={side}>
                      <th scope="row">
                        {molecule.part.count > 1 && `${molecule.part.count} `}
                        {nameFor(molecule)}
                        {molecule === limiting &&
                          rows.length > 2 &&
                          side === "before" && <em>{t("Runs out first")}</em>}
                      </th>
                      <td>
                        {counts && (
                          <Formula counts={counts} charge={chargeOf(molecule)} />
                        )}
                      </td>
                      <td>{molar === null ? "–" : fixed(molar, 2)}</td>
                      {COLUMNS.map((key) => (
                        <td key={key}>
                          <Cell
                            label={`${names[key]}, ${nameFor(molecule)}`}
                            given={molecule.part.measured[key]}
                            follows={row[key]}
                            onChange={(value) => put(row, key, value)}
                          />
                        </td>
                      ))}
                      <td>
                        {side === "after" ? (
                          row.yield === null ? (
                            ""
                          ) : (
                            <b>
                              {t("Yield {percent}", { percent: percent(row.yield) })}
                            </b>
                          )
                        ) : equivalents === null ? (
                          ""
                        ) : (
                          fixed(equivalents, 2)
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {main && first && first.mass !== null && (
            <p>
              {t("At most {most} g of {product} can form from {mass} g of {start}.", {
                most: amountText(main.most!),
                product: inside(nameFor(main.molecule)),
                mass: amountText(first.mass),
                start: inside(nameFor(first.molecule)),
              })}
              {main.yield !== null && main.yield > 1.005 && (
                <>
                  {" "}
                  {t(
                    "You found more than that: the product may still be wet or impure.",
                  )}
                </>
              )}
            </p>
          )}
        </>
      )}
    </section>
  );
}

const percent = (part: number) =>
  formatNumber(part, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

/** A name in a sentence: aspirin, but D-glucose, NaCl and (S)-ibuprofen as they are. */
export const inside = (name: string): string =>
  /^[A-Z][a-z]{2,}/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;

function Cell({
  label,
  given,
  follows,
  onChange,
}: {
  label: string;
  given: number | undefined;
  follows: number | null;
  onChange: (value: number | null) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const wrong = typed !== null && numberIn(typed) === undefined;
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={wrong}
      data-given={given !== undefined || undefined}
      placeholder={follows === null ? "–" : amountText(follows)}
      value={typed ?? (given === undefined ? "" : amountText(given))}
      onFocus={(event) => {
        setTyped(given === undefined ? "" : String(given));
        const field = event.currentTarget;
        requestAnimationFrame(() => field.select());
      }}
      onBlur={() => setTyped(null)}
      onChange={(event) => {
        setTyped(event.target.value);
        const value = numberIn(event.target.value);
        if (value !== undefined) onChange(value);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
      }}
    />
  );
}
