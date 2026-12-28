import { piecesOf, toHtml, toPlain } from "@scholarkit/chart";
import { t } from "@scholarkit/i18n";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** A text in which letters such as t and p are in italics, and stay on one line with their value. */
export function Letters({ text }: { text: string }) {
  return piecesOf(text.replace(/ ([=<>]) /g, "\u00a0$1\u00a0")).map((piece, n) =>
    piece.italic ? <i key={n}>{piece.text}</i> : <span key={n}>{piece.text}</span>,
  );
}

/** Copies a sentence with its italics, which Word and Cursive keep. */
async function copyLetters(text: string) {
  const plain = toPlain(text);
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([toHtml(text)], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
  } catch {
    await navigator.clipboard.writeText(plain);
  }
}

/** The sentence for a paper, with a button to copy it. */
export function ForPaper({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="cht-paper">
      <header>
        <h4>{t("For your paper")}</h4>
        <button
          type="button"
          className="cht-button is-quiet"
          onClick={() =>
            void copyLetters(text)
              .then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              })
              .catch(() => {})
          }
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? t("Copied") : t("Copy")}
        </button>
      </header>
      <p>
        <Letters text={text} />
      </p>
    </section>
  );
}
