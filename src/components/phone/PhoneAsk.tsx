import { useEffect, useMemo, useRef, useState } from "react";
import type { Project } from "@scholarkit/editor/lib/paths";
import type { AccountServer } from "@scholarkit/editor/lib/account";
import { AnswerFoot } from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";
import { BinderChat, useChat, type ChatHost } from "@/lib/assistant/chat";
import { NO_ASSISTANT, OUR_MODEL } from "@/lib/assistant/providers";
import type { BinderCard } from "@/lib/assistant/tools";
import type { BinderAdder } from "@/lib/phone-add";
import { phoneChatHost } from "@/lib/phone-chat";
import type { BinderStore } from "@/lib/store";
import { AssistantPhone, sourceInfo, type SourceInfo } from "../Assistant";

/**
 * The assistant's conversation in a binder on the phone: one while the binder is open, kept as
 * the tabs change. Its tools reach the binder as it is now.
 */
export function usePhoneChat({
  store,
  current,
  write,
  adder,
  readOnly,
}: {
  store: BinderStore;
  current: () => Project | null;
  write: (path: string, source: string) => void;
  adder: BinderAdder;
  readOnly: boolean;
}): BinderChat {
  const host = useRef<ChatHost | null>(null);
  const locked = useRef(readOnly);
  useEffect(() => {
    locked.current = readOnly;
  }, [readOnly]);
  useEffect(() => {
    host.current = phoneChatHost({
      store,
      current,
      write,
      adder,
      readOnly: () => locked.current,
    });
  }, [store, current, write, adder]);
  // The chat reads the host when a question is asked, never while rendering.
  const [chat] = useState(
    // eslint-disable-next-line react-hooks/refs
    () =>
      new BinderChat(() => host.current!, {
        papers: Boolean(store.searchPapers),
        lookUp: true,
        freePdfs: Boolean(store.openAccessPdfs && store.download),
      }),
  );
  return chat;
}

/** Where the answers come from on the phone: our model, with the plan's month. */
function phoneSource(chat: BinderChat, store: BinderStore): SourceInfo {
  const usage = chat.state.usage;
  if (!store.assistantTurn)
    return {
      label: OUR_MODEL,
      usage: null,
      blocked: t("Sign in to your Scholarkit account to ask your sources."),
    };
  const info = sourceInfo(
    { ...NO_ASSISTANT, source: "scholarkit" },
    true,
    usage,
    false,
  );
  // There are no models of your own on the phone: only the plan's line.
  return info.plus
    ? { ...info, blocked: t("The assistant on our model comes with Plus.") }
    : info;
}

/** Ask (the fourth tab): ask the binder's sources, with the cards to keep what it proposes. */
export function PhoneAsk({
  chat,
  store,
  onOpenItem,
  onOpenQuote,
  server,
}: {
  chat: BinderChat;
  store: BinderStore;
  onOpenItem: (path: string) => void;
  onOpenQuote: (card: Extract<BinderCard, { type: "quote" }>) => void;
  /** Takes a report of an answer. */
  server?: Pick<AccountServer, "report">;
}) {
  const state = useChat(chat);
  const source = useMemo(
    () => phoneSource(chat, store),
    // The usage is in the chat's state: a new state, a new line.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chat, store, state.usage],
  );
  return (
    <AssistantPhone
      chat={chat}
      openItem={null}
      source={source}
      onOpenItem={onOpenItem}
      onOpenQuote={onOpenQuote}
      renderFoot={
        server &&
        ((answer, question) => (
          <AnswerFoot
            app="binder"
            question={question}
            answer={answer}
            server={server}
          />
        ))
      }
    />
  );
}
