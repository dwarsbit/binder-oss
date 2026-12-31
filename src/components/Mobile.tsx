import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import { connectNotifications, setPageOpener } from "@scholarkit/account-menu";
import { Library } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Format,
  checkPermissions,
  requestPermissions,
  scan,
} from "@tauri-apps/plugin-barcode-scanner";
import {
  transportFetch,
  type Account,
  type ServerProject,
} from "@scholarkit/editor/lib/account";
import { connectTo, type Connect } from "@scholarkit/editor/lib/sync";
import { setPaperSearch, setWorkLookup } from "@scholarkit/editor/references/lookup";
import { t } from "@scholarkit/i18n";
import {
  AccountButton,
  AccountSide,
  FILE_LIMIT,
  PhoneApp,
  StoreServer,
  fileCache,
  freeShownFiles,
  loadPhoneStore,
  shownFiles,
  isOnline,
  subscribeOnline,
  toast,
  type SharedProject,
  type PhoneStore,
  indexedDbCache,
  indexedDbFiles,
  offlineConnect,
  type KeptCopies,
  type OpenAccount,
  type PhoneAccount,
  type ShownFiles,
} from "@scholarkit/mobile";
import { fromPhone, pageAddress } from "@scholarkit/account-menu/addresses";
import { BinderServer, desktopTransport, readWebFile } from "@/lib/server";
import {
  browserFiles,
  serverStore,
  type AssetSource,
  type BinderInfo,
} from "@/lib/server-store";
import { AccountMenu } from "./AccountMenu";
import { Mark } from "./Mark";
import { NewPhoneBinder } from "./phone/NewPhoneBinder";
import { PhoneBinder, type PhoneFiles, type PhoneShare } from "./phone/PhoneBinder";
import type { SaveTarget, Shared, ToSave } from "./phone/PhoneSave";
import { PhoneSettings } from "./phone/PhoneSettings";
import { lastRead, readingPlace } from "@/lib/phone";
import { binderAdder, takesShared, type AddOptions } from "@/lib/phone-add";
import type { Project } from "@scholarkit/editor/lib/paths";

/**
 * Binder on the phone: a reading companion to the account's binders. Signed in to the
 * Scholarkit account, each binder is kept on the phone, with the files opened on it, so it opens
 * and changes without a connection. The folders, Zotero and text recognition stay on the
 * computer.
 */

const server = new BinderServer(desktopTransport);
/** The assistant's turns go through the app, which adds the account's token. */
const phoneFetch = transportFetch(desktopTransport);
/** Web pages and files behind links go through the app too. */
const phoneWeb = (url: string) =>
  invoke<ArrayBuffer>("web_read", { url }).then(readWebFile, (error: unknown) => {
    throw error instanceof Error ? error : new Error(String(error));
  });
/** The phone's copies of the binders' documents. */
const binders = indexedDbCache("binder-offline", "binders");
/** The phone's copies of the binders' files: 2 GB at most, the oldest opened going first. */
const files = fileCache(indexedDbFiles("binder-files"));
/** What Binder worked out from them, such as the text of PDFs. */
const worked = browserFiles();
const LAST = "binder.phone.binder";
/** The app's name, which no language translates. */
const APP_NAME = "Binder";

/** The sync service on the account's server: wss: for https:. */
const syncAddress = async () =>
  `${(await invoke<string>("account_server")).replace(/^http/, "ws")}/api/sync`;

/** A live connection, signed in with a short ticket the account's token buys, anew on each reconnect. */
const connectPhone: Connect = async (id, doc) =>
  connectTo(await syncAddress(), async () => (await server.syncTicket(id)).ticket)(
    id,
    doc,
  );

/** The binder's document from the phone's copy, kept in step with the server when it can be. */
const connect = offlineConnect(connectPhone, binders, {
  firstOpen: t("Connect to the internet to open this binder for the first time."),
});

/** Where the binder's name and role are kept for when the phone is offline. */
const infoKey = (id: string) => `binder.phone.info.${id}`;

/** The binder's name and role from the server, or the last answer when it can't be reached. */
const binderInfo = (id: string) => async (): Promise<BinderInfo> => {
  try {
    const { name, writable } = await server.project(id);
    try {
      localStorage.setItem(infoKey(id), JSON.stringify({ name, writable }));
    } catch {
      // Asked again next time.
    }
    return { name, writable };
  } catch (error) {
    let kept: BinderInfo | null;
    try {
      kept = JSON.parse(
        localStorage.getItem(infoKey(id)) ?? "null",
      ) as BinderInfo | null;
    } catch {
      kept = null;
    }
    if (kept) return kept;
    throw error;
  }
};

/**
 * A binder's files on the phone: from the phone's copy, or else through the app, which adds the
 * account's token, and kept for next time. The window shows them from addresses that are freed
 * with `free`.
 */
