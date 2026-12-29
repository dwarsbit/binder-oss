import {
  AppSwitcher,
  connectTasks,
  FeedbackProvider,
  onAccountChange,
  ProjectsPage,
  SupportProvider,
  systemDetails,
  TaskTray,
  UpgradeProvider,
} from "@scholarkit/account-menu";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import App from "@/App";
import {
  BUTTON,
  Dialog,
  messageOf,
  PRIMARY_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import {
  START_INPUT,
  StartFooter,
  StartPage,
} from "@scholarkit/editor/components/StartPage";
import { BINDER_FILE, writeBinderInfo } from "@/lib/binder";
import { placeInAddress } from "@/lib/highlights";
import {
  BinderServer,
  browserTransport,
  serverMover,
  type Account,
  type ServerProject,
} from "@/lib/server";
import { writingChecks } from "@/lib/writing";
import { browserFiles, readAsset, serverStore } from "@/lib/server-store";
import { serverElsewhere } from "@/lib/elsewhere";
import { ShareQuestion } from "./LinkedSource";
import { ShareDialog } from "@scholarkit/editor/components/ShareDialog";
import { Mark } from "./Mark";
import { AccountMenu } from "./AccountMenu";
import { People, useOthers } from "./People";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import { webAddresses } from "@/lib/web-address";
import { useProjectStart } from "@scholarkit/account-menu/starts";
import {
  accountPage,
  pageAddress,
  signInPage,
  unavailablePage,
} from "@scholarkit/account-menu/addresses";
import { workPage } from "@scholarkit/account-menu/work";
import { ServerError } from "@scholarkit/editor/lib/account";
import { t } from "@scholarkit/i18n";
import { saveBeforeSwitch } from "@/lib/languages";
import { setPaperSearch, setWorkLookup } from "@scholarkit/editor/references/lookup";
import {
  accountBinderSource,
  setBinderSource,
} from "@scholarkit/editor/references/binders";

const server = new BinderServer(browserTransport);

/** The account's usage for the account menu. */
const loadUsage = () => server.usage();

/** The app's addresses on its own host: the list at /projects, one at /projects/<id>. */
const ADDRESS = webAddresses(import.meta.env.BASE_URL);

/** Binder's icon at the top left, with the list of Scholarkit's apps. */
const switcher = (
  <AppSwitcher app="binder">
    <Mark className="size-[22px]" />
  </AppSwitcher>
);

/** The avatar at the end of the header, as in the desktop app, without its syncing: here the account holds every binder. */
const accountMenu = (account: Account, place?: "settings") => (
  <AccountMenu
    place={place}
    signedIn
    account={account}
    loadUsage={loadUsage}
    external={false}
    onManage={() => window.location.assign(accountPage("/account"))}
    onUpgrade={(path) => window.location.assign(accountPage(path))}
    onSignOut={async () => {
      await server.signOut();
      window.location.assign(signInPage());
    }}
  />
);

const subscribeToAddress = (listener: () => void) => {
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
};

function go(path: string) {
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/**
 * Writes a new binder's details and waits until the server has them. A binder that has them
 * already stays as it is.
 */
async function fill(id: string, question: string) {
  const store = serverStore(server, id);
  try {
    const { pages } = await store.load();
    if (pages[BINDER_FILE] !== undefined) return;
    const saved = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(t("The binder couldn't be saved. Try again."))),
        15_000,
      );
      store.onSaved(() => {
        if (!store.saved()) return;
        clearTimeout(timer);
        resolve();
      });
    });
    await store.writePage(BINDER_FILE, writeBinderInfo(undefined, { question }));
    await saved;
  } finally {
    store.close();
  }
}

