import type { UpgradeOffer } from "@scholarkit/account-menu";
import { t } from "@scholarkit/i18n";

/** What the upgrade dialog says for Binder's own features on Plus and Pro. */

export const relatedOffer = (): UpgradeOffer => ({
  plan: "plus",
  feature: t("Related research"),
  title: t("Get related research and more with Plus"),
  sentence: t(
    "See papers like this one, the papers it cites and the papers that cite it, and add them to your binder in one click.",
  ),
  highlight: t("Related research for every paper in Binder"),
});

export const suggestionsOffer = (): UpgradeOffer => ({
  plan: "pro",
  feature: t("Suggestions"),
  title: t("Get suggestions for your binder and more with Pro"),
  sentence: t(
    "Papers your binder is missing, from what all its sources cite and are cited by.",
  ),
  highlight: t("Suggestions for your whole binder in Binder"),
});