const phoneAssets = (id: string): AssetSource & Pick<ShownFiles, "free"> => {
  const shown = shownFiles();
  const read: AssetSource["read"] = (ref) =>
    files.read(ref.hash, () =>
      invoke<ArrayBuffer>("asset_read", { projectId: id, hash: ref.hash }),
    );
  return {
    read,
    url: (ref) => shown.url(ref, () => read(ref)),
    free: shown.free,
  };
};

/** Which of a binder's files are on the phone, and keeping one there on purpose. */
const phoneFiles = (store: ReturnType<typeof serverStore>): PhoneFiles => ({
  state: async () => {
    const [hashes, list] = await Promise.all([store.fileHashes!(), files.list()]);
    const kept = new Map(list.map((file) => [file.hash, file.keep]));
    return new Map(
      Object.entries(hashes)
        .filter(([, hash]) => kept.has(hash))
        .map(([path, hash]) => [path, kept.get(hash)!]),
    );
  },
  keep: async (path, keep) => {
    const hash = (await store.fileHashes!())[path];
    if (!hash) return;
    if (!keep) return files.keep(hash, false);
    // Fetched first, so a file kept on purpose is there offline.
    const bytes = await store.readBytes(path);
    if (!bytes) return;
    if (await files.has(hash)) await files.keep(hash, true);
    else await files.put(hash, bytes, { keep: true });
  },
});

/** Where an older app gets its update: Binder's page, which links the stores. */
const openStore = () =>
  void invoke("open_in_browser", { url: "https://scholarkit.app/binder" }).catch(
    () => {},
  );

const openLink = (url: string) =>
  void invoke("open_in_browser", { url }).catch(() => {});

const loadUsage = () => server.usage();

/** The server's side of store purchases, and the phone's store, loaded once. */
const storeServer = new StoreServer(desktopTransport, "binder");
const BUNDLE_ID = "com.dwarsbit.binder";
let phoneStore: Promise<PhoneStore | null> | null = null;
const loadStore = () =>
  (phoneStore ??= loadPhoneStore(
    /Android/.test(navigator.userAgent) ? "android" : "ios",
  ).catch(() => null));

/** The files kept on this phone, for Settings. */
const storage = {
  used: () => files.used(),
  limit: FILE_LIMIT,
  clear: () => files.clear(),
};

/** Opens a page of the account in the browser, without the plans and credits it sells there. */
const openAccountPage = (path: string) =>
  void invoke<string>("account_server").then((url) =>
    invoke("open_in_browser", { url: pageAddress(fromPhone(path), url) }),
  );

/** A binder of the account, from the phone's copy and in step with the server. */
const binderStore = (id: string) => {
  const assets = phoneAssets(id);
  const store = serverStore(server, id, {
    connect,
    assets,
    // The phone's copy of a file is at hand, so few stay in memory.
    keepFiles: 3,
    local: worked,
    info: binderInfo(id),
    web: phoneWeb,
    fetch: phoneFetch,
  });
  const close = store.close;
  // The files the window showed go with the binder.
  return Object.assign(store, {
    close: () => {
      close();
      assets.free();
    },
  });
};

/** The account's menu and settings, on the list of binders and in an open one. */
function Side({
  account,
  onSignOut,
  onPlan,
  children,
}: OpenAccount & Pick<ComponentProps<typeof AccountSide>, "children">) {
  return (
    <AccountSide
      account={account}
      server={storeServer}
      loadStore={loadStore}
      bundleId={BUNDLE_ID}
      openLink={openLink}
      openAccountPage={openAccountPage}
      onPlan={onPlan}
      use="sources"
      menu={(place, upgrade) => (
        <AccountMenu
          place={place}
          signedIn
          account={account}
          loadUsage={loadUsage}
          onManage={() => openAccountPage("/account")}
          onUpgrade={upgrade}
          sellsInApp
          openLink={openLink}
          onSignOut={onSignOut}
        />
      )}
    >
      {children}
    </AccountSide>
  );
}

