import {
  AppSwitcher,
  connectTasks,
  FeedbackProvider,
  setSystemNotifier,
  SupportProvider,
  systemDetails,
  TaskTray,
  UpgradeProvider,
} from "@scholarkit/account-menu";
import { contactSupportSignedOut } from "@scholarkit/editor/lib/account";
import { folderMemoryId, memoryAt } from "@scholarkit/editor/lib/memory";
import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import App from "@/App";
import { AccountDialog } from "@/components/AccountDialog";
import { AccountMenu } from "@/components/AccountMenu";
import { Mark } from "@/components/Mark";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import { ConfirmDialog } from "@scholarkit/editor/components/ConfirmDialog";
import { ShareDialog } from "@scholarkit/editor/components/ShareDialog";
import { People, useOthers } from "@/components/People";
import { BinderPicker } from "@/components/BinderPicker";
import {
  folderSync,
  type FolderSync,
  type Held,
  type Link,
  type SyncState,
} from "@scholarkit/editor/lib/link-sync";
import { hasWindowButtons, openExternal } from "@scholarkit/editor/lib/platform";
import { forgetFolder, loadFolder, saveFolder } from "@/lib/prefs";
import { useSyncSetting } from "@scholarkit/editor/lib/sync-setting";
import {
  BinderServer,
  desktopTransport,
  openAlexKeyOf,
  serverMover,
  type Account,
  type ServerProject,
} from "@/lib/server";
import { writingChecks } from "@/lib/writing";
import { desktopStore, type BinderStore } from "@/lib/store";
import { serverElsewhere } from "@/lib/elsewhere";
import { browserFiles } from "@/lib/server-store";
import { ShareQuestion } from "./LinkedSource";
import { updater } from "@/lib/updates";
import { desktopTurn } from "@/lib/assistant/transport";
import { t, tn } from "@scholarkit/i18n";
import { saveBeforeSwitch } from "@/lib/languages";
import { setPaperSearch, setWorkLookup } from "@scholarkit/editor/references/lookup";
import {
  accountBinderSource,
  setBinderSource,
} from "@scholarkit/editor/references/binders";
import { pageAddress } from "@scholarkit/account-menu/addresses";
import { workPage } from "@scholarkit/account-menu/work";

const server = new BinderServer(desktopTransport);

/** The account's usage for the account menu. */
const loadUsage = () => server.usage();

/** Opens a page of Scholarkit (the account, a binder, a project) on its host, in the browser. */
const openAccountPage = (path: string) =>
  void invoke<string>("account_server").then((url) =>
    invoke("open_in_browser", { url: pageAddress(path, url) }),
  );

const fail = (error: unknown): never => {
  throw new Error(typeof error === "string" ? error : String(error));
};

/** The folder's own name: the last part of its path. */
const folderName = (dir: string) =>
  dir
    .replace(/[\\/]+$/, "")
    .split(/[\\/]/)
    .pop() || "Binder";

/** A name a folder can have: a binder's name without the marks a file system refuses. */
export const asFolderName = (name: string) =>
  name
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "") || "Binder";

type Status = { text: string; warn?: boolean; done?: boolean };

/** What the status bar says about a synced binder. */
export function syncStatus(state: SyncState): Status {
  switch (state.kind) {
    case "syncing":
      return { text: t("Saved. Syncing…") };
    case "synced":
      return state.held.length
        ? heldStatus(state.held)
        : { text: t("Saved and synced"), done: true };
    case "offline":
      return { text: t("Saved. Not synced: the server can't be reached"), warn: true };
    case "signed-out":
      return { text: t("Saved. Sign in to sync"), warn: true };
    case "gone":
      return {
        text: t("Saved. Not synced: this binder is no longer in your account"),
        warn: true,
      };
    case "error":
      return {
        text: t("Saved. Not synced: {message}", { message: state.message }),
        warn: true,
      };
  }
}

/** Synced, but for files the account didn't take: how many, and why. */
function heldStatus(held: Held[]): Status {
  const text = held.some((file) => file.reason === "full")
    ? tn(
        held.length,
        "Saved and synced. {count} file stays on this computer: your account is full",
        "Saved and synced. {count} files stay on this computer: your account is full",
      )
    : tn(
        held.length,
        "Saved and synced. {count} file stays on this computer: too large for your account",
        "Saved and synced. {count} files stay on this computer: too large for your account",
      );
  return { text, warn: true };
}

