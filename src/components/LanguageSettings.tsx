import { useState } from "react";
import {
  LANGUAGES,
  PSEUDO_LANGUAGE,
  resolveLanguage,
  savedLanguage,
  SYSTEM,
  t,
} from "@scholarkit/i18n";
import { languageCodes, switchLanguage } from "@/lib/languages";
import { Select } from "@scholarkit/editor/components/Select";
import { SettingsRow } from "@scholarkit/settings";

const FIELD =
  "h-7 w-48 rounded-md border bg-background px-2 text-[13px] outline-none focus:border-ring";

/** A language's own name, for the list and the system choice. */
function nameOf(code: string): string {
  if (code === PSEUDO_LANGUAGE.code) return PSEUDO_LANGUAGE.name;
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * The interface language: the device's, or one picked here. Shown once a
 * second language ships, and in development with the pseudo-language.
 */
export function LanguageSettings() {
  const [value, setValue] = useState(savedLanguage);
  const [problem, setProblem] = useState<string | null>(null);
  if (languageCodes.length < 2) return null;
  const system = nameOf(resolveLanguage(SYSTEM, navigator.languages, languageCodes));

  const choose = (next: string) => {
    if (next === value) return;
    setValue(next);
    switchLanguage(next).catch((error: unknown) => {
      setValue(value);
      setProblem(messageOf(error));
    });
  };

  return (
    <SettingsRow
      label={t("Interface language")}
      description={t(
        "Menus, buttons and messages. Your items and notes keep their own language. Binder reloads to switch.",
      )}
      control={
        <Select
          id="interface-language"
          className={FIELD}
          aria-label={t("Interface language")}
          value={value}
          options={[
            { value: SYSTEM, label: t("System ({language})", { language: system }) },
            ...languageCodes.map((code) => ({
              value: code,
              label: nameOf(code),
              lang: code,
            })),
          ]}
          onChange={choose}
        />
      }
    >
      {problem && <p className="pb-2 text-xs text-destructive">{problem}</p>}
    </SettingsRow>
  );
}
