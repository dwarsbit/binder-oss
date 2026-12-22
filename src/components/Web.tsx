import {
  AppSwitcher,
  FeedbackProvider,
  SupportProvider,
  systemDetails,
  UpgradeProvider,
} from "@scholarkit/account-menu";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import App from "@/App";
import {
  BUTTON,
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
import { serverStore } from "@/lib/server-store";
import { ShareDialog } from "@scholarkit/editor/components/ShareDialog";
import { Mark } from "./Mark";
import { AccountMenu } from "./AccountMenu";
import { People, useOthers } from "./People";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import { webAddresses } from "@/lib/web-address";
import {
  accountPage,
  dashboardPage,
  pageAddress,
  signInPage,
  unavailablePage,
} from "@scholarkit/account-menu/addresses";
import { ServerError } from "@scholarkit/editor/lib/account";
import { t } from "@scholarkit/i18n";
import { rich } from "@scholarkit/i18n/react";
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

/** Writes a new binder's details and waits until the server has them. */
async function fill(id: string, question: string) {
  const store = serverStore(server, id);
  try {
    await store.load();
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

/** A new binder, made in the account. The Scholarkit home lists the binders. */
function NewBinder({ account }: { account: Account }) {
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = t("New binder · Binder");
  }, []);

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
    <StartPage
      mark={<Mark className="size-11" />}
      title={t("New binder")}
      guide="https://scholarkit.app/docs/binder/getting-started/"
      corner={switcher}
      account={accountMenu(account)}
      below={rich("Your binders are on <0>the Scholarkit home</0>.", [
        (text) => (
          <a
            href={dashboardPage()}
            className="text-foreground underline underline-offset-2 hover:no-underline"
          >
            {text}
          </a>
        ),
      ])}
    >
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
    </StartPage>
  );
}

// A store closes a moment after its screen goes, so a screen that
// comes straight back (as React does in development) keeps it.
const closing = new WeakMap<object, ReturnType<typeof setTimeout>>();

/** One binder of the account, open. */
function OpenBinder({ id, account }: { id: string; account: Account }) {
  const store = useMemo(() => serverStore(server, id), [id]);
  const [info, setInfo] = useState<ServerProject | null>(null);
  const [saved, setSaved] = useState(true);
  const [sharing, setSharing] = useState(false);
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
    const stop = store.onAccess(() => void read());
    return () => {
      current = false;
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
  const [{ openItem, openRef }] = useState(() => {
    const asked = new URLSearchParams(window.location.search);
    return {
      openItem: asked.get("item") ?? undefined,
      openRef: asked.get("ref") ?? undefined,
    };
  });
  // A citation check names the passage too: &page=<n> or &chapter=<n>, &text=<its words>, &from=<app>.
  const [openAt] = useState(() => placeInAddress(window.location.search));
  useEffect(() => {
    if (!openItem) return;
    const address = new URL(window.location.href);
    for (const name of ["item", "ref", "page", "chapter", "text", "from"])
      address.searchParams.delete(name);
    window.history.replaceState(
      null,
      "",
      address.pathname + address.search + address.hash,
    );
  }, [openItem]);

  const mover = useMemo(
    () =>
      serverMover(server, id, (binder, item) =>
        window.location.assign(
          `${ADDRESS.of(binder)}?item=${encodeURIComponent(item)}`,
        ),
      ),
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
        status={status}
        openItem={openItem}
        openRef={openRef}
        openAt={openAt}
        mover={mover}
        onOpenPage={(page) => window.open(pageAddress(page), "_blank", "noopener")}
        onSwitchBinder={() => go(ADDRESS.list)}
        onActivated={() => void server.reportActivation()}
        ai={info?.policies?.ai}
        switcher={switcher}
        account={accountMenu(account)}
        accountSettings={accountMenu(account, "settings")}
        share={info && <People people={others} onShare={() => setSharing(true)} />}
        people={others}
        readOnly={reader ? { owner: info.owner.name } : undefined}
        me={account.name}
        shared={others.length > 0}
        onRenameBinder={
          info?.role === "owner"
            ? async (name) => setInfo(await server.renameProject(id, name))
            : undefined
        }
      />
      {sharing && info && (
        <ShareDialog
          shared="binder"
          server={server}
          project={info}
          me={account}
          onLeft={() => go(ADDRESS.list)}
          openPlans={() => window.location.assign(accountPage("/account#plan"))}
          onClose={() => {
            setSharing(false);
            reload();
          }}
        />
      )}
    </>
  );
}

/**
 * Binder in the browser, on the Scholarkit server: a new binder at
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
            <OpenBinder key={id} id={id} account={account} />
          ) : (
            <NewBinder account={account} />
          )}
        </FeedbackProvider>
      </SupportProvider>
    </UpgradeProvider>
  );
}
