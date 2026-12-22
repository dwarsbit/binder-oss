import { useState } from "react";
import { Field, NewProjectSheet, type PhoneProject } from "@scholarkit/mobile";
import type { AccountServer } from "@scholarkit/editor/lib/account";
import { t } from "@scholarkit/i18n";
import { BINDER_FILE, writeBinderInfo } from "@/lib/binder";
import type { serverStore } from "@/lib/server-store";

/** The binder's details, written to the phone's copy, which sends them to the account. */
async function fill(
  store: ReturnType<typeof serverStore>,
  question: string,
): Promise<void> {
  try {
    await store.load();
    await store.writePage(BINDER_FILE, writeBinderInfo(undefined, { question }));
    // On the phone within a moment; opening the binder sends what the account lacks.
    for (let wait = 0; wait < 50 && !store.saved(); wait++)
      await new Promise((done) => setTimeout(done, 100));
  } finally {
    store.close();
  }
}

/** New binder on the phone: a name and a research question, as in the browser. */
export function NewPhoneBinder({
  server,
  openStore,
  onMade,
  onClose,
}: {
  server: Pick<AccountServer, "createProject">;
  openStore: (id: string) => ReturnType<typeof serverStore>;
  onMade: (binder: PhoneProject) => void;
  onClose: () => void;
}) {
  const [question, setQuestion] = useState("");
  return (
    <NewProjectSheet
      title={t("New binder")}
      placeholder={t("Thesis")}
      create={t("Create binder")}
      make={(name) => server.createProject(name, "online")}
      fill={(id) => fill(openStore(id), question)}
      onMade={onMade}
      onClose={onClose}
    >
      <Field label={t("Research question, if you have one yet")}>
        <textarea
          className="phone-input phone-textarea"
          rows={3}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
      </Field>
    </NewProjectSheet>
  );
}