/** An open folder: its store, and its sync when it is linked and signed in. */
interface Session {
  id: number;
  dir: string;
  store: ReturnType<typeof desktopStore>;
  /** The store the app uses: the folder's, telling of what a sync changed. */
  appStore: BinderStore;
  projectId: string | null;
  /** The binder in the account it syncs with, and your role in it; null when unknown. */
  info: ServerProject | null;
  sync: FolderSync | null;
}

/** Where the ids of folders outside the account are kept, for the assistant's memory. */
const MEMORY_FOLDERS = "binder.memoryFolders";

let sessions = 0;

/** Folders whose binder is being made in the account, so two opens at once make one. */
const linking = new Map<string, Promise<Link>>();

/** Gives the folder its binder in the account, made now, and keeps the link with the app. */
function linkFolder(dir: string): Promise<Link> {
  const pending = linking.get(dir);
  if (pending) return pending;
  const work = (async () => {
    const project = await server.createProject(folderName(dir), "linked");
    const link = { projectId: project.id, state: "" };
    await invoke("link_save", { dir, projectId: link.projectId, state: link.state });
    return link;
  })().finally(() => linking.delete(dir));
  linking.set(dir, work);
  return work;
}

/**
 * Opens a folder as the binder. With sync on (Settings, Account), a folder without its binder in
 * the account gets one, signed in; with sync off, no folder syncs, and links stay for later.
 */
async function openSession(
  dir: string,
  signedIn: boolean,
  syncOn: boolean,
): Promise<Session> {
  const store = desktopStore(dir);
  const session: Session = {
    id: ++sessions,
    dir,
    store,
    appStore: store,
    projectId: null,
    info: null,
    sync: null,
  };
  // Free PDFs, paper search and the assistant on our model go through the account's server,
  // whether the binder syncs or not.
  if (signedIn) {
    // Pictures and scans of sources come from the server by their own signed addresses.
    const address = await invoke<string>("account_server").catch(() => "");
    const onServer = (path: string) => `${address.replace(/\/$/, "")}${path}`;
    session.appStore = {
      ...store,
      openAccessPdfs: (doi) => server.openAccessPdfs(doi),
      findPlaces: (name) => server.findPlaces(name),
      searchPapers: (q) => server.searchPapers(q),
      sources: {
        search: (query) => server.searchSources(query),
        details: (source) => server.sourceDetails(source),
        image: onServer,
        save: async (scan, path) => store.download?.(onServer(scan), path),
      },
      related: (query) => server.related(query),
      suggestions: (request) => server.suggestions(request),
      deviceKey: dir,
      paperNotices: (prefixes) => server.paperNotices(prefixes),
      findReferences: (question) => server.findReferences(question),
      paperSearchAccess: () => server.paperSearchAccess(),
      openAlexKey: openAlexKeyOf(server),
      assistantTurn: desktopTurn,
      usage: () => server.usage(),
      // Search by meaning: vectors for a binder only on this computer are made for it.
      vectorSource: { embed: (texts) => server.embed(texts) },
    };
  }
  let link = syncOn
    ? await invoke<Link | null>("link_load", { dir }).catch(() => null)
    : null;
  // Offline, the folder opens on its own; the next open tries again.
  if (!link && signedIn && syncOn) link = await linkFolder(dir).catch(() => null);
  // The assistant's memory: a linked binder remembers as the binder in the account, any other
  // folder by an id kept with the app.
  if (signedIn) {
    const folderId = link ? null : folderMemoryId(MEMORY_FOLDERS, dir);
    session.appStore.assistantMemory = memoryAt(
      server,
      "Binder",
      link ? { project: link.projectId } : folderId ? { folder: folderId } : {},
    );
  }
  if (!link) return session;
  session.projectId = link.projectId;
  session.appStore.accountProject = link.projectId;
  if (!signedIn) return session;
  // A linked binder takes the vectors the server made for it, so they're made once.
  const linkedId = link.projectId;
  session.appStore.vectorSource = {
    embed: (texts) => server.embed(texts),
    vectors: (offset, limit) => server.binderVectors(linkedId, offset, limit),
  };

  // A binder you can only read syncs one way. Unreachable, it is taken as yours.
  const info = await server.project(link.projectId).catch(() => null);
  session.info = info;
  const projectId = link.projectId;
  const sync = folderSync({
    server,
    folder: store.folder,
    link,
    writable: info?.writable ?? true,
    transfer: {
      stored: async () => new Set((await server.assets(projectId)).map((a) => a.hash)),
      upload: (path, ref) =>
        invoke<"sent" | "full" | "too-large">("link_upload_file", {
          dir,
          path,
          projectId,
          hash: ref.hash,
          contentType: ref.type,
        }).then((outcome) => (outcome === "sent" ? undefined : outcome)),
      download: (path, ref) =>
        invoke<void>("link_download_file", { dir, path, projectId, hash: ref.hash }),
    },
    saveLink: (next) =>
      invoke<void>("link_save", { dir, projectId: next.projectId, state: next.state }),
  });
  session.sync = sync;
  const first = sync.run();
  const touched = <T,>(work: Promise<T>) => {
    sync.touch();
    return work;
  };
  session.appStore = {
    ...session.appStore,
    // The folder is read after the first sync, or after a few seconds without one.
    load: async () => {
      await Promise.race([first, new Promise((done) => setTimeout(done, 5_000))]);
      return store.load();
    },
    subscribe: sync.onChanges,
    onFiles: sync.onFiles,
    writePage: (path, source) => touched(store.writePage(path, source)),
    writeFile: (path, data) => touched(store.writeFile(path, data)),
    rename: (from, to) => touched(store.rename(from, to)),
    remove: (path) => touched(store.remove(path)),
    download: (url, path) => touched(store.download!(url, path)),
  };
  return session;
}

