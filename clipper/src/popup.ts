import type {
  ClipHighlight,
  ClipMatch,
  ClipperBinder,
  ClipStatus,
  LookedUpWork,
} from "@scholarkit/contracts";
import { startLanguage, t, type Catalog, type CatalogLoaders } from "@scholarkit/i18n";
import {
  binderPage,
  CATEGORY_COLORS,
  newHighlights,
  type ClipperState,
  type PageReport,
  type SaveAnswer,
  type SaveRequest,
  type NewBinderAnswer,
  type ToBg,
} from "./shared";

/**
 * The toolbar popup: sign in, then see what the page is, pick a binder and save it; or, on a
 * page a binder holds already, add the highlights made since. The background worker does the
 * work, so a save finishes even if the popup closes.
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

const main = document.getElementById("main")!;

function send<T>(message: ToBg): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

// ---------- A small way to make elements ----------

type Child = Node | string | null | undefined | false;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Record<string, string | boolean | EventListener>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (typeof value === "function") element.addEventListener(key.slice(2), value);
    else if (key === "class") element.className = String(value);
    else element.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children) if (child) element.append(child);
  return element;
}

const SVG = "http://www.w3.org/2000/svg";
function icon(paths: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths.split("|")) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}
// Lucide's icons (ISC), as in the apps: each path of a drawing, with a | between them.
const CHECK = "M20 6 9 17l-5-5";
const FILE =
  "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z|M14 2v5a1 1 0 0 0 1 1h5";
const BOOKMARK =
  "M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z";
const CHEVRON = "m6 9 6 6 6-6";
const CROSS = "M18 6 6 18|m6 6 12 12";
/** The settings gear the apps show. */
const GEAR =
  "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915|M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0";

function show(...children: Child[]) {
  main.replaceChildren(
    ...children.filter((child): child is Node | string => Boolean(child)),
  );
}

const loading = (text: string) => show(h("div", { class: "loading" }, text));

// ---------- Names ----------

const kindName = (type: LookedUpWork["type"]): string =>
  ({
    article: t("Article"),
    book: t("Book"),
    chapter: t("Chapter"),
    conference: t("Conference paper"),
    thesis: t("Thesis"),
    report: t("Report"),
    webpage: t("Web page"),
    other: t("Paper"),
  })[type] ?? t("Paper");

const statusName = (status: string | null) =>
  ({
    inbox: t("Inbox"),
    "to-read": t("To read"),
    reading: t("Reading"),
    processed: t("Processed"),
    "set-aside": t("Set aside"),
  })[status ?? ""] ?? "";

const categoryName = (category: ClipHighlight["category"]) =>
  ({
    claim: t("Claim"),
    definition: t("Definition"),
    method: t("Method"),
    finding: t("Finding"),
    quote: t("Quote"),
  })[category];

const initials = (name: string, email: string) =>
  (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("") || email[0]
  ).toUpperCase();

/** "Okafor, Maria" as "Maria Okafor", for reading. */
const readable = (name: string) => {
  const [family, given] = name.split(/,\s*/, 2);
  return given ? `${given} ${family}` : name;
};

const day = (iso: string) => {
  const date = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(document.documentElement.lang || undefined, {
        day: "numeric",
        month: "long",
      });
};

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

// ---------- States ----------

let state: ClipperState = { origin: "", user: null };

function header() {
  const avatar = document.getElementById("avatar")!;
  const settings = document.getElementById("settings")!;
  settings.replaceChildren(icon(GEAR));
  settings.title = t("Clipper settings");
  settings.setAttribute("aria-label", t("Clipper settings"));
  settings.onclick = () => void chrome.runtime.openOptionsPage();
  settings.hidden = false;
  avatar.hidden = !state.user;
  if (state.user) {
    avatar.textContent = initials(state.user.name, state.user.email);
    avatar.title = t("Signed in as {email}", { email: state.user.email });
  }
}

function signedOut(error?: string) {
  header();
  const signIn = (create: boolean) => async () => {
    loading(t("Signing in…"));
    const answer = await send<ClipperState | { ok: false; message: string }>({
      type: "sign-in",
      create,
    });
    if ("user" in answer && answer.user) {
      state = answer;
      void inspect();
    } else signedOut("message" in answer ? answer.message : undefined);
  };
  show(
    h(
      "div",
      { class: "hero" },
      h("img", { src: "/icons/binder.svg", alt: "" }),
      h("h1", {}, t("Save papers and pages to Binder")),
      h(
        "p",
        {},
        t(
          "Keep what you read, with your highlights, in a binder in your Scholarkit account.",
        ),
      ),
      h(
        "button",
        { type: "button", class: "primary", onclick: signIn(false) },
        t("Sign in with Scholarkit"),
      ),
      error ? h("p", { class: "error", role: "alert" }, error) : null,
      h(
        "div",
        { class: "small" },
        `${t("No account yet?")} `,
        h("button", { type: "button", onclick: signIn(true) }, t("Create one, free")),
      ),
    ),
  );
}

