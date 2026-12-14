import {
  clipMatchResponse,
  clipperBindersResponse,
  clipResponse,
  desktopTokenResponse,
  lookupWorkResponse,
  openAccessResponse,
  projectInfo,
  type ClipHighlight,
  type ClipPdf,
  type ClipRequest,
  type ClipStatus,
  type LookedUpWork,
} from "@scholarkit/contracts";
import { startLanguage, t, type CatalogLoaders } from "@scholarkit/i18n";
import de from "../../src/locales/de.json";
import es from "../../src/locales/es.json";
import fr from "../../src/locales/fr.json";
import nl from "../../src/locales/nl.json";
import { looksLikePdf, pdfForClip } from "./pdf";
import {
  accountAddress,
  DEFAULT_ORIGIN,
  getJSON,
  hlKey,
  LS,
  newHighlightId,
  newHighlights,
  setJSON,
  type BgMessage,
  type Captured,
  type NewBinderAnswer,
  type CategoryLabel,
  type ClipperState,
  type PageReport,
  type PdfSource,
  type SaveAnswer,
  type SaveRequest,
  type SignedInUser,
  type ToBg,
} from "./shared";

/**
 * The background worker: signing in, everything the extension asks our API, and saving. The
 * popup only shows what this answers, so a save finishes even when the popup closes.
 *
 * Built as a classic script, so it runs as Chrome's service worker and as Firefox's background
 * script alike: no top-level await, and the catalogs are static imports.
 */

const catalogs: CatalogLoaders = {
  de: async () => ({ default: de }),
  es: async () => ({ default: es }),
  fr: async () => ({ default: fr }),
  nl: async () => ({ default: nl }),
};
const languageReady = startLanguage({ loaders: catalogs, dev: false });

/** The highlight categories, with the labels the app's catalogs give them. */
const categoryLabels = (): CategoryLabel[] =>
  (
    [
      ["claim", "Claim"],
      ["definition", "Definition"],
      ["method", "Method"],
      ["finding", "Finding"],
      ["quote", "Quote"],
    ] as const
  ).map(([id, label]) => ({ id, label: t(label) }));

chrome.runtime.onInstalled.addListener(() => {
  void languageReady.then(() => {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: "save-page",
        title: t("Save page to Binder"),
        contexts: ["page"],
      });
      chrome.contextMenus.create({
        id: "save-selection",
        title: t("Save selection to Binder"),
        contexts: ["selection"],
      });
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (tab?.id === undefined) return;
  void quickSave(tab.id, info.menuItemId === "save-selection").catch(() => {});
});

chrome.runtime.onMessage.addListener((message: ToBg, sender, sendResponse) => {
  const answer = (work: Promise<unknown>) => {
    void work.then(sendResponse, (error: unknown) =>
      sendResponse({ ok: false, message: messageOf(error) }),
    );
    return true;
  };
  switch (message.type) {
    case "state":
      return answer(state());
    case "sign-in":
      return answer(signIn(message.create));
    case "sign-out":
      return answer(signOut());
    case "inspect":
      return answer(inspect());
    case "save":
      return answer(save(message.request));
    case "add-highlights":
      return answer(addHighlights(message.binder));
    case "highlight-mode":
      return answer(highlightMode(message.on));
    case "new-binder":
      return answer(newBinder(message.name));
    case "count":
      if (sender.tab?.id !== undefined) showCount(sender.tab.id, message.count);
      return;
  }
});

/** Makes a binder in the account, kept online like one made in Binder on the web. */
async function newBinder(name: string): Promise<NewBinderAnswer> {
  const project = projectInfo.parse(
    await api("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), source: "online", app: "binder" }),
    }),
  );
  await setJSON(LS.binder, project.id);
  return { ok: true, binder: { id: project.id, name: project.name, shared: false } };
}

// The badge counts the active page's highlights; a new page starts without one.
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading") void chrome.action.setBadgeText({ tabId, text: "" });
});

function showCount(tabId: number, count: number) {
  void chrome.action.setBadgeBackgroundColor({ tabId, color: "#0f5b62" });
  void chrome.action.setBadgeText({ tabId, text: count ? String(count) : "" });
}

// ---------- Talking to our API ----------

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const messageOf = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : t("Can't reach Scholarkit. Check your connection and try again.");

const origin = () => getJSON(LS.origin, DEFAULT_ORIGIN);

/**
 * A request to our API with the sign-in's token. A refused token signs the extension out.
 * Never with cookies: a browser that is signed in to Scholarkit would send its session
 * cookie too, and the API takes the cookie over the token and refuses it from an
 * extension's origin ("Cross-origin request refused").
 */
