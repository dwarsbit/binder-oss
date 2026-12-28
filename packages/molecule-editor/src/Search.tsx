import { countsOf, factsOf, type Drawing } from "@scholarkit/molecule";
import { formatNumber, t } from "@scholarkit/i18n";
import { LoaderCircle, Search as SearchIcon } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { fromCommon, fromSmiles, matches } from "./files";
import { Formula, Picture } from "./Picture";

/** Names of molecules, from Scholarkit's server. */
export interface Lookup {
  /** The molecule that has this name; null when nobody knows it. Rejects with a reason to show. */
  byName: (name: string) => Promise<{ smiles: string; name: string } | null>;
  /** The names of a molecule. This one goes to PubChem, so it only follows a click. */
  namesOf?: (smiles: string) => Promise<Names | null>;
}
export interface Names {
  /** What it is usually called. */
  title: string | null;
  /** The systematic name. */
  systematic: string | null;
  others: string[];
  /** The page these come from. */
  link: string | null;
}

interface Found {
  key: string;
  name: string;
  drawing: Drawing;
}

/** Turns a name or SMILES into a molecule. Common names come up while someone types. */
export function Search({
  lookup,
  large = false,
  placeholder,
  onFound,
}: {
  lookup?: Lookup;
  large?: boolean;
  placeholder?: string;
  onFound: (drawing: Drawing) => void;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(large);
  const [at, setAt] = useState(0);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const listId = useId();
  const turn = useRef(0);

  const { found, known } = useMemo(() => {
    const { common, own } = matches(text);
    const found: Found[] = common.map((one) => ({
      key: one.smiles,
      name: one.name,
      drawing: fromCommon(one),
    }));
    if (own) found.push({ key: "own", name: t("From this SMILES"), drawing: own });
    const typed = text.trim().toLowerCase();
    const known = common.some(({ name, also }) =>
      [name, ...also].some((one) => one.toLowerCase() === typed),
    );
    return { found, known: known || own !== null };
  }, [text]);
  const canAsk = Boolean(lookup) && !known && text.trim().length > 2;
  const count = found.length + (canAsk ? 1 : 0);
  const chosen = Math.min(at, count - 1);
  const shown = open && text.trim() !== "" && (count > 0 || problem !== null);

  const take = (drawing: Drawing) => {
    onFound(drawing);
    turn.current++;
    setText("");
    setAsking(false);
    setProblem(null);
    setAt(0);
  };
  const ask = async () => {
    if (!lookup || asking) return;
    const own = ++turn.current;
    const name = text.trim();
    setAsking(true);
    setProblem(null);
    try {
      const answer = await lookup.byName(name);
      if (turn.current !== own) return;
      const drawing = answer && fromSmiles(answer.smiles, answer.name);
      if (drawing) return take(drawing);
      setProblem(t("No molecule found with the name {name}.", { name }));
    } catch (error) {
      if (turn.current !== own) return;
      setProblem(error instanceof Error ? error.message : String(error));
    }
    setAsking(false);
  };
  const go = (n: number) => {
    if (n < found.length) take(found[n].drawing);
    else if (canAsk) void ask();
    else if (text.trim())
      setProblem(t("No molecule found with the name {name}.", { name: text.trim() }));
  };

  return (
    <div className={large ? "mol-search is-large" : "mol-search mol-float"}>
      <SearchIcon aria-hidden />
      <input
        type="text"
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && count ? `${listId}-${chosen}` : undefined}
        aria-label={placeholder ?? t("Type a name, or paste SMILES")}
        placeholder={placeholder ?? t("Type a name, or paste SMILES")}
        value={text}
        maxLength={2000}
        autoFocus={large}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          turn.current++;
          setText(event.target.value);
          setAt(0);
          setAsking(false);
          setProblem(null);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (count)
              setAt((chosen + (event.key === "ArrowDown" ? 1 : count - 1)) % count);
          } else if (event.key === "Enter") {
            event.preventDefault();
            go(chosen < 0 ? 0 : chosen);
          } else if (event.key === "Escape") {
            if (text) setText("");
            else event.currentTarget.blur();
          }
        }}
      />
      {asking && <LoaderCircle className="mol-busy" aria-label={t("Looking it up…")} />}
      {shown && (
        <div
          className="mol-found"
          // Keeps the focus in the field, which would close the list.
          onPointerDown={(event) => event.preventDefault()}
        >
          <ul id={listId} role="listbox" aria-label={t("Molecules")}>
            {found.map(({ key, name, drawing }, n) => (
              <li
                key={key}
                id={`${listId}-${n}`}
                role="option"
                aria-selected={n === chosen}
                onPointerMove={() => setAt(n)}
                onClick={() => take(drawing)}
              >
                <span>
                  <Picture
                    drawing={drawing}
                    width={96}
                    height={52}
                    most={18}
                    label=""
                  />
                </span>
                <b>{name}</b>
                <small>
                  <Weight drawing={drawing} />
                </small>
              </li>
            ))}
            {canAsk && (
              <li
                id={`${listId}-${found.length}`}
                role="option"
                aria-selected={chosen === found.length}
                className="mol-ask"
                onPointerMove={() => setAt(found.length)}
                onClick={() => void ask()}
              >
                <SearchIcon aria-hidden />
                <b>
                  {asking
                    ? t("Looking it up…")
                    : t("Look up “{name}”", { name: text.trim() })}
                </b>
              </li>
            )}
          </ul>
          {problem && <p role="status">{problem}</p>}
        </div>
      )}
    </div>
  );
}

export function Weight({ drawing }: { drawing: Drawing }) {
  const [counts, facts] = [countsOf(drawing), factsOf(drawing)];
  // A reaction has no weight of its own.
  if (!counts || !facts || drawing.arrows.length) return null;
  return (
    <>
      <Formula counts={counts} charge={facts.charge} />, {grams(facts.mass)}
    </>
  );
}
export const grams = (mass: number) => t("{mass} g/mol", { mass: fixed(mass, 2) });
export const fixed = (value: number, digits: number) =>
  formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
