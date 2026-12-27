import { NoticePill, type PaperNotice, useNotices } from "@scholarkit/assistant";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Check,
  ChevronRight,
  CloudOff,
  Files,
  Inbox,
  Library,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import {
  Chips,
  HeaderButton,
  PhoneHeader,
  PhoneSkeleton,
  SharedActions,
  Sheet,
  Stack,
  TabBar,
  TabViews,
  toast,
  type SharedProject,
  type StackScreen,
  type Tab,
} from "@scholarkit/mobile";
import type { PaperSearch } from "@scholarkit/editor/references/lookup";
import type { AccountServer } from "@scholarkit/editor/lib/account";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { BINDER_FILE, itemsOf, statusLabel, type Item } from "@/lib/binder";
import { checkedWorks } from "@/lib/reference-check";
import { readItemOrders } from "@/lib/item-order";
import { readLists } from "@/lib/lists";
import {
  highlightsOf,
  itemsInTab,
  libraryChips,
  listByline,
  noteLastRead,
  noteLink,
  opensOnPhone,
  phoneItems,
  searchItems,
  type LibraryFilter,
  type PhoneTab,
  type ReadingPlace,
} from "@/lib/phone";
import type { BinderStore } from "@/lib/store";
import { useBinder } from "@/lib/use-binder";
import { KindIcon } from "../KindIcon";
import { Mark } from "../Mark";
import { StatusDot } from "../StatusDot";
import { PhoneAdd } from "./PhoneAdd";
import { PhoneSettings, type PhoneStorage } from "./PhoneSettings";
import { PhoneAsk, usePhoneChat } from "./PhoneAsk";
import { PhoneItem } from "./PhoneItem";
import { PhoneSave, type SaveTarget, type Shared, type ToSave } from "./PhoneSave";
import { binderAdder, type AddOptions } from "@/lib/phone-add";
import { PhoneReader } from "./PhoneReader";
import { isTranscriptPath } from "@/lib/transcript";
import {
  highlightsPathOf,
  readHighlights,
  unitOf,
  writeHighlights,
  type Highlight,
} from "@/lib/highlights";

/** The binder's files on the phone: which are there, and keeping one there on purpose. */
export interface PhoneFiles {
  /** The files on the phone, by path, and whether each is kept on purpose. */
  state(): Promise<Map<string, boolean>>;
  /** Keeps a file on the phone, fetching it first, or lets it be cleared again. */
  keep(path: string, keep: boolean): Promise<void>;
}

/** What another app shared, waiting to be saved, and where it can go. */
export interface PhoneShare {
  shared: Shared;
  /** The binders the account can add to, this one among them. */
  binders: SaveTarget[];
  /** Saves it to another binder than this one. */
  saveElsewhere: (
    binder: string,
    what: ToSave,
    options: AddOptions & { pdf?: string | null },
  ) => Promise<void>;
  /** Saved, or closed: the share is done. */
  done: (saved?: string) => void;
}

/**
 * Binder on the phone (mock 1): the binder at the top, which opens a sheet to switch binders;
 * the tab's title, a search of the binder and the tab's items; the tabs at the foot. An item
 * opens its own page (mock 3).
 */