/**
 * The desktop app: a binder is a folder on disk, by default one in the
 * Binder folder in your home folder. Shows the binder that was open
 * last, or the binders to pick from. Signed in to the Scholarkit
 * account, a binder can sync with the account, and a binder from the
 * account can be opened here.
 */
export function Desktop() {
  // DOIs, ISBNs, arXiv and PubMed IDs are looked up on the server, never at the source,
  // and so are papers by their title or authors.
  useEffect(() => {
    setWorkLookup((kind, id) => server.lookUpWork(kind, id));
    setPaperSearch(
      (q) => server.searchPapers(q),
      () => openAccountPage("/account#plan"),
    );
    return () => {
      setWorkLookup(null);
      setPaperSearch(null);
    };
  }, []);
  const [folder, setFolder] = useState(loadFolder);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  // Signed in, citing in notes searches the account's binders too.
  useEffect(() => {
    setBinderSource(signedIn ? accountBinderSource(server, openAccountPage) : null);
    return () => setBinderSource(null);
  }, [signedIn]);
  const [account, setAccount] = useState<Account | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  // Counts the changes to the folder's link: each one opens the folder anew.
  const [linked, setLinked] = useState(0);
  const [syncOn, setSyncOn] = useSyncSetting("binder");
  const sync = signedIn ? { on: syncOn, set: setSyncOn } : undefined;
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  // Why signing in is asked for, when it is for something in particular; null while closed.
  const [signingIn, setSigningIn] = useState<{ note?: string } | null>(null);
  // Share: the dialog, or first a yes to syncing the binder with the account.
  const [sharing, setSharing] = useState<"question" | "dialog" | "link" | null>(null);
  const { others, reload } = useOthers(
    server,
    session?.info ?? null,
    account?.id ?? null,
  );

  // The macOS window buttons sit over the app's top left corner, which
  // makes room for them. A full-screen window has none.
  useEffect(() => {
    if (!hasWindowButtons) return;
    const root = document.documentElement;
    root.classList.add("window-buttons");
    let live = true;
    let stop: (() => void) | undefined;
    void import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const appWindow = getCurrentWindow();
        const sync = () =>
          void appWindow.isFullscreen().then(
            (full) => live && root.classList.toggle("window-buttons", !full),
            () => {},
          );
        sync();
        const unlisten = await appWindow.onResized(sync);
        if (live) stop = unlisten;
        else unlisten();
      })
      .catch(() => {});
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  // A switch to another interface language reloads the window: the items still waiting go first.
  useEffect(() => {
    if (!session) return;
    return saveBeforeSwitch(() => session.store.flush());
  }, [session]);

  // A restart to install an update writes the items still waiting first.
  useEffect(() => {
    if (!session || !updater) return;
    return updater.saveWith(() => session.store.flush());
  }, [session]);

  useEffect(() => {
    invoke<boolean>("account_signed_in").then(setSignedIn, () => setSignedIn(false));
  }, []);

  useEffect(
    () => (signedIn ? connectTasks(server.tasks(false)) : undefined),
    [signedIn],
  );
  // What arrives in the account's notifications while the window is in the background.
  useEffect(
    () =>
      setSystemNotifier((title, body) => {
        void invoke("system_notify", { title, body }).catch(() => {});
      }),
    [],
  );

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    server.me().then(
      (me) => {
        if (!current) return;
        if (me) setAccount(me);
        else setSignedIn(false);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [signedIn]);

  useEffect(() => {
    if (!folder || signedIn === null) return;
    let current = true;
    let opened: Session | null = null;
    void openSession(folder, signedIn, syncOn).then((next) => {
      if (!current) {
        next.sync?.stop();
        return;
      }
      opened = next;
      setSession(next);
      setSyncState(next.sync?.state() ?? null);
      next.sync?.onState((state) => {
        if (!current) return;
        setSyncState(state);
        if (state.kind === "signed-out") setSignedIn(false);
      });
    });
    return () => {
      current = false;
      opened?.sync?.stop();
      void opened?.store.flush().catch(() => {});
    };
  }, [folder, signedIn, linked, syncOn]);

  // Items still waiting to be written are written before the window
  // closes, and a window that comes back syncs.
  useEffect(() => {
    if (!session) return;
    const onHide = () => void session.store.flush().catch(() => {});
    const onFocus = () => void session.sync?.run();
    window.addEventListener("pagehide", onHide);
    window.addEventListener("blur", onHide);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("blur", onHide);
      window.removeEventListener("focus", onFocus);
      onHide();
    };
  }, [session]);

  /** Opens a folder as the binder, and puts it at the top of the recent ones. */
  const openBinder = useCallback(async (dir: string) => {
    const opened = await invoke<{ path: string }>("binders_opened", { dir }).catch(
      fail,
    );
    saveFolder(opened.path);
    setFolder(opened.path);
  }, []);

  // The binder that was open last comes back, unless its folder is gone.
  useEffect(() => {
    const last = loadFolder();
    if (!last) return;
    invoke<{ path: string }>("binders_opened", { dir: last }).then(
      (opened) => {
        saveFolder(opened.path);
        setFolder(opened.path);
      },
      () => {
        forgetFolder();
        setFolder(null);
      },
    );
  }, []);

  const closeBinder = () => {
    void session?.store.flush().catch(() => {});
    forgetFolder();
    setFolder(null);
  };

  const renameBinder = async (name: string) => {
    if (!folder || !session) return;
    await session.store.flush();
    const moved = await invoke<string>("binders_rename", { dir: folder, name }).catch(
      fail,
    );
    // The binder in the account gets the name too, when it is yours to rename.
    if (session.projectId && signedIn) {
      await server.renameProject(session.projectId, name).catch(() => {});
    }
    saveFolder(moved);
    setFolder(moved);
  };

  const signIn = async (create: boolean) => {
    setAccount(await invoke<Account>("account_sign_in", { create }).catch(fail));
    setSignedIn(true);
  };

  const signOut = async () => {
    await invoke("account_sign_out").catch(fail);
    setAccount(null);
    setSignedIn(false);
  };

  const turnOnSync = async () => {
    await session?.store.flush();
    setSyncOn(true);
  };

  const unlink = async () => {
    if (!folder) return;
    await invoke("link_remove", { dir: folder }).catch(fail);
    setLinked((n) => n + 1);
  };

  /** The account's binders that have no folder on this computer yet. */
  const accountBinders = useCallback(
    async (dirs: string[]): Promise<ServerProject[]> => {
      const [binders, links] = await Promise.all([
        server.projects(),
        Promise.all(
          dirs.map((dir) =>
            invoke<Link | null>("link_load", { dir }).catch(() => null),
          ),
        ),
      ]);
      const here = new Set(links.map((found) => found?.projectId));
      return binders.filter((binder) => !here.has(binder.id));
    },
    [],
  );

  /** Makes a folder for a binder of the account, and syncs it. */
  const openFromAccount = useCallback(
    async (binder: ServerProject) => {
      const dir = await invoke<string>("binders_create", {
        name: asFolderName(binder.name),
        unique: true,
      }).catch(fail);
      await invoke("link_save", { dir, projectId: binder.id, state: "" }).catch(fail);
      // A binder opened from the account is one to sync.
      setSyncOn(true);
      await openBinder(dir);
      setLinked((n) => n + 1);
    },
    [openBinder, setSyncOn],
  );
  const fromAccount = useMemo(
    () => (signedIn ? { list: accountBinders, open: openFromAccount } : undefined),
    [signedIn, accountBinders, openFromAccount],
  );

  /** Opens a binder of the account: its folder here, or a new one synced with it. */
  const openAccountBinder = useCallback(
    async (id: string) => {
      const { recent } = await invoke<{ recent: { path: string }[] }>("binders_list");
      for (const { path } of recent) {
        const link = await invoke<Link | null>("link_load", { dir: path }).catch(
          () => null,
        );
        if (link?.projectId === id) return openBinder(path);
      }
      await openFromAccount(await server.project(id));
    },
    [openBinder, openFromAccount],
  );

  // A binder in the account moves items to the account's other binders.
  const linkedId = session?.projectId ?? null;
  const mover = useMemo(
    () =>
      signedIn && linkedId
        ? serverMover(server, linkedId, (binder) => void openAccountBinder(binder))
        : undefined,
    [signedIn, linkedId, openAccountBinder],
  );

  const accountId = account?.id;
  const elsewhere = useMemo(
    () =>
      signedIn && linkedId && accountId
        ? serverElsewhere(server, linkedId, {
            account: accountId,
            local: browserFiles(),
            bytes: (projectId, hash) =>
              invoke<ArrayBuffer>("asset_read", { projectId, hash }).catch(() => null),
            open: (binder) => void openAccountBinder(binder),
          })
        : undefined,
    [signedIn, linkedId, accountId, openAccountBinder],
  );

  // A picture made in a small app opens there, from the binder in the account.
  const workBinder = signedIn && session?.info?.writable ? linkedId : null;
  const openWork = useCallback(
    (path: string) => {
      const page = workBinder && workPage(workBinder, path);
      if (page) openAccountPage(page);
    },
    [workBinder],
  );

  /** Share: signed out, it signs in first; a binder only on this computer syncs first. */
  const share = () => {
    if (!signedIn)
      setSigningIn({ note: t("Sign in to share this binder with others.") });
    else if (!syncOn) setSharing("link");
    else {
      // Sync is on but the binder isn't in the account yet: it tries again.
      if (!session?.projectId) setLinked((n) => n + 1);
      // Sharing a binder of your own takes its sources out of step with your other binders.
      setSharing(elsewhere && session?.info?.role === "owner" ? "question" : "dialog");
    }
  };

  /** You left a binder someone shared: the folder stays, and no longer syncs. */
  const leave = async () => {
    setSharing(null);
    await unlink();
  };

  // Grammar goes through the account's server; spelling needs no account.
  const dir = session?.dir;
  const writing = useMemo(
    () =>
      dir === undefined
        ? undefined
        : writingChecks(dir, signedIn ? server.checkGrammar : undefined),
    [dir, signedIn],
  );

  const status = useMemo<Status | undefined>(() => {
    if (!session?.projectId) return undefined;
    if (!signedIn) return syncStatus({ kind: "signed-out" });
    return syncState ? syncStatus(syncState) : undefined;
  }, [session, signedIn, syncState]);

  const info = session?.info ?? null;
  const reader = info && (info.role === "viewer" || info.role === "commenter");

  const accountDialog = signingIn && (
    <AccountDialog
      note={signingIn.note}
      onSignIn={async (create) => {
        await signIn(create);
        setSigningIn(null);
      }}
      onCancelSignIn={() => void invoke("account_cancel_sign_in")}
      onClose={() => {
        void invoke("account_cancel_sign_in");
        setSigningIn(null);
      }}
    />
  );

  const accountMenu = (place: "header" | "row" | "settings") => (
    <AccountMenu
      place={place}
      signedIn={signedIn === true}
      account={account}
      loadUsage={loadUsage}
      sync={sync}
      onSignIn={() => setSigningIn({})}
      onManage={() => openAccountPage("/account")}
      onUpgrade={openAccountPage}
      openLink={openExternal}
      onSignOut={signOut}
    />
  );

  if (!folder) {
    return (
      <>
        <BinderPicker
          onOpen={openBinder}
          account={accountMenu("header")}
          fromAccount={fromAccount}
        />
        {accountDialog}
      </>
    );
  }

  if (!session || session.dir !== folder) {
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        status={t("Opening your binder…")}
      />
    );
  }

  return (
    <UpgradeProvider
      onUpgrade={signedIn ? openAccountPage : null}
      openLink={openExternal}
    >
      <SupportProvider
        app="binder"
        account={signedIn ? account : null}
        plan={account?.plan}
        details={systemDetails(__APP_VERSION__, "desktop")}
        send={async (message) =>
          signedIn
            ? server.contactSupport(message)
            : contactSupportSignedOut(await invoke<string>("account_server"), message)
        }
        openLink={openExternal}
      >
        <FeedbackProvider
          app="binder"
          account={signedIn ? account : null}
          version={__APP_VERSION__}
          send={(feedback) => server.rateExperience(feedback)}
          shouldAsk={() => server.shouldAskRating("binder")}
        >
          <App
            onPlans={() => openAccountPage("/account#plan")}
            key={session.id}
            store={session.appStore}
            writing={writing}
            switcher={
              <AppSwitcher
                app="binder"
                openPage={openAccountPage}
                list={{ label: t("All binders"), onSelect: closeBinder }}
              >
                <Mark className="size-[22px]" />
              </AppSwitcher>
            }
            onSwitchBinder={closeBinder}
            onRenameBinder={renameBinder}
            status={status}
            account={accountMenu("header")}
            accountSettings={signedIn === null ? undefined : accountMenu("settings")}
            sync={sync}
            share={<People people={others} onShare={share} />}
            people={others}
            readOnly={reader ? { owner: info.owner.name } : undefined}
            me={account?.name}
            shared={others.length > 0}
            mover={mover}
            elsewhere={elsewhere}
            onOpenPage={openAccountPage}
            onOpenWork={workBinder ? openWork : undefined}
            onActivated={signedIn ? () => void server.reportActivation() : undefined}
            ai={info?.policies?.ai}
          />
          {accountDialog}
          {sharing === "link" && (
            <ConfirmDialog
              title={t("Turn on syncing?")}
              body={t(
                "To share a binder, it syncs with your Scholarkit account, so the people you invite can open it. Syncing is off, and turning it on syncs every binder you open. Files over 50 MB stay on this computer.",
              )}
              confirmLabel={t("Turn on syncing and share")}
              tone="go"
              onConfirm={() =>
                void turnOnSync().then(
                  () => setSharing("dialog"),
                  () => setSharing(null),
                )
              }
              onCancel={() => setSharing(null)}
            />
          )}
          {sharing === "question" && elsewhere && info && (
            <ShareQuestion
              elsewhere={elsewhere}
              store={session.appStore}
              name={info.name}
              onContinue={() => setSharing("dialog")}
              onCancel={() => setSharing(null)}
            />
          )}
          {sharing === "dialog" && info && account && (
            <ShareDialog
              shared="binder"
              server={server}
              project={info}
              me={account}
              onLeft={() => void leave()}
              openPlans={() => openAccountPage("/account#plan")}
              onClose={() => {
                setSharing(null);
                reload();
              }}
            />
          )}
          <TaskTray app="binder" openPage={openAccountPage} />
        </FeedbackProvider>
      </SupportProvider>
    </UpgradeProvider>
  );
}
