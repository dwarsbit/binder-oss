import { t } from "@scholarkit/i18n";

/** What is on the clipboard, or null where the browser keeps that to itself. */
export async function clipboardText(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

/** A place to paste in, for a browser that doesn’t let a button do it. */
export function PasteBox({
  onText,
  onClose,
}: {
  onText: (text: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="cht-paste">
      <textarea
        autoFocus
        aria-label={t("Paste your table here")}
        placeholder={t("Paste your table here")}
        value=""
        onChange={(event) => onText(event.target.value)}
        onPaste={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onText(event.clipboardData.getData("text/plain"));
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          onClose();
        }}
      />
      <button type="button" className="cht-button" onClick={onClose}>
        {t("Cancel")}
      </button>
    </div>
  );
}