/** A new binder, made in the account: its name and research question. */
function BinderForm() {
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  const create = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const binder = await server.createProject(name.trim(), "online");
      await fill(binder.id, question);
      go(ADDRESS.of(binder.id));
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // An empty name has nothing to create: point at the field.
        if (name.trim() === "") nameInput.current?.focus();
        else void create();
      }}
    >
      <input
        ref={nameInput}
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("Name, such as Thesis")}
        aria-label={t("Binder name")}
        maxLength={120}
        className={START_INPUT}
      />
      <textarea
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        rows={2}
        placeholder={t("Your research question, if you have one yet")}
        aria-label={t("Research question")}
        className="mt-2 w-full resize-none rounded-md border bg-background px-2.5 py-2 text-[13px] leading-normal outline-none focus:border-ring"
      />
      {problem && (
        <p className="mt-2 text-xs text-destructive" role="alert">
          {problem}
        </p>
      )}
      <StartFooter
        create={
          <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
            {t("Create")}
          </button>
        }
      />
    </form>
  );
}

/** The page of an account with no binders yet: the form for the first one. */
function FirstBinder({ account }: { account: Account }) {
  useEffect(() => {
    document.title = t("New binder · Binder");
  }, []);
  return (
    <StartPage
      mark={<Mark className="size-11" />}
      title={t("New binder")}
      guide="https://scholarkit.app/docs/binder/getting-started/"
      corner={switcher}
      account={accountMenu(account)}
    >
      <BinderForm />
    </StartPage>
  );
}

/** The account's binders, and New binder. */
const Binders = ({ account }: { account: Account }) => (
  <ProjectsPage
    appName="Binder"
    kind="binder"
    client={server}
    userId={account.id}
    mark={<Mark className="size-9" />}
    corner={switcher}
    account={accountMenu(account)}
    hrefOf={ADDRESS.of}
    onOpen={(id) => go(ADDRESS.of(id))}
    start={<FirstBinder account={account} />}
    dialog={(close) => (
      <Dialog title={t("New binder")} onClose={close} className="new-project">
        <div className="mt-3">
          <BinderForm />
        </div>
      </Dialog>
    )}
  />
);

/**
 * A binder at its address. One just made on the Scholarkit home gets its details first; only its
 * owner can write them, and only when it has none.
 */
function BinderAt({ id, account }: { id: string; account: Account }) {
  const start = useProjectStart(id, async ({ question = "" }) => {
    const { role } = await server.project(id);
    if (role === "owner") await fill(id, question);
  });
  if (start === "ready") return <OpenBinder id={id} account={account} />;
  const problem = start === "filling" ? null : start.problem;
  return (
    <AppLoading
      mark={<Mark className="size-[22px]" />}
      failed={problem !== null}
      status={problem ?? t("Opening Binder…")}
    >
      {problem !== null && (
        <button
          type="button"
          className={BUTTON}
          onClick={() => window.location.reload()}
        >
          {t("Try again")}
        </button>
      )}
    </AppLoading>
  );
}

// A store closes a moment after its screen goes, so a screen that
// comes straight back (as React does in development) keeps it.
const closing = new WeakMap<object, ReturnType<typeof setTimeout>>();

/** Opens another binder at an item. */
const openElsewhere = (binder: string, item: string) =>
  window.location.assign(`${ADDRESS.of(binder)}?item=${encodeURIComponent(item)}`);