function problem(text: string) {
  header();
  show(h("div", { class: "loading" }, text));
}

function workCard(report: Extract<PageReport, { ok: true }>) {
  const work = report.work;
  if (!work)
    return h(
      "div",
      { class: "work" },
      h("span", { class: "kind" }, report.isPdf ? t("PDF") : t("Web page")),
      h("div", { class: "title" }, report.title || hostOf(report.url)),
      report.author ? h("div", { class: "authors" }, report.author) : null,
      h("div", { class: "meta" }, hostOf(report.url)),
      report.kept
        ? h(
            "div",
            { class: "meta" },
            t("The article text is kept, so you can read it offline"),
          )
        : null,
    );
  const authors = work.author.map(readable);
  const meta = [work.container, work.year, work.doi].filter(Boolean).join(" · ");
  const foundBy = {
    doi: t("Details found by DOI"),
    arxiv: t("Details found by arXiv ID"),
    pubmed: t("Details found by PubMed ID"),
    page: t("Details from this page"),
  }[report.foundBy ?? "page"];
  return h(
    "div",
    { class: "work" },
    h("span", { class: "kind" }, kindName(work.type)),
    h("div", { class: "title" }, work.title || report.title),
    authors.length
      ? h(
          "div",
          { class: "authors" },
          authors.length > 4
            ? `${authors.slice(0, 3).join(", ")} ${t("and others")}`
            : authors.join(", "),
        )
      : null,
    meta ? h("div", { class: "meta" }, meta) : null,
    h(
      "div",
      { class: "found" },
      report.foundBy === "page" ? null : icon(CHECK),
      foundBy,
    ),
  );
}

/**
 * A name field and Create button that make a binder in the account. Enter makes it,
 * Escape calls onCancel, when there is one.
 */
function newBinderForm(
  onCreated: (binder: ClipperBinder) => void,
  onCancel?: () => void,
) {
  const input = h("input", {
    type: "text",
    class: "text",
    placeholder: t("Name of the new binder"),
    "aria-label": t("Name of the new binder"),
    maxlength: "200",
  });
  const create = h("button", { type: "button", class: "secondary" }, t("Create"));
  const problem = h("p", { class: "error", hidden: true });
  const submit = async () => {
    const name = input.value.trim();
    if (!name) return input.focus();
    create.disabled = input.disabled = true;
    const answer = await send<NewBinderAnswer>({ type: "new-binder", name });
    create.disabled = input.disabled = false;
    if (answer.ok) return onCreated(answer.binder);
    problem.textContent = answer.message;
    problem.hidden = false;
    input.focus();
  };
  create.onclick = () => void submit();
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void submit();
    } else if (event.key === "Escape" && onCancel) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  });
  queueMicrotask(() => input.focus());
  return h(
    "div",
    { class: "new-binder" },
    h("div", { class: "inline" }, input, create),
    problem,
  );
}

/**
 * The binder picker: a button that opens the list, with the arrow keys and Enter.
 * The list ends with New binder, which asks for a name in its place.
 */