async function api(path: string, init: RequestInit = {}): Promise<unknown> {
  const token = await getJSON<string | null>(LS.token, null);
  if (!token) throw new ApiError(401, t("Sign in first."));
  const response = await fetch(`${await origin()}${path}`, {
    ...init,
    credentials: "omit",
    headers: {
      ...(typeof init.body === "string" ? { "content-type": "application/json" } : {}),
      ...init.headers,
      authorization: `Bearer ${token}`,
    },
  });
  if (response.status === 401) {
    await chrome.storage.local.remove([LS.token, LS.user]);
    throw new ApiError(401, t("You were signed out. Sign in again."));
  }
  const body = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok)
    throw new ApiError(
      response.status,
      typeof body?.message === "string" ? body.message : t("Something went wrong."),
    );
  return body;
}

async function state(): Promise<ClipperState> {
  return {
    origin: await origin(),
    user: (await getJSON<string | null>(LS.token, null))
      ? await getJSON<SignedInUser | null>(LS.user, null)
      : null,
  };
}

// ---------- Signing in ----------

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** The browser's name, which the account page shows next to the session. */
function browserName(): string {
  const agent = navigator.userAgent;
  if (/Firefox\//.test(agent)) return "Firefox";
  if (/Edg\//.test(agent)) return "Edge";
  return "Chrome";
}

/**
 * Signs in as the desktop apps do, with the browser's own window for extensions: the Allow page
 * (client=clipper) sends the code to the extension's address, and the code buys a token.
 */
async function signIn(create: boolean): Promise<ClipperState> {
  const server = await origin();
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  const sent = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const redirectUri = chrome.identity.getRedirectURL();
  const query = new URLSearchParams({
    code_challenge: challenge,
    code_challenge_method: "S256",
    redirect_uri: redirectUri,
    state: sent,
    client: "clipper",
    ...(create ? { prompt: "create" } : {}),
  });
  // A service worker waiting for a window is stopped after 30 seconds without extension calls.
  const keepAlive = setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
  let back: string | undefined;
  try {
    back = await chrome.identity.launchWebAuthFlow({
      url: accountAddress(server, `/desktop/authorize?${query}`),
      interactive: true,
    });
  } catch {
    throw new ApiError(0, t("Signing in was cancelled."));
  } finally {
    clearInterval(keepAlive);
  }
  const answer = new URL(back ?? redirectUri);
  const code = answer.searchParams.get("code");
  if (answer.searchParams.get("state") !== sent || !code)
    throw new ApiError(0, t("Signing in was cancelled."));
  const response = await fetch(`${server}/api/desktop/token`, {
    method: "POST",
    credentials: "omit",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      code,
      codeVerifier: verifier,
      redirectUri,
      deviceName: browserName(),
    }),
  });
  if (!response.ok)
    throw new ApiError(response.status, t("Signing in didn't work. Try again."));
  const { token, user } = desktopTokenResponse.parse(await response.json());
  await chrome.storage.local.set({
    [LS.token]: token,
    [LS.user]: { name: user.name, email: user.email } satisfies SignedInUser,
  });
  return state();
}

async function signOut(): Promise<ClipperState> {
  await api("/api/desktop/session", { method: "DELETE" }).catch(() => {});
  await chrome.storage.local.remove([LS.token, LS.user, LS.binder]);
  return state();
}

// ---------- The page ----------

/** The tab of the window the user is in, where the popup isn't. */
async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

/** Puts the content script into a tab, once; the popup's click grants the page (activeTab). */
async function inject(tabId: number): Promise<boolean> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return true;
  } catch {
    return false;
  }
}

function send(tabId: number, message: BgMessage): Promise<unknown> {
  return chrome.tabs.sendMessage(tabId, message);
}

/**
 * The page in a tab, or null where the browser lets no extension in (its own pages, stores). A
 * PDF in a viewer no script reaches, as Firefox's, is still a PDF: its address and title.
 */
async function capture(tab: chrome.tabs.Tab): Promise<Captured | null> {
  if (tab.id === undefined || !tab.url) return null;
  if (await inject(tab.id)) {
    try {
      return (await send(tab.id, {
        from: "binder-clipper",
        type: "capture",
      })) as Captured;
    } catch {
      // Not answered: try it as a PDF.
    }
  }
  if (!(await looksLikePdf(tab.url))) return null;
  const name = decodeURIComponent(new URL(tab.url).pathname.split("/").pop() ?? "");
  return {
    url: tab.url,
    title: (tab.title && tab.title !== tab.url ? tab.title : name).replace(
      /\.pdf$/i,
      "",
    ),
    isPdf: true,
    detected: {},
  };
}

