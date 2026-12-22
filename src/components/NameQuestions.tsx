import { MapPin, User } from "lucide-react";
import type { EntityKind } from "@/lib/people";
import { t } from "@scholarkit/i18n";

/** A name on a proposed event that may be someone in the binder already. */
export interface NameQuestion {
  key: string;
  kind: EntityKind;
  /** The name as the source gives it. */
  name: string;
  /** The person or place of the binder they may be. */
  other: string;
  /** The source it comes from, where more than one may ask. */
  source?: string;
  onAnswer: (same: boolean) => void;
}

const BUTTON =
  "inline-flex h-6 flex-none items-center rounded-[5px] px-2 text-xs font-medium hover:bg-muted";

/** “Is Willem van Oranje the same person as William of Orange?” Same, or Different. */
export function NameQuestions({ questions }: { questions: NameQuestion[] }) {
  if (!questions.length) return null;
  return (
    <div role="list" aria-label={t("Names to check")}>
      {questions.map((q) => {
        const Icon = q.kind === "person" ? User : MapPin;
        return (
          <div key={q.key} role="listitem" className="name-q">
            <Icon className="size-3.5 flex-none text-tint-foreground" aria-hidden />
            <span className="min-w-0 flex-1">
              {q.kind === "person"
                ? t("Is “{name}” the same person as {other}?", {
                    name: q.name,
                    other: q.other,
                  })
                : t("Is “{name}” the same place as {other}?", {
                    name: q.name,
                    other: q.other,
                  })}
              {q.source && <span className="text-muted-foreground"> · {q.source}</span>}
            </span>
            <button
              type="button"
              className={`${BUTTON} text-tint-foreground hover:bg-tint-soft`}
              onClick={() => q.onAnswer(true)}
            >
              {t("Same")}
            </button>
            <button
              type="button"
              className={`${BUTTON} text-muted-foreground hover:text-foreground`}
              onClick={() => q.onAnswer(false)}
            >
              {t("Different")}
            </button>
          </div>
        );
      })}
    </div>
  );
}
