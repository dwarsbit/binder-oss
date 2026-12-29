import { t } from "@scholarkit/i18n";
import { MessagesSquare } from "lucide-react";
import type { Partner } from "@/lib/debate";
import { doesLabel } from "@/lib/highlights";
import { DoesMark, namedTimes } from "./DebateParts";

/** Whom an author answers and who answers them, on their page. */
export function AuthorPartners({
  short,
  answers,
  answeredBy,
  names,
  onOpen,
  onOpenDebate,
}: {
  /** The author's name in short. */
  short: string;
  answers: Partner[];
  answeredBy: Partner[];
  names: Map<string, string>;
  /** Shows what the author and this one say to each other. */
  onOpen: (name: string) => void;
  onOpenDebate: () => void;
}) {
  if (!answers.length && !answeredBy.length) return null;
  const list = (label: string, partners: Partner[]) =>
    partners.length > 0 && (
      <div className="dv-partners">
        <h3>{label}</h3>
        <ul>
          {partners.map((partner) => (
            <li key={partner.name}>
              <button type="button" onClick={() => onOpen(partner.name)}>
                <b>{names.get(partner.name) ?? partner.name}</b>
                {partner.does.map(({ does, count }) => (
                  <span key={does} className="d" title={doesLabel(does)}>
                    <DoesMark does={does} />
                    <span className="sr-only">{doesLabel(does)}</span>
                    {count}
                  </span>
                ))}
                {partner.named > 0 && (
                  <span className="text-muted-foreground">
                    {namedTimes(partner.named)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <>
      <div className="ct-sub">
        {t("{name} in the debate", { name: short })}
        <span className="line" />
        <button type="button" className="tl-sub-link" onClick={onOpenDebate}>
          <MessagesSquare className="size-3" aria-hidden />
          {t("Show the debate")}
        </button>
      </div>
      <div className="dv-both">
        {list(t("{name} answers", { name: short }), answers)}
        {list(t("Who answers {name}", { name: short }), answeredBy)}
      </div>
    </>
  );
}