/** The paper a page is: looked up through our API by its strongest ID, else as the page says. */
async function workOf(
  captured: Captured,
): Promise<{ work?: LookedUpWork; foundBy?: "doi" | "arxiv" | "pubmed" | "page" }> {
  const { detected } = captured;
  const ids = [
    ["doi", detected.doi],
    ["arxiv", detected.arxiv],
    ["pubmed", detected.pmid],
  ] as const;
  for (const [kind, id] of ids) {
    if (!id) continue;
    try {
      const { work } = lookupWorkResponse.parse(
        await api(`/api/lookup/work?${new URLSearchParams({ kind, id })}`),
      );
      return { work: { ...work, url: work.url || captured.url }, foundBy: kind };
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) throw error;
    }
  }
  return detected.work ? { work: detected.work, foundBy: "page" } : {};
}

/** Where the page's PDF can come from: the tab, the page's own link, or a free copy Unpaywall knows. */
async function pdfOf(
  captured: Captured,
  work?: LookedUpWork,
): Promise<PdfSource | undefined> {
  if (captured.isPdf) return { from: "tab", url: captured.url };
  if (captured.detected.pdfUrl) return { from: "page", url: captured.detected.pdfUrl };
  if (!work?.doi) return undefined;
  try {
    const { pdfs } = openAccessResponse.parse(
      await api(`/api/lookup/open-access?${new URLSearchParams({ doi: work.doi })}`),
    );
    return pdfs[0] ? { from: "open-access", url: pdfs[0] } : undefined;
  } catch {
    return undefined;
  }
}

/** The pages we have last read, so saving doesn't read the page again. */
const reports = new Map<
  number,
  { captured: Captured; work?: LookedUpWork; pdf?: PdfSource }
>();

