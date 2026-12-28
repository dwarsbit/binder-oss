import {
  chargeOf,
  countsOf,
  factsOf,
  fixed as fixedDrawing,
  graphOf,
  hasAnything,
  moleculesOf,
  moved,
  showsNames,
  withPart,
  type Arrow,
  type Curve,
  type Drawing,
  type Look,
  type Mistake,
  type Molecule,
  type Place,
  type Step,
} from "@scholarkit/molecule";
import { stereoOf, toSmiles } from "@scholarkit/molecule/chemistry";
import { mechanismOf } from "@scholarkit/molecule/mechanism";
import { formatNumber, t } from "@scholarkit/i18n";
import { CircleCheck, ExternalLink, Info, Search, TriangleAlert } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Pick, Toggle } from "./Pick";
import { Formula } from "./Picture";
import { fixed, grams, type Lookup, type Names } from "./Search";
import {
  atomWord,
  fixText,
  mechanismSaid,
  mistakeShort,
  stepBalance,
  whatHappens,
  type Said,
} from "./words";

type Change = (next: Drawing, key?: string) => void;

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function Facts({ rows }: { rows: ReadonlyArray<[string, ReactNode]> }) {
  return (
    <dl className="mol-facts">
      {rows.map(([name, value]) => (
        <Fragment key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

export function Saying({ said, children }: { said: Said; children?: ReactNode }) {
  const Icon = said.good === null ? Info : said.good ? CircleCheck : TriangleAlert;
  return (
    <div className="mol-saying" data-good={said.good ?? undefined}>
      <Icon aria-hidden />
      <div>
        {said.text}
        {children}
      </div>
    </div>
  );
}

/** "2, marked R and S": which stereocenters there are, and which have no wedge yet. */
export function centersText(molecule: Molecule): string {
  const all = [...stereoOf(molecule).centers.values()];
  if (!all.length) return t("None");
  const marked = all.filter((side) => side !== "?");
  const open = all.length - marked.length;
  if (open) return t("{count}, {open} without a wedge", { count: all.length, open });
  const [right, left] = ["R", "S"].map(
    (side) => marked.filter((one) => one === side).length,
  );
  const list =
    all.length < 4
      ? marked.toSorted().join(", ")
      : [right && `${right} R`, left && `${left} S`].filter(Boolean).join(", ");
  return t("{count}, marked {marks}", { count: all.length, marks: list });
}

function MoleculeSection({
  drawing,
  molecule,
  mistakes,
  onChange,
  lookup,
}: {
  drawing: Drawing;
  molecule: Molecule;
  mistakes: readonly Mistake[];
  onChange: Change;
  lookup?: Lookup;
}) {
  const facts = factsOf(molecule);
  const own = new Set(molecule.atoms.map(({ id }) => id));
  const wrong = mistakes.some(({ atom }) => own.has(atom));
  const doubles = [...stereoOf(molecule).doubles.values()];
  const rows: Array<[string, ReactNode]> = wrong
    ? [[t("Formula"), <em key="f">{t("After you fix the mistake")}</em>]]
    : !facts
      ? [[t("Formula"), <em key="f">{t("R, Ar and X can be anything")}</em>]]
      : [
          [
            t("Formula"),
            <Formula key="f" counts={facts.counts} charge={facts.charge} />,
          ],
          [t("Molar mass"), grams(facts.mass)],
          [t("Exact mass"), fixed(facts.exact, 4)],
          [
            t("Elements"),
            facts.shares
              .map(
                ({ el, share }) =>
                  `${el}\u00a0${formatNumber(share, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              )
              .join(", "),
          ],
          [t("Stereocenters"), centersText(molecule)],
          ...(doubles.length
            ? [
                [
                  t("Double bonds"),
                  t("{count}, marked {marks}", {
                    count: doubles.length,
                    marks: doubles.toSorted().join(", "),
                  }),
                ] satisfies [string, ReactNode],
              ]
            : []),
        ];
  const { part } = molecule;
  return (
    <section>
      <input
        className="mol-name"
        value={part.name}
        maxLength={120}
        placeholder={t("Name")}
        aria-label={t("Name of this molecule")}
        spellCheck={false}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        onChange={(event) =>
          onChange(
            withPart(drawing, part.atom, { name: event.target.value }),
            `name${part.atom}`,
          )
        }
      />
      <Facts rows={rows} />
      {lookup?.namesOf && !wrong && facts && (
        <NamesOf
          key={part.atom}
          molecule={molecule}
          namesOf={lookup.namesOf}
          onName={(name) => onChange(withPart(drawing, part.atom, { name }))}
        />
      )}
    </section>
  );
}

function NamesOf({
  molecule,
  namesOf,
  onName,
}: {
  molecule: Molecule;
  namesOf: NonNullable<Lookup["namesOf"]>;
  onName: (name: string) => void;
}) {
  const smiles = useMemo(() => toSmiles(molecule), [molecule]);
  /** What was asked for: an answer for the molecule as it was before a change is of no use. */
  const [asked, setAsked] = useState<{
    smiles: string;
    names?: Names | null;
    problem?: string;
  } | null>(null);
  const now = asked && asked.smiles === smiles ? asked : null;
  const look = async () => {
    if (!smiles) return;
    setAsked({ smiles });
    try {
      const names = await namesOf(smiles);
      setAsked((old) => (old?.smiles === smiles ? { smiles, names } : old));
    } catch (error) {
      const problem = error instanceof Error ? error.message : String(error);
      setAsked((old) => (old?.smiles === smiles ? { smiles, problem } : old));
    }
  };
  if (!smiles) return null;
  if (!now || now.problem)
    return (
      <div className="mol-names">
        <button
          type="button"
          className="mol-button"
          title={t("Asks PubChem, a public database")}
          onClick={() => void look()}
        >
          <Search aria-hidden />
          {t("Look up its names")}
        </button>
        {now?.problem && <p role="status">{now.problem}</p>}
      </div>
    );
  if (now.names === undefined)
    return (
      <div className="mol-names">
        <button type="button" className="mol-button" disabled>
          <Search aria-hidden />
          {t("Looking it up…")}
        </button>
      </div>
    );
  if (!now.names)
    return (
      <div className="mol-names">
        <p role="status">{t("PubChem doesn’t have this molecule.")}</p>
      </div>
    );
  const { title, systematic, others, link } = now.names;
  const all = [
    ...new Set([title, systematic, ...others].filter((name): name is string => !!name)),
  ].slice(0, 8);
  return (
    <div className="mol-names">
      <p>{t("Click a name to use it.")}</p>
      <ul>
        {all.map((name) => (
          <li key={name}>
            <button type="button" onClick={() => onName(name)}>
              {name}
            </button>
          </li>
        ))}
      </ul>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer">
          {t("On PubChem")}
          <ExternalLink aria-hidden />
        </a>
      )}
    </div>
  );
}

const placeWords = (drawing: Drawing, place: Place, from: boolean): string => {
  const { atoms } = graphOf(drawing);
  if ("atom" in place) {
    const word = atomWord(drawing, atoms.get(place.atom)!);
    return from ? t("Lone pair on {atom}", { atom: word }) : word;
  }
  const bond = drawing.bonds.find(({ id }) => id === place.bond)!;
  return t("Bond between {a} and {b}", {
    a: atoms.get(bond.a)!.el,
    b: atoms.get(bond.b)!.el,
  });
};

const kinds = (): Array<{ kind: Arrow["kind"]; name: string }> => [
  { kind: "one", name: t("One way") },
  { kind: "both", name: t("Both ways") },
  { kind: "resonance", name: t("Resonance") },
];

function ArrowSection({
  drawing,
  arrow,
  onChange,
}: {
  drawing: Drawing;
  arrow: Arrow;
  onChange: Change;
}) {
  const put = (own: Partial<Arrow>, key?: string) =>
    onChange(
      {
        ...drawing,
        arrows: drawing.arrows.map((one) =>
          one.id === arrow.id ? { ...one, ...own } : one,
        ),
      },
      key,
    );
  const words = (key: "above" | "below", name: string) => (
    <label className="mol-row">
      <span>{name}</span>
      <input
        className="mol-input"
        value={arrow[key]}
        maxLength={200}
        spellCheck={false}
        placeholder={key === "above" ? t("Such as H2SO4") : t("Such as 80 °C, 2 h")}
        onKeyDown={(event) => event.stopPropagation()}
        onChange={(event) => put({ [key]: event.target.value }, `${arrow.id}${key}`)}
      />
    </label>
  );
  const all = kinds();
  return (
    <Section title={t("Arrow")}>
      <Pick
        label={t("Kind")}
        entries={all.map(({ kind, name }) => ({
          label: name,
          checked: kind === arrow.kind,
          onSelect: () => put({ kind }),
        }))}
      >
        {all.find(({ kind }) => kind === arrow.kind)!.name}
      </Pick>
      {words("above", t("Above"))}
      {words("below", t("Below"))}
    </Section>
  );
}

/** Puts numbers in front of the molecules of a step, and makes room for them. */
function numbered(drawing: Drawing, step: Step, numbers: readonly number[]): Drawing {
  const letters = (count: number) => (count > 1 ? String(count).length * 0.4 + 0.3 : 0);
  let next = drawing;
  let by = 0;
  [...step.before, ...step.after].forEach(({ part, box }, n) => {
    const count = numbers[n] ?? 1;
    const more = letters(count) - letters(part.count);
    next = withPart(next, part.atom, { count });
    if (more > 0) {
      const from = box.x + by - 0.01;
      const right = moleculesOf(next).filter((one) => one.box.x >= from);
      const ids = new Set([
        ...right.flatMap(({ atoms }) => atoms.map(({ id }) => id)),
        ...next.notes.filter(({ x }) => x >= from).map(({ id }) => id),
        ...next.arrows.filter((one) => one.from.x >= from).map(({ id }) => id),
      ]);
      next = moved(next, ids, { x: more, y: 0 });
      by += more;
    }
  });
  return next;
}

function StepSection({
  drawing,
  step,
  onChange,
}: {
  drawing: Drawing;
  step: Step;
  onChange: Change;
}) {
  const mechanism = useMemo(() => mechanismOf(drawing, step), [drawing, step]);
  const balance = stepBalance(step);
  const said = mechanismSaid(drawing, mechanism);
  const happens = whatHappens(drawing, mechanism);
  const sum = (side: readonly Molecule[]): ReactNode => {
    if (!side.length || side.some(hasAnything)) return "–";
    return side.map((molecule, n) => (
      <Fragment key={molecule.part.atom}>
        {n > 0 && " + "}
        {molecule.part.count > 1 && `${molecule.part.count} `}
        <Formula counts={countsOf(molecule)!} charge={chargeOf(molecule)} />
      </Fragment>
    ));
  };
  return (
    <>
      <Section title={t("Reaction")}>
        <Facts
          rows={[
            [t("Before"), sum(step.before)],
            [t("After"), sum(step.after)],
          ]}
        />
      </Section>
      <Section title={t("Check")}>
        {balance.map((one) => (
          <Saying key={one.text} said={one}>
            {one.numbers && (
              <button
                type="button"
                className="mol-button"
                onClick={() => onChange(numbered(drawing, step, one.numbers!))}
              >
                {t("Balance it")}
              </button>
            )}
          </Saying>
        ))}
        {said.map((one) => (
          <Saying key={one.text} said={one} />
        ))}
      </Section>
      {happens && (
        <Section title={t("What happens")}>
          <p>{happens}</p>
        </Section>
      )}
    </>
  );
}

function CurveSection({ drawing, curve }: { drawing: Drawing; curve: Curve }) {
  return (
    <Section title={t("Curved arrow")}>
      <Facts
        rows={[
          [t("Starts at"), placeWords(drawing, curve.from, true)],
          [t("Goes to"), placeWords(drawing, curve.to, false)],
          [t("Moves"), t("Two electrons")],
        ]}
      />
    </Section>
  );
}

const styles = (): Array<{ style: Look["style"]; name: string }> => [
  { style: "acs", name: t("Journal (ACS)") },
  { style: "slide", name: t("Slide") },
];

/** How large a drawing is, and with which lines and letters. */
export function StylePick({
  drawing,
  onChange,
}: {
  drawing: Drawing;
  onChange: Change;
}) {
  const { look } = drawing;
  const all = styles();
  return (
    <Pick
      label={t("Style")}
      entries={all.map(({ style, name }) => ({
        label: name,
        checked: style === look.style,
        onSelect: () => onChange({ ...drawing, look: { ...look, style } }),
      }))}
    >
      {all.find(({ style }) => style === look.style)!.name}
    </Pick>
  );
}

export function LookSection({
  drawing,
  onChange,
}: {
  drawing: Drawing;
  onChange: Change;
}) {
  const { look } = drawing;
  const put = (own: Partial<Look>) =>
    onChange({ ...drawing, look: { ...look, ...own } });
  const toggle = (key: Exclude<keyof Look, "style">, label: string) => (
    <Toggle label={label} checked={look[key]} onChange={(on) => put({ [key]: on })} />
  );
  return (
    <Section title={t("Look")}>
      <StylePick drawing={drawing} onChange={onChange} />
      {showsNames({ ...drawing, look: { ...look, names: true } }) &&
        toggle("names", t("Names below"))}
      {toggle("colors", t("Color the atoms"))}
      {toggle("stereo", t("Show R and S"))}
      {toggle("ends", t("Show CH₃ at the ends"))}
      {toggle("pairs", t("Lone pairs"))}
    </Section>
  );
}

export function Panel({
  drawing,
  molecule,
  step,
  arrow,
  curve,
  mistakes,
  lookup,
  look = true,
  onChange,
  onShow,
}: {
  drawing: Drawing;
  /** The one to give facts of. */
  molecule: Molecule | null;
  step: Step | null;
  arrow: Arrow | null;
  curve: Curve | null;
  mistakes: readonly Mistake[];
  lookup?: Lookup;
  look?: boolean;
  onChange: Change;
  /** Goes to an atom that has something wrong. */
  onShow: (atom: string) => void;
}) {
  return (
    <aside className="mol-panel" aria-label={t("Facts and checks")}>
      {curve && <CurveSection drawing={drawing} curve={curve} />}
      {molecule && (
        <MoleculeSection
          drawing={drawing}
          molecule={molecule}
          mistakes={mistakes}
          onChange={onChange}
          lookup={lookup}
        />
      )}
      {mistakes.length ? (
        <Section title={t("Check")}>
          {mistakes.slice(0, 5).map((mistake) => (
            <Saying
              key={mistake.atom}
              said={{ good: false, text: mistakeShort(mistake) }}
            >
              <span className="mol-fixes">
                {mistake.fixes.slice(0, 1).map((fix) => (
                  <button
                    key={fix.is}
                    type="button"
                    className="mol-button"
                    onClick={() => onChange(fixedDrawing(drawing, fix))}
                  >
                    {fixText(fix)}
                  </button>
                ))}
                <button
                  type="button"
                  className="mol-button is-quiet"
                  onClick={() => onShow(mistake.atom)}
                >
                  {t("Show it")}
                </button>
              </span>
            </Saying>
          ))}
        </Section>
      ) : step ? (
        <StepSection drawing={drawing} step={step} onChange={onChange} />
      ) : (
        drawing.atoms.length > 0 && (
          <Section title={t("Check")}>
            <Saying
              said={{
                good: true,
                text: t("Every atom has the right number of bonds."),
              }}
            />
          </Section>
        )
      )}
      {arrow && <ArrowSection drawing={drawing} arrow={arrow} onChange={onChange} />}
      {look && <LookSection drawing={drawing} onChange={onChange} />}
    </aside>
  );
}