/** One binder of the account, open. */
function OpenBinder({ id, account }: { id: string; account: Account }) {
  const store = useMemo(() => serverStore(server, id), [id]);
  const writing = useMemo(() => writingChecks(id, server.checkGrammar), [id]);
  const [info, setInfo] = useState<ServerProject | null>(null);
  const [saved, setSaved] = useState(true);
  const [sharing, setSharing] = useState<"question" | "dialog" | null>(null);
  const { others, reload } = useOthers(server, info, account.id);

  useEffect(() => {
    clearTimeout(closing.get(store));
    const stop = store.onSaved(() => setSaved(store.saved()));
    return () => {
      stop();
      closing.set(
        store,
        setTimeout(() => store.close(), 0),
      );
    };
  }, [store]);

  // The binder's access, read again whenever the server lets this window in anew: after
  // the owner changed your role, the server drops the connection and it comes back.
  useEffect(() => {
    let current = true;
    const read = () =>
      server.project(id).then(
        (binder) => current && setInfo(binder),
        (error: unknown) => {
          // Deleted, or not shared with this account: the account's page says so.
          if (current && error instanceof ServerError && error.status === 404)
            window.location.replace(unavailablePage("binder", id));
        },
      );
    void read();
    // Renamed, or your role changed, elsewhere.
    const stopChanges = onAccountChange(["projects"], read);
    const stop = store.onAccess(() => void read());
    return () => {
      current = false;
      stopChanges();
      stop();
    };
  }, [id, store]);

  // A switch to another interface language reloads the page once the changes are in.
  useEffect(
    () =>
      saveBeforeSwitch(
        () =>
          new Promise<void>((resolve) => {
            if (store.saved()) return resolve();
            const stop = store.onSaved(() => {
              if (!store.saved()) return;
              stop();
              resolve();
            });
          }),
      ),
    [store],
  );

  // Leaving with changes still on their way asks first.
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!store.saved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [store]);

  // A citation's "Open in Binder" names the item: binder.<domain>/projects/<id>?item=<path>,
  // and "Open at 514a" the passage: &ref=514a.
  // Rapport's "Open in Binder" names the recording: &recording=<id>.
  const [{ openItem, openRef, openRecording }] = useState(() => {
    const asked = new URLSearchParams(window.location.search);
    return {
      openItem: asked.get("item") ?? undefined,
      openRef: asked.get("ref") ?? undefined,
      openRecording: asked.get("recording") ?? undefined,
    };
  });
  // A citation check names the passage too: &page=<n> or &chapter=<n>, &text=<its words>, &from=<app>.
  const [openAt] = useState(() => placeInAddress(window.location.search));
  useEffect(() => {
    if (!openItem && !openRecording) return;
    const address = new URL(window.location.href);
    for (const name of ["item", "recording", "ref", "page", "chapter", "text", "from"])
      address.searchParams.delete(name);
    window.history.replaceState(
      null,
      "",
      address.pathname + address.search + address.hash,
    );
  }, [openItem, openRecording]);

  const mover = useMemo(() => serverMover(server, id, openElsewhere), [id]);
  const elsewhere = useMemo(
    () =>
      serverElsewhere(server, id, {
        account: account.id,
        local: browserFiles(),
        bytes: readAsset,
        open: openElsewhere,
      }),
    [id, account.id],
  );
  // Sharing a binder of your own takes its sources out of step with your other binders.
  const asksFirst = elsewhere && info?.role === "owner";

  // A picture made in a small app opens there.
  const openWork = useCallback(
    (path: string) => {
      const page = workPage(id, path);
      if (page) window.open(pageAddress(page), "_blank", "noopener");
    },
    [id],
  );

  // Shared with you to read: the binder shows as it is, with nothing to change it with.
  const reader = info && (info.role === "viewer" || info.role === "commenter");
  const status = reader
    ? { text: t("You can read this binder") }
    : info && !info.writable
      ? { text: t("You can read this binder. Your changes aren't saved"), warn: true }
      : saved
        ? undefined
        : { text: t("Saving…") };

  return (
    <>
      <App
        onPlans={() => window.location.assign(accountPage("/account#plan"))}
        store={store}
        writing={writing}
        status={status}
        openItem={openItem}
        openRef={openRef}
        openRecording={openRecording}
        openAt={openAt}
        mover={mover}
        elsewhere={elsewhere}
        onOpenPage={(page) => window.open(pageAddress(page), "_blank", "noopener")}
        onOpenWork={info?.writable ? openWork : undefined}
        onSwitchBinder={() => go(ADDRESS.list)}
        onActivated={() => void server.reportActivation()}
        ai={info?.policies?.ai}
        switcher={switcher}
        account={accountMenu(account)}
        accountSettings={accountMenu(account, "settings")}
        share={
          info && (
            <People
              people={others}
              onShare={() => setSharing(asksFirst ? "question" : "dialog")}
            />
          )
        }
        people={others}
        readOnly={reader ? { owner: info.owner.name } : undefined}
        me={account.name}
        shared={others.length > 0}
        name={info?.name}
        onRenameBinder={
          info?.role === "owner"
            ? async (name) => setInfo(await server.renameProject(id, name))
            : undefined
        }
      />
      {sharing === "question" && elsewhere && info && (
        <ShareQuestion
          elsewhere={elsewhere}
          store={store}
          name={info.name}
          onContinue={() => setSharing("dialog")}
          onCancel={() => setSharing(null)}
        />
      )}
      {sharing === "dialog" && info && (
        <ShareDialog
          shared="binder"
          server={server}
          project={info}
          me={account}
          onLeft={() => go(ADDRESS.list)}
          openPlans={() => window.location.assign(accountPage("/account#plan"))}
          onClose={() => {
            setSharing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

/**
 * Binder in the browser, on the Scholarkit server: the account's binders at
 * /projects, one binder at /projects/<id>. Signed
 * out, it goes to the server's sign-in page and comes back.
 */
export function Web() {
  // DOIs, ISBNs, arXiv and PubMed IDs are looked up on the server, never at the source,
  // and so are papers by their title or authors.
  useEffect(() => {
    setWorkLookup((kind, id) => server.lookUpWork(kind, id));
    setPaperSearch(
      (q) => server.searchPapers(q),
      () => window.location.assign(accountPage("/account#plan")),
    );
    // The browser app needs an account: the binders are there to cite from.
    setBinderSource(
      accountBinderSource(server, (page) =>
        window.open(pageAddress(page), "_blank", "noopener"),
      ),
    );
    return () => {
      setWorkLookup(null);
      setPaperSearch(null);
      setBinderSource(null);
    };
  }, []);
  const path = useSyncExternalStore(subscribeToAddress, () => window.location.pathname);

  // One address for the list, and old links (/binder/<id>) land on the binder's new address.
  useEffect(() => {
    const better = ADDRESS.better(path);
    if (better === null) return;
    window.history.replaceState(
      null,
      "",
      better + window.location.search + window.location.hash,
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [path]);
  const [account, setAccount] = useState<Account | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const signedIn = account !== null;
  useEffect(
    () => (signedIn ? connectTasks(server.tasks(true)) : undefined),
    [signedIn],
  );

  useEffect(() => {
    server.me().then(
      (me) => {
        if (me) setAccount(me);
        else {
          window.location.assign(signInPage(window.location.href));
        }
      },
      (error: unknown) => setProblem(messageOf(error)),
    );
  }, []);

  if (!account) {
    const retry = problem && (
      <button type="button" className={BUTTON} onClick={() => window.location.reload()}>
        {t("Try again")}
      </button>
    );
    // A binder opens into its layout; the list has none to show yet.
    if (ADDRESS.idIn(path)) {
      return (
        <AppLoading
          mark={<Mark className="size-[22px]" />}
          failed={Boolean(problem)}
          status={problem ?? t("Opening Binder…")}
        >
          {retry}
        </AppLoading>
      );
    }
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-muted-foreground" role="status">
            {problem ?? t("Opening Binder…")}
          </p>
          {retry}
        </div>
      </div>
    );
  }

  const id = ADDRESS.idIn(path);
  return (
    <UpgradeProvider onUpgrade={(page) => window.location.assign(accountPage(page))}>
      <SupportProvider
        app="binder"
        account={account}
        plan={account.plan}
        details={systemDetails(__APP_VERSION__, "web")}
        send={(message) => server.contactSupport(message)}
      >
        <FeedbackProvider
          app="binder"
          account={account}
          version={__APP_VERSION__}
          send={(feedback) => server.rateExperience(feedback)}
          shouldAsk={() => server.shouldAskRating("binder")}
        >
          {id ? (
            <BinderAt key={id} id={id} account={account} />
          ) : (
            <Binders account={account} />
          )}
          <TaskTray app="binder" />
        </FeedbackProvider>
      </SupportProvider>
    </UpgradeProvider>
  );
}