async function inspect(): Promise<PageReport> {
  if (!(await getJSON<string | null>(LS.token, null)))
    return { ok: false, reason: "signed-out" };
  const tab = await activeTab();
  if (tab?.id === undefined || !tab.url || !/^https?:/i.test(tab.url))
    return { ok: false, reason: "page" };
  const captured = await capture(tab);
  if (!captured) return { ok: false, reason: "page" };
  try {
    const [found, binders, highlights] = await Promise.all([
      workOf(captured),
      api("/api/clipper/binders").then(
        (body) => clipperBindersResponse.parse(body).binders,
      ),
      getJSON<ClipHighlight[]>(hlKey(captured.url), []),
    ]);
    const doi = found.work?.doi;
    const [{ matches }, pdf] = await Promise.all([
      api(
        `/api/clipper/match?${new URLSearchParams({ url: captured.url, ...(doi ? { doi } : {}) })}`,
      ).then((body) => clipMatchResponse.parse(body)),
      pdfOf(captured, found.work),
    ]);
    reports.set(tab.id, { captured, work: found.work, pdf });
    const highlighting = await getJSON(LS.highlightMode, false);
    if (highlighting) {
      await languageReady;
      await send(tab.id, {
        from: "binder-clipper",
        type: "highlight-mode",
        on: true,
        labels: categoryLabels(),
      }).catch(() => {});
    }
    const remembered = await getJSON<string | null>(LS.binder, null);
    showCount(tab.id, highlights.length);
    return {
      ok: true,
      url: captured.url,
      title: captured.title,
      author: captured.author,
      ...found,
      kept: Boolean(captured.kept),
      pdf,
      isPdf: captured.isPdf,
      matches,
      highlights,
      highlightMode: highlighting,
      binders,
      binder: binders.some((b) => b.id === remembered)
        ? remembered
        : (binders[0]?.id ?? null),
      status: await getJSON<ClipStatus>(LS.status, "inbox"),
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      return { ok: false, reason: "signed-out" };
    if (error instanceof ApiError) throw error;
    return { ok: false, reason: "offline" };
  }
}

// ---------- Saving ----------

/** The clip for a page, as the server takes it. */
function clipOf(
  captured: Captured,
  work: LookedUpWork | undefined,
  binder: string,
  highlights: ClipHighlight[],
): ClipRequest {
  return {
    binder,
    url: captured.url,
    title: captured.title.slice(0, 300),
    author: captured.author?.slice(0, 300) || undefined,
    work,
    kept: captured.kept,
    highlights,
  };
}

/** Uploads a PDF into the binder as a file, before the clip names it. */
async function uploadPdf(binder: string, hash: string, bytes: Uint8Array<ArrayBuffer>) {
  await api(`/api/projects/${encodeURIComponent(binder)}/assets/${hash}`, {
    method: "PUT",
    headers: { "content-type": "application/pdf" },
    body: bytes,
  });
}

/** The clip's PDF: fetched here with the reader's access, or left to the server. */
async function clipPdf(binder: string, source: PdfSource): Promise<ClipPdf> {
  if (source.from === "open-access") return { url: source.url };
  return pdfForClip(source.url, (hash, bytes) => uploadPdf(binder, hash, bytes));
}

async function post(clip: ClipRequest): Promise<SaveAnswer> {
  try {
    const saved = clipResponse.parse(
      await api("/api/clipper/clips", { method: "POST", body: JSON.stringify(clip) }),
    );
    return { ok: true, clip: saved, origin: await origin() };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

async function save(request: SaveRequest): Promise<SaveAnswer> {
  const tab = await activeTab();
  const report = tab?.id === undefined ? undefined : reports.get(tab.id);
  if (!report) return { ok: false, message: t("Reload the page and try again.") };
  await setJSON(LS.binder, request.binder);
  await setJSON(LS.status, request.status);
  const highlights = await getJSON<ClipHighlight[]>(hlKey(report.captured.url), []);
  let pdf: ClipPdf | undefined;
  if (request.pdf && report.pdf) {
    try {
      pdf = await clipPdf(request.binder, report.pdf);
    } catch (error) {
      return { ok: false, message: messageOf(error) };
    }
  }
  const answer = await post({
    ...clipOf(report.captured, report.work, request.binder, highlights),
    pdf,
    status: request.status,
    tags: request.tags.length ? request.tags : undefined,
    note: request.note.trim() || undefined,
  });
  // A PDF uploaded first was stored then: count it with the clip.
  if (answer.ok && pdf && "size" in pdf && answer.clip.file === "pdf")
    answer.clip.bytes += pdf.size;
  return answer;
}

/** Sends the highlights an item doesn't have yet to the binder that holds it. */
async function addHighlights(binder: string): Promise<SaveAnswer> {
  const tab = await activeTab();
  const report = tab?.id === undefined ? undefined : reports.get(tab.id);
  if (!report) return { ok: false, message: t("Reload the page and try again.") };
  const highlights = await getJSON<ClipHighlight[]>(hlKey(report.captured.url), []);
  // The server leaves out the ones it has; this only keeps the request small.
  const { matches } = clipMatchResponse.parse(
    await api(
      `/api/clipper/match?${new URLSearchParams({ url: report.captured.url })}`,
    ),
  );
  const saved = matches.find((match) => match.binder.id === binder)?.highlights ?? [];
  return post({
    ...clipOf(report.captured, report.work, binder, newHighlights(highlights, saved)),
    kept: undefined,
  });
}

/** The context menu: saves to the binder saved to last, the selection as a highlight. */
async function quickSave(tabId: number, selection: boolean) {
  const binder = await getJSON<string | null>(LS.binder, null);
  if (!binder || !(await getJSON<string | null>(LS.token, null))) {
    await chrome.action.openPopup().catch(() => {});
    return;
  }
  const tab = await chrome.tabs.get(tabId);
  const captured = await capture(tab);
  if (!captured) return;
  const key = hlKey(captured.url);
  const highlights = await getJSON<ClipHighlight[]>(key, []);
  if (selection && captured.selection) {
    highlights.push({
      id: newHighlightId(),
      category: await getJSON<ClipHighlight["category"]>(LS.lastCategory, "quote"),
      text: captured.selection,
    });
    await setJSON(key, highlights.slice(-500));
    showCount(tabId, highlights.length);
  }
  const { work } = await workOf(captured);
  const pdf = captured.isPdf
    ? await clipPdf(binder, { from: "tab", url: captured.url }).catch(() => undefined)
    : undefined;
  const answer = await post({
    ...clipOf(captured, work, binder, highlights),
    pdf,
    status: await getJSON<ClipStatus>(LS.status, "inbox"),
  });
  void chrome.action.setBadgeText({ tabId, text: answer.ok ? "✓" : "!" });
}

async function highlightMode(on: boolean) {
  await setJSON(LS.highlightMode, on);
  await languageReady;
  const tab = await activeTab();
  if (tab?.id !== undefined && (await inject(tab.id)))
    await send(tab.id, {
      from: "binder-clipper",
      type: "highlight-mode",
      on,
      labels: categoryLabels(),
    }).catch(() => {});
  return { ok: true };
}
