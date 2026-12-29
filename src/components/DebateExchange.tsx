import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { ArrowUpRight, Sparkles } from "lucide-react";
import type { Exchange } from "@/lib/debate";
import { citedPlace } from "@/lib/numbering";
import { DoesTag, NamedList, type DebateActions } from "./DebateParts";

/** What two authors say to each other, in the order they wrote it. */
export function DebateExchange({
  exchange,
  left,
  names,
  actions,
  onOpenClaim,
}: {
  exchange: Exchange;
  /** The author whose turns stand at the left. */
  left: string;
  names: Map<string, string>;
  actions: DebateActions;
  onOpenClaim: (path: string, highlight: string, page: number | null) => void;
}) {
  const { turns, named } = exchange;
  if (!turns.length && !named.length)
    return (
      <p className="tl-empty">
        {t("Neither of these authors answers or names the other in this binder.")}
      </p>
    );
  return (
    <div className="dv-talk">
      {turns.map((turn, i) => {
        const { answer, highlight, work } = turn;
        const before = turns[i - 1];
        return (
          <div key={turn.key} className={cn("dv-turn", turn.who !== left && "r")}>
            <span className="y">
              {work.year !== null && before?.work.year !== work.year ? work.year : ""}
            </span>
            <div className={cn("dv-bub", answer?.proposed && "prop")}>
              <div className="l">
                {answer?.proposed && (
                  <Sparkles
                    className="size-3.5 flex-none text-tint"
                    aria-label={t("Proposed by the assistant")}
                  />
                )}
                <b>{names.get(turn.who) ?? turn.who}</b>
                <span className="t truncate">{work.item.title}</span>
                {answer ? (
                  <DoesTag does={answer.does} inPart={answer.inPart} />
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <span className="category-dot dot-claim" />
                    {t("Claim")}
                  </span>
                )}
              </div>
              <div className="q">“{highlight.text}”</div>
              {highlight.response?.short && (
                <div className="n">{highlight.response.short}</div>
              )}
              <button
                type="button"
                className="f hover:underline"
                onClick={() =>
                  answer
                    ? actions.onOpenAnswer(answer)
                    : onOpenClaim(work.path, highlight.id, highlight.page)
                }
              >
                <ArrowUpRight className="size-3" aria-hidden />
                {citedPlace(work.item, { page: highlight.page, ref: highlight.ref })}
              </button>
            </div>
          </div>
        );
      })}
      {named.length > 0 && (
        <div className={cn(turns.length > 0 && "sm:ml-16")}>
          <div className="dv-h">
            {t("Named, not marked yet")} · {named.length}
            <i />
          </div>
          <NamedList uses={named} actions={actions} />
        </div>
      )}
    </div>
  );
}