function binderPicker(
  binders: ClipperBinder[],
  selected: string,
  onChange: (id: string) => void,
) {
  let current = selected;
  const label = h("span", { class: "value" });
  const button = h(
    "button",
    {
      type: "button",
      id: "binder",
      "aria-haspopup": "listbox",
      "aria-expanded": "false",
    },
    h("span", { class: "swatch" }),
    label,
  );
  button.append(icon(CHEVRON));
  button.lastElementChild?.setAttribute("class", "chev");
  const list = h("ul", { class: "options", role: "listbox", hidden: true });
  const wrap = h("div", { class: "select" }, button, list);
  const name = (id: string) => binders.find((b) => b.id === id)?.name ?? "";
  /** The options: the binders, then New binder. */
  const count = () => binders.length + 1;
  const render = () => {
    label.textContent = name(current);
    list.replaceChildren(
      ...binders.map((binder) =>
        h(
          "li",
          {
            role: "option",
            "aria-selected": String(binder.id === current),
            "data-id": binder.id,
            onclick: () => pick(binder.id),
          },
          h("span", {}, binder.name),
          binder.shared ? h("small", {}, t("Shared")) : null,
        ),
      ),
      h(
        "li",
        {
          role: "option",
          "aria-selected": "false",
          class: "new",
          onclick: () => startNew(),
        },
        h("span", {}, t("New binder…")),
      ),
    );
  };
  let active = -1;
  const open = (on: boolean) => {
    list.hidden = !on;
    button.setAttribute("aria-expanded", String(on));
    active = binders.findIndex((b) => b.id === current);
    mark();
  };
  const mark = () =>
    [...list.children].forEach((item, n) =>
      item.classList.toggle("active", n === active),
    );
  const pick = (id: string) => {
    current = id;
    render();
    open(false);
    button.focus();
    onChange(id);
  };
  const back = () => {
    wrap.replaceChildren(button, list);
    button.focus();
  };
  const startNew = () => {
    open(false);
    wrap.replaceChildren(
      newBinderForm((binder) => {
        binders.push(binder);
        back();
        pick(binder.id);
      }, back),
    );
  };
  button.addEventListener("click", () => open(list.hidden !== false));
  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) open(true);
      active = Math.max(
        0,
        Math.min(count() - 1, active + (event.key === "ArrowDown" ? 1 : -1)),
      );
      mark();
      list.children[active]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && !list.hidden && active >= 0) {
      event.preventDefault();
      if (active === binders.length) startNew();
      else pick(binders[active]!.id);
    } else if (event.key === "Escape" && !list.hidden) {
      event.preventDefault();
      open(false);
    }
  });
  document.addEventListener("click", (event) => {
    if (!wrap.contains(event.target as Node)) open(false);
  });
  render();
  return wrap;
}

function tagsInput(tags: string[]) {
  const input = h("input", {
    type: "text",
    id: "tags",
    placeholder: t("Add…"),
    "aria-label": t("Tags"),
  });
  const box = h("div", { class: "tags" });
  const render = () =>
    box.replaceChildren(
      ...tags.map((tag, n) =>
        h(
          "span",
          { class: "tag" },
          tag,
          h(
            "button",
            {
              type: "button",
              "aria-label": t("Remove {tag}", { tag }),
              onclick: () => {
                tags.splice(n, 1);
                render();
                input.focus();
              },
            },
            icon(CROSS),
          ),
        ),
      ),
      input,
    );
  const add = () => {
    const tag = input.value.replace(/,/g, "").trim().slice(0, 100);
    if (tag && !tags.includes(tag) && tags.length < 20) tags.push(tag);
    input.value = "";
    render();
    input.focus();
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add();
    } else if (event.key === "Backspace" && !input.value && tags.length) {
      tags.pop();
      render();
      input.focus();
    }
  });
  input.addEventListener("blur", () => {
    if (input.value.trim()) add();
  });
  render();
  return box;
}

function footer(report: Extract<PageReport, { ok: true }>) {
  const switchButton = h("button", {
    type: "button",
    class: "switch",
    role: "switch",
    id: "highlight",
    "aria-checked": String(report.highlightMode),
  });
  switchButton.addEventListener("click", () => {
    const on = switchButton.getAttribute("aria-checked") !== "true";
    switchButton.setAttribute("aria-checked", String(on));
    void send({ type: "highlight-mode", on });
  });
  const count = report.highlights.length;
  return h(
    "div",
    { class: "foot" },
    switchButton,
    h("label", { for: "highlight" }, t("Highlight on this page")),
    count
      ? h(
          "span",
          { class: "count" },
          count === 1 ? t("1 highlight") : t("{count} highlights", { count }),
        )
      : null,
  );
}

/** Whether to save the paper's PDF too, and where it comes from. */
function pdfChoice(report: Extract<PageReport, { ok: true }>, request: SaveRequest) {
  const from = report.pdf!.from;
  const box = h("input", { type: "checkbox", id: "pdf", checked: request.pdf });
  box.addEventListener("change", () => (request.pdf = box.checked));
  return h(
    "label",
    { class: "option", for: "pdf" },
    box,
    h(
      "span",
      {},
      from === "tab" ? t("Save the PDF") : t("Save the PDF too"),
      h(
        "small",
        {},
        from === "tab"
          ? t("As you can open it here, through your library if it gave you access")
          : from === "page"
            ? t("From this page, with your access to it")
            : t("A free copy, found by Unpaywall"),
      ),
    ),
  );
}

