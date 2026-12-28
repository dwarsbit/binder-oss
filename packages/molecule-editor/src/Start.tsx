import type { Drawing } from "@scholarkit/molecule";
import { countsOf } from "@scholarkit/molecule";
import { t } from "@scholarkit/i18n";
import { useMemo, type ReactNode } from "react";
import { fromCommon, matches } from "./files";
import { Formula, Picture } from "./Picture";
import { Search, type Lookup } from "./Search";

const EXAMPLES = ["Caffeine", "Glucose", "Penicillin G", "Menthol"];

/** What an empty canvas offers. It lets clicks beside it through, which start a drawing. */
export function Start({
  lookup,
  onFound,
  children,
}: {
  lookup?: Lookup;
  onFound: (drawing: Drawing) => void;
  children?: ReactNode;
}) {
  const examples = useMemo(
    () =>
      EXAMPLES.flatMap((name) => {
        const [common] = matches(name).common;
        return common ? [{ ...common, drawing: fromCommon(common) }] : [];
      }),
    [],
  );
  return (
    <div className="mol-start">
      <div>
        <h2>{t("Draw a molecule")}</h2>
        <p>
          {t(
            "Type its name, paste SMILES, open a Molfile, or click anywhere to start drawing.",
          )}
        </p>
        <Search large lookup={lookup} onFound={onFound} />
        <h3>{t("Or start with an example")}</h3>
        <div className="mol-examples">
          {examples.map(({ name, drawing }) => (
            <button key={name} type="button" onClick={() => onFound(drawing)}>
              <span>
                <Picture
                  drawing={drawing}
                  width={148}
                  height={104}
                  most={24}
                  label=""
                />
              </span>
              <b>{name}</b>
              <small>
                <Formula counts={countsOf(drawing)!} />
              </small>
            </button>
          ))}
        </div>
        {children}
      </div>
    </div>
  );
}
