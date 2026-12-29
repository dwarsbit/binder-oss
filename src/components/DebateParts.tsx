import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import {
  ArrowUpRight,
  Check,
  MessageSquare,
  MessageSquareReply,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { useState } from "react";
import type { Answer, DebateLink, Work } from "@/lib/debate";
import type { NameUse } from "@/lib/debate-names";
import {
  doesLabel,
  placeText,
  unitOf,
  type Does,
  type Response,
} from "@/lib/highlights";
import { citedPlace } from "@/lib/numbering";
import { ResponseDialog } from "./ResponseDialog";

/** What the response box saves. */
export interface ResponseChanges {
  response: Response;
  topics: string[];
}

/** What the debate can do; only opening where nothing can change. */
export interface DebateActions {
  readOnly: boolean;
  /** Every source with an author, to pick what a response answers. */
  works: Work[];
  topics: string[];
  onOpenAnswer: (answer: Answer) => void;
  onOpenNamed: (from: Work, use: NameUse) => void;
  onOpenWork: (work: Work) => void;
  /** Marks a sentence that names an author as a response. */
  onMark: (from: Work, use: NameUse, changes: ResponseChanges) => void;
  /** Changes a response; a proposed one is kept with the change. */
  onChange: (answer: Answer, changes: ResponseChanges) => void;
  onKeep: (answer: Answer) => void;
  onDismiss: (answer: Answer) => void;
}

const ICON = { objects: X, agrees: Check, builds: Plus, discusses: MessageSquare };

/** What a response does, as a round mark: a colour and a sign each. Null is a name only. */
export function DoesMark({ does, title }: { does: Does | null; title?: string }) {
  const Icon = does ? ICON[does] : Minus;
  return (
    <span className={cn("dv-st", `dv-${does ?? "named"}`)} title={title}>
      <Icon aria-hidden />
    </span>
  );
}

/** “Objects to James”, “Agrees with James in part”. */
export function doesTo(does: Does, name: string, inPart = false): string {
  if (inPart && does === "agrees") return t("Agrees with {name} in part", { name });
  switch (does) {
    case "objects":
      return t("Objects to {name}", { name });
    case "agrees":
      return t("Agrees with {name}", { name });
    case "builds":
      return t("Builds on {name}", { name });
    default:
      return t("Discusses {name}", { name });
  }
}

export function DoesTag({
  does,
  to,
  inPart = false,
}: {
  does: Does;
  /** The name to say it of; without it only what it does shows. */
  to?: string;
  inPart?: boolean;
}) {
  return (
    <span className={cn("dv-tag", `dv-${does}`)}>
      <DoesMark does={does} />
      {to ? doesTo(does, to, inPart) : inPart ? t("Agrees in part") : doesLabel(does)}
    </span>
  );
}

/** “Russell 1908”. */
export const workLabel = (work: Work) =>
  work.year === null ? work.who : `${work.who} ${work.year}`;

export const answerPlace = (answer: Answer) =>
  citedPlace(answer.from.item, {
    page: answer.highlight.page,
    ref: answer.highlight.ref,
  });

export const namedPlace = (from: Work, use: NameUse) =>
  citedPlace(from.item, { page: use.page });

export const namedTimes = (count: number) =>
  tn(count, "named {count} time", "named {count} times");

const SMALL =
  "inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs hover:bg-muted";

/** A response: whose, what it does, the passage, and what you can do with it. */
export function AnswerCard({
  answer,
  title,
  actions,
}: {
  answer: Answer;
  title: string;
  actions: DebateActions;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { highlight, proposed } = answer;
  return (
    <div className={cn("dv-card", `dv-${answer.does}`, proposed && "prop")}>
      <div className="flex items-center gap-2 text-[13px]">
        {proposed && (
          <Sparkles
            className="size-3.5 flex-none text-tint"
            aria-label={t("Proposed by the assistant")}
          />
        )}
        <b className="min-w-0 flex-1 truncate font-semibold">{title}</b>
        <DoesTag does={answer.does} inPart={answer.inPart} />
      </div>
      {highlight.response?.short && <div className="n">{highlight.response.short}</div>}
      <div className="q">“{highlight.text}”</div>
      <div className="f">
        <button
          type="button"
          className="inline-flex min-w-0 flex-1 items-center gap-1 text-left hover:underline"
          onClick={() => actions.onOpenAnswer(answer)}
        >
          <ArrowUpRight className="size-3 flex-none" aria-hidden />
          <span className="truncate" title={answerPlace(answer)}>
            {placeText(highlight, unitOf(answer.from.item.file)) || answerPlace(answer)}
          </span>
        </button>
        {!actions.readOnly && (
          <>
            {proposed && (
              <button
                type="button"
                className={cn(SMALL, "font-medium text-tint-foreground")}
                onClick={() => actions.onKeep(answer)}
              >
                <Check className="size-3" aria-hidden />
                {t("Keep")}
              </button>
            )}
            <button
              type="button"
              className={cn(SMALL, "text-muted-foreground")}
              aria-label={t("Change response")}
              onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
            >
              <Pencil className="size-3" aria-hidden />
              {t("Change")}
            </button>
            {proposed && (
              <button
                type="button"
                className={cn(SMALL, "text-muted-foreground")}
                onClick={() => actions.onDismiss(answer)}
              >
                <X className="size-3" aria-hidden />
                {t("Dismiss")}
              </button>
            )}
          </>
        )}
      </div>
      {anchor && (
        <ResponseDialog
          anchor={anchor}
          from={answer.from}
          text={highlight.text}
          citation={answerPlace(answer)}
          response={highlight.response ?? null}
          topics={highlight.topics ?? []}
          works={actions.works}
          allTopics={actions.topics}
          suggestion={null}
          onSave={(changes) => actions.onChange(answer, changes)}
          onClose={() => setAnchor(null)}
        />
      )}
    </div>
  );
}

/** A sentence that names an author, to read in its source or to mark as a response. */
export function NamedSentence({
  link,
  use,
  actions,
}: {
  link: DebateLink;
  use: NameUse;
  actions: DebateActions;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [from, to] = use.mark;
  return (
    <div className="dv-named">
      <p>
        {use.sentence.slice(0, from)}
        <b>{use.sentence.slice(from, to)}</b>
        {use.sentence.slice(to)}
      </p>
      <div className="f">
        <button
          type="button"
          className="inline-flex min-w-0 flex-1 items-center gap-1 text-left hover:underline"
          onClick={() => actions.onOpenNamed(link.from, use)}
        >
          <ArrowUpRight className="size-3 flex-none" aria-hidden />
          <span className="truncate">{namedPlace(link.from, use)}</span>
        </button>
        {!actions.readOnly && (
          <button
            type="button"
            className={cn(SMALL, "text-muted-foreground")}
            title={t("Mark as a response")}
            onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
          >
            <MessageSquareReply className="size-3" aria-hidden />
            {t("Mark")}
          </button>
        )}
      </div>
      {anchor && (
        <ResponseDialog
          anchor={anchor}
          from={link.from}
          text={use.sentence}
          citation={namedPlace(link.from, use)}
          response={null}
          topics={[]}
          works={actions.works}
          allTopics={actions.topics}
          suggestion={{ to: link.to, why: "passage" }}
          onSave={(changes) => actions.onMark(link.from, use, changes)}
          onClose={() => setAnchor(null)}
        />
      )}
    </div>
  );
}

/** How many sentences show before you ask for the rest. */
const FIRST = 12;

export function NamedList({
  uses,
  actions,
}: {
  uses: Array<{ link: DebateLink; use: NameUse }>;
  actions: DebateActions;
}) {
  const [shown, setShown] = useState(FIRST);
  return (
    <>
      {uses.slice(0, shown).map(({ link, use }) => (
        <NamedSentence
          key={`${link.key}\n${use.page}\n${use.sentence}`}
          link={link}
          use={use}
          actions={actions}
        />
      ))}
      {uses.length > shown && (
        <button
          type="button"
          className={cn(SMALL, "mt-1 text-muted-foreground")}
          onClick={() => setShown(shown + 40)}
        >
          {t("Show more")}
        </button>
      )}
    </>
  );
}