/** A size in bytes as people read it: 1.4 MB. */
const size = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** "or press Alt Shift B on any page", with the keys as keys. */
function shortcutHint() {
  const [before, after] = t("or press {keys} on any page", { keys: "\u0000" }).split(
    "\u0000",
  );
  return h(
    "div",
    { class: "hint" },
    before,
    h("kbd", {}, "Alt"),
    " ",
    h("kbd", {}, "Shift"),
    " ",
    h("kbd", {}, "B"),
    after,
  );
}

function saveForm(report: Extract<PageReport, { ok: true }>, error?: string) {
  header();
  if (!report.binders.length) {
    show(
      h(
        "div",
        { class: "body" },
        workCard(report),
        h(
          "div",
          { class: "field" },
          h(
            "span",
            { class: "label" },
            t("You have no binder yet. Name one to save to."),
          ),
          newBinderForm((binder) =>
            saveForm({ ...report, binders: [binder], binder: binder.id }),
          ),
        ),
      ),
    );
    return;
  }
  const request: SaveRequest = {
    binder: report.binder ?? report.binders[0]!.id,
    status: report.status,
    tags: [],
    note: "",
    pdf: Boolean(report.pdf),
  };
  const statusButtons = (["inbox", "to-read"] as ClipStatus[]).map((status) =>
    h(
      "button",
      {
        type: "button",
        "aria-pressed": String(request.status === status),
        onclick: (event: Event) => {
          request.status = status;
          for (const button of (event.currentTarget as HTMLElement).parentElement!
            .children)
            button.setAttribute("aria-pressed", String(button === event.currentTarget));
        },
      },
      statusName(status),
    ),
  );
  const note = h("textarea", {
    "aria-label": t("Note"),
    placeholder: t("A note, in Markdown"),
  });
  note.hidden = true;
  const addNote = h(
    "button",
    {
      type: "button",
      class: "link",
      onclick: () => {
        note.hidden = false;
        addNote.hidden = true;
        note.focus();
      },
    },
    `+ ${t("Add a note")}`,
  );
  const pdfBox = report.pdf ? pdfChoice(report, request) : null;
  const saveLabel = report.isPdf
    ? report.work
      ? t("Save article with PDF")
      : t("Save PDF")
    : report.work
      ? t("Save article")
      : t("Save page");
  const saveButton = h("button", { type: "button", class: "primary" }, saveLabel);
  saveButton.addEventListener("click", async () => {
    request.note = note.value;
    saveButton.disabled = true;
    saveButton.textContent = t("Saving…");
    const answer = await send<SaveAnswer>({ type: "save", request });
    if (answer.ok) saved({ ...report, status: request.status }, answer);
    else saveForm(report, answer.message);
  });
  show(
    h(
      "div",
      { class: "body" },
      workCard(report),
      h(
        "div",
        { class: "field" },
        h("div", { class: "label" }, t("Binder")),
        binderPicker(report.binders, request.binder, (id) => (request.binder = id)),
      ),
      h(
        "div",
        { class: "row2" },
        h(
          "div",
          { class: "field" },
          h("div", { class: "label" }, t("Status")),
          h("div", { class: "seg" }, ...statusButtons),
        ),
        h(
          "div",
          { class: "field" },
          h("label", { for: "tags" }, t("Tags")),
          tagsInput(request.tags),
        ),
      ),
      pdfBox,
      addNote,
      note,
      error ? h("p", { class: "error", role: "alert" }, error) : null,
      saveButton,
      shortcutHint(),
    ),
    footer(report),
  );
}

