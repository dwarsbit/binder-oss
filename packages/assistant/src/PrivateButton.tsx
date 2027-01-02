import { t } from "@scholarkit/i18n";
import { useEffect, useSyncExternalStore } from "react";
import type { Conversation } from "./conversation";
import { Icon } from "./icons";

export interface PrivateButtonProps<A> {
  conversation: Conversation<A>;
  /** Turns it on or off; the app starts over what it keeps beside the conversation. */
  onChange: (on: boolean) => void;
}

/**
 * Private mode, beside Send in the bar and the composer: on, the assistant remembers nothing of
 * the conversation. It shows only where memory is on, as elsewhere nothing is remembered anyway.
 */
export function PrivateButton<A>({ conversation, onChange }: PrivateButtonProps<A>) {
  const subscribe = (listener: () => void) => conversation.subscribe(listener);
  const on = useSyncExternalStore(subscribe, () => conversation.isPrivate);
  const remembers = useSyncExternalStore(subscribe, () => conversation.remembers);

  // Memory is turned on and off elsewhere: in the app's settings, or on the account page in
  // another tab. So it asks again when the person comes back to where they type.
  useEffect(() => {
    const check = () => void conversation.checkMemory();
    const onFocusIn = (e: FocusEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest(".assistant-bar, .assistant-composer")
      )
        check();
    };
    check();
    window.addEventListener("focus", check);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [conversation]);

  if (!on && !remembers) return null;
  return (
    <button
      type="button"
      className="assistant-private"
      aria-pressed={on}
      aria-label={t("Private mode")}
      title={
        on
          ? t("Turn off private mode and start a new conversation")
          : t("Private mode: nothing is remembered")
      }
      onClick={() => onChange(!on)}
    >
      <Icon name="hat-glasses" size={15} />
      {on && <span>{t("Private")}</span>}
    </button>
  );
}