/** The avatar on the list of binders: the account, before a binder is open. */
function ListAccount(props: OpenAccount) {
  const [open, setOpen] = useState(false);
  return (
    <Side {...props}>
      {({ settings }) => (
        <>
          <AccountButton account={props.account} onClick={() => setOpen(true)} />
          {open && (
            <PhoneSettings
              account={settings}
              storage={storage}
              version={__APP_VERSION__}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      )}
    </Side>
  );
}

const fail = (error: unknown): never => {
  throw new Error(typeof error === "string" ? error : String(error));
};

/** A book's barcode, read with the camera: its ISBN, or null when the person stopped. */
const scanBarcode = async (): Promise<string | null> => {
  let allowed = await checkPermissions();
  if (allowed !== "granted") allowed = await requestPermissions();
  if (allowed !== "granted")
    throw new Error(
      t("Binder may not use the camera. Allow it in Settings to scan a barcode."),
    );
  try {
    const read = await scan({ formats: [Format.EAN13], windowed: false });
    return read.content;
  } catch {
    return null;
  }
};

/** What another app shared with Binder, as `src-tauri/src/share.rs` keeps it. */
interface SharedRaw {
  text: string | null;
  file: string | null;
  type: string | null;
  /** The file is larger than a binder takes, so the app didn't keep it. */
  large: boolean;
}

/** What another app shared and Binder can take: a link or text, a PDF or EPUB. */
async function takeShared(): Promise<Shared | null> {
  const raw = await invoke<SharedRaw | null>("share_take").catch(() => null);
  if (!raw) return null;
  if (raw.file && raw.large) {
    toast(
      t(
        "This file wasn’t saved: it’s larger than 50 MB. Add it in Binder on your computer.",
      ),
      { failed: true },
    );
    return null;
  }
  if (raw.file) {
    const bytes = await invoke<ArrayBuffer>("share_file_read", {
      name: raw.file,
    }).catch(() => null);
    if (!bytes || !takesShared(raw.file)) return null;
    return {
      kind: "file",
      file: new File([bytes], raw.file, { type: raw.type ?? "" }),
    };
  }
  return raw.text ? { kind: "text", text: raw.text } : null;
}

/** What other apps share with Binder: the latest share, until it is saved or closed. */
function useShared(): [Shared | null, () => void] {
  const [shared, setShared] = useState<Shared | null>(null);
  useEffect(() => {
    let current = true;
    const take = () =>
      void takeShared().then((found) => current && found && setShared(found));
    // Opened by a share, and shared to while it runs.
    take();
    const stop = listen("share", take);
    return () => {
      current = false;
      void stop.then((unlisten) => unlisten());
    };
  }, []);
  return [shared, useCallback(() => setShared(null), [])];
}

/** Saves what was shared to another binder than the one open: opened, added to, closed. */
async function saveToBinder(
  id: string,
  what: ToSave,
  options: AddOptions & { pdf?: string | null },
): Promise<void> {
  const store = binderStore(id);
  try {
    let project: Project | null = await store.load();
    const adder = binderAdder({
      store,
      project: () => project,
      commit: (next) => {
        project = next;
      },
    });
    if (what.kind === "file") await adder.addFile(what.file, options);
    // The PDF is saved while this binder is open; it isn't, a moment later.
    else await adder.add(what, { ...options, pdf: null });
    // The change is on the phone already; it reaches the server before the binder closes.
    for (let wait = 0; wait < 40 && !store.saved(); wait++)
      await new Promise((done) => setTimeout(done, 100));
  } finally {
    store.close();
  }
}

function OpenBinder({
  id,
  name,
  account,
  onHome,
  onGone,
  onSignOut,
  onPlan,
  place,
  shared,
  onShared,
}: {
  id: string;
  name: string;
  account: Account;
  onHome: () => void;
  /** Left: back to the list without it. */
  onGone: () => void;
  onSignOut: () => Promise<void>;
  onPlan: (plan: string) => void;
  /** The source to go on with, from the list of binders. */
  place?: string;
  /** What another app shared, waiting to be saved. */
  shared: Shared | null;
  /** The share is saved or closed. */
  onShared: () => void;
}) {
  const store = useMemo(() => binderStore(id), [id]);
  const kept = useMemo(() => phoneFiles(store), [store]);
  // The account's notifications, under the bell beside the avatar.
  useEffect(() => connectNotifications(server.tasks(false)), []);
  // Its gear and its rows open pages of the account as the rest of this app does. Without
  // this the list would ask the web view for a new window, which a phone app doesn't have.
  useEffect(() => setPageOpener(openAccountPage), []);
  const [saved, setSaved] = useState(true);
  const online = useSyncExternalStore(subscribeOnline, isOnline);
  const [writable, setWritable] = useState(true);
  // Closed a moment after unmount: React runs effects twice in development, and the second run
  // keeps the same store, which must still be open.
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(closing.current);
    const stop = store.onSaved(() => setSaved(store.saved()));
    return () => {
      stop();
      closing.current = setTimeout(() => store.close());
    };
  }, [store]);
  useEffect(() => {
    let current = true;
    void binderInfo(id)().then(
      (info) => current && setWritable(info.writable),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [id]);
  // In a binder others work in too, new items say who added them.
  const [others, setOthers] = useState(false);
  useEffect(() => {
    let current = true;
    void server.people(id).then(
      (people) =>
        current &&
        setOthers(people.members.some((member) => member.userId !== account.id)),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [id, account.id]);
  // The binders a share can go to: the ones this account can change.
  const [targets, setTargets] = useState<SaveTarget[]>([]);
  useEffect(() => {
    if (!shared) return;
    let current = true;
    void server.projects().then(
      (found) =>
        current &&
        setTargets(
          found
            .filter((binder) => binder.writable)
            .map((binder) => ({ id: binder.id, name: binder.name })),
        ),
      () => current && setTargets([]),
    );
    return () => {
      current = false;
    };
  }, [shared]);
  const share: PhoneShare | null = shared
    ? {
        shared,
        binders:
          writable && !targets.some((binder) => binder.id === id)
            ? [{ id, name }, ...targets]
            : targets,
        saveElsewhere: saveToBinder,
        done: onShared,
      }
    : null;
  // Shared by someone else: who, with leaving and reporting it. Asked online, as both need it.
  const [sharing, setSharing] = useState<ServerProject | null>(null);
  useEffect(() => {
    let current = true;
    void server.project(id).then(
      (found) => current && setSharing(found.role === "owner" ? null : found),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [id, online]);
  const sharedBy: SharedProject | null = sharing && {
    by: sharing.owner.name,
    // Through a team, access goes with the team, not with an invite.
    leave: sharing.team
      ? undefined
      : async () => {
          await server.removeMember(id, account.id);
          store.close();
          localStorage.removeItem(infoKey(id));
          await binders.remove(id).catch(() => {});
          onGone();
        },
    report: (report) => server.report({ about: "project", project: id, ...report }),
  };
  return (
    <Side account={account} onSignOut={onSignOut} onPlan={onPlan}>
      {({ menu, settings }) => (
        <PhoneBinder
          store={store}
          name={name}
          readOnly={!writable}
          offline={!online}
          saved={saved}
          account={menu}
          settings={settings}
          storage={storage}
          version={__APP_VERSION__}
          shared={sharedBy}
          server={server}
          onBinders={onHome}
          openLink={openLink}
          files={kept}
          id={id}
          me={others ? account.name : undefined}
          searchPapers={(q) => server.searchPapers(q)}
          scan={scanBarcode}
          share={share}
          place={readingPlace(place)}
        />
      )}
    </Side>
  );
}

/** Binder's side of the phone shell: its Rust sign-in and its server. */
const account: PhoneAccount = {
  signedIn: () => invoke<boolean>("account_signed_in"),
  me: () => server.me(),
  signIn: (create) => invoke<Account>("account_sign_in", { create }).catch(fail),
  cancelSignIn: () => void invoke("account_cancel_sign_in"),
  signOut: () => invoke<void>("account_sign_out").catch(fail),
  projects: () => server.projects(),
  minVersion: () => server.mobileMinVersion(),
};

/** What signing out sends to the account and then clears from the phone. */
const kept: KeptCopies = {
  docs: binders,
  server,
  clear: async () => {
    freeShownFiles();
    await files.clear();
    await worked.clear();
  },
};

export function Mobile() {
  // DOIs, ISBNs, arXiv and PubMed IDs are looked up on our server, never at the source, and
  // so are papers by their title or authors.
  useEffect(() => {
    setWorkLookup((kind, id) => server.lookUpWork(kind, id));
    setPaperSearch((q) => server.searchPapers(q));
    return () => {
      setWorkLookup(null);
      setPaperSearch(null);
    };
  }, []);
  const [shared, doneSharing] = useShared();
  return (
    <PhoneApp
      name={APP_NAME}
      icon={<Mark className="size-7" />}
      loadingIcon={<Mark className="size-[22px]" />}
      version={__APP_VERSION__}
      account={account}
      kept={kept}
      openStore={openStore}
      rememberKey={LAST}
      words={{
        tagline: t("Read, highlight and save papers to your binders."),
        accountLine: t("One Scholarkit account for Binder, Cursive and Waypoint."),
        opening: t("Opening Binder…"),
        openingList: t("Opening your binders…"),
        title: t("Binders"),
        listTitle: t("Your binders"),
        empty: t("No binders yet"),
        offline: t(
          "The binders you opened on this phone still open. Connect to make a new one.",
        ),
        create: t("New binder"),
        resume: t("Continue reading"),
      }}
      tile={<Library />}
      resume={lastRead}
      menu={(open) => <ListAccount {...open} />}
      newProject={(sheet) => (
        <NewPhoneBinder server={server} openStore={binderStore} {...sheet} />
      )}
    >
      {({ project, place, account: signedIn, onHome, onGone, onSignOut, onPlan }) => (
        <OpenBinder
          id={project.id}
          name={project.name}
          account={signedIn}
          onHome={onHome}
          onGone={onGone}
          onSignOut={onSignOut}
          onPlan={onPlan}
          place={place}
          shared={shared}
          onShared={doneSharing}
        />
      )}
    </PhoneApp>
  );
}