function saved(
  report: Extract<PageReport, { ok: true }>,
  answer: Extract<SaveAnswer, { ok: true }>,
) {
  const { clip } = answer;
  const statusText =
    report.status === "to-read" ? t("Saved to To read") : t("Saved to your Inbox");
  const highlightNote =
    clip.highlights === 1
      ? t("1 highlight")
      : t("{count} highlights", { count: clip.highlights });
  show(
    h(
      "div",
      { class: "done" },
      h("div", { class: "check" }, icon(CHECK)),
      h("h1", {}, clip.added ? statusText : t("Added to the item you saved before")),
      h("p", {}, clip.binder.name),
      clip.pdfProblem
        ? h("p", { class: "error", role: "status" }, clip.pdfProblem)
        : null,
      h(
        "div",
        { class: "files" },
        h(
          "div",
          {},
          icon(FILE),
          h("span", {}, clip.item.title),
          h("span", {}, report.work ? kindName(report.work.type) : t("Web page")),
        ),
        clip.file === "pdf"
          ? h(
              "div",
              {},
              icon(FILE),
              h("span", {}, t("PDF")),
              h("span", {}, clip.bytes ? size(clip.bytes) : t("Kept")),
            )
          : null,
        clip.file === "page"
          ? h(
              "div",
              {},
              icon(FILE),
              h("span", {}, t("The article text")),
              h("span", {}, t("Kept")),
            )
          : null,
        clip.highlights
          ? h(
              "div",
              {},
              h("span", {
                class: "dot",
                style: `background:${CATEGORY_COLORS.claim};margin:0 3px`,
              }),
              h("span", {}, highlightNote),
              h("span", {}, ""),
            )
          : null,
      ),
      h(
        "button",
        {
          type: "button",
          class: "primary",
          onclick: () =>
            void chrome.tabs.create({
              url: binderPage(answer.origin, clip.binder.id, clip.item.path),
            }),
        },
        t("Open in Binder"),
      ),
      h(
        "button",
        {
          type: "button",
          class: "secondary",
          style: "margin-top:8px",
          onclick: () => window.close(),
        },
        t("Done"),
      ),
    ),
  );
}

function alreadySaved(
  report: Extract<PageReport, { ok: true }>,
  matches: ClipMatch[],
  error?: string,
) {
  header();
  const first = matches[0]!;
  const fresh = newHighlights(report.highlights, first.highlights);
  const list = [
    ...first.highlights.map((highlight) => ({ highlight, isNew: false })),
    ...fresh.map((highlight) => ({ highlight, isNew: true })),
  ];
  const add = h(
    "button",
    { type: "button", class: "primary", disabled: fresh.length === 0 },
    fresh.length === 0
      ? t("No new highlights")
      : fresh.length === 1
        ? t("Add 1 new highlight")
        : t("Add {count} new highlights", { count: fresh.length }),
  );
  add.addEventListener("click", async () => {
    add.disabled = true;
    add.textContent = t("Saving…");
    const answer = await send<SaveAnswer>({
      type: "add-highlights",
      binder: first.binder.id,
    });
    if (answer.ok) saved(report, answer);
    else alreadySaved(report, matches, answer.message);
  });
  show(
    h(
      "div",
      { class: "body" },
      ...matches
        .slice(0, 3)
        .map((match) =>
          h(
            "div",
            { class: "already" },
            icon(BOOKMARK),
            h(
              "div",
              {},
              h("b", {}, t("In {binder}", { binder: match.binder.name })),
              [
                match.item.added && t("Added {day}", { day: day(match.item.added) }),
                statusName(match.item.status),
              ]
                .filter(Boolean)
                .join(" · "),
            ),
          ),
        ),
      list.length
        ? h(
            "div",
            { class: "highlights" },
            ...list.map(({ highlight, isNew }) =>
              h(
                "div",
                {},
                h("span", {
                  class: "dot",
                  style: `background:${CATEGORY_COLORS[highlight.category]}`,
                }),
                h(
                  "span",
                  {},
                  highlight.text,
                  h("em", {}, categoryName(highlight.category)),
                ),
                isNew ? h("span", { class: "new" }, t("New")) : null,
              ),
            ),
          )
        : null,
      error ? h("p", { class: "error", role: "alert" }, error) : null,
      add,
      h(
        "div",
        { class: "buttons" },
        h(
          "button",
          {
            type: "button",
            class: "secondary",
            onclick: () =>
              void chrome.tabs.create({
                url: binderPage(state.origin, first.binder.id, first.item.path),
              }),
          },
          t("Open in Binder"),
        ),
        h(
          "button",
          { type: "button", class: "secondary", onclick: () => saveForm(report) },
          t("Save to another binder"),
        ),
      ),
    ),
    footer(report),
  );
}

async function inspect() {
  loading(t("Reading the page…"));
  let report: PageReport;
  try {
    report = await send<PageReport>({ type: "inspect" });
  } catch {
    problem(t("Something went wrong. Close this and try again."));
    return;
  }
  if (!report.ok) {
    const message = (report as { message?: unknown }).message;
    if (typeof message === "string") problem(message);
    else if (report.reason === "signed-out") {
      state = { ...state, user: null };
      signedOut();
    } else if (report.reason === "page")
      problem(t("This page can't be saved. Binder Clipper works on web pages."));
    else problem(t("Can't reach Scholarkit. Check your connection and try again."));
    return;
  }
  if (report.matches.length) alreadySaved(report, report.matches);
  else saveForm(report);
}

state = await send<ClipperState>({ type: "state" });
if (state.user) void inspect();
else signedOut();
