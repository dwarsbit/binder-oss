import { t } from "@scholarkit/i18n";
import { languageName, LANGUAGES } from "./text-language";

/**
 * The languages a source can be set to, for a select. The first leaves
 * it to Binder and says what it reads in the text: `read`. A language
 * of the item's that isn't in the list is there too.
 */
export function languageOptions(
  value: string,
  read: string,
): Array<{ value: string; label: string }> {
  return [
    {
      value: "",
      label: read
        ? t("{language}, from the text", { language: languageName(read) })
        : t("Not known"),
    },
    ...[...new Set([...LANGUAGES, ...(value ? [value] : [])])]
      .map((code) => ({ value: code, label: languageName(code) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];
}
