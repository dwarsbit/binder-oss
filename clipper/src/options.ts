import { startLanguage, t, type Catalog, type CatalogLoaders } from "@scholarkit/i18n";
import {
  DEFAULT_ORIGIN,
  getJSON,
  LS,
  setJSON,
  type ClipperState,
  type ToBg,
} from "./shared";

/**
 * The settings page: who the Clipper is signed in as, and the address of the Scholarkit server
 * it saves to. Another server than ours needs its own permission, which is asked for here.
 */

const files = import.meta.glob<{ default: Catalog }>("../../src/locales/*.json");
const catalogs: CatalogLoaders = Object.fromEntries(
  Object.entries(files)
    .map(([path, load]) => [/([\w-]+)\.json$/.exec(path)?.[1] ?? "", load] as const)
    .filter(([code]) => code !== "" && code !== "en"),
);
await startLanguage({ loaders: catalogs, dev: false });

const dark = matchMedia("(prefers-color-scheme: dark)");
const applyTheme = () =>
  document.documentElement.classList.toggle("dark", dark.matches);
applyTheme();
dark.addEventListener("change", applyTheme);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $("status");
const originInput = $<HTMLInputElement>("origin");

const say = (text: string, error = false) => {
  status.textContent = text;
  status.className = error ? "error" : "";
};

const send = <T>(message: ToBg) => chrome.runtime.sendMessage(message) as Promise<T>;

async function showAccount() {
  const state = await send<ClipperState>({ type: "state" });
  $("account").textContent = state.user
    ? t("Signed in as {email}.", { email: state.user.email })
    : t("Not signed in. Open Binder Clipper from the toolbar to sign in.");
  $("sign-out").hidden = !state.user;
}

async function main() {
  document.title = t("Binder Clipper settings");
  $("title").textContent = t("Binder Clipper settings");
  $("account-title").textContent = t("Account");
  $("sign-out").textContent = t("Sign out");
  $("origin-title").textContent = t("Scholarkit server");
  $("save").textContent = t("Save");
  $("note").textContent = t(
    "Leave this as it is unless you run Scholarkit on a server of your own. Then enter its address, such as https://scholarkit.example.com.",
  );
  originInput.value = await getJSON(LS.origin, DEFAULT_ORIGIN);
  await showAccount();

  $("sign-out").addEventListener("click", () => {
    void send({ type: "sign-out" }).then(showAccount);
  });

  $("save").addEventListener("click", () => {
    let url: URL;
    try {
      url = new URL(originInput.value.trim());
    } catch {
      say(t("That isn't an address."), true);
      return;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      say(t("That isn't an address."), true);
      return;
    }
    const origin = url.origin;
    void (async () => {
      if (origin !== DEFAULT_ORIGIN) {
        const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
        if (!granted) {
          say(
            t("The permission wasn't given, so the Clipper can't reach that server."),
            true,
          );
          return;
        }
      }
      if (origin !== (await getJSON(LS.origin, DEFAULT_ORIGIN))) {
        // A token is for one server: signing in again on the new one.
        await send({ type: "sign-out" });
        await setJSON(LS.origin, origin);
        await showAccount();
      }
      say(t("Saved."));
    })();
  });
}

void main();
