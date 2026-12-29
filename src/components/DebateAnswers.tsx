import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import { ArrowDown, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { threadsOf, type Debate, type Reply } from "@/lib/debate";
import { answerPlace, DoesTag, namedTimes, type DebateActions } from "./DebateParts";
import type { DebatePick } from "./DebateLanes";

const headingOf = (path: string) => `debate-${path}`;

/** The debate as conversations: each work with the answers to it beneath. */
export function DebateAnswers({
  debate,
  actions,
  picked,
  onPick,
}: {
  debate: Debate;
  actions: DebateActions;
  picked: DebatePick;
  onPick: (pick: DebatePick) => void;
}) {
  const threads = useMemo(() => threadsOf(debate), [debate]);
  const reply = (entry: Reply) => {
    const { link, answer } = entry;
    const on = picked?.kind === "link" && picked.key === link.key;
    const open = () => onPick(on ? null : { kind: "link", key: link.key });
    return (
      <li className="dv-reply" key={entry.key}>
        <div className={cn("l", on && "on")}>
          {answer?.proposed && (
            <Sparkles
              className="size-3.5 flex-none text-tint"
              aria-label={t("Proposed by the assistant")}
            />
          )}
          <button
            type="button"
            className="who"
            onClick={open}
            title={link.from.item.title}
          >
            <b>{link.from.who}</b>
            {link.from.year !== null && <em>{link.from.year}</em>}
          </button>
          {answer ? (
            <DoesTag does={answer.does} to={link.to.who} inPart={answer.inPart} />
          ) : (
            <button type="button" className="named" onClick={open}>
              {t("Names {name}", { name: link.to.who })} ·{" "}
              {namedTimes(link.named.length)}
            </button>
          )}
        </div>
        {answer?.highlight.response?.short && (
          <div className="n">{answer.highlight.response.short}</div>
        )}
        {answer && (
          <div className="q">
            “{answer.highlight.text}”{" "}
            <button type="button" onClick={() => actions.onOpenAnswer(answer)}>
              {answerPlace(answer)}
            </button>
          </div>
        )}
        {entry.below > 0 && (
          <button
            type="button"
            className="below"
            onClick={() =>
              document
                .getElementById(headingOf(link.from.path))
                ?.scrollIntoView({ block: "start", behavior: "smooth" })
            }
          >
            <ArrowDown className="size-3" aria-hidden />
            {tn(entry.below, "{count} answer to {name}", "{count} answers to {name}", {
              name: `${link.from.who}${link.from.year === null ? "" : ` ${link.from.year}`}`,
            })}
          </button>
        )}
        {entry.replies.length > 0 && <ul>{entry.replies.map(reply)}</ul>}
      </li>
    );
  };
  return (
    <div className="dv-ex">
      {threads.map(({ work, replies, answers, authors }) => (
        <section key={work.path}>
          <h2 className="dv-root" id={headingOf(work.path)}>
            <button
              type="button"
              onClick={() => onPick({ kind: "work", path: work.path })}
            >
              {work.who}, {work.item.title}
            </button>
            <span>
              {[
                work.year,
                `${tn(answers, "{count} answer", "{count} answers")} ${tn(authors, "by {count} author", "by {count} authors")}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </h2>
          <ul>{replies.map(reply)}</ul>
        </section>
      ))}
    </div>
  );
}