export function PhoneBinder({
  store,
  name,
  readOnly,
  offline,
  saved,
  account,
  onBinders,
  openLink,
  files,
  id,
  me,
  searchPapers,
  scan,
  share,
  settings,
  storage,
  version,
  shared,
  server,
  place,
}: {
  store: BinderStore;
  /** The account card and the plan's rows, for Settings. */
  settings?: ReactNode;
  /** The files kept on this phone, for Settings. */
  storage?: PhoneStorage;
  /** Who shared the binder, with leaving and reporting it; absent for your own. */
  shared?: SharedProject | null;
  /** Takes a report of an assistant's answer. */
  server?: Pick<AccountServer, "report">;
  /** Opens at this source: the one to go on with, from the list of binders. */
  place?: ReadingPlace | null;
  /** The app's version, for Settings. */
  version?: string;
  /** The binder's id in the account. */
  id?: string;
  /** Your name, in a binder others work in too: new items say who added them. */
  me?: string;
  /** Finds papers by their title or authors, through our server. */
  searchPapers?: (q: string) => Promise<PaperSearch>;
  /** Scans a book's barcode with the camera. */
  scan?: () => Promise<string | null>;
  /** What another app shared, to save. */
  share?: PhoneShare | null;
  /** The binder's name. */
  name: string;
  /** Read only: shared to read, or not changeable from this account. */
  readOnly?: boolean;
  /** Shows that changes wait on the phone. */
  offline?: boolean;
  /** Whether everything typed has reached the server. */
  saved: boolean;
  /** The avatar, which opens the account menu. */
  account?: ReactNode;
  /** To the list of binders. */
  onBinders: () => void;
  /** Opens a web page in the phone's browser. */
  openLink: (url: string) => void;
  /** The binder's files on this phone; absent where nothing is kept. */
  files?: PhoneFiles;
}) {
  const { project, problem, write, current, show } = useBinder(store);
  const adder = useMemo(
    () => binderAdder({ store, project: current, commit: show, addedBy: () => me }),
    [store, current, show, me],
  );
  const [adding, setAdding] = useState(false);
  const [setting, setSetting] = useState(false);
  const chat = usePhoneChat({
    store,
    current,
    write,
    adder,
    readOnly: Boolean(readOnly),
  });
  const added = (path: string) => {
    setAdding(false);
    setQuery("");
    setTab("inbox");
    setTrail([]);
    setOpen(path);
    toast(t("Added to your binder"));
  };
  const [tab, setTab] = useState<PhoneTab | "ask">("library");
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(place?.path ?? null);
  // The items whose notes led here, for Back.
  const [trail, setTrail] = useState<string[]>([]);
  // The item's file open in the reader, at a highlight when one was tapped.
  const [reading, setReading] = useState<{
    at: Highlight | null;
    passage?: { page: number | null; text: string };
    page?: number | null;
  } | null>(place ? { at: null, page: place.page } : null);
  const [picking, setPicking] = useState(false);
  // The files on this phone, by path, and whether each is kept on purpose.
  const [onPhone, setOnPhone] = useState<Map<string, boolean>>(new Map());
  const [checked, setChecked] = useState(0);
  const fileList = project?.files;
  useEffect(() => {
    if (!files) return;
    let current = true;
    void files.state().then(
      (found) => current && setOnPhone(found),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [files, fileList, checked, reading]);

  const items = useMemo(() => (project ? phoneItems(project) : []), [project]);
  const lists = useMemo(
    () =>
      readLists(
        project?.pages[BINDER_FILE],
        Boolean(project) && itemsOf(project!).some((item) => item.kind === "interview"),
      ),
    [project],
  );
  // The reference check: a retracted paper is marked in the lists and on its page.
  const works = useMemo(() => checkedWorks(items), [items]);
  const notices = useNotices(store.deviceKey ?? "", works, store.paperNotices);
  const orders = useMemo(() => readItemOrders(project?.pages[BINDER_FILE]), [project]);
  const chips = useMemo(() => libraryChips(items, lists), [items, lists]);
  // A list that went away elsewhere: back to everything.
  const chosen = chips.some((chip) => chip.id === filter) ? filter : "all";

  // What each tab lists: every tab's view stays as it was while another shows.
  const shown = useMemo(() => {
    const listed = (which: PhoneTab) => {
      const inTab = itemsInTab(items, which, chosen, lists, orders);
      return project && query.trim() ? searchItems(project, inTab, query) : inTab;
    };
    return {
      inbox: listed("inbox"),
      library: listed("library"),
      notes: listed("notes"),
    };
  }, [project, items, chosen, lists, orders, query]);
  const inbox = useMemo(() => itemsInTab(items, "inbox").length, [items]);
  const item = open ? items.find((entry) => entry.path === open) : undefined;

  /** Goes on to another item from the notes of the open one. */
  const openFromNotes = (path: string) => {
    if (!open || path === open) return;
    setTrail([...trail, open]);
    setOpen(path);
  };
  /** Follows a link in the open item's notes. */
  const followLink = (href: string) => {
    const link = project && open ? noteLink(project, open, href) : null;
    if (!project || !link) return;
    if (link.to === "web") {
      openLink(link.url);
      return;
    }
    openFromNotes(link.item);
    if (link.to === "item") return;
    const owner = items.find((entry) => entry.path === link.item);
    const { page, highlight, text } = link.place;
    setReading({
      at:
        (owner && highlightsOf(project, owner).find((h) => h.id === highlight)) ?? null,
      passage: text ? { page, text } : undefined,
      page,
    });
  };
  const fileUrl = useCallback((path: string) => store.fileUrl(path), [store]);
  // A transcript is a Markdown file of the binder: the reader gets its text as bytes.
  const transcript =
    item?.file && isTranscriptPath(item.file) ? project?.pages[item.file] : undefined;
  const readBytes = useCallback(
    async (path: string) =>
      isTranscriptPath(path)
        ? transcript === undefined
          ? null
          : (new TextEncoder().encode(transcript).buffer as ArrayBuffer)
        : store.readBytes(path),
    [store, transcript],
  );

  if (!project && problem) {
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        name={name}
        status={problem}
        failed
      >
        <button type="button" className="phone-link" onClick={onBinders}>
          {t("Your binders")}
        </button>
      </AppLoading>
    );
  }
  // On its way: the screen's shape, with rows that fill in.
  if (!project) {
    return (
      <PhoneSkeleton
        icon={<Mark />}
        place={name}
        title={
          tab === "notes" ? t("Notes") : tab === "library" ? t("Library") : t("Inbox")
        }
        status={t("Opening {name}…", { name })}
        foot={
          <TabBar
            tabs={[
              { id: "inbox", label: t("Inbox"), icon: <Inbox /> },
              { id: "library", label: t("Library"), icon: <Library /> },
              { id: "notes", label: t("Notes"), icon: <NotebookPen /> },
              { id: "ask", label: t("Ask"), icon: <Sparkles /> },
            ]}
            active={tab}
            onSelect={setTab}
            label={t("Views")}
          />
        }
      >
        <button type="button" className="phone-link" onClick={onBinders}>
          {t("Your binders")}
        </button>
      </PhoneSkeleton>
    );
  }

  // Save to Binder, over whatever shows, once the binder is there.
  const saving = share && (
    <PhoneSave
      shared={share.shared}
      binders={share.binders}
      binder={id ?? ""}
      prepare={adder.prepare}
      freePdf={adder.freePdf}
      onSave={async (binder, what, options) => {
        if (id && binder !== id) {
          await share.saveElsewhere(binder, what, options);
          share.done();
          return;
        }
        const path =
          what.kind === "file"
            ? await adder.addFile(what.file, options)
            : await adder.add(what, options);
        share.done(path);
        added(path);
      }}
      onClose={() => share.done()}
    />
  );

  /** One screen back: out of the file, to the item whose notes led here, or to the tabs. */
  const back = () => {
    if (item && reading && item.file) return setReading(null);
    setOpen(trail.at(-1) ?? null);
    setTrail(trail.slice(0, -1));
  };
  /** An item's screen: the open one, or one whose notes led to it. */
  const itemScreen = (item: (typeof items)[number]): StackScreen => {
    const readable = Boolean(item.file && opensOnPhone(project, item.file));
    return {
      key: `item:${item.path}`,
      node: (
        <PhoneItem
          project={project}
          item={item}
          readOnly={readOnly}
          write={write}
          onBack={back}
          onLink={followLink}
          onOpenItem={openFromNotes}
          notice={notices.marked(item)}
          onKnown={(notice) => notices.setKnown(notice, true)}
          onOpenPage={openLink}
          fileUrl={fileUrl}
          onRead={readable ? (at) => setReading({ at: at ?? null }) : undefined}
          onRemoveHighlight={(id) => {
            const path = highlightsPathOf(item.path);
            const before = project.pages[path];
            write(
              path,
              writeHighlights(
                item.path,
                readHighlights(before).highlights.filter((h) => h.id !== id),
                before,
                unitOf(item.file),
              ),
            );
            // Its page as it was: the highlight with its note.
            if (before !== undefined)
              toast(t("Highlight removed"), { undo: () => write(path, before) });
          }}
          kept={
            files && readable && item.file && !isTranscriptPath(item.file)
              ? {
                  on: onPhone.has(item.file),
                  kept: onPhone.get(item.file) ?? false,
                  onKeep: (keep) =>
                    void files
                      .keep(item.file!, keep)
                      .finally(() => setChecked((n) => n + 1)),
                }
              : undefined
          }
        />
      ),
    };
  };

  const tabs: Tab<PhoneTab | "ask">[] = [
    { id: "inbox", label: t("Inbox"), icon: <Inbox />, badge: inbox },
    { id: "library", label: t("Library"), icon: <Library /> },
    { id: "notes", label: t("Notes"), icon: <NotebookPen /> },
    { id: "ask", label: t("Ask"), icon: <Sparkles /> },
  ];
  const title =
    tab === "inbox"
      ? t("Inbox")
      : tab === "notes"
        ? t("Notes")
        : tab === "ask"
          ? t("Ask")
          : t("Library");
  const empty = (which: PhoneTab) =>
    query.trim()
      ? t("Nothing in this binder matches your search.")
      : which === "inbox"
        ? t("Your inbox is empty. What you save to the binder comes here first.")
        : which === "notes"
          ? t("No notes yet. Notes and thoughts you write in the binder show here.")
          : t("Nothing here yet.");
  const listView = (which: PhoneTab) => () => (
    <div className="phone-scroll">
      {problem && (
        <p className="phone-problem mx-5 mt-3" role="alert">
          {problem}
        </p>
      )}
      {shown[which].length === 0 ? (
        <p className="phone-empty">{empty(which)}</p>
      ) : (
        <ul className="binder-phone-items">
          {shown[which].map((entry) => (
            <li key={entry.path}>
              <ItemRow
                item={entry}
                onPhone={Boolean(entry.file && onPhone.has(entry.file))}
                notice={notices.marked(entry)}
                onOpen={() => setOpen(entry.path)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const shell = (
    <div className="phone-shell">
      <div className="phone-top">
        <PhoneHeader
          icon={<Mark />}
          place={name}
          pickLabel={t("Switch binder")}
          onPick={() => setPicking(true)}
        >
          {!readOnly && (
            <HeaderButton
              label={t("Add to the binder")}
              onClick={() => setAdding(true)}
            >
              <Plus aria-hidden />
            </HeaderButton>
          )}
          {account}
        </PhoneHeader>
        <h1 className="phone-title">{title}</h1>
        {offline && (
          <p role="status" className="phone-banner">
            <CloudOff aria-hidden />
            <span>
              <b>{t("You're offline.")}</b>{" "}
              {t("Your changes stay on this phone and sync when you're back online.")}
            </span>
          </p>
        )}
        {tab !== "ask" && (
          <label className="binder-phone-search">
            <Search aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search the binder")}
              aria-label={t("Search the binder")}
              enterKeyHint="search"
            />
            {query && (
              <button
                type="button"
                className="binder-phone-clear"
                aria-label={t("Clear search")}
                onClick={() => setQuery("")}
              >
                <X aria-hidden />
              </button>
            )}
          </label>
        )}
        {tab === "library" && (
          <Chips
            chips={chips}
            chosen={chosen}
            onChoose={setFilter}
            label={t("Filter the library")}
          />
        )}
      </div>
      <div className="phone-view phone-appear">
        <TabViews
          active={tab}
          views={{
            inbox: listView("inbox"),
            library: listView("library"),
            notes: listView("notes"),
            ask: () => (
              <PhoneAsk
                chat={chat}
                store={store}
                server={server}
                onOpenItem={(path) => setOpen(path)}
                onOpenQuote={(card) => {
                  setOpen(card.path);
                  const quoted = items.find((entry) => entry.path === card.path);
                  if (quoted?.file && opensOnPhone(project, quoted.file))
                    setReading({
                      at: null,
                      passage: { page: card.page, text: card.quote },
                    });
                }}
              />
            ),
          }}
        />
      </div>
      <TabBar tabs={tabs} active={tab} onSelect={setTab} label={t("Views")} />

      {adding && (
        <PhoneAdd
          adder={adder}
          searchPapers={searchPapers}
          scan={scan}
          offline={offline}
          onAdded={added}
          onClose={() => setAdding(false)}
        />
      )}

      {setting && (
        <PhoneSettings
          account={settings}
          storage={
            storage && {
              ...storage,
              clear: () => storage.clear().finally(() => setChecked((n) => n + 1)),
            }
          }
          version={version}
          onClose={() => setSetting(false)}
        />
      )}

      {picking && (
        <Sheet title={name} onClose={() => setPicking(false)}>
          <ul className="phone-list">
            <li>
              <button
                type="button"
                className="phone-row"
                onClick={() => {
                  setPicking(false);
                  onBinders();
                }}
              >
                <Files className="size-5 text-muted-foreground" aria-hidden />
                <span className="flex-1">{t("Your binders")}</span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </button>
            </li>
            <li>
              <button
                type="button"
                className="phone-row"
                onClick={() => {
                  setPicking(false);
                  setSetting(true);
                }}
              >
                <Settings className="size-5 text-muted-foreground" aria-hidden />
                <span className="flex-1">{t("Settings")}</span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </button>
            </li>
          </ul>
          {shared && (
            <SharedActions
              shared={shared}
              words={{
                leave: t("Leave this binder"),
                leaveTitle: t("Leave “{name}”?", { name }),
                leaveText: t(
                  "It goes from your binders. To open it again, ask {owner} for a new invite.",
                  { owner: shared.by },
                ),
                report: t("Report this binder"),
              }}
            />
          )}
          <p
            role="status"
            className={cn(
              "mt-4 text-center text-sm",
              readOnly ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {readOnly
              ? t("You can read this binder")
              : offline
                ? t("Your changes are on this phone")
                : saved
                  ? t("Saved in your account")
                  : t("Saving…")}
          </p>
        </Sheet>
      )}
    </div>
  );

  // The open item is over the tabs, over the items whose notes led to it, and its file opens
  // over it. Each stays as it was under the next.
  const screens: StackScreen[] = [{ key: "tabs", node: shell }];
  if (item) {
    for (const path of trail) {
      const earlier = items.find((entry) => entry.path === path);
      if (earlier && earlier.path !== item.path) screens.push(itemScreen(earlier));
    }
    screens.push(itemScreen(item));
    if (reading && item.file)
      screens.push({
        key: `read:${item.path}`,
        node: (
          <PhoneReader
            project={project}
            item={item}
            file={item.file}
            readOnly={readOnly}
            readBytes={readBytes}
            write={write}
            at={reading.at}
            passage={reading.passage}
            page={reading.page}
            onPlace={(page) => {
              if (id) noteLastRead(id, { path: item.path, page }, item.title);
            }}
            onBack={back}
          />
        ),
      });
  }
  return (
    <>
      <Stack screens={screens} onBack={back} />
      {saving}
    </>
  );
}

/** An item in a list: its kind, title, who and where, and its status. */
function ItemRow({
  item,
  onPhone,
  notice,
  onOpen,
}: {
  item: Item;
  /** Its file is on this phone, to read offline. */
  onPhone: boolean;
  /** The paper was retracted, or its journal warns about it. */
  notice: PaperNotice | null;
  onOpen: () => void;
}) {
  const byline = listByline(item);
  return (
    <button type="button" className="binder-phone-item" onClick={onOpen}>
      <span className="phone-kind">
        <KindIcon kind={item.kind} />
      </span>
      <span className="binder-phone-item-text">
        <span className="binder-phone-item-title">{item.title}</span>
        {byline && <span className="binder-phone-item-meta">{byline}</span>}
        {notice && (
          <span className="mt-1 flex">
            <NoticePill notice={notice} />
          </span>
        )}
        {(item.status || onPhone) && (
          <span className="binder-phone-item-status">
            {item.status && (
              <>
                <StatusDot status={item.status} />
                {statusLabel(item.status)}
              </>
            )}
            {onPhone && (
              <span className="binder-phone-on-phone">
                <Check aria-hidden />
                {t("On this phone")}
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}
