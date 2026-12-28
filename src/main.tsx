import React from "react";
import ReactDOM from "react-dom/client";
import { askThrough, startFeatures } from "@scholarkit/features";
import { startLanguage } from "@scholarkit/i18n";
import { guardStartUp } from "@scholarkit/updates/web/start-up";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import { invoke } from "@tauri-apps/api/core";
import { catalogs, saveBeforeReload } from "./lib/languages";
import { startMonitoring } from "./lib/monitoring";
import { isPhone } from "@scholarkit/mobile/phone";
import "./index.css";
// Light, Dark or the system's, from Settings, before the first paint.
import "./lib/theme";
import { ContextMenuHost, TooltipHost } from "@scholarkit/menu";

// After a deploy, an open page can ask for a code file that only the other version has. Reload
// once to get the version now served, and say so if the app still can't start, instead of
// leaving the page blank (@scholarkit/updates/web/start-up).
const startUp = guardStartUp({ app: "Binder" });

// The desktop app has its own menus: the webview's (Reload, Inspect
// Element) shows only in fields, for spelling and copy and paste, and
// in development.
if (isDesktop && !isPhone && import.meta.env.PROD) {
  window.addEventListener("contextmenu", (event) => {
    const target = event.target as Element | null;
    if (!target?.closest?.("input, textarea, [contenteditable='true'], .cm-editor")) {
      event.preventDefault();
    }
  });
}

void start().catch(startUp.failed);

/** Which new features to show, asked through the Rust side. */
const askServer = () =>
  invoke<{ status: number; body: string }>("server_request", {
    method: "GET",
    path: "/api/features",
    json: null,
    bytes: null,
  });

/**
 * The language and the features come first: the app's modules translate
 * their text and look at the features as they load, so they load once both
 * are known.
 */
async function start() {
  void startMonitoring();
  await Promise.all([
    startLanguage({ loaders: catalogs, dev: import.meta.env.DEV }),
    startFeatures({
      ask: isDesktop ? askThrough(askServer) : undefined,
      phone: isPhone,
      dev: import.meta.env.DEV,
    }),
  ]);
  const [
    { default: App },
    { Desktop },
    { Mobile },
    { Web },
    { UpdateCard },
    updates,
    { NewVersionCard },
    { watchNewVersion },
    sample,
    store,
    { writingChecks },
  ] = await Promise.all([
    import("./App"),
    import("./components/Desktop"),
    import("./components/Mobile"),
    import("./components/Web"),
    import("@scholarkit/updates/components/UpdateCard"),
    import("./lib/updates"),
    import("@scholarkit/updates/web/NewVersionCard"),
    import("@scholarkit/updates/web/new-version"),
    import("./lib/sample"),
    import("./lib/store"),
    import("./lib/writing"),
  ]);
  const { DOWNLOAD_URL, updater } = updates;
  // The browser build says when a newer one is served (development builds have no name).
  const newVersion =
    !isDesktop && import.meta.env.MODE === "web"
      ? watchNewVersion(import.meta.env.BASE_URL)
      : null;

  // The desktop app keeps a binder as a folder on disk. The phone app keeps the account's
  // binders, with a copy on the phone. The web build (`pnpm build:web`) runs on the Scholarkit
  // server and keeps binders in the account. Any other browser build is the demo, which keeps a
  // sample binder in the browser's own storage.
  const app = isPhone ? (
    <Mobile />
  ) : isDesktop ? (
    <>
      <Desktop />
      {updater && (
        <UpdateCard
          updater={updater}
          app="Binder"
          downloadUrl={DOWNLOAD_URL}
          openUrl={(url) => void invoke("open_in_browser", { url }).catch(() => {})}
        />
      )}
    </>
  ) : import.meta.env.MODE === "web" ? (
    <>
      <Web />
      {newVersion && <NewVersionCard watcher={newVersion} save={saveBeforeReload} />}
    </>
  ) : (
    <App
      store={store.browserStore(sample.SAMPLE_BINDER, sample.SAMPLE_FILES)}
      writing={writingChecks("demo")}
    />
  );

  // The desktop app checks for a new version soon after it starts, and once a day after that.
  // Development builds only check from Settings.
  if (import.meta.env.PROD) updater?.start();

  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      {app}
      {!isPhone && <ContextMenuHost />}
      {!isPhone && <TooltipHost />}
    </React.StrictMode>,
  );
}
