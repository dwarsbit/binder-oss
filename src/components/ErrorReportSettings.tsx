import { useState } from "react";
import { t } from "@scholarkit/i18n";
import { SettingsRow, Switch } from "@scholarkit/settings";
import { errorReportsOn, setErrorReports } from "@/lib/monitoring";

/** The desktop app's "Send error reports" setting. */
export function ErrorReportSettings() {
  const [on, setOn] = useState(errorReportsOn);
  return (
    <SettingsRow
      label={t("Send error reports")}
      description={t(
        "When something goes wrong, Binder sends what failed and where in its code, so we can fix it. Never your text, file names or email address.",
      )}
      control={
        <Switch
          checked={on}
          label={t("Send error reports")}
          onChange={(next) => {
            setOn(next);
            void setErrorReports(next);
          }}
        />
      }
    />
  );
}
