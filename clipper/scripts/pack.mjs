// Writes the clipper's manifests after the vite builds: dist-clipper for
// Chrome and Edge (a service worker), dist-clipper-firefox for Firefox (a
// background script, and the settings Gecko asks for). The version is the
// Clipper's own, from clipper/CHANGELOG.md; the store texts are in _locales.
//
//   node clipper/scripts/pack.mjs
//
// Load dist-clipper unpacked in Chrome or Edge, dist-clipper-firefox as a
// temporary add-on in Firefox (about:debugging).
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../../dist-clipper", import.meta.url));
const firefox = fileURLToPath(new URL("../../dist-clipper-firefox", import.meta.url));
// The Clipper's own version: the newest heading of its changelog, released or not.
const version = /^## (\d+\.\d+\.\d+)/m.exec(
  readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8"),
)?.[1];
if (!version) throw new Error("clipper/CHANGELOG.md has no version heading");

const icons = {
  16: "icons/binder-16.png",
  32: "icons/binder-32.png",
  48: "icons/binder-48.png",
  128: "icons/binder-128.png",
};

const shared = {
  manifest_version: 3,
  name: "Binder Clipper",
  // The description in the browser's language, from _locales.
  description: "__MSG_description__",
  default_locale: "en",
  version,
  icons,
  // activeTab: the page is read only when you open the Clipper or use its menu on it.
  permissions: ["storage", "scripting", "activeTab", "contextMenus", "identity"],
  host_permissions: ["https://api.scholarkit.app/*"],
  // A Scholarkit server of one's own, asked for in the settings.
  optional_host_permissions: [
    "https://*/*",
    "http://localhost/*",
    "http://127.0.0.1/*",
  ],
  action: {
    default_popup: "popup.html",
    default_title: "Binder Clipper",
    default_icon: icons,
  },
  options_ui: { page: "options.html", open_in_tab: true },
  commands: {
    _execute_action: {
      suggested_key: { default: "Alt+Shift+B" },
      description: "__MSG_open__",
    },
  },
};

writeFileSync(
  `${out}/manifest.json`,
  `${JSON.stringify(
    {
      ...shared,
      background: { service_worker: "background.js" },
    },
    null,
    2,
  )}\n`,
);

rmSync(firefox, { recursive: true, force: true });
mkdirSync(firefox, { recursive: true });
cpSync(out, firefox, { recursive: true });
writeFileSync(
  `${firefox}/manifest.json`,
  `${JSON.stringify(
    {
      ...shared,
      background: { scripts: ["background.js"] },
      browser_specific_settings: {
        gecko: {
          id: "clipper@scholarkit.app",
          // 140 (the ESR since mid-2025) shows data_collection_permissions and highlights.
          strict_min_version: "140.0",
          // What Firefox shows before installing: the pages you save, and the sign-in.
          data_collection_permissions: {
            required: ["websiteContent", "authenticationInfo"],
          },
        },
        // No gecko_android: Firefox for Android has no identity API, so the Clipper
        // can't sign in there, and declaring it makes Firefox Add-ons list it for Android.
      },
    },
    null,
    2,
  )}\n`,
);

console.log(`Clipper ${version} packed: ${out} (Chrome), ${firefox} (Firefox)`);
