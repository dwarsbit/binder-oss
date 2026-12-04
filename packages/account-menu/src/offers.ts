import { t } from "@scholarkit/i18n";
import type { UpgradeOffer } from "./upgrade";

/** What the upgrade dialog says for the features every app shares. An app's own features have their own. */

/** The assistant on our model, from Free. */
export const assistantOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Assistant"),
  title: t("Get the assistant on our model with Plus"),
  sentence: t(
    "Ask about your work, have it checked and drafted, without a key of your own. Our model runs in the EU and isn't trained on what you send.",
  ),
});

/** More of the assistant, when Plus used this month's share. */
export const moreAssistantOffer = (): UpgradeOffer => ({
  plan: "pro",
  feature: t("Assistant"),
  title: t("Pro has 4× more"),
  sentence: t(
    "You've used all of this month's assistant on Plus. Pro has four times as much, or wait until the 1st.",
  ),
  highlight: t("4× more use of the assistant than Plus"),
  replaces: "more-assistant",
});

/** Assistant memory, from Free. */
export const memoryOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Memory"),
  title: t("Get assistant memory and more with Plus"),
  sentence: t(
    "The assistant remembers what helps next time: about you, about each app and about each project. Only you have it.",
  ),
  highlight: t("Assistant memory, in every app"),
});

/** Sharing a project, from Free or Plus. */
export const sharingOffer = ({ binder = false } = {}): UpgradeOffer => ({
  plan: "pro",
  feature: t("Sharing"),
  title: t("Get sharing and more with Pro"),
  sentence: binder
    ? t(
        "Invite people to work in this binder with you, each with their own account. They can be on any plan.",
      )
    : t(
        "Invite people to work in this project with you, each with their own account. They can be on any plan.",
      ),
  highlight: t("Share projects with others"),
  replaces: "sharing",
});

/** Finding papers by title or author, from Free. */
export const paperSearchOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Paper search"),
  title: t("Get paper search and more with Plus"),
  sentence: t(
    "Find papers by title or author as you type, and add them with their reference.",
  ),
  highlight: t("Paper search by title or author, in every app"),
  replaces: "papers",
});

/** Every detail in paper search, from Plus. */
export const betterPaperSearchOffer = (): UpgradeOffer => ({
  plan: "pro",
  feature: t("Paper search"),
  title: t("Get improved paper search and more with Pro"),
  sentence: t(
    "Results with the year, the journal and a free PDF where there is one, so you pick the right paper.",
  ),
  highlight: t("Improved paper search results, with year, journal and free PDF"),
});
