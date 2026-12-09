import { languageCodes } from "@/lib/languages";
import { Mark } from "./Mark";
import { assistantIntro } from "./AssistantSettings";
import { BinderSources } from "@scholarkit/editor/components/BinderSources";
import { invoke } from "@tauri-apps/api/core";
import type { OpenAlexKeyStore } from "@/lib/store";
import { PaperSearchSettings } from "./PaperSearchSettings";
import {
  BookOpen,
  Boxes,
  Cloud,
  FileText,
  Loader2,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  ScanText,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import { UpdatesSettings } from "@scholarkit/updates/components/UpdatesSettings";
import { updater } from "@/lib/updates";
import { cn } from "@scholarkit/editor/lib/cn";
import {
  keepBibText,
  readBibFile,
  removeSource,
  saveSource,
  sourceName,
  useSources,
  type BibSource,
} from "@scholarkit/editor/references/sources";
import {
  checkZoteroKey,
  listZoteroGroups,
  zoteroAppAnswers,
  type ZoteroSource,
} from "@scholarkit/editor/references/zotero";
import { AssistantSettings } from "./AssistantSettings";
import type { MemoryHere } from "@scholarkit/editor/lib/memory";
import {
  BUTTON,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { t, tn } from "@scholarkit/i18n";
import {
  Settings,
  SettingsModal,
  Switch,
  ThemeTiles,
  useTheme,
  type SectionDef,
  type Theme,
} from "@scholarkit/settings";
import { LanguageSettings } from "./LanguageSettings";
import { ErrorReportSettings } from "./ErrorReportSettings";
import { reportsBuiltIn } from "@/lib/monitoring";
import {
  RecognitionNow,
  TextLanguageSelect,
  type RecognitionControls,
} from "./Recognition";

type Status = "checking" | "ok" | "error" | "off";

/** The dot next to a source: pulsing while it is checked, gray while it is off. */
function Dot({ status }: { status: Status }) {
  const color =
    status === "ok"
      ? "bg-success"
      : status === "error"
        ? "bg-destructive"
        : status === "off"
          ? "bg-muted-foreground/40"
          : "bg-muted-foreground/60";
  return (
    <span className="relative flex size-2 flex-none" aria-hidden>
      {status === "checking" && (
        <span
          className={cn(
            "absolute inline-flex size-full animate-ping rounded-full opacity-60",
            color,
          )}
        />
      )}
      <span className={cn("relative inline-flex size-2 rounded-full", color)} />
    </span>
  );
}

async function probe(source: ZoteroSource): Promise<Status> {
  if (source.kind === "app") return (await zoteroAppAnswers()) ? "ok" : "error";
  if (!source.userId || !source.apiKey) return "error";
  return (await checkZoteroKey(source.apiKey, source.id)) ? "ok" : "error";
}

function subtitle(source: ZoteroSource, status: Status): string {
  if (!source.enabled) return t("Off");
  if (source.kind === "app") {
    if (!isDesktop) return t("Only the desktop app can reach the Zotero app.");
    if (status === "checking") return t("Checking…");
    if (status === "ok") return t("Connected");
    return t(
      "Not found. Open Zotero and turn on “Allow other applications on this computer to communicate with Zotero” in its Advanced settings.",
    );
  }
  if (!source.userId || !source.apiKey) return t("Not connected");
  if (status === "checking")
    return t("Checking · User {userId}", { userId: source.userId });
  if (status === "ok") return t("Connected · User {userId}", { userId: source.userId });
  return t("Zotero turned the key down. Check the API key.");
}

const ICON =
  "grid size-6 flex-none place-items-center rounded-[5px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 [&>svg]:size-3.5";

/**
 * Where citing searches: the Zotero app on this computer and libraries
 * at zotero.org, as Polemic's Sources settings have them. Each row
 * says whether its connection works.
 */
function ZoteroSources() {
  const all = useSources();
  const sources = useMemo(
    () => all.filter((source): source is ZoteroSource => source.kind !== "bibtex"),
    [all],
  );
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [editing, setEditing] = useState<ZoteroSource | "new" | null>(null);
  const [adding, setAdding] = useState(false);

  const check = useCallback(async (source: ZoteroSource) => {
    setStatuses((prev) => ({ ...prev, [source.id]: "checking" }));
    const status = await probe(source);
    setStatuses((prev) => ({ ...prev, [source.id]: status }));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      for (const source of sources) if (source.enabled) void check(source);
    }, 0);
    return () => clearTimeout(timer);
  }, [sources, check]);

  const [groupsOf, setGroupsOf] = useState<{
    id: string;
    busy: boolean;
    note?: string;
  } | null>(null);
  /** Asks Zotero which groups the user is in and lists them under the source, off at first. */
  const findGroups = async (source: ZoteroSource) => {
    setGroupsOf({ id: source.id, busy: true });
    try {
      const found = await listZoteroGroups(source);
      const known = new Map((source.groups ?? []).map((group) => [group.id, group]));
      await saveSource({
        ...source,
        groups: found.map((group) => ({
          ...group,
          enabled: known.get(group.id)?.enabled ?? false,
        })),
      });
      setGroupsOf({
        id: source.id,
        busy: false,
        note: found.length ? undefined : t("You are in no group libraries."),
      });
    } catch (error) {
      setGroupsOf({
        id: source.id,
        busy: false,
        note: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const hasApp = sources.some((source) => source.kind === "app");

  return (
    <div className="pt-2.5 pb-3">
      <p className="text-xs text-muted-foreground">
        {t(
          "Add works and whole collections from these libraries to your binder, and type @ in a note to cite a work from them.",
        )}
      </p>
      {sources.length > 0 && (
        <ul className="mt-2.5 divide-y border-y">
          {sources.map((source) => {
            const status: Status = source.enabled
              ? (statuses[source.id] ?? "checking")
              : "off";
            const Icon = source.kind === "app" ? Boxes : Cloud;
            return (
              <li key={source.id}>
                <div className="flex items-center gap-2.5 py-2">
                  <span className="grid size-7 flex-none place-items-center rounded-md bg-accent">
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[13px] font-medium">
                      <Dot status={status} />
                      {sourceName(source)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {subtitle(source, status)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={ICON}
                    title={t("Check the connection again")}
                    aria-label={t("Check the connection again")}
                    disabled={!source.enabled || status === "checking"}
                    onClick={() => void check(source)}
                  >
                    <RefreshCw
                      className={cn(status === "checking" && "animate-spin")}
                      aria-hidden
                    />
                  </button>
                  <button
                    type="button"
                    className={ICON}
                    title={t("Find the group libraries you are in")}
                    aria-label={t("Find group libraries")}
                    disabled={
                      !source.enabled || (groupsOf?.id === source.id && groupsOf.busy)
                    }
                    onClick={() => void findGroups(source)}
                  >
                    <Users aria-hidden />
                  </button>
                  {source.kind === "cloud" && (
                    <button
                      type="button"
                      className={ICON}
                      title={t("Edit")}
                      aria-label={t("Edit")}
                      onClick={() => setEditing(source)}
                    >
                      <Pencil aria-hidden />
                    </button>
                  )}
                  <button
                    type="button"
                    className={ICON}
                    title={t("Remove")}
                    aria-label={t("Remove")}
                    onClick={() => void removeSource(source.id)}
                  >
                    <Trash2 aria-hidden />
                  </button>
                  <Switch
                    checked={source.enabled}
                    title={t("Search this library when citing")}
                    label={t("Search {source} when citing", {
                      source: sourceName(source),
                    })}
                    onChange={(on) => void saveSource({ ...source, enabled: on })}
                  />
                </div>
                {groupsOf?.id === source.id && groupsOf.note && (
                  <p className="pb-2 pl-[38px] text-xs text-muted-foreground">
                    {groupsOf.note}
                  </p>
                )}
                {(source.groups ?? []).length > 0 && (
                  <ul className="pb-2 pl-[38px]" aria-label={t("Group libraries")}>
                    {(source.groups ?? []).map((group) => (
                      <li
                        key={group.id}
                        className="flex h-7 items-center gap-2 text-[13px]"
                      >
                        <Users className="size-3.5 text-muted-foreground" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">
                          {group.name || t("Group {id}", { id: group.id })}
                        </span>
                        <Switch
                          checked={group.enabled}
                          title={t("Search this group library when citing")}
                          label={t("Search {source} when citing", {
                            source: group.name || t("group {id}", { id: group.id }),
                          })}
                          onChange={(on) =>
                            void saveSource({
                              ...source,
                              groups: (source.groups ?? []).map((other) =>
                                other.id === group.id
                                  ? { ...other, enabled: on }
                                  : other,
                              ),
                            })
                          }
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="relative mt-3">
        <button
          type="button"
          className={cn(BUTTON, "inline-flex items-center gap-1.5")}
          onClick={() => setAdding(!adding)}
        >
          <Plus className="size-3.5" aria-hidden />
          {t("Add Zotero")}
        </button>
        {adding && (
          <div
            role="menu"
            className="popover absolute top-full left-0 z-20 mt-1 w-56 p-1 text-[13px]"
          >
            {isDesktop && (
              <button
                type="button"
                role="menuitem"
                disabled={hasApp}
                title={hasApp ? t("The Zotero app is in the list already") : undefined}
                className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-accent disabled:opacity-50"
                onClick={() => {
                  setAdding(false);
                  void saveSource({
                    id: crypto.randomUUID(),
                    kind: "app",
                    enabled: true,
                  });
                }}
              >
                <Boxes className="size-3.5 text-muted-foreground" aria-hidden />
                {t("Zotero app on this computer")}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-accent"
              onClick={() => {
                setAdding(false);
                setEditing("new");
              }}
            >
              <Cloud className="size-3.5 text-muted-foreground" aria-hidden />
              {t("Zotero cloud…")}
            </button>
          </div>
        )}
      </div>
      {editing && (
        <ZoteroCloudForm
          source={
            editing === "new"
              ? null
              : (editing as Extract<ZoteroSource, { kind: "cloud" }>)
          }
          onDone={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** Adds or edits a library at zotero.org: an API key, which also gives the user ID. */
function ZoteroCloudForm({
  source,
  onDone,
}: {
  source: Extract<ZoteroSource, { kind: "cloud" }> | null;
  onDone: () => void;
}) {
  const [label, setLabel] = useState(source?.label ?? "");
  const [apiKey, setApiKey] = useState(source?.apiKey ?? "");
  const [userId, setUserId] = useState(source?.userId ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const keyField = useRef<HTMLInputElement>(null);
  useEffect(() => keyField.current?.focus(), []);

  const validate = async () => {
    setBusy(true);
    setNote(null);
    const result = await checkZoteroKey(apiKey, source?.id);
    setBusy(false);
    if (!result) {
      setNote({
        text: t("The key couldn't be checked. Check it and your connection."),
        bad: true,
      });
      return;
    }
    setUserId(result.userId);
    setNote({
      text: result.username
        ? t("The key works, for {username}.", { username: result.username })
        : t("The key works."),
    });
  };

  const save = async () => {
    setBusy(true);
    try {
      await saveSource({
        id: source?.id ?? crypto.randomUUID(),
        kind: "cloud",
        enabled: source?.enabled ?? true,
        label: label.trim(),
        userId: userId.trim(),
        apiKey: apiKey.trim(),
      });
      onDone();
    } catch (error) {
      setNote({
        text: error instanceof Error ? error.message : String(error),
        bad: true,
      });
      setBusy(false);
    }
  };

  const field =
    "h-7 w-full rounded-md border bg-background px-2 text-xs outline-none focus:border-tint-edge";
  return (
    <div className="mt-3 rounded-lg border p-3">
      <p className="text-[13px] font-medium">
        {source ? t("Edit Zotero cloud") : t("Add Zotero cloud")}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {t(
          "Make a key at zotero.org/settings/keys that may read your library, and paste it here. The user ID fills itself in.",
        )}{" "}
        {isDesktop
          ? t("The key is kept in your system's credential store.")
          : t("The key is kept in this browser.")}
      </p>
      <label className="mt-2.5 block text-xs text-muted-foreground">
        {t("Name")}
        <input
          className={cn(field, "mt-1 text-foreground")}
          placeholder={t("Work library")}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>
      <label className="mt-2 block text-xs text-muted-foreground">
        {t("API key")}
        <span className="mt-1 flex gap-1.5">
          <input
            ref={keyField}
            className={cn(field, "font-mono text-foreground")}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <button
            type="button"
            className="h-7 flex-none rounded-md border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            disabled={!apiKey.trim() || busy}
            onClick={() => void validate()}
          >
            {busy ? (
              <Loader2 className="size-3 animate-spin" aria-label={t("Checking")} />
            ) : (
              t("Check key")
            )}
          </button>
        </span>
      </label>
      <label className="mt-2 block text-xs text-muted-foreground">
        {t("User ID")}
        <input
          className={cn(field, "mt-1 text-foreground")}
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
        />
      </label>
      {note && (
        <p
          className={cn(
            "mt-2 text-xs",
            note.bad ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {note.text}
        </p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className={QUIET_BUTTON} onClick={onDone}>
          {t("Cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={!userId.trim() || !apiKey.trim() || busy}
          onClick={() => void save()}
        >
          {t("Save")}
        </button>
      </div>
    </div>
  );
}

const fileNameOf = (path: string) => path.split(/[\\/]/).pop() || path;

/**
 * BibTeX files to cite from. The desktop app reads a file from its
 * place on each search, so a file a reference manager keeps exporting
 * stays current; a browser keeps a copy, read again with Replace.
 */
function BibFiles() {
  const all = useSources();
  const files = useMemo(
    () => all.filter((source): source is BibSource => source.kind === "bibtex"),
    [all],
  );
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  /** Files the desktop app couldn't read: refreshing one picks it again. */
  const [unread, setUnread] = useState<Record<string, boolean>>({});
  const input = useRef<HTMLInputElement>(null);
  const replacing = useRef<BibSource | null>(null);

  const count = useCallback(async (file: BibSource) => {
    try {
      const refs = await readBibFile(file);
      setCounts((prev) => ({
        ...prev,
        [file.id]: tn(refs.length, "{count} work", "{count} works"),
      }));
      setUnread((prev) => ({ ...prev, [file.id]: false }));
    } catch (error) {
      setUnread((prev) => ({ ...prev, [file.id]: true }));
      setCounts((prev) => ({
        ...prev,
        [file.id]: error instanceof Error ? error.message : String(error),
      }));
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      for (const file of files) void count(file);
    }, 0);
    return () => clearTimeout(timer);
  }, [files, count]);

  const pick = async (): Promise<string | null> => {
    try {
      return await invoke<string | null>("bibtex_pick");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      return null;
    }
  };

  /** Picks a file again, for one the app may no longer read. */
  const pickAgain = async (file: BibSource) => {
    setProblem(null);
    const picked = await pick();
    if (!picked) return;
    const next = { ...file, name: fileNameOf(picked), path: picked };
    await saveSource(next);
    void count(next);
  };

  const add = async () => {
    setProblem(null);
    if (isDesktop) {
      // The desktop app reads only files picked in its own dialog.
      const picked = await pick();
      if (!picked) return;
      await saveSource({
        id: crypto.randomUUID(),
        kind: "bibtex",
        enabled: true,
        name: fileNameOf(picked),
        path: picked,
      });
      return;
    }
    replacing.current = null;
    input.current?.click();
  };

  const takeFile = async (picked: File | undefined) => {
    if (!picked) return;
    const file: BibSource = replacing.current ?? {
      id: crypto.randomUUID(),
      kind: "bibtex",
      enabled: true,
      name: picked.name,
    };
    try {
      keepBibText(file.id, await picked.text());
      await saveSource({ ...file, name: picked.name });
      void count(file);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div className="pt-2.5 pb-3">
      <p className="text-xs text-muted-foreground">
        {t(
          "Type @ in a note to cite a work from these files by its key, as LaTeX and Pandoc do.",
        )}{" "}
        {isDesktop
          ? t(
              "Each file is read again when you search, so an export that keeps itself up to date stays current.",
            )
          : t(
              "This browser keeps a copy of each file. Replace it when the file changes.",
            )}
      </p>
      {files.length > 0 && (
        <ul className="mt-2.5 divide-y border-y">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-2.5 py-2">
              <span className="grid size-7 flex-none place-items-center rounded-md bg-accent">
                <FileText className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{sourceName(file)}</p>
                <p className="truncate text-xs text-muted-foreground" title={file.path}>
                  {!file.enabled
                    ? t("Off")
                    : [counts[file.id] ?? t("Reading…"), file.path]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                className={ICON}
                title={
                  !isDesktop
                    ? t("Replace with a newer copy of the file")
                    : unread[file.id]
                      ? t("Choose the file again")
                      : t("Read the file again")
                }
                aria-label={
                  !isDesktop
                    ? t("Replace the file")
                    : unread[file.id]
                      ? t("Choose the file again")
                      : t("Read the file again")
                }
                onClick={() => {
                  if (isDesktop) {
                    if (unread[file.id]) void pickAgain(file);
                    else void count(file);
                  } else {
                    replacing.current = file;
                    input.current?.click();
                  }
                }}
              >
                <RefreshCw aria-hidden />
              </button>
              <button
                type="button"
                className={ICON}
                title={t("Remove")}
                aria-label={t("Remove")}
                onClick={() => void removeSource(file.id)}
              >
                <Trash2 aria-hidden />
              </button>
              <Switch
                checked={file.enabled}
                title={t("Search this file when citing")}
                label={t("Search {source} when citing", {
                  source: sourceName(file),
                })}
                onChange={(on) => void saveSource({ ...file, enabled: on })}
              />
            </li>
          ))}
        </ul>
      )}
      {problem && <p className="mt-2 text-xs text-destructive">{problem}</p>}
      <button
        type="button"
        className={cn(BUTTON, "mt-3 inline-flex items-center gap-1.5")}
        onClick={() => void add()}
      >
        <Plus className="size-3.5" aria-hidden />
        {t("Add BibTeX file")}
      </button>
      <input
        ref={input}
        type="file"
        accept=".bib,application/x-bibtex,text/x-bibtex"
        className="hidden"
        onChange={(event) => {
          void takeFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}

/** The app's settings: one dialog with a list of sections, as in Polemic and Binder. */
export function SettingsDialog({
  onClose,
  account = false,
  section: start = "general",
  theme,
  accountCard,
  sync,
  assistantOn,
  onAssistantOn,
  openAlexKey,
  memory,
  binderName,
  onPlans,
  recognition,
  meaning,
}: {
  onClose: () => void;
  /** Whether a Scholarkit account is signed in: the assistant's own model needs one. */
  account?: boolean;
  /** Whether this binder lets the assistant in. */
  assistantOn: boolean;
  onAssistantOn: (on: boolean) => void;
  /** The OpenAlex key kept with the account; absent without one. */
  openAlexKey?: OpenAlexKeyStore;
  /** The section to open on, such as "paper-search" from Add to binder. */
  section?: string;
  /** Light, dark or the system's, kept on this device. */
  theme: Theme;
  /** The Account section's content: the account's card, or signing in. None in the demo. */
  accountCard?: ReactNode;
  /** Whether the binders on this computer sync with the account: the desktop app's, signed in. */
  sync?: { on: boolean; set: (on: boolean) => void };
  /** The assistant's memory in this binder, with an account. */
  memory?: MemoryHere;
  /** The binder's name, for its memory setting. */
  binderName?: string;
  /** Opens the plans. */
  onPlans?: () => void;
  /** Recognizing the text of scans and pictures in the background. */
  recognition?: RecognitionControls;
  /** Search by meaning, on Plus and Pro: for a binder in your account. */
  meaning?: { on: boolean; setOn: (on: boolean) => void; allowed: boolean };
}) {
  const [section, setSection] = useState(start);
  const mode = useTheme(theme);
  const sections: SectionDef[] = [
    {
      id: "general",
      label: t("General"),
      icon: <SlidersHorizontal />,
      intro: t("The language of the interface, and what Binder sends when it fails."),
      cards: [
        {
          title: t("Language"),
          hidden: languageCodes.length < 2,
          rows: [
            {
              id: "language",
              label: t("Interface language"),
              keywords: t("language translation locale menus"),
              control: null,
            },
          ],
          content: <LanguageSettings />,
        },
        {
          title: t("Error reports"),
          hidden: !(isDesktop && reportsBuiltIn),
          rows: [
            {
              id: "error-reports",
              label: t("Send error reports"),
              keywords: t("crash error report sentry privacy"),
              control: null,
            },
          ],
          content: <ErrorReportSettings />,
        },
      ],
    },
    {
      id: "appearance",
      label: t("Appearance"),
      icon: <Palette />,
      intro: t("How Binder looks on this device."),
      cards: [
        {
          title: t("Theme"),
          rows: [
            {
              id: "theme",
              label: t("Mode"),
              badge: t("New"),
              description: t("Light, dark, or the same as your system."),
              keywords: t("theme light dark system night colors appearance"),
              control: null,
              after: <ThemeTiles value={mode} onChange={theme.set} />,
            },
          ],
        },
      ],
    },
    {
      id: "assistant",
      label: t("Assistant"),
      icon: <Sparkles />,
      intro: assistantIntro(account),
      cards: [
        {
          title: t("Answers"),
          rows: [
            {
              id: "assistant-source",
              label: t("Answers from"),
              keywords: t(
                "ai model scholarkit mistral plus pro own key provider local",
              ),
              control: null,
            },
            {
              id: "assistant-layout",
              label: t("Show it as"),
              keywords: t("assistant floating bar docked side panel layout"),
              control: null,
            },
            {
              id: "assistant-binder",
              label: t("Use the assistant in this binder"),
              keywords: t("assistant binder on off read new sources"),
              control: null,
            },
            {
              id: "assistant-provider",
              label: t("Provider"),
              keywords: t(
                "ai llm provider mistral openai anthropic claude ollama lm studio local custom endpoint api key model",
              ),
              control: null,
            },
            {
              id: "assistant-memory",
              label: t("Memory"),
              keywords: t("memory remember forget clear notes"),
              hidden: !memory,
              control: null,
            },
          ],
          content: (
            <AssistantSettings
              binderOn={assistantOn}
              onBinderOn={onAssistantOn}
              account={account}
              memory={memory}
              binderName={binderName}
              onPlans={onPlans}
            />
          ),
          bare: true,
        },
      ],
    },
    {
      id: "sources",
      label: t("Sources"),
      icon: <BookOpen />,
      intro: t(
        "Where works come from: your binders, Zotero and BibTeX files. To add a work by its DOI or ISBN, paste it in Add to binder. In a note, type a DOI or an ISBN after @ to cite it.",
      ),
      cards: [
        {
          title: t("Your binders"),
          rows: [
            {
              id: "binders",
              label: t("Binders in your account"),
              keywords: t("binder binders account shared cite"),
              control: null,
            },
          ],
          content: <BinderSources />,
        },
        {
          title: t("Zotero"),
          rows: [
            {
              id: "zotero",
              label: t("Zotero"),
              keywords: t("zotero library group cloud api key references citations"),
              control: null,
            },
          ],
          content: <ZoteroSources />,
        },
        {
          title: t("BibTeX files"),
          rows: [
            {
              id: "bibtex",
              label: t("BibTeX files"),
              keywords: t("bibtex bib file references citations"),
              control: null,
            },
          ],
          content: <BibFiles />,
        },
      ],
    },
    {
      id: "account",
      hidden: !accountCard,
      label: t("Account"),
      icon: <UserRound />,
      intro: t(
        "Your Scholarkit account: your plan, what you've used, and what Binder keeps in it.",
      ),
      cards: [
        {
          title: t("Scholarkit account"),
          rows: [
            {
              id: "account",
              label: t("Scholarkit account"),
              keywords: t(
                "sign in sign out login logout account avatar plan free plus pro usage storage upgrade manage",
              ),
              control: null,
            },
          ],
          content: accountCard,
        },
        {
          title: t("Sync"),
          hidden: !sync,
          rows: [
            {
              id: "sync",
              label: t("Sync binders with your account"),
              description: t(
                "Each binder you open on this computer is kept in your account too, so you can open it in the browser or on another computer, and share it.",
              ),
              keywords: t("sync account browser cloud upload folder share"),
              control: sync ? (
                <Switch
                  checked={sync.on}
                  onChange={sync.set}
                  label={t("Sync binders with your account")}
                />
              ) : null,
            },
          ],
        },
      ],
    },
    {
      id: "updates",
      hidden: !updater,
      label: t("Updates"),
      icon: <RefreshCw />,
      intro: t("New versions of Binder, and when it looks for them."),
      cards: [
        {
          title: t("Updates"),
          rows: [
            {
              id: "updates-auto",
              label: t("Check for updates automatically"),
              keywords: t(
                "update upgrade new version release download install restart",
              ),
              control: null,
            },
            {
              id: "updates-version",
              label: t("Version"),
              keywords: t("version about check now latest"),
              control: null,
            },
          ],
          content: updater ? <UpdatesSettings updater={updater} app="Binder" /> : null,
          bare: true,
        },
      ],
    },
    {
      id: "search",
      own: true,
      hidden: !recognition && !meaning,
      label: t("Search"),
      icon: <ScanText />,
      intro: meaning
        ? t(
            "What search finds in this binder: the text of scans and pictures, and passages by their meaning.",
          )
        : t(
            "Search finds the words in scanned PDFs and pictures once their text is recognized. Binder does that by itself, in the background.",
          ),
      cards: [
        {
          title: t("Scans and pictures"),
          hidden: !recognition,
          rows: [
            {
              id: "recognize",
              label: t("Recognize text in scans and pictures"),
              badge: t("New"),
              description: t(
                "A scan gets its text in the PDF; a picture gets it in a file next to it, which Binder keeps out of sight. Recognized text has mistakes: check a quote against the page before you use it.",
              ),
              keywords: t(
                "ocr scan scanned pdf picture photo image text recognize tesseract",
              ),
              control: recognition ? (
                <Switch
                  checked={recognition.on}
                  onChange={recognition.setOn}
                  label={t("Recognize text in scans and pictures")}
                />
              ) : null,
            },
            {
              id: "recognize-server",
              label: t("Read on our server"),
              badge: recognition?.server?.allowed ? undefined : t("Plus"),
              description: recognition?.server?.allowed
                ? t(
                    "Our server reads them, faster and better than this device. It counts toward the assistant's use for the month.",
                  )
                : t(
                    "With Plus or Pro, our server reads them, faster and better than this device. It counts toward the assistant's use for the month.",
                  ),
              keywords: t("ocr server mistral cloud plus pro"),
              hidden: !recognition?.on || !recognition.server,
              control: recognition?.server ? (
                <Switch
                  checked={recognition.server.on && recognition.server.allowed}
                  disabled={!recognition.server.allowed}
                  onChange={recognition.server.setOn}
                  label={t("Read on our server")}
                />
              ) : null,
            },
            {
              id: "recognize-languages",
              label: t("Languages"),
              description: t(
                "The languages the text is in. More than one makes it slower.",
              ),
              keywords: t("ocr language dutch english german french"),
              hidden: !recognition?.on,
              control: recognition ? (
                <TextLanguageSelect
                  value={recognition.languages}
                  onChange={recognition.setLanguages}
                />
              ) : null,
            },
            {
              id: "recognize-now",
              label: t("Now"),
              keywords: t("ocr progress pause"),
              hidden: !recognition?.on,
              control: null,
              after: recognition ? <RecognitionNow controls={recognition} /> : null,
            },
          ],
        },
        {
          title: t("Search by meaning"),
          hidden: !meaning,
          rows: [
            {
              id: "search-meaning",
              label: t("Find passages that say the same in other words"),
              badge: meaning?.allowed ? t("New") : t("Plus"),
              description: meaning?.allowed
                ? t(
                    "Search shows your words first, then passages about the same thing a moment later. For that, our server has a language model read the binder's text once, and again when it changes. It counts toward the assistant's use for the month.",
                  )
                : t(
                    "With Plus or Pro, search also shows passages about the same thing, in other words. It counts toward the assistant's use for the month.",
                  ),
              keywords: t(
                "meaning semantic similar related embeddings mistral plus pro",
              ),
              control: meaning ? (
                <Switch
                  checked={meaning.on && meaning.allowed}
                  disabled={!meaning.allowed}
                  onChange={meaning.setOn}
                  label={t("Find passages that say the same in other words")}
                />
              ) : null,
            },
          ],
        },
      ],
    },
    {
      id: "paper-search",
      own: true,
      hidden: !openAlexKey,
      label: t("Paper search"),
      icon: <Search />,
      intro: t(
        "Find papers by their title or authors in Add to binder. Plus finds their titles and authors; Pro also shows each paper's year, journal and free PDF. On any plan you can use your own OpenAlex key instead: it's free at openalex.org and shows every detail.",
      ),
      cards: [
        {
          title: t("Your OpenAlex key"),
          rows: [
            {
              id: "openalex-key",
              label: t("Your OpenAlex key"),
              keywords: t("openalex api key paper search find papers"),
              control: null,
            },
          ],
          content: openAlexKey ? <PaperSearchSettings keys={openAlexKey} /> : null,
        },
      ],
    },
  ];
  return (
    <SettingsModal label={t("Settings")} onClose={onClose}>
      <Settings
        sections={sections}
        section={section}
        onSectionChange={setSection}
        app={{ name: "Binder", icon: <Mark /> }}
        footer={`Binder ${__APP_VERSION__}`}
        onClose={onClose}
        startOnSection={start !== "general"}
      />
    </SettingsModal>
  );
}
