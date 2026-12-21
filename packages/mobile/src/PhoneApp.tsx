import { useEffect, useState, type ReactNode } from "react";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import { messageOf } from "@scholarkit/editor/components/Dialog";
import { StartSection } from "@scholarkit/editor/components/StartPage";
import type { Account } from "@scholarkit/editor/lib/account";
import { t } from "@scholarkit/i18n";
import { SignInScreen } from "./SignInScreen";
import { UpdateRequired } from "./UpdateRequired";
import { needsUpdate } from "./version";

/** A project of the account, as the phone lists it. */
export interface PhoneProject {
  id: string;
  name: string;
}

/** What the shell asks of the app's own Rust side and server. */
export interface PhoneAccount {
  /** Whether the phone holds a sign-in. */
  signedIn(): Promise<boolean>;
  /** The account, or null when its sign-in ended; rejects without a connection. */
  me(): Promise<Account | null>;
  /** Opens the browser sheet; resolves once signed in. */
  signIn(create: boolean): Promise<Account>;
  cancelSignIn(): void;
  signOut(): Promise<void>;
  /** The app's projects in the account. */
  projects(): Promise<PhoneProject[]>;
  /** The oldest app version the server still works with. */
  minVersion(): Promise<string>;
}

/** What the app shows once a project is open. */
export interface OpenProject {
  project: PhoneProject;
  account: Account;
  /** Back to the list of projects. */
  onHome: () => void;
  onSignOut: () => Promise<void>;
}

export interface PhoneAppProps {
  /** The app's name, which no language translates. */
  name: string;
  /** The app's icon, for the sign-in and update screens and the list. */
  icon: ReactNode;
  /** The icon at the loading screen's size, where it differs. */
  loadingIcon?: ReactNode;
  /** This build's version. */
  version: string;
  account: PhoneAccount;
  /** Where an older app gets its update. */
  openStore: () => void;
  /** Where the phone remembers the project last open, to open it again next time. */
  rememberKey: string;
  words: {
    /** Under the name on the sign-in screen. */
    tagline: string;
    /** Under the sign-in buttons: "One Scholarkit account for …". */
    accountLine: string;
    /** "Opening Binder…" */
    opening: string;
    /** "Opening your binders…" */
    openingList: string;
    /** "Your binders" */
    listTitle: string;
    /** What to do when the account has none yet. */
    empty: string;
  };
  /** Set once, after the update check: the app's own start-up (reminder buttons). */
  onStart?: () => void;
  children: (open: OpenProject) => ReactNode;
}

function remembered(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function remember(key: string, id: string | null) {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    // Opens the list next time.
  }
}

/**
 * A phone app's way in: the update check, sign-in, the account's projects, and the project last
 * open opened again. Signed in but offline, the project last open opens from the phone's copy.
 * The app draws the open project (`children`).
 */
export function PhoneApp({
  name,
  icon,
  loadingIcon = icon,
  version,
  account: side,
  openStore,
  rememberKey,
  words,
  onStart,
  children,
}: PhoneAppProps) {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [projects, setProjects] = useState<PhoneProject[] | null>(null);
  const [open, setOpen] = useState<PhoneProject | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [tooOld, setTooOld] = useState(false);

  // An app the server no longer works with asks for the update first.
  useEffect(() => {
    void needsUpdate(version, () => side.minVersion()).then(setTooOld);
    onStart?.();
    // Once, when the app starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    side
      .signedIn()
      .then((signedIn) => (signedIn ? side.me() : null))
      .then(
        (me) => setAccount(me ?? null),
        // Offline: the project last open opens from the phone's copy.
        () => setAccount(null),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!account) return;
    side.projects().then(
      (list) => {
        setProjects(list);
        const last = list.find((project) => project.id === remembered(rememberKey));
        if (last) setOpen(last);
      },
      (error: unknown) => setProblem(messageOf(error)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  const signOut = async () => {
    await side.signOut();
    remember(rememberKey, null);
    setOpen(null);
    setProjects(null);
    setAccount(null);
  };

  if (account === undefined)
    return <AppLoading mark={loadingIcon} status={words.opening} />;
  if (tooOld) return <UpdateRequired icon={icon} name={name} openStore={openStore} />;
  if (account === null)
    return (
      <SignInScreen
        icon={icon}
        name={name}
        tagline={words.tagline}
        accountLine={words.accountLine}
        signIn={async (create) => setAccount(await side.signIn(create))}
        cancel={() => side.cancelSignIn()}
      />
    );
  if (open)
    return (
      <Opened key={open.id}>
        {children({
          project: open,
          account,
          onHome: () => {
            remember(rememberKey, null);
            setOpen(null);
          },
          onSignOut: signOut,
        })}
      </Opened>
    );
  if (!projects)
    return (
      <AppLoading
        mark={loadingIcon}
        failed={Boolean(problem)}
        status={problem ?? words.openingList}
      />
    );
  return (
    <main className="phone-projects">
      <div className="phone-projects-head">
        {icon}
        <h1>{words.listTitle}</h1>
      </div>
      {projects.length === 0 ? (
        <p className="phone-projects-empty">{words.empty}</p>
      ) : (
        <StartSection title={t("In your account")}>
          <ul className="space-y-1">
            {projects.map((project) => (
              <li key={project.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base hover:bg-muted"
                  onClick={() => {
                    remember(rememberKey, project.id);
                    setOpen(project);
                  }}
                >
                  {project.name}
                </button>
              </li>
            ))}
          </ul>
        </StartSection>
      )}
    </main>
  );
}

/** Keyed by the project, so opening another starts afresh. */
function Opened({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
