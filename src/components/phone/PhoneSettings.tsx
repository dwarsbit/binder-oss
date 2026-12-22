import { useEffect, useState, type ReactNode } from "react";
import { Sheet } from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";

/** The files Binder keeps on this phone: how much, and clearing them. */
export interface PhoneStorage {
  /** Bytes kept now. */
  used(): Promise<number>;
  /** The most it keeps before the oldest opened go. */
  limit: number;
  /** Clears every file; they come back when they are opened. */
  clear(): Promise<void>;
}

/** Sizes as people read them: "120 MB", "1.4 GB". */
export function sizeLabel(bytes: number): string {
  if (bytes >= 1024 ** 3)
    return t("{n} GB", { n: Number((bytes / 1024 ** 3).toFixed(1)) });
  return t("{n} MB", { n: Math.round(bytes / 1024 ** 2) });
}

/**
 * Settings on the phone: the account with its plan (bought in the App Store or Google Play
 * here), and the files kept on this phone.
 */
export function PhoneSettings({
  account,
  storage,
  version,
  onClose,
}: {
  /** The account card and its plan's rows. */
  account?: ReactNode;
  storage?: PhoneStorage;
  /** The app's version, for support. */
  version?: string;
  onClose: () => void;
}) {
  const [used, setUsed] = useState<number | null>(null);
  const [asked, setAsked] = useState(0);
  const [clearing, setClearing] = useState(false);
  useEffect(() => {
    if (!storage) return;
    let current = true;
    void storage.used().then(
      (bytes) => current && setUsed(bytes),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [storage, asked]);

  return (
    <Sheet title={t("Settings")} closeLabel={t("Done")} onClose={onClose}>
      {account && (
        <>
          <h3 className="phone-section">{t("Account")}</h3>
          <div className="binder-phone-settings-account">{account}</div>
        </>
      )}
      {storage && (
        <>
          <h3 className="phone-section">{t("On this phone")}</h3>
          <div className="phone-list binder-phone-storage">
            <p>
              {used === null
                ? t("Counting the files…")
                : t("Files on this phone: {used} of {limit}", {
                    used: sizeLabel(used),
                    limit: sizeLabel(storage.limit),
                  })}
            </p>
            <p className="phone-fine">
              {t(
                "Binder keeps the files you open, so you can read them offline. Past the limit, the ones opened longest ago go first.",
              )}
            </p>
            <button
              type="button"
              className="phone-button"
              disabled={clearing || !used}
              onClick={() => {
                setClearing(true);
                void storage.clear().finally(() => {
                  setClearing(false);
                  setAsked((n) => n + 1);
                });
              }}
            >
              {clearing ? t("Clearing…") : t("Clear files on this phone")}
            </button>
          </div>
        </>
      )}
      {version && (
        <p className="phone-fine text-center">{t("Binder {version}", { version })}</p>
      )}
    </Sheet>
  );
}
