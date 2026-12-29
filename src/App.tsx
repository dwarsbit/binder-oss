import {
  NoticeBanner,
  NoticeLink,
  noticeSentence,
  referenceRows,
  toLookAt,
  type TeamAi,
  noticesToFile,
  useNotices,
  useVersions,
} from "@scholarkit/assistant";
import { ReferencesPage } from "./components/ReferencesPage";
import { changesFor, checkedWorks } from "./lib/reference-check";
import {
  BookOpenCheck,
  Eye,
  ChartColumn,
  LayoutGrid,
  List,
  ListFilter,
  PanelLeft,
  Sparkles,
  Tag,
  Upload,
  X,
  CircleAlert,
} from "lucide-react";
import { EmptyState } from "@scholarkit/editor/components/EmptyState";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ConfirmDialog } from "@scholarkit/editor/components/ConfirmDialog";
import {
  AddDialog,
  lastAddTab,
  type AddTab,
  type NewInterview,
} from "@/components/AddDialog";
import { AssistantPanel } from "@/components/AssistantPanel";
import { ExportDialog } from "@/components/ExportDialog";
import { Board, ItemList, type Whereabouts } from "@/components/ItemList";
import { ShowAs } from "@/components/ShowAs";
import { SortItems } from "@/components/SortItems";
import { ItemView } from "@/components/ItemView";
import { MoveDialog, type ItemMover, type MoveTarget } from "@/components/MoveDialog";
import { Reader, type ReaderTarget, type Responding } from "@/components/Reader";
import { excerptWords, FindBar, SearchIconOf } from "@/components/Search";
import {
  SearchDialog,
  type SearchFilterOptions,
} from "@scholarkit/editor/components/SearchDialog";
import type { SearchEngine } from "@scholarkit/search";
import { IndexSearch } from "@scholarkit/search/indexed";
import { VectorMeaning } from "@scholarkit/search/vectors";
import { MemorySearch } from "@scholarkit/search/memory";
import { ServerSearch } from "@scholarkit/search/server";
import { useGrowthGoal } from "@scholarkit/editor/lib/activation";
import { searchEntries } from "@/lib/search-entries";
import { SettingsDialog } from "@/components/SettingsDialog";
import { Mark } from "@/components/Mark";
import { AppLoading } from "@scholarkit/editor/components/AppShell";
import { clampWidth, Sidebar } from "@/components/Sidebar";
import { FilterBar, ListName } from "@/components/FilterBar";
import { TopicPage } from "@/components/TopicPage";
import { TopicsOverview } from "@/components/TopicsOverview";
import {
  TimelinePage,
  type EntryActions,
  type EventFinder,
} from "@/components/TimelinePage";
import type { NameQuestion } from "@/components/NameQuestions";
import {
  ConceptPage,
  type ConceptActions,
  type ConceptAssistant,
  type ConceptRun,
} from "@/components/ConceptPage";
import { ConceptsPage } from "@/components/ConceptsPage";
import { EntityPage } from "@/components/EntityPage";
import type { EventChanges } from "@/components/EventDialog";
import {
  entitiesIn,
  entityContents,
  entityFiles,
  entityPathFor,
  entityWrites,
  FOLDER,
  mergedEntityFile,
  nameInfos,
  namesOn,
  writeEntityFile,
  type EntityChanges,
  type EntityKind,
} from "@/lib/people";
import {
  byDate,
  proposedEntries,
  timelineCsv,
  timelineEntries,
  type TimelineEntry,
} from "@/lib/timeline";
import {
  topicContents,
  topicFiles,
  topicMarkdown,
  orderAfterRegroup,
  overviewMarkdown,
  type OverviewSources,
  type TopicChanges,
  topicName,
  topicOrder,
  topicOverview,
  topicPathFor,
  topicsIn,
  topicWrites,
  TOPICS,
  writeTopicFile,
  writeTopicOrder,
} from "@/lib/topics";
import { CSV, MARKDOWN, saveTextFile } from "@/lib/save-export";
import {
  freeListName,
  inList,
  addInterviewsList,
  orderLists,
  readEntries,
  readLists,
  writeLists,
  type SavedList,
} from "@/lib/lists";
import {
  copyOrderedList,
  isByHand,
  orderedIn,
  orderKeyOf,
  placeItems,
  readItemOrders,
  renameOrderedItem,
  renameOrderedList,
  setByHand,
} from "@/lib/item-order";
import { moved } from "@/lib/reorder";
import type { Editor as TiptapEditor } from "@tiptap/core";
import { HEADER_BUTTON, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { Editor } from "@scholarkit/editor/components/Editor";
import { cn } from "@scholarkit/editor/lib/cn";
import { useFaded } from "@scholarkit/editor/lib/fade";
import { openFind } from "@scholarkit/editor/lib/find";
import {
  backlinks,
  linkablePages,
  linkIndex,
  retargetLinks,
  retitledLinks,
} from "@scholarkit/editor/lib/links";
import { readPage, writePage } from "@scholarkit/editor/lib/page-file";
import {
  ATTACHMENTS,
  baseName,
  join,
  parentOf,
  type Project,
} from "@scholarkit/editor/lib/paths";
import { dragWindow, openExternal } from "@scholarkit/editor/lib/platform";
import { WorkspaceProvider, type Workspace } from "@scholarkit/editor/lib/workspace";
import { newMap, writeArgdown } from "@scholarkit/argdown";
import { passageSource } from "./lib/arguments";
import {
  citedPlace,
  isPassage,
  NO_NUMBERS,
  numberingOf,
  printedScheme,
  sameNumberedWork,
} from "./lib/numbering";
import { NUMBERS_CACHE, readNumbersCache, withFile } from "./lib/page-numbers";
import type { ReaderNumbering } from "./components/PassageNumbers";
import { ReferencesProvider } from "@scholarkit/editor/references/context";
import {
  foundWork,
  lookUp,
  lookupOf,
  paperDetails,
  type FoundPaper,
} from "@scholarkit/editor/references/lookup";
import { firstPdf } from "@/lib/free-pdf";
import { theme } from "@/lib/theme";
import {
  librariesOf,
  zoteroItemFile,
  zoteroReference,
  zoteroTranslators,
  type ZoteroItem,
  type ZoteroLibrary,
} from "@scholarkit/editor/references/zotero";
import { activeSources } from "@scholarkit/editor/references/sources";
import {
  authorsShort,
  BINDER_FILE,
  extensionOf,
  FORMAT,
  fileNameFor,
  freeItemPath,
  isCompanionPath,
  ownFilePath,
  takesFile,
  ITEMS,
  itemsOf,
  kindOfFile,
  newItemSource,
  NO_QUESTION,
  PICTURE_TEXT_FORMAT,
  readBinderInfo,
  readItem,
  setProperties,
  sortItems,
  tagCounts,
  thoughtTitle,
  titleOfFile,
  today,
  TOPICS_FORMAT,
  INTERVIEWS_FORMAT,
  CONCEPTS_FORMAT,
  PASSAGES_FORMAT,
  RESPONSES_FORMAT,
  TIMELINE_FORMAT,
  writeBinderAssistant,
  writeBinderFormat,
  writeBinderInfo,
  zoteroKeyOf,
  zoteroLink,
  isOwnWriting,
  KINDS,
  type ResearchQuestion,
  kindLabel,
  STATUSES,
  statusLabel,
  type Item,
  type ItemChanges,
  type NewItem,
  type Status,
} from "@/lib/binder";
import {
  inView,
  itemOfReference,
  sameWork,
  titleOfUrl,
  typedLookup,
  urlOf,
  viewCounts,
  viewKey,
  viewOfKey,
  viewTitle,
  type View,
} from "@/lib/items";
import type { Elsewhere } from "@/lib/elsewhere";
import { startYear } from "@/lib/dates";
import { itemOfBinderSource, keysOf, readPlace } from "@/lib/outside";
import { authorsOf, isOwnPage, NO_AUTHORS, sameSpelling } from "@/lib/authors";
import {
  authorSummaries,
  columnsOf,
  AUTHOR_CELLS,
  authorLine,
  languageOf,
  MOST_COLUMNS,
  shownColumns,
} from "@/lib/by-author";
import { hasConceptAuthors } from "@/lib/concept-authors";
import {
  asResponse,
  asWritten,
  debateOf,
  linkTo,
  NO_DEBATE,
  partnersOf,
  shortNames,
  suggestWork,
  workFinder,
  worksAnswered,
  worksOf,
  type Debate,
} from "@/lib/debate";
import { debateCsv, debateMarkdown, exchangeMaps } from "@/lib/debate-export";
import { findNames, nameIndexOf } from "@/lib/debate-names";
import { hasDebate } from "@/lib/has-debate";
import { responseKey } from "@/lib/assistant/responses";
import { useDebate } from "@/lib/use-debate";
import { AuthorPartners } from "@/components/AuthorPartners";
import {
  AuthorTabs,
  DebatePage,
  FIRST_SHOWN,
  type DebateShown,
  type ResponseFinder,
} from "@/components/DebatePage";
import {
  doesTo,
  namedTimes,
  type DebateActions,
  type ResponseChanges,
} from "@/components/DebateParts";
import { languageCode, languageOfPages } from "@/lib/text-language";
import { AuthorDialog, type AuthorChanges } from "@/components/AuthorDialog";
import { AuthorsPage } from "@/components/AuthorsPage";
import { AuthorWorks } from "@/components/AuthorWorks";
import { AuthorVocabulary, type VocabularyRow } from "@/components/AuthorVocabulary";
import { ConceptAuthors } from "@/components/ConceptAuthors";
import { useLinks } from "@/lib/use-links";
import { useOutside } from "@/lib/use-outside";
import {
  AddHere,
  CheckedLine,
  ElsewhereReader,
  ElsewhereView,
  type OutsideSource,
} from "@/components/ElsewhereView";
import {
  AlsoUseDialog,
  LinkedBanner,
  OtherNotes,
  StaysElsewhere,
} from "@/components/LinkedSource";
import { isOpenRights, itemOfSource, rightsOf, sourceIdOf } from "@/lib/sources";
import { fileNotification, setOpenProject } from "@scholarkit/account-menu";
import { madeIn } from "@scholarkit/account-menu/work";
import { testedIn, type ChartFiles } from "@scholarkit/chart-editor/host";
import { hasChart, ListChart, useChartHere } from "@/lib/chart";
import { moleculeNames, useMoleculeHere } from "@/lib/molecule";
import type { SourceDetails } from "@scholarkit/contracts";
import { sameDoi } from "@/lib/doi";
import { pdfDois } from "@/lib/pdf";
import { aboutFile } from "@/lib/about-file";
import {
  loadLayout,
  loadListLayout,
  loadRecognizeInBackground,
  loadRecognizeOnServer,
  loadSearchByMeaning,
  saveSearchByMeaning,
  saveRecognizeOnServer,
  loadSidebarWidth,
  loadTextLanguages,
  loadView,
  saveLayout,
  saveListLayout,
  saveRecognizeInBackground,
  saveTextLanguages,
  saveSidebarWidth,
  saveView,
} from "@/lib/prefs";
import {
  highlightsPathOf,
  newHighlightId,
  placeHighlights,
  placeHref,
  placeOfHref,
  type AddressPlace,
  readHighlights,
  retargetFileLinks,
  unitOf,
  writeHighlights,
  type Highlight,
} from "@/lib/highlights";
import {
  interviewOf,
  isTranscriptPath,
  readTranscript,
  retargetTranscript,
  transcriptText,
  transcriptPathOf,
  writeTranscript,
} from "@/lib/transcript";
import { guardWrites, removeFrom, renameIn, type BinderStore } from "@/lib/store";
import { defaultTextLanguages } from "@/lib/ocr";
import { RecognitionStatus } from "@/components/Recognition";
import {
  extractPathOf,
  PICTURE_EXTENSIONS,
  readExtract,
  withExtractPages,
  writeExtract,
} from "@scholarkit/search/extract";
import {
  DRAWN_PICTURES,
  IDLE,
  recognizeTodo,
  Recognizer,
  type RecognitionState,
} from "@/lib/recognize";
import { applyChanges, type PageChange } from "@scholarkit/editor/lib/project-doc";
import {
  isPaged,
  isPdf,
  isReadable,
  normalize,
  readText,
  textOfBytes,
  updateIndex,
  type TextIndex,
} from "@/lib/text";
import {
  assistantPathOf,
  isEmpty,
  isSpent,
  nameNotes,
  partOf,
  PARTS,
  proposedEvents,
  proposedResponses,
  proposedHighlights,
  readAssistant,
  withDismissed,
  withNameNotes,
  withProposedEvents,
  withProposedResponses,
  withProposedHighlights,
  withPart,
  writeAssistant,
  hasProposal,
  type AssistantNote,
  type PartId,
  type Proposal,
} from "@/lib/assistant/file";
import {
  assistantSnapshot,
  canRun,
  isLocalUrl,
  OUR_MODEL,
  ownReady,
  providerLabel,
  receiverOf,
  saveAssistant,
  sourceOf,
  subscribeAssistant,
  type AssistantSettings,
} from "@/lib/assistant/providers";
import {
  budgetFor,
  findEvents,
  findResponses,
  readWithAssistant,
} from "@/lib/assistant/reading";
import {
  differentKey,
  joinNotes,
  passageKey,
  type KnownNames,
  type NameNote,
} from "@/lib/assistant/events";
import { useAssistantRuns, type Start } from "@/lib/assistant/runs";
import { completeWith, ownTurn } from "@/lib/assistant/transport";
import { BinderChat, useChat, type ChatHost } from "@/lib/assistant/chat";
import { quoteWords } from "@/lib/assistant/passages";
import {
  addSense,
  changeSense,
  conceptCsv,
  conceptFiles,
  conceptSources,
  conceptUses,
  findsWith,
  matcherOf,
  matchersOf,
  renamedAuthor,
  sourceDate,
  withAuthor,
  readConceptFile,
  conceptMarkdown,
  conceptName,
  conceptPathFor,
  CONCEPTS,
  EMPTY_USES,
  noUses,
  readUses,
  removeSense,
  usesPathOf,
  withLeftOut,
  withSense,
  writeConceptFile,
  writeUses,
  type ConceptChanges,
  type ConceptSource,
  type UsesFile,
} from "@/lib/concepts";
import {
  differNote,
  noteMarkdown,
  changeNote,
  countForm,
  emptyConceptNote,
  noConceptNote,
  otherWords,
  proposalKey,
  proposeSenses,
  readConceptNote,
  sortUses,
  suggestForms,
  withoutProposedSense,
  withoutProposedUse,
  writeConceptNote,
  type ConceptAsk,
  type ConceptNote,
  type FoundPassage,
} from "@/lib/assistant/concepts";
import {
  useConceptSources,
  useAllConcepts,
  useAuthorsOfSource,
  useConceptSummaries,
  useConceptUses,
} from "@/lib/use-concepts";
import {
  TrackTermDialog,
  type FormSuggester,
  type TrackedTerm,
} from "@/components/TrackTermDialog";
import { withEvents, type PropertyChange } from "@/lib/assistant/tools";
import {
  AskAssistantButton,
  AssistantDock,
  AssistantFloatingLayer,
  AssistantMenuLayer,
  sourceInfo,
  type AssistantProps,
} from "@/components/Assistant";
import { keepPage } from "@/lib/webpage";
import { RelatedPanel } from "@/components/RelatedPanel";
import { SuggestionsPage } from "@/components/SuggestionsPage";
import type { BinderPerson } from "@/components/People";
import {
  connectedPapersUrl,
  inBinder as paperInBinder,
  relatedIdOf,
} from "@/lib/related";
import {
  hiddenSuggestions,
  keepSuggestions,
  keptSuggestions,
  sourcesKey,
  suggestionSources,
  writeHiddenSuggestion,
} from "@/lib/suggestions";
import { formatList, t, tn } from "@scholarkit/i18n";
import type { WritingChecks } from "@scholarkit/writing";
import { openContextMenu, type MenuItem } from "@scholarkit/menu";
import { copyCitation, isExportable } from "@/lib/export";

/** Binder's first real step: this many sources in one binder (activation, for Insights). */
const ACTIVATION_ITEMS = 5;

/** A run that only looks for events: the item's path after this, in the assistant's queue. */
const EVENTS_RUN = "events:";
const RESPONSES_RUN = "responses:";
const CONCEPT_RUN = "concept:";
const NO_CONCEPT_SOURCES: ConceptSource[] = [];
const NO_FORMS: string[] = [];

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * The address of a link clicked in notes: a link, or a file the editor
 * shows by its name. Null for anything else.
 */
function hrefAt(target: Element): string | null {
  const link = target.closest?.(".doc a[href], .assistant a.passage-link");
  if (link) return link.getAttribute("href");
  const file = target.closest?.(".doc .node-attachment");
  const dom = file?.closest(".ProseMirror") as
    (Element & { editor?: TiptapEditor }) | null;
  const editor = dom?.editor;
  if (!file || !editor) return null;
  let href: string | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (href !== null) return false;
    if (node.type.name === "attachment" && editor.view.nodeDOM(pos) === file) {
      href = String(node.attrs.href);
    }
    return true;
  });
  return href;
}

/** The view an item lives in: where it opens when it isn't in the one shown. */
const homeOf = (item: Item): View =>
  item.status === "inbox"
    ? { kind: "inbox" }
    : item.kind === "note" || item.kind === "thought"
      ? { kind: "notes" }
      : { kind: "reading" };

/** What the status bar says when everything is saved. */
const SAVED: Record<BinderStore["place"], string> = {
  disk: t("Saved on this computer"),
  browser: t("Saved in this browser"),
  account: t("Saved in your account"),
};

/** What deleting an item does, said before it happens. */
function deleteQuestion(item: Item, place: BinderStore["place"]): string {
  if (place === "disk")
    return item.file
      ? t("The item, its notes and its file are moved to the trash on your computer.")
      : t("The item and its notes are moved to the trash on your computer.");
  return item.file
    ? t(
        "The item, its notes and its file are removed from this binder. You can't undo this.",
      )
    : t("The item and its notes are removed from this binder. You can't undo this.");
}

/** What replacing or removing an item's file does, said before it happens. */
function fileChangeQuestion(
  item: Item,
  replace: boolean,
  place: BinderStore["place"],
  highlights: number,
): string {
  const gone =
    place === "disk"
      ? t("The old file is moved to the trash on your computer.")
      : t("The old file is removed from this binder.");
  const kept =
    highlights === 0
      ? ""
      : replace
        ? tn(
            highlights,
            "Your highlight stays: Binder looks for it in the new file, and marks it when it can't find it.",
            "Your {count} highlights stay: Binder looks for each one in the new file, and marks the ones it can't find.",
          )
        : tn(
            highlights,
            "Your highlight stays, and comes back when you add the file again.",
            "Your {count} highlights stay, and come back when you add the file again.",
          );
  if (replace) return [gone, kept].filter(Boolean).join(" ");
  const going =
    place === "disk"
      ? t("“{file}” is moved to the trash on your computer.", {
          file: baseName(item.file ?? ""),
        })
      : t("“{file}” is removed from this binder.", { file: baseName(item.file ?? "") });
  return [going, kept].filter(Boolean).join(" ");
}

/** Which item a dropped PDF has the DOI of, said before it goes there. */
function sameWorkQuestion(file: File, item: Item): string {
  const byline = [authorsShort(item.authors), item.year].filter(Boolean).join(", ");
  return byline
    ? t("“{file}” has the DOI of “{title}” ({byline}), which has no file yet.", {
        file: file.name,
        title: item.title,
        byline,
      })
    : t("“{file}” has the DOI of “{title}”, which has no file yet.", {
        file: file.name,
        title: item.title,
      });
}

/** Whether the window is wide enough to show a list and an item side by side. */
const wide = () => window.matchMedia("(min-width: 861px)").matches;

/** Focuses an element once it shows, such as a field of an item that is opening. */
function focusWhenShown(selector: string, tries = 20) {
  const element = document.querySelector<HTMLElement>(selector);
  if (element) element.focus();
  else if (tries > 0) requestAnimationFrame(() => focusWhenShown(selector, tries - 1));
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** A free path for a file in `dir`: "photo.png", then "photo 2.png". */
function freeFilePath(project: Project, dir: string, name: string): string {
  const taken = new Set(
    [...(project.files ?? []), ...Object.keys(project.pages)].map((p) =>
      p.toLowerCase(),
    ),
  );
  // A chart and a molecule keep both endings: "photo 2.chart.svg".
  const dot = /\.(?:chart|molecule)\.svg$/i.exec(name)?.index ?? name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  for (let n = 1; ; n++) {
    const path = join(dir, `${n === 1 ? stem : `${stem} ${n}`}${extension}`);
    if (!taken.has(path.toLowerCase())) return path;
  }
}

/** The file part of a path without its extension. */
/** Whether the system's reader opens every kind of picture: Apple Vision and Windows OCR do. */
const systemReadsAll =
  typeof navigator !== "undefined" && /Mac|Windows/.test(navigator.userAgent);
const stemOf = (path: string) => baseName(path).replace(/\.[^.]*$/, "");

/** An argument map's source as a link to a passage: the link's address, or null. */
const argumentHref = (source: string) =>
  /^\[[^\]]*\]\(([^)\s]+)\)$/.exec(source)?.[1] ?? null;

/** A source on its way here from another binder. */
interface Arriving {
  /** Its place in the list that found it; null when Add to binder brought it. */
  from: string | null;
  /** Its path here, once known. */
  path: string | null;
  /** Where it shows once it is here. */
  show: "in-list" | "inbox";
}

/** How long a source may take to arrive, in milliseconds. */
const ARRIVES_WITHIN = 60_000;

const byName = (a: string, b: string) => a.localeCompare(b);

export default function App({
  store: given,
  onSwitchBinder,
  name,
  onRenameBinder,
  status,
  account,
  accountSettings,
  sync,
  share,
  people,
  readOnly,
  me,
  shared = false,
  switcher,
  onPlans,
  openItem,
  openAt,
  openRef,
  openRecording,
  mover,
  elsewhere,
  onOpenPage,
  onOpenWork,
  onActivated,
  ai,
  writing,
}: {
  store: BinderStore;
  /** Opens another binder, where the app can. */
  onSwitchBinder?: () => void;
  /** The binder's name as the account has it now: it can be renamed elsewhere while it is open. */
  name?: string;
  /** Gives the binder another name, where the app can. Rejects with why not. */
  onRenameBinder?: (name: string) => Promise<void>;
  /** What the status bar says in place of "Saved", such as "Saving…". */
  /** done: all saved and synced, so the line fades after a moment, as "Saved" does. */
  status?: { text: string; warn?: boolean; done?: boolean };
  /** The account, at the end of the header, where the app has one. */
  account?: React.ReactNode;
  /** The Account section of the settings: the account's card, or signing in. */
  accountSettings?: React.ReactNode;
  /** The switch that syncs the binders on this computer with the account: the desktop app's, signed in. */
  sync?: { on: boolean; set: (on: boolean) => void };
  /** Share and the faces of the people in the binder, in the header before the account. */
  share?: React.ReactNode;
  /** Everyone else in the binder, for the face by "Added by". */
  people?: BinderPerson[];
  /** The binder was shared with you to read, by its owner: nothing in it changes. */
  readOnly?: { owner: string };
  /** Your name, where the app knows it: items someone else added say who did. */
  me?: string;
  /** Whether others work in the binder too: new items say who added them. */
  shared?: boolean;
  /** The app's icon with the list of Scholarkit's apps, at the top left. */
  switcher?: React.ReactNode;
  /** Opens the account's plans, where the app has an account. */
  onPlans?: () => void;
  /** The item to show once the binder is open, by its path: a citation's "Open in Binder". */
  openItem?: string;
  /** The passage of that item's source to show, when a citation check asked for one. */
  openAt?: AddressPlace | null;
  /** The passage of it a citation names, `514a`: its source opens there. */
  openRef?: string;
  /** A recording of Rapport: its interview opens at the transcript, whatever it is called now. */
  openRecording?: string;
  /** Moves items to the account's other binders, where this binder is in the account. */
  mover?: ItemMover;
  /** The account's other binders, to add sources from and to look in. */
  elsewhere?: Elsewhere;
  /** Opens a page of Scholarkit elsewhere, such as an interview in Rapport. */
  onOpenPage?: (page: string) => void;
  /** Opens a picture of the binder in the small app it was made in, such as Automata. */
  onOpenWork?: (path: string) => void;
  /** Binder's first real step: the binder grew to ACTIVATION_ITEMS items. Signed in only. */
  onActivated?: () => void;
  /** What the binder's team allows for AI; missing when no team shares it. */
  ai?: TeamAi;
  /** The spelling and grammar checks of this binder. */
  writing?: WritingChecks;
}) {
  // Read-only, nothing reaches the binder, whatever asks to change it.
  const locked = useRef(Boolean(readOnly));
  useEffect(() => {
    locked.current = Boolean(readOnly);
  });
  const store = useMemo(() => guardWrites(given, () => locked.current), [given]);
  const [project, setProject] = useState<Project | null>(null);
  // The binder as of the last change, also before the screen shows it.
  const fresh = useRef<Project | null>(null);
  const commit = (next: Project) => {
    fresh.current = next;
    setProject(next);
  };
  const [view, setView] = useState<View>(() => viewOfKey(loadView()));
  const [selected, setSelected] = useState<string | null>(null);
  /** What the address asked for isn't in the binder: a line above the inbox says so. */
  const [missing, setMissing] = useState<"item" | "interview" | null>(null);
  // Counts the times an item was opened: each one starts a fresh editor.
  const [opened, setOpened] = useState(0);
  const [layout, setLayout] = useState(loadLayout);
  const [listLayout, setListLayout] = useState(loadListLayout);
  const [filesVersion, setFilesVersion] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  // The tab Add to binder is open on; null while it is closed.
  const [adding, setAdding] = useState<AddTab | null>(null);
  const [exporting, setExporting] = useState(false);
  /** The settings section on show, or null while the settings are closed. */
  const [settings, setSettings] = useState<string | null>(null);
  const [searching, setSearching] = useState<string | null>(null);
  /** Related research shows beside the open item, in the dock's place. */
  const [related, setRelated] = useState(false);
  /** The server refused Suggestions, before the plan was known: the sidebar shows Pro. */
  const [suggestionsRefused, setSuggestionsRefused] = useState(false);
  const [finding, setFinding] = useState<{ text: string; replace: boolean } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<Item | null>(null);
  // An item's file about to be replaced (with the file picked) or removed, asked first.
  const [fileChange, setFileChange] = useState<
    { item: Item; replaceWith: File } | { item: Item; replaceWith: null } | null
  >(null);
  // A dropped PDF with the DOI of an item that has no file: attach it there, or add it as a new item?
  const [sameWorkFile, setSameWorkFile] = useState<{ file: File; item: Item } | null>(
    null,
  );
  // The item whose file is coming from Zotero.
  const [gettingFile, setGettingFile] = useState<string | null>(null);
  const sameWorkAnswer = useRef<((attach: boolean) => void) | null>(null);
  /** The item being moved to another binder, and the binder when it was picked already. */
  const [moving, setMoving] = useState<{ item: Item; chosen?: MoveTarget } | null>(
    null,
  );
  // In the binder Rapport saves to, an interview offers the binder you changed last.
  const [fromRapport, setFromRapport] = useState(false);
  const [latestBinder, setLatestBinder] = useState<MoveTarget | null>(null);
  useEffect(() => {
    if (!mover || readOnly) return;
    let live = true;
    mover
      .savesFromRapport()
      .then(async (saves) => {
        if (!live || !saves) return;
        setFromRapport(true);
        const targets = await mover.targets();
        const latest = [...targets].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        )[0];
        if (live) setLatestBinder(latest ?? null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mover, readOnly]);
  /** The source about to be used in one more binder. */
  const [alsoUsing, setAlsoUsing] = useState<Item | null>(null);
  /** A source of another binder being read. */
  const [readingOutside, setReadingOutside] = useState<OutsideSource | null>(null);
  /** Sources on their way here from another binder: they arrive by sync. */
  const [arriving, setArriving] = useState<Arriving[]>([]);
  /** The saved list waiting on a yes before it goes. */
  const [deletingList, setDeletingList] = useState<string | null>(null);
  /** Whether the shown list's name is being typed. */
  const [renamingList, setRenamingList] = useState(false);
  /** The topic waiting on a yes before it goes. */
  const [deletingTopic, setDeletingTopic] = useState<string | null>(null);
  const [deletingEntity, setDeletingEntity] = useState<{
    kind: EntityKind;
    name: string;
  } | null>(null);
  const entityEditor = useRef<TiptapEditor | null>(null);
  /** The term being tracked, or the concept whose forms are being changed. */
  const [tracking, setTracking] = useState<{ concept: string | null } | null>(null);
  /** Whether a concept shows by author, and who you compare on it, by its path. */
  const [byAuthor, setByAuthor] = useState(false);
  const [compared, setCompared] = useState<Record<string, string[]>>({});
  /** The authors a note on how they differ is asked for, by the concept's path. */
  const askedAuthors = useRef<Record<string, string[]>>({});
  /** The author whose sources and names you change, with the concept you came from. */
  const [changingAuthor, setChangingAuthor] = useState<string | null>(null);
  /** The concept waiting on a yes before it goes. */
  const [deletingConcept, setDeletingConcept] = useState<string | null>(null);
  const conceptEditor = useRef<TiptapEditor | null>(null);
  const topicEditor = useRef<TiptapEditor | null>(null);
  /** The source a topic page opens at: a count in the overview. */
  const [topicFocus, setTopicFocus] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(() =>
    clampWidth(loadSidebarWidth()),
  );
  const focusEditor = useRef<(() => void) | null>(null);
  const focusEditorEnd = useRef<(() => void) | null>(null);
  const titleInput = useRef<HTMLTextAreaElement>(null);
  // The source being read, and where in it.
  /** A claim of an argument map waits for its source, to be selected in the text. */
  const [linking, setLinking] = useState<{
    label: string;
    resolve: (source: string | null) => void;
  } | null>(null);
  const [reading, setReading] = useState<{ path: string; target: ReaderTarget } | null>(
    null,
  );
  const notesEditor = useRef<TiptapEditor | null>(null);
  const [textIndex, setTextIndex] = useState<TextIndex | null>(null);
  const [keeping, setKeeping] = useState(false);
  // Items Binder is looking for a free PDF for, and the DOIs it found none for.
  const [findingPdf, setFindingPdf] = useState<ReadonlySet<string>>(new Set());
  /** The items a scan from an open collection is coming in for. */
  const [gettingScan, setGettingScan] = useState<ReadonlySet<string>>(new Set());
  /** Why an item's scan didn't come, by its path: shown where you can get it again. */
  const [scanProblems, setScanProblems] = useState<ReadonlyMap<string, string>>(
    new Map(),
  );
  const setScanProblem = (path: string, why: string | null) =>
    setScanProblems((all) => {
      const next = new Map(all);
      if (why) next.set(path, why);
      else next.delete(path);
      return next;
    });
  const [noFreePdf, setNoFreePdf] = useState<ReadonlySet<string>>(new Set());
  // The open item's title and path as links last knew them.
  const linked = useRef<{ path: string; title: string } | null>(null);
  const assistant = useSyncExternalStore(subscribeAssistant, assistantSnapshot);
  // Our model needs a Scholarkit account; the store has a way to it then.
  const signedIn = Boolean(store.assistantTurn);
  // Sources added since the binder opened, for the assistant to read once their text is in.
  const newSources = useRef(new Set<string>());
  // Items that got a new path, by their old one, for work that began before.
  const moves = useRef(new Map<string, string>());

  // Changes from elsewhere that arrived before the binder was loaded.
  const early = useRef<PageChange[]>([]);

  useEffect(() => {
    let current = true;
    store.load().then(
      (loaded) => {
        if (!current) return;
        commit(applyChanges(loaded, early.current).project);
        early.current = [];
      },
      (error: unknown) => current && setProblem(messageOf(error)),
    );
    return () => {
      current = false;
    };
  }, [store]);

  /** Runs a change in the store and says so when it fails. */
  const persist = (work: Promise<void>) =>
    work.then(
      () => setProblem(null),
      (error: unknown) => setProblem(messageOf(error)),
    );

  // Items changed elsewhere, in another tab or on another computer, come
  // into the open binder. The open item starts a fresh editor when its
  // notes were changed there.
  const takeChanges = useRef<(changes: PageChange[]) => void>(() => {});
  useEffect(() => {
    takeChanges.current = (changes) => {
      const current = fresh.current;
      if (!current) {
        early.current.push(...changes);
        return;
      }
      const { project: next, writes } = applyChanges(current, changes);
      commit(next);
      for (const [path, source] of writes) void persist(store.writePage(path, source));
      if (!selected || readPlace(selected)) return;
      if (!(selected in next.pages)) {
        setSelected(null);
        setOpened((n) => n + 1);
      } else if (next.pages[selected] !== current.pages[selected]) {
        setOpened((n) => n + 1);
      }
    };
  });
  useEffect(
    () => store.subscribe?.((changes) => takeChanges.current(changes)),
    [store],
  );

  // Renamed elsewhere, such as on the phone.
  const takeName = useRef<(name: string) => void>(() => {});
  useEffect(() => {
    takeName.current = (name) => {
      const current = fresh.current;
      if (current && current.name !== name) commit({ ...current, name });
    };
  });
  useEffect(() => {
    if (name) takeName.current(name);
  }, [name]);
  useEffect(
    () =>
      store.onFiles?.((files) => {
        if (fresh.current) commit({ ...fresh.current, files });
        setFilesVersion((n) => n + 1);
      }),
    [store],
  );

  const items = useMemo(() => (project ? sortItems(itemsOf(project)) : []), [project]);
  // The reference check: which of the binder's works were retracted.
  const works = useMemo(() => checkedWorks(items), [items]);
  const notices = useNotices(
    store.deviceKey ?? "",
    works,
    store.paperNotices,
    (fresh) =>
      // Also into the account's notifications, for a binder that is in the account.
      noticesToFile(fresh, works).forEach(fileNotification),
  );
  const versions = useVersions(store.deviceKey ?? "", works, store.findReferences);
  const accountProject = store.accountProject ?? null;
  useEffect(() => {
    setOpenProject(accountProject);
    return () => setOpenProject(null);
  }, [accountProject]);
  useGrowthGoal(
    project ? items.length : null,
    ACTIVATION_ITEMS,
    readOnly ? undefined : onActivated,
  );
  const info = useMemo(
    () =>
      project
        ? readBinderInfo(project)
        : { format: FORMAT, ...NO_QUESTION, assistant: true },
    [project],
  );
  const lists = useMemo(
    () =>
      readLists(
        project?.pages[BINDER_FILE],
        Boolean(project) &&
          itemsOf(project!).some((entry) => entry.kind === "interview"),
      ),
    [project],
  );
  const list =
    view.kind === "list"
      ? (lists.find((entry) => entry.name === view.name) ?? null)
      : null;
  const orders = useMemo(() => readItemOrders(project?.pages[BINDER_FILE]), [project]);
  const openItemNow = useMemo(
    () => items.find((entry) => entry.path === selected) ?? null,
    [items, selected],
  );
  const links = useLinks(elsewhere, items, openItemNow);
  // Others can't open your other binders, so in a shared binder lists look in it only.
  const outside = useOutside(
    shared || links.shared || readOnly ? undefined : elsewhere,
    lists,
    list,
    items,
  );
  const looked = list ? (outside?.look(list) ?? null) : null;
  const shown = useMemo(
    () =>
      looked?.items ??
      orderedIn(
        view,
        items.filter((item) => inView(item, view, lists)),
        orders,
      ),
    [looked, items, view, lists, orders],
  );
  /** This binder's items by what they are known by, to tell which sources are here already. */
  const ownByKey = useMemo(() => {
    const all = new Map<string, Item>();
    if (elsewhere)
      for (const entry of items) for (const key of keysOf(entry)) all.set(key, entry);
    return all;
  }, [elsewhere, items]);
  const ownOf = (entry: Item) =>
    keysOf(entry)
      .map((key) => ownByKey.get(key))
      .find(Boolean);
  const counts = useMemo(() => viewCounts(items), [items]);
  const tags = useMemo(() => tagCounts(items), [items]);
  const topics = useMemo(
    () => (project ? topicsIn(project, items) : []),
    [project, items],
  );
  const topicNames = useMemo(() => topics.map((topic) => topic.name), [topics]);
  const topic =
    view.kind === "topic"
      ? (topics.find((entry) => entry.name === view.name) ?? null)
      : null;
  const timelinePeople = useMemo(
    () => (project ? entitiesIn(project, items, "person") : []),
    [project, items],
  );
  const places = useMemo(
    () => (project ? entitiesIn(project, items, "place") : []),
    [project, items],
  );
  const peopleNames = useMemo(
    () => timelinePeople.map((entry) => entry.name),
    [timelinePeople],
  );
  const placeNames = useMemo(() => places.map((entry) => entry.name), [places]);
  const timeline = useMemo(
    () => (project ? timelineEntries(project, items) : []),
    [project, items],
  );
  /** The timeline with the events the assistant proposes. */
  const timelineShown = useMemo(
    () =>
      project ? [...timeline, ...proposedEntries(project, items)].sort(byDate) : [],
    [project, items, timeline],
  );
  /** Who wrote the binder's sources. */
  const authors = useMemo(
    () => (hasConceptAuthors && project ? authorsOf(project, items) : NO_AUTHORS),
    [project, items],
  );
  const authorNames = useMemo(
    () => authors.list.map((author) => author.name),
    [authors],
  );
  const authorsOfSource = useAuthorsOfSource(authors);
  /** An author's page, also when they are opened as a person the sources name. */
  const author =
    view.kind === "author" || view.kind === "person"
      ? (authors.list.find((entry) => entry.name === view.name) ?? null)
      : null;
  const entity =
    view.kind === "person"
      ? (timelinePeople.find((entry) => entry.name === view.name) ?? null)
      : view.kind === "place"
        ? (places.find((entry) => entry.name === view.name) ?? null)
        : null;
  const concepts = useMemo(() => (project ? conceptFiles(project) : []), [project]);
  const concept =
    view.kind === "concept"
      ? (concepts.find((entry) => entry.name === view.name) ?? null)
      : null;
  const conceptSourcesNow = useConceptSources(
    project,
    items,
    textIndex,
    view.kind === "concepts" ||
      view.kind === "concept" ||
      view.kind === "authors" ||
      (hasDebate && view.kind === "debate") ||
      author !== null ||
      tracking !== null,
  );
  /** Who responds to whom, on the Debate tab and an author's page. */
  const debateNow = useDebate(
    project,
    items,
    authors,
    peopleNames,
    conceptSourcesNow,
    hasDebate && (view.kind === "debate" || author !== null),
  );
  const authorShorts = useMemo(() => shortNames(authors), [authors]);
  const [debateShown, setDebateShown] = useState<DebateShown>(FIRST_SHOWN);
  const conceptPath = concept?.path ?? null;
  const usesSource = conceptPath ? project?.pages[usesPathOf(conceptPath)] : undefined;
  const decided = useMemo(
    () => (conceptPath ? readUses(usesSource, conceptPath) : EMPTY_USES),
    [usesSource, conceptPath],
  );
  const conceptNoteSource = conceptPath
    ? project?.pages[assistantPathOf(conceptPath)]
    : undefined;
  const conceptNote = useMemo(
    () =>
      conceptPath && conceptNoteSource !== undefined
        ? readConceptNote(conceptNoteSource, conceptPath)
        : null,
    [conceptNoteSource, conceptPath],
  );
  const conceptFound = useConceptUses(
    concept ? conceptSourcesNow : NO_CONCEPT_SOURCES,
    concept?.forms ?? NO_FORMS,
    concept?.leaveOut ?? NO_FORMS,
    decided,
    conceptNote?.uses,
    hasConceptAuthors ? authorsOfSource : undefined,
  );
  const allConcepts = useAllConcepts(
    conceptSourcesNow,
    concepts,
    (entry) => project?.pages[usesPathOf(entry.path)],
    view.kind === "concepts" || view.kind === "authors" || author !== null,
    hasConceptAuthors ? authorsOfSource : undefined,
  );
  const conceptSummaries = useConceptSummaries(allConcepts.found);
  /** Every concept by author, for the open author's vocabulary. */
  const onAuthor = author !== null;
  const columnsByConcept = useMemo(
    () =>
      onAuthor && allConcepts.found
        ? allConcepts.found.map((entry) => ({
            concept: entry.concept,
            columns: columnsOf(entry.uses, authors, entry.decided.authors),
          }))
        : null,
    [onAuthor, allConcepts.found, authors],
  );
  /** The open concept by author, everyone with a use. */
  const conceptColumns = useMemo(
    () =>
      hasConceptAuthors && conceptFound.uses
        ? columnsOf(conceptFound.uses, authors, decided.authors)
        : null,
    [conceptFound.uses, authors, decided],
  );
  const source = project && selected ? (project.pages[selected] ?? null) : null;
  const item = useMemo(
    () => (selected && source !== null ? readItem(selected, source) : null),
    [selected, source],
  );
  /** The open source, when it is in another binder or in Zotero. */
  const outsideItem =
    (selected && looked?.where.has(selected)
      ? looked.items.find((entry) => entry.path === selected)
      : null) ?? null;
  const board = view.kind === "reading" && layout === "board";
  const charted = hasChart && list !== null && listLayout === "chart";
  /** An item takes the place of what is shown, and doesn't open next to it. */
  const alone = board || charted;

  // A list or topic that is gone, deleted or renamed elsewhere, makes way for the inbox.
  useEffect(() => {
    if (
      project &&
      ((view.kind === "list" && !list) || (view.kind === "topic" && !topic))
    ) {
      setView({ kind: "inbox" });
      saveView("inbox");
    }
    // An author whose sources are gone makes way for the others.
    if (project && view.kind === "author" && !author) {
      setView({ kind: "authors" });
      saveView("authors");
    }
    // Where authors aren't shown, a view of them kept from before opens the inbox.
    if (
      (!hasConceptAuthors && (view.kind === "authors" || view.kind === "author")) ||
      (!hasDebate && view.kind === "debate")
    ) {
      setView({ kind: "inbox" });
      saveView("inbox");
    }
    // A person or place that is gone makes way for the timeline.
    if (
      project &&
      (view.kind === "person" || view.kind === "place") &&
      !entity &&
      !author
    ) {
      setView({ kind: "timeline" });
      saveView("timeline");
    }
    // A concept that is gone makes way for the list of concepts.
    if (project && view.kind === "concept" && !concept) {
      setView({ kind: "concepts" });
      saveView("concepts");
    }
  }, [project, view, list, topic, entity, concept, author]);

  // Links name the open item by its title as it was when it was opened.
  useEffect(() => {
    const source = selected ? fresh.current?.pages[selected] : undefined;
    if (!selected || source === undefined || linked.current?.path === selected) return;
    linked.current = { path: selected, title: readPage(source).title.trim() };
  }, [selected]);

  // A wide window shows the first item of a list next to it.
  if (project && !missing && !alone && !selected && shown.length && wide()) {
    setSelected(shown[0].path);
    setOpened((n) => n + 1);
  }

  useEffect(() => {
    document.title = project ? `${project.name} · Binder` : "Binder";
  }, [project]);

  /** Writes a page of the binder. */
  const writeSource = (path: string, next: string) => {
    const latest = fresh.current;
    if (!latest || latest.pages[path] === next) return;
    commit({ ...latest, pages: { ...latest.pages, [path]: next } });
    void persist(store.writePage(path, next));
  };

  /** Writes the pages whose links to a page that moved or got a new title must change. */
  const relink = (
    current: Project,
    before: Record<string, string>,
    from: string,
    to: string,
  ): Project => writeLinks(current, retargetLinks(before, current.pages, from, to));

  /** Writes the pages whose links changed. */
  const writeLinks = (current: Project, writes: Array<[string, string]>): Project => {
    if (!writes.length) return current;
    const next = {
      ...current,
      pages: { ...current.pages, ...Object.fromEntries(writes) },
    };
    commit(next);
    for (const [file, text] of writes) void persist(store.writePage(file, text));
    return next;
  };

  /** After the open item got another title or path: links in notes name it the new way. */
  const retitleLinks = (current: Project, path: string): Project => {
    const known = linked.current;
    if (!known || !(path in current.pages)) return current;
    linked.current = { path, title: readPage(current.pages[path]).title.trim() };
    return writeLinks(current, retitledLinks(current.pages, known, path));
  };

  /**
   * Names the open item's file after its title, once the title is
   * typed; its original file gets the same name. Returns the binder as
   * it is after that.
   */
  const syncFileName = (): Project | null => {
    const current = fresh.current;
    if (!current || !selected || !(selected in current.pages)) return current;
    const page = readPage(current.pages[selected]);
    if (!page.title.trim()) return retitleLinks(current, selected);
    const own = readItem(selected, current.pages[selected]);
    // The original file goes along when it is named as the item is.
    const carried =
      own.file &&
      parentOf(own.file) === parentOf(selected) &&
      stemOf(own.file) === stemOf(selected) &&
      (current.files ?? []).includes(own.file)
        ? own.file
        : null;
    const { path, file } = freeItemPath(
      current,
      page.title,
      carried ? extensionOf(carried) : "",
      parentOf(selected),
      selected,
    );
    if (path === selected) return retitleLinks(current, selected);
    let next = renameIn(current, selected, path);
    void persist(store.rename(selected, path));
    // The highlights go along, and say whose they are.
    const marks = highlightsPathOf(selected);
    if (marks in next.pages) {
      const moved = highlightsPathOf(path);
      next = renameIn(next, marks, moved);
      void persist(store.rename(marks, moved));
      const text = writeHighlights(
        path,
        readHighlights(next.pages[moved]).highlights,
        next.pages[moved],
        unitOf(own.file),
      );
      next = { ...next, pages: { ...next.pages, [moved]: text } };
      void persist(store.writePage(moved, text));
    }
    // So does what the assistant wrote about it.
    const written = assistantPathOf(selected);
    if (written in next.pages) {
      const moved = assistantPathOf(path);
      next = renameIn(next, written, moved);
      void persist(store.rename(written, moved));
      const text = writeAssistant(
        path,
        readAssistant(next.pages[moved]),
        next.pages[moved],
      );
      next = { ...next, pages: { ...next.pages, [moved]: text } };
      void persist(store.writePage(moved, text));
    }
    // An interview's transcript goes along, and its item points at it.
    const transcript = transcriptPathOf(selected);
    if (transcript in next.pages) {
      const moved = transcriptPathOf(path);
      next = renameIn(next, transcript, moved);
      void persist(store.rename(transcript, moved));
      const text = retargetTranscript(path, next.pages[moved]);
      next = { ...next, pages: { ...next.pages, [moved]: text } };
      void persist(store.writePage(moved, text));
      if (own.file === transcript) {
        const pointed = setProperties(next.pages[path], { file: baseName(moved) });
        next = { ...next, pages: { ...next.pages, [path]: pointed } };
        void persist(store.writePage(path, pointed));
        const writes = retargetFileLinks(next.pages, transcript, moved);
        if (writes.length) {
          next = { ...next, pages: { ...next.pages, ...Object.fromEntries(writes) } };
          for (const [page, text] of writes) void persist(store.writePage(page, text));
        }
      }
    }
    moves.current.set(selected, path);
    if (carried && file && file !== carried) {
      next = renameIn(next, carried, file);
      void persist(store.rename(carried, file));
      // A picture's text goes along with it.
      const extract = extractPathOf(carried);
      if (extract in next.pages) {
        const moved = extractPathOf(file);
        next = renameIn(next, extract, moved);
        void persist(store.rename(extract, moved));
        const read = readExtract(next.pages[moved] ?? "");
        if (read) {
          const text = writeExtract({ ...read, of: baseName(file) });
          next = { ...next, pages: { ...next.pages, [moved]: text } };
          void persist(store.writePage(moved, text));
        }
      }
      const moved = setProperties(next.pages[path], { file: baseName(file) });
      next = { ...next, pages: { ...next.pages, [path]: moved } };
      void persist(store.writePage(path, moved));
      // Links to places in the file follow it.
      const writes = retargetFileLinks(next.pages, carried, file);
      if (writes.length) {
        next = { ...next, pages: { ...next.pages, ...Object.fromEntries(writes) } };
        for (const [page, text] of writes) void persist(store.writePage(page, text));
      }
      setFilesVersion((n) => n + 1);
    }
    // An interview's recording goes along when it is named as the item is.
    const recording = own.recording;
    if (
      recording &&
      parentOf(recording) === parentOf(selected) &&
      stemOf(recording) === stemOf(selected) &&
      (next.files ?? []).includes(recording)
    ) {
      const moved = `${path.replace(/\.md$/i, "")}${extensionOf(recording)}`;
      if (moved !== recording && !(next.files ?? []).includes(moved)) {
        next = renameIn(next, recording, moved);
        void persist(store.rename(recording, moved));
        const pointed = setProperties(next.pages[path], { recording: baseName(moved) });
        next = { ...next, pages: { ...next.pages, [path]: pointed } };
        void persist(store.writePage(path, pointed));
        setFilesVersion((n) => n + 1);
      }
    }
    // It keeps its place in the lists you put in order.
    const binder = next.pages[BINDER_FILE];
    const kept = renameOrderedItem(binder, selected, path);
    if (binder !== undefined && kept !== binder) {
      next = { ...next, pages: { ...next.pages, [BINDER_FILE]: kept } };
      void persist(store.writePage(BINDER_FILE, kept));
    }
    commit(next);
    setSelected(path);
    next = relink(next, current.pages, selected, path);
    return retitleLinks(next, path);
  };

  const open = (path: string | null) => {
    setReading(null);
    setReadingOutside(null);
    setMissing(null);
    if (path !== selected) {
      syncFileName();
      setSelected(path);
      setOpened((n) => n + 1);
    }
    setNavOpen(false);
  };

  const showView = (next: View) => {
    syncFileName();
    setTopicFocus(null);
    setRenamingList(false);
    setReading(null);
    setMissing(null);
    setView(next);
    saveView(viewKey(next));
    setSelected(null);
    setOpened((n) => n + 1);
    setNavOpen(false);
  };

  /** Changes an item's properties. An item that leaves the open list makes way for the next. */
  const changeItem = (path: string, changes: ItemChanges) => {
    if (Array.isArray(changes.topics) && changes.topics.length) markTopicsFormat();
    if (
      (Array.isArray(changes.people) && changes.people.length) ||
      (Array.isArray(changes.places) && changes.places.length) ||
      (typeof changes.dated === "string" && changes.dated)
    )
      markFormat(TIMELINE_FORMAT);
    if (changes.numbering || changes["cite-as"] || changes.numbers)
      markFormat(PASSAGES_FORMAT);
    const latest = fresh.current;
    const current = latest?.pages[path];
    if (current === undefined) return;
    const next = setProperties(current, changes);
    writeSource(path, next);
    const before = readItem(path, current);
    const after = readItem(path, next);
    if (
      "numbering" in changes &&
      numberingOf(before)?.scheme !== numberingOf(after)?.scheme
    ) {
      // Passages in the numbering it had aren't places in the new one.
      const numbering = numberingOf(after);
      const marks = readHighlights(latest?.pages[highlightsPathOf(path)]).highlights;
      if (marks.some((h) => h.ref && !(numbering && isPassage(numbering, h.ref))))
        changeHighlights(path, (list) =>
          list.map((h) =>
            h.ref && !(numbering && isPassage(numbering, h.ref))
              ? { ...h, ref: undefined }
              : h,
          ),
        );
    }
    if (
      path === selected &&
      inView(before, view, lists) &&
      !inView(after, view, lists) &&
      !alone
    ) {
      const at = shown.findIndex((entry) => entry.path === path);
      const following = shown[at + 1] ?? shown[at - 1] ?? null;
      setSelected(following?.path ?? null);
      setOpened((n) => n + 1);
    }
  };

  const setStatus = (path: string, status: Status) => changeItem(path, { status });

  /** The right-click menu of a saved list or a topic in the sidebar. */
  const viewMenu = (event: React.MouseEvent, target: View) => {
    if (target.kind === "list") {
      const name = target.name;
      openContextMenu(event, [
        { label: t("Open"), onSelect: () => showView(target) },
        ...(readOnly
          ? []
          : ([
              {
                label: t("Rename…"),
                onSelect: () => {
                  showView(target);
                  setRenamingList(true);
                },
              },
              { label: t("Duplicate"), onSelect: () => duplicateList(name) },
              "separator",
              {
                label: t("Delete list…"),
                destructive: true,
                onSelect: () => setDeletingList(name),
              },
            ] satisfies MenuItem[])),
      ]);
    } else if (target.kind === "topic") {
      const name = target.name;
      openContextMenu(event, [
        { label: t("Open"), onSelect: () => showView(target) },
        {
          label: t("Ask about {topic}", { topic: name }),
          onSelect: () => {
            showView(target);
            void chat.askAboutTopic(name, docked);
          },
        },
        ...(readOnly
          ? []
          : ([
              "separator",
              {
                label: t("Delete topic…"),
                destructive: true,
                onSelect: () => setDeletingTopic(name),
              },
            ] satisfies MenuItem[])),
      ]);
    }
  };

  /** An item's right-click menu, in a list or on the board. */
  const itemMenu = (event: React.MouseEvent, item: Item) => {
    const place = readPlace(item.path);
    if (place) {
      const here = ownOf(item);
      openContextMenu(event, [
        { label: t("Open"), onSelect: () => open(item.path) },
        here
          ? { label: t("Open it here"), onSelect: () => showItem(here.path) }
          : {
              label: t("Add to binder"),
              disabled: isArriving(item.path),
              onSelect: () => void addOutside(item),
            },
        "separator",
        place.kind === "binder"
          ? {
              label: t("Open in {app}", {
                app: looked?.where.get(item.path)?.[0] ?? t("Another binder"),
              }),
              onSelect: () => elsewhere?.open(place.id, place.path),
            }
          : {
              label: t("Open in {app}", { app: "Zotero" }),
              onSelect: () => openExternal(item.zotero),
            },
      ]);
      return;
    }
    const edit = !readOnly;
    const toggleTopic = (name: string) =>
      changeItem(item.path, {
        topics: item.topics.includes(name)
          ? item.topics.filter((other) => other !== name)
          : [...item.topics, name],
      });
    const entries: MenuItem[] = [{ label: t("Open"), onSelect: () => open(item.path) }];
    if (edit && !isOwnWriting(item.kind)) {
      entries.push({
        label: t("Status"),
        items: STATUSES.map((status) => ({
          label: status.label,
          checked: (item.status ?? "inbox") === status.id,
          onSelect: () => setStatus(item.path, status.id),
        })),
      });
    }
    if (edit && topicNames.length > 0) {
      entries.push({
        label: t("Topics"),
        items: topicNames.map((name) => ({
          label: name,
          checked: item.topics.includes(name),
          onSelect: () => toggleTopic(name),
        })),
      });
    }
    if (edit) {
      entries.push({
        label: t("Add a tag…"),
        onSelect: () => {
          open(item.path);
          focusWhenShown(`[data-tag-input="${CSS.escape(item.path)}"]`);
        },
      });
    }
    const key = orderKeyOf(view, item);
    if (edit && key) {
      // On the reading list, an item moves among those with its status.
      const paths = shown
        .filter((other) => orderKeyOf(view, other) === key)
        .map((other) => other.path);
      const at = paths.indexOf(item.path);
      const last = paths.length - 1;
      const to = (label: string, place: number, disabled: boolean): MenuItem => ({
        label,
        disabled,
        onSelect: () => orderItems(moved(paths, at, place)),
      });
      if (at >= 0 && last > 0)
        entries.push({
          label: t("Move in this list"),
          items: [
            to(t("To the top"), 0, at === 0),
            to(t("Up"), at - 1, at === 0),
            to(t("Down"), at + 1, at === last),
            to(t("To the bottom"), last, at === last),
          ],
        });
    }
    if (edit && takesFile(item.kind)) {
      entries.push("separator", {
        label: item.file ? t("Replace file…") : t("Add a file…"),
        onSelect: () => void chooseFile(item),
      });
      if (item.file) {
        entries.push({
          label: t("Remove file…"),
          onSelect: () => setFileChange({ item, replaceWith: null }),
        });
      }
    }
    if (isExportable(item)) {
      entries.push("separator", {
        label: t("Copy citation"),
        onSelect: () => void copyCitation(item).catch(() => {}),
      });
    }
    if (edit) {
      entries.push("separator");
      if (mover && elsewhere && !isOwnWriting(item.kind)) {
        entries.push({
          label: t("Also use in another binder…"),
          onSelect: () => setAlsoUsing(item),
        });
      }
      if (mover) {
        entries.push({
          label: t("Move to another binder…"),
          onSelect: () => setMoving({ item }),
        });
      }
      entries.push({
        label: t("Delete…"),
        destructive: true,
        onSelect: () => setDeleting(item),
      });
    }
    openContextMenu(event, entries);
  };

  /** Adds an item, with its original file next to it. Gives its path. */
  const addItem = async (
    entry: NewItem,
    options: {
      data?: Blob;
      /** A web address to save the file from, in place of `data`. */
      download?: string;
      extension?: string;
      openIt?: boolean;
    } = {},
  ): Promise<string | null> => {
    const current = fresh.current;
    if (!current) return null;
    const { path, file } = freeItemPath(current, entry.title, options.extension ?? "");
    if (options.data && file) {
      await store.writeFile(file, options.data);
    } else if (options.download && file && store.download) {
      await store.download(options.download, file);
      options = { ...options, data: new Blob() };
    }
    const latest = fresh.current ?? current;
    const text = newItemSource({
      ...entry,
      file: file && options.data ? baseName(file) : entry.file,
      // In a shared binder, the others see who added it.
      addedBy: entry.addedBy ?? (shared && me ? me : undefined),
    });
    commit({
      ...latest,
      folders: latest.folders.includes(ITEMS)
        ? latest.folders
        : [...latest.folders, ITEMS],
      pages: { ...latest.pages, [path]: text },
      files:
        file && options.data ? [...(latest.files ?? []), file].sort() : latest.files,
    });
    if (file && options.data) {
      setFilesVersion((n) => n + 1);
      if (isReadable(file)) newSources.current.add(path);
    }
    await store.writePage(path, text);
    if (options.openIt) {
      syncFileName();
      setSelected(path);
      setOpened((n) => n + 1);
    }
    return path;
  };

  /** The item without a file that has a DOI this PDF gives for itself, if any. */
  const itemForPdf = async (file: File): Promise<Item | undefined> => {
    if (!isPdf(file.name) || !fresh.current) return undefined;
    let dois: string[];
    try {
      dois = await pdfDois(await file.arrayBuffer());
    } catch {
      return undefined;
    }
    const waiting = itemsOf(fresh.current).filter(
      (entry) => !entry.file && entry.doi && takesFile(entry.kind),
    );
    for (const doi of dois) {
      const found = waiting.find((entry) =>
        sameDoi(entry.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, ""), doi),
      );
      if (found) return found;
    }
    return undefined;
  };

  /** Asks whether a PDF goes to the item with its DOI, or in as a new item. */
  const askSameWork = (file: File, item: Item) =>
    new Promise<boolean>((resolve) => {
      sameWorkAnswer.current = resolve;
      setSameWorkFile({ file, item });
    });

  const answerSameWork = (attach: boolean) => {
    setSameWorkFile(null);
    sameWorkAnswer.current?.(attach);
    sameWorkAnswer.current = null;
  };

  /**
   * Adds files as items in the inbox, each next to its own item. A PDF
   * with the DOI of an item that has no file can go to that item instead.
   */
  const addFileItems = async (files: File[]) => {
    let first: string | null = null;
    let attached: string | null = null;
    for (const file of files) {
      try {
        const match = await itemForPdf(file);
        if (match && (await askSameWork(file, match))) {
          await setOwnFile(match.path, file);
          attached ??= match.path;
          continue;
        }
        const path = await addItem(
          {
            title: titleOfFile(file.name) || t("Untitled"),
            kind: kindOfFile(file.name),
            ...(await aboutFile(file)),
          },
          { data: file, extension: extensionOf(file.name) },
        );
        first ??= path;
        setProblem(null);
      } catch (error) {
        setProblem(messageOf(error));
      }
    }
    if (first) {
      if (view.kind !== "inbox") showView({ kind: "inbox" });
      setSelected(first);
      setOpened((n) => n + 1);
    } else if (attached) {
      showItem(attached);
    }
  };

  /** Adds what was typed in Add to binder: a DOI, an ISBN, an arXiv or PubMed ID, a link or a thought. */
  const addText = async (text: string) => {
    const lookup = typedLookup(text);
    let path: string | null;
    if (lookup) {
      const inBinder = (found: Item | undefined) => {
        if (found)
          throw new Error(
            t("This work is in the binder already: “{title}”.", {
              title: found.title,
            }),
          );
      };
      inBinder(sameWork(items, lookup.kind, lookup.id));
      const ref = await lookUp(lookup, []);
      if (!ref) {
        throw new Error(
          {
            doi: t(
              "Crossref knows no work with this DOI. Check it, or add the work as a link.",
            ),
            isbn: t(
              "Open Library knows no book with this ISBN. Check it, or add the book as a note.",
            ),
            arxiv: t(
              "arXiv knows no preprint with this ID. Check it, or add the preprint as a link.",
            ),
            pubmed: t(
              "PubMed knows no article with this ID. Check it, or add the article as a link.",
            ),
          }[lookup.kind],
        );
      }
      // The same work by another of its IDs: a PMC ID's PubMed ID, an arXiv DOI's arXiv ID.
      if (ref.doi) inBinder(sameWork(items, "doi", ref.doi));
      if (ref.arxiv) inBinder(sameWork(items, "arxiv", ref.arxiv));
      if (ref.pmid) inBinder(sameWork(items, "pubmed", ref.pmid));
      path = await addItem(itemOfReference(ref));
      if (path && ref.doi) void findFreePdf(path, ref.doi, { quiet: true });
    } else {
      const url = urlOf(text);
      path =
        url && !/\s/.test(text.trim()) ? await addLink(url) : await addThought(text);
    }
    showAdded(path);
  };

  /** Shows an item just added, in the inbox. */
  const showAdded = (path: string | null) => {
    if (!path) return;
    if (view.kind !== "inbox") showView({ kind: "inbox" });
    setSelected(path);
    setOpened((n) => n + 1);
  };

  const isArriving = (path: string) => arriving.some((entry) => entry.from === path);
  const expect = (entry: Arriving) => {
    setArriving((all) => [...all, entry]);
    // Without a connection it comes later, and shows up like any change from elsewhere.
    setTimeout(
      () => setArriving((all) => all.filter((other) => other !== entry)),
      ARRIVES_WITHIN,
    );
  };

  /** Adds a source that a list found in another binder or in Zotero. The list stays open. */
  const addOutside = async (entry: Item) => {
    const place = readPlace(entry.path);
    if (!place || !elsewhere || isArriving(entry.path)) return;
    const coming: Arriving = { from: entry.path, path: null, show: "in-list" };
    setArriving((all) => [...all, coming]);
    try {
      if (place.kind === "zotero") {
        const found = outside?.workOf(entry.path);
        if (!found)
          throw new Error(t("Zotero can't be reached. Check that it is open."));
        await addFromZotero(found.library, [found.work], { files: true, stay: true });
        const here = itemsOf(fresh.current!).find(
          (other) => other.zotero === entry.zotero,
        );
        if (here) arrived({ ...coming, path: here.path });
      } else {
        const { items: answers } = await elsewhere.add(place.id, [place.path], {
          highlights: false,
        });
        const path = answers[0]?.path;
        if (!path)
          throw new Error(
            t("“{title}” is no longer in that binder.", { title: entry.title }),
          );
        expect({ ...coming, path });
      }
      setProblem(null);
    } catch (error) {
      setProblem(
        t("“{title}” wasn't added. {problem}", {
          title: entry.title,
          problem: messageOf(error),
        }),
      );
    } finally {
      setArriving((all) => all.filter((other) => other !== coming));
    }
  };

  /** Shows a source that came from another binder, once it is here. */
  const arrived = (entry: Arriving) => {
    setArriving((all) => all.filter((other) => other !== entry));
    if (entry.show === "inbox") showAdded(entry.path);
    else if (selected === entry.from) open(entry.path);
  };
  const here = arriving.find((entry) => entry.path && project?.pages[entry.path]);
  useEffect(() => {
    if (here) arrived(here);
    // Only when one is here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here]);

  /** Adds an interview from its transcript, with the transcript next to it, and shows it. */
  const addInterview = async (interview: NewInterview) => {
    if (!fresh.current) return;
    // A binder with an interview is a version 4 binder: older Binders open it read-only.
    markFormat(INTERVIEWS_FORMAT);
    // A binder with lists of its own gets the Interviews list with its first interview.
    const first = !itemsOf(fresh.current).some((entry) => entry.kind === "interview");
    const withList = first && addInterviewsList(fresh.current.pages[BINDER_FILE]);
    if (withList) writeSource(BINDER_FILE, withList);
    const latest = fresh.current;
    const { path } = freeItemPath(latest, interview.title, ".transcript.md");
    const transcript = transcriptPathOf(path);
    const transcriptText = writeTranscript(path, {
      turns: interview.turns,
      language: "",
      madeBy: "import",
    });
    const text = newItemSource({
      title: interview.title,
      kind: "interview",
      recorded: interview.recorded || undefined,
      speakers: interview.speakers,
      file: baseName(transcript),
      addedBy: shared && me ? me : undefined,
    });
    commit({
      ...latest,
      folders: latest.folders.includes(ITEMS)
        ? latest.folders
        : [...latest.folders, ITEMS],
      pages: { ...latest.pages, [transcript]: transcriptText, [path]: text },
    });
    await store.writePage(transcript, transcriptText);
    await store.writePage(path, text);
    showAdded(path);
  };

  /** A thought, as the inbox keeps it: its first line is its title. */
  const thoughtParts = (text: string) => {
    const title = thoughtTitle(text);
    const lines = text.trim().split(/\r?\n/);
    const rest = title.endsWith("…") ? text.trim() : lines.slice(1).join("\n").trim();
    return { title, markdown: rest ? `${rest}\n` : "" };
  };

  const addThought = (text: string) =>
    addItem({ ...thoughtParts(text), kind: "thought" });

  /** Adds a paper a search found, with its free PDF where there is one, and shows it unless told not to. */
  const addPaper = async (paper: FoundPaper, show = true) => {
    for (const [kind, id] of [
      ["doi", paper.doi],
      ["arxiv", paper.arxiv],
      ["pubmed", paper.pmid],
    ] as const) {
      const there = id ? sameWork(items, kind, id) : undefined;
      if (there)
        throw new Error(
          t("This work is in the binder already: “{title}”.", { title: there.title }),
        );
    }
    const work = await paperDetails(paper);
    if (work.pmid && work.pmid !== paper.pmid) {
      const there = sameWork(items, "pubmed", work.pmid);
      if (there)
        throw new Error(
          t("This work is in the binder already: “{title}”.", { title: there.title }),
        );
    }
    const path = await addItem(itemOfReference(foundWork(work, [])));
    if (path && paper.doi) void findFreePdf(path, paper.doi, { quiet: true });
    if (show) showAdded(path);
  };

  /** The item with this address, if the binder has it. */
  const itemAt = (url: string) => items.find((entry) => entry.url === url);

  /**
   * Adds a source from an open collection. The item is there at once; its scan, which can take
   * a while, comes next to it as `scan` settles.
   */
  const addSource = async (source: SourceDetails, withScan: boolean) => {
    const there = itemAt(source.url);
    if (there)
      throw new Error(
        t("This source is in the binder already: “{title}”.", { title: there.title }),
      );
    // A date of its own puts the source on the timeline.
    if (source.dated) markFormat(TIMELINE_FORMAT);
    const path = await addItem(itemOfSource(source));
    return { scan: path && withScan ? saveScan(path, source) : null };
  };

  /** Saves the scan of a source as its item's file. */
  const saveScan = async (path: string, source: SourceDetails) => {
    const scan = source.scan;
    const current = fresh.current;
    if (!scan || !store.sources || !current) return;
    const target = ownFilePath(current, path, scan.extension, null);
    if (!target)
      throw new Error(
        t("Another file is named “{name}” already.", {
          name: baseName(path.replace(/\.md$/i, scan.extension)),
        }),
      );
    const toggle = (on: boolean) =>
      setGettingScan((paths) => {
        const next = new Set(paths);
        if (on) next.add(path);
        else next.delete(path);
        return next;
      });
    toggle(true);
    setScanProblem(path, null);
    try {
      await store.sources.save(scan.path, target);
      // The item may have been renamed or deleted while the scan came in.
      const now = pathNow(path);
      const text = fresh.current?.pages[now];
      if (text === undefined || readItem(now, text).file) {
        await store.remove(target);
        return;
      }
      const file = ownFilePath(fresh.current!, now, scan.extension, null) ?? target;
      if (file !== target) await store.rename(target, file);
      attachFile(now, file);
    } catch (error) {
      const why = t("The scan wasn’t saved. {error}", { error: messageOf(error) });
      setScanProblem(pathNow(path), why);
      throw new Error(why, { cause: error });
    } finally {
      toggle(false);
    }
  };

  /** Gets the scan of a source that was added without it. */
  const findScan = async (entry: Item) => {
    const id = sourceIdOf(entry.url);
    if (!id || !store.sources) return;
    setGettingScan((paths) => new Set(paths).add(entry.path));
    try {
      const source = await store.sources.details(id);
      if (!source?.scan) throw new Error(t("The collection has no scan to add."));
      await saveScan(entry.path, source);
    } catch (error) {
      setScanProblem(pathNow(entry.path), messageOf(error));
    } finally {
      setGettingScan((paths) => {
        const next = new Set(paths);
        next.delete(entry.path);
        return next;
      });
    }
  };

  /**
   * Fetches a web address for the binder, where the app can: a page as
   * its article, a PDF as the file. Null when there is nothing to keep.
   */
  const fetchForBinder = async (
    url: string,
  ): Promise<
    { kind: "page"; title: string; html: string } | { kind: "pdf"; url: string } | null
  > => {
    if (!store.fetchWeb) return null;
    const fetched = await store.fetchWeb(url);
    if (fetched.contentType === "application/pdf")
      return { kind: "pdf", url: fetched.url };
    if (!fetched.html) return null;
    const kept = keepPage(fetched.html, fetched.url, today());
    return kept ? { kind: "page", title: kept.title, html: kept.html } : null;
  };

  /** Adds a link: with the page's text, or its PDF, when the app can fetch it. */
  const addLink = async (url: string): Promise<string | null> => {
    const found = await fetchForBinder(url).catch(() => null);
    if (found?.kind === "page") {
      return addItem(
        { title: found.title || titleOfUrl(url), kind: "webpage", url },
        { data: new Blob([found.html], { type: "text/html" }), extension: ".html" },
      );
    }
    if (found?.kind === "pdf") {
      return addItem(
        { title: titleOfUrl(url), kind: "article", url },
        { download: found.url, extension: ".pdf" },
      ).catch(() => addItem({ title: titleOfUrl(url), kind: "webpage", url }));
    }
    return addItem({ title: titleOfUrl(url), kind: "webpage", url });
  };

  /** Points an item at a file just saved next to it. */
  const attachFile = (path: string, file: string) => {
    const latest = fresh.current;
    if (latest && !(latest.files ?? []).includes(file)) {
      commit({ ...latest, files: [...(latest.files ?? []), file].sort() });
    }
    setFilesVersion((n) => n + 1);
    changeItem(path, { file: baseName(file) });
    newSources.current.add(path);
  };

  /** The item's own file: the one next to it and named after it, that goes when it goes. */
  const ownFileOf = (entry: Item, current: Project) =>
    entry.file &&
    parentOf(entry.file) === parentOf(entry.path) &&
    stemOf(entry.file) === stemOf(entry.path) &&
    (current.files ?? []).includes(entry.file)
      ? entry.file
      : null;

  /** Takes a file and the text Binder read from it out of the binder. */
  const dropFile = (
    next: Project,
    file: string,
    options: { removed?: boolean } = {},
  ): Project => {
    next = removeFrom(next, file);
    if (!options.removed) void persist(store.remove(file));
    const extract = extractPathOf(file);
    if (extract in next.pages) {
      next = removeFrom(next, extract);
      void persist(store.remove(extract));
    }
    readTexts.current.delete(file);
    return next;
  };

  /**
   * Makes a file the item's own: copied next to it and named after it,
   * in place of the file it had, which goes to the trash. Its highlights
   * stay, each moved to the page of the new file that has its text.
   */
  const setOwnFile = async (path: string, file: File) => {
    const current = fresh.current;
    const source = current?.pages[path];
    if (!current || source === undefined) return;
    const entry = readItem(path, source);
    if (!takesFile(entry.kind)) return;
    const old = ownFileOf(entry, current);
    const extension = extensionOf(file.name);
    const target = ownFilePath(current, path, extension, old);
    if (!target) {
      setProblem(
        t("Another file is named “{name}” already.", {
          name: baseName(path.replace(/\.md$/i, extension)),
        }),
      );
      return;
    }
    try {
      // The old file goes first: the new one may take its name.
      if (old) await store.remove(old);
      await store.writeFile(target, file);
      let next = fresh.current ?? current;
      if (old) next = dropFile(next, old, { removed: true });
      readTexts.current.delete(target);
      commit({
        ...next,
        files: [...(next.files ?? []).filter((f) => f !== target), target].sort(),
      });
      setFilesVersion((n) => n + 1);
      // What was checked in the old file isn't where it was in the new one.
      changeItem(path, { file: baseName(target), numbers: null });
      if (isReadable(target)) newSources.current.add(path);
      // Links to places in the old file go to the new one.
      const before = entry.file;
      if (before && before !== target && fresh.current) {
        const writes = retargetFileLinks(fresh.current.pages, before, target);
        for (const [page, text] of writes) writeSource(page, text);
      }
      // The highlights are looked for in the new file.
      const marksPath = highlightsPathOf(path);
      const marks = readHighlights(fresh.current?.pages[marksPath]).highlights;
      if (marks.length && isReadable(target)) {
        const placed = placeHighlights(
          marks,
          await textOfBytes(target, await file.arrayBuffer()),
        );
        if (placed.moved) {
          writeSource(
            marksPath,
            writeHighlights(
              path,
              placed.highlights,
              fresh.current?.pages[marksPath],
              unitOf(target),
            ),
          );
        }
      }
      setProblem(null);
    } catch (error) {
      setProblem(t("The file wasn't added. {error}", { error: messageOf(error) }));
    }
  };

  /** Takes an item's file away: it goes to the trash, the highlights stay. */
  const removeOwnFile = (path: string) => {
    const current = fresh.current;
    const source = current?.pages[path];
    if (!current || source === undefined) return;
    const entry = readItem(path, source);
    if (!entry.file) return;
    const old = ownFileOf(entry, current);
    if (old) commit(dropFile(current, old));
    if (reading?.path === path) setReading(null);
    setFilesVersion((n) => n + 1);
    changeItem(path, { file: null, numbers: null });
  };

  /** How many highlights an item has. */
  const highlightCount = (path: string) =>
    readHighlights(fresh.current?.pages[highlightsPathOf(path)]).highlights.length;

  /** Asks for a file on this computer, as the system or the browser picks one. */
  const pickFile = () =>
    new Promise<File | null>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.addEventListener("change", () => resolve(input.files?.[0] ?? null), {
        once: true,
      });
      input.addEventListener("cancel", () => resolve(null), { once: true });
      input.click();
    });

  /** Adds a file to an item without one, or asks before replacing the one it has. */
  const giveFile = (entry: Item, file: File) => {
    if (entry.file) setFileChange({ item: entry, replaceWith: file });
    else void setOwnFile(entry.path, file);
  };

  /** Picks a file for an item: added at once, or asked first when it replaces one. */
  const chooseFile = async (entry: Item) => {
    const file = await pickFile();
    if (file) giveFile(entry, file);
  };

  /**
   * Saves a free PDF of the work with this DOI as the item's file: the
   * first of Unpaywall's links that gives a PDF. Quiet, nothing is said
   * when it fails, as when a DOI is added.
   */
  const findFreePdf = async (
    path: string,
    doi: string,
    options: { quiet?: boolean } = {},
  ): Promise<boolean> => {
    if (!store.openAccessPdfs || !store.download) return false;
    const toggle = (on: boolean) =>
      setFindingPdf((paths) => {
        const next = new Set(paths);
        if (on) next.add(path);
        else next.delete(path);
        return next;
      });
    toggle(true);
    try {
      const pdf = await firstPdf(await store.openAccessPdfs(doi), fetchForBinder);
      if (!pdf) {
        setNoFreePdf((dois) => new Set(dois).add(doi.toLowerCase()));
        return false;
      }
      // The item may have been renamed or deleted while Binder looked.
      const now = pathNow(path);
      const source = fresh.current?.pages[now];
      if (source === undefined || readItem(now, source).file) return false;
      const file = now.replace(/\.md$/i, ".pdf");
      await store.download(pdf, file);
      attachFile(now, file);
      setProblem(null);
      return true;
    } catch (error) {
      if (!options.quiet) {
        setProblem(t("No free PDF was saved. {error}", { error: messageOf(error) }));
      }
      return false;
    } finally {
      toggle(false);
    }
  };

  /** Keeps the text of an item's web page next to it, or the PDF behind its link. */
  const keepWebPage = async (entry: Item) => {
    setKeeping(true);
    try {
      const found = await fetchForBinder(entry.url);
      if (!found) throw new Error(t("This page has no article to keep."));
      const extension = found.kind === "pdf" ? ".pdf" : ".html";
      const file = entry.path.replace(/\.md$/i, extension);
      if (found.kind === "pdf") {
        if (!store.download) return;
        await store.download(found.url, file);
      } else {
        await store.writeFile(file, new Blob([found.html], { type: "text/html" }));
      }
      attachFile(entry.path, file);
      setProblem(null);
    } catch (error) {
      setProblem(t("The page wasn't kept. {error}", { error: messageOf(error) }));
    } finally {
      setKeeping(false);
    }
  };

  /** Shows an item, in the view it lives in when the one shown hasn't got it. */
  const showItem = (path: string) => {
    const found = itemsOf(fresh.current ?? { name: "", folders: [], pages: {} }).find(
      (entry) => entry.path === path,
    );
    if (found && !inView(found, view, lists)) {
      const home = homeOf(found);
      setView(home);
      saveView(viewKey(home));
    }
    if (path !== selected) open(path);
  };

  /** The app whose citation check opened the passage shown, until its line is closed. */
  const [checkedFrom, setCheckedFrom] = useState<string | null>(null);

  /** Opens an item's source in the reader, at a page, a highlight or a text to find. */
  const readSource = (
    path: string,
    place: Omit<ReaderTarget, "nonce"> = {
      page: null,
      highlight: null,
      find: null,
      passage: null,
    },
  ) => {
    showItem(path);
    setFinding(null);
    setReading((current) => ({
      path,
      target: { ...place, nonce: (current?.target.nonce ?? 0) + 1 },
    }));
  };

  // The item a citation asked for, once the binder is there, read at the passage it cites.
  const shownItem = useRef(false);
  useEffect(() => {
    if (!project || !(openItem || openRecording) || shownItem.current) return;
    shownItem.current = true;
    const interview = openRecording
      ? interviewOf(project.pages, openRecording, openItem)
      : null;
    if (interview) {
      const { file } = readItem(interview, project.pages[interview]);
      if (file && isTranscriptPath(file) && file in project.pages)
        readSource(interview);
      else showItem(interview);
      return;
    }
    if (openRecording || !openItem || !(openItem in project.pages)) {
      showView({ kind: "inbox" });
      setMissing(openRecording ? "interview" : "item");
      return;
    }
    showItem(openItem);
    const asked = itemsOf(project).find((entry) => entry.path === openItem);
    if (!asked?.file || !isReadable(asked.file)) return;
    if (openRef)
      readSource(openItem, {
        page: null,
        highlight: null,
        find: null,
        passage: null,
        ref: openRef,
      });
    else if (openAt) {
      // A citation check in another app asked for the passage it went by.
      readSource(openItem, {
        page: openAt.page,
        highlight: null,
        find: null,
        passage: openAt.text,
      });
      setCheckedFrom(openAt.from);
    }
    // showItem reads the view as it is now: run once, when the binder is first there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, openItem, openRecording]);

  /** A link in notes to a place in a source opens the reader there. */
  const followPlace = (event: React.MouseEvent, from: string) => {
    // A link with text selected in it is being edited, not followed.
    const target = event.target as Element;
    const href = hrefAt(target);
    if (href === null) return;
    if (target.closest?.("a[href]") && !window.getSelection()?.isCollapsed) return;
    if (!openPlace(from, href)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  /** Opens the place in a source that a link in the notes at `from` names; false when it names none. */
  const openPlace = (from: string, href: string) => {
    const place = placeOfHref(parentOf(from), href);
    if (!place || !(isReadable(place.file) || isTranscriptPath(place.file)))
      return false;
    const owner = items.find((entry) => entry.file === place.file);
    if (!owner) return false;
    readSource(owner.path, {
      page: place.page,
      highlight: place.highlight,
      find: null,
      passage: place.text ?? null,
    });
    return true;
  };

  /** The numbers the open source is cited by, and what the reader does with them. */
  const readerNumbering = (entry: Item): ReaderNumbering | undefined => {
    const numbering = numberingOf(entry);
    const file = entry.file;
    if (!numbering || !file || isTranscriptPath(file)) return undefined;
    const readCache = async () =>
      readNumbersCache(await store.readBytes(NUMBERS_CACHE).catch(() => null));
    return {
      numbering,
      scheme: printedScheme(entry),
      numbers: entry.numbers,
      ...(readOnly
        ? {}
        : {
            onNumbers: (numbers) => changeItem(entry.path, { numbers }),
            onPassages: (passages) =>
              changeHighlights(entry.path, (list) =>
                list.map((h) =>
                  passages[h.id] && !h.ref ? { ...h, ref: passages[h.id] } : h,
                ),
              ),
            onPassage: (id, passage) =>
              changeHighlights(entry.path, (list) =>
                list.map((h) =>
                  h.id === id ? { ...h, ref: passage ?? undefined } : h,
                ),
              ),
          }),
      readCache: async (size) => {
        const kept = (await readCache()).files[file];
        return kept?.size === size ? kept.found : null;
      },
      writeCache: (size, found) =>
        void readCache()
          .then((cache) =>
            store.writeFile(
              NUMBERS_CACHE,
              new Blob([JSON.stringify(withFile(cache, file, size, found, fileSet))], {
                type: "application/json",
              }),
            ),
          )
          .catch(() => {}),
      editions: items
        .filter(
          (other) =>
            other.path !== entry.path &&
            other.file &&
            fileSet.has(other.file) &&
            other.numbers.length > 0 &&
            !other.numbers.includes(NO_NUMBERS) &&
            sameNumberedWork(entry, other),
        )
        .slice(0, 2)
        .map((other) => ({
          title: other.title,
          onOpen: (ref) =>
            readSource(other.path, {
              page: null,
              highlight: null,
              find: null,
              passage: null,
              ref,
            }),
        })),
    };
  };

  /** Changes the highlights of an item. */
  const changeHighlights = (
    itemPath: string,
    change: (list: Highlight[]) => Highlight[],
  ) => {
    const latest = fresh.current;
    if (!latest) return;
    const path = highlightsPathOf(itemPath);
    const before = latest.pages[path];
    const file = latest.pages[itemPath]
      ? readItem(itemPath, latest.pages[itemPath]).file
      : null;
    const next = change(readHighlights(before).highlights);
    if (next.some((h) => h.ref)) markFormat(PASSAGES_FORMAT);
    if (next.some((h) => h.response)) markFormat(RESPONSES_FORMAT);
    writeSource(path, writeHighlights(itemPath, next, before, unitOf(file)));
  };

  /**
   * Maps the argument in a passage: a new map at the end of the notes next to the
   * source, its conclusion linked to the passage, open to type in.
   */
  const mapArgument = (entry: Item, passage: { text: string; page: number | null }) => {
    const editor = notesEditor.current;
    if (!editor) return;
    const map = newMap();
    if (map.root) map.root.source = passageSource(entry, passage);
    const end = editor.state.doc.content.size;
    editor
      .chain()
      .insertContentAt(editor.isEmpty ? { from: 0, to: end } : end, {
        type: "codeBlock",
        attrs: { language: "argdown" },
        content: [{ type: "text", text: writeArgdown(map) }],
      })
      .scrollIntoView()
      .run();
  };

  /** A highlight as a quote in notes, with a link back to its place. */
  const quoteOf = (entry: Item, highlight: Highlight, from = parentOf(entry.path)) => {
    const label = citedPlace(entry, highlight);
    const href = placeHref(from, {
      file: entry.file ?? "",
      page: highlight.page,
      highlight: highlight.id,
    });
    return {
      html: `<blockquote><p>“${escapeHtml(highlight.text)}” <a href="${escapeHtml(href)}">${escapeHtml(label)}</a></p></blockquote>`,
      text: `> “${highlight.text}” [${label}](${href})`,
    };
  };

  /** Takes a page out of the binder, when it is in it. */
  const removePage = (path: string) => {
    const latest = fresh.current;
    if (!latest || !(path in latest.pages)) return;
    commit(removeFrom(latest, path));
    void persist(store.remove(path));
  };

  /** Changes what the assistant wrote about an item; the file goes when nothing is left in it. */
  const changeAssistant = (
    itemPath: string,
    change: (note: AssistantNote) => AssistantNote,
  ) => {
    const path = assistantPathOf(itemPath);
    const before = fresh.current?.pages[path];
    if (before === undefined) return;
    const next = change(readAssistant(before));
    if (isEmpty(next)) removePage(path);
    else writeSource(path, writeAssistant(itemPath, next, before));
  };

  /** The path an item has now, after the moves since `path` was read. */
  const pathNow = (path: string) => {
    let now = path;
    for (let hops = 0; hops < 20 && moves.current.has(now); hops++)
      now = moves.current.get(now)!;
    return now;
  };

  /** The model that answers now: ours through the account, or the one set up here; null when none can. */
  const modelFor = (settings: AssistantSettings) =>
    sourceOf(settings, signedIn) === "scholarkit"
      ? (store.assistantTurn ?? null)
      : ownReady(settings)
        ? ownTurn(settings)
        : null;

  /**
   * Whether new sources go to the assistant as they come in. On our model
   * only when you chose it in Settings: it was off before there was one.
   */
  const readsNewSources = () => {
    const settings = assistantSnapshot();
    if (!settings.auto) return false;
    if (sourceOf(settings, signedIn) === "own") return true;
    const plan = chat.state.usage?.plan;
    return settings.source === "scholarkit" && (plan === "plus" || plan === "pro");
  };

  /** The binder's people and places, with their other names, for the assistant to match. */
  const knownNames = (current: Project): KnownNames => {
    const all = itemsOf(current);
    const known = (kind: EntityKind) =>
      entitiesIn(current, all, kind).map(({ name, aka }) => ({ name, aka }));
    return { person: known("person"), place: known("place") };
  };

  /** The assistant reads an item's source and writes what it found next to the item. */
  const startReading: Start = async (key, signal, progress) => {
    if (key.startsWith(EVENTS_RUN))
      return startFindingEvents(key.slice(EVENTS_RUN.length), signal, progress);
    if (key.startsWith(RESPONSES_RUN))
      return startFindingResponses(key.slice(RESPONSES_RUN.length), signal, progress);
    if (key.startsWith(CONCEPT_RUN))
      return startConceptRun(key.slice(CONCEPT_RUN.length), signal, progress);
    const path = key;
    const current = fresh.current;
    if (!current || !(path in current.pages)) throw new Error(t("The item is gone."));
    const entry = readItem(path, current.pages[path]);
    if (!entry.file || !isReadable(entry.file))
      throw new Error(t("It has no PDF or kept page to read."));
    const settings = assistantSnapshot();
    const send = modelFor(settings);
    if (!send) throw new Error(t("Set up the assistant in Settings first."));
    const ours = sourceOf(settings, signedIn) === "scholarkit";
    const file = entry.file;
    progress(t("Reading the text"));
    const pages = indexed.current?.[file]?.pages.length
      ? indexed.current[file].pages
      : await readText(store, file);
    const earlier = current.pages[assistantPathOf(path)];
    const before = earlier === undefined ? null : readAssistant(earlier);
    const { note, unchecked } = await readWithAssistant({
      item: entry,
      about: readBinderInfo(current),
      pages,
      pdf: isPaged(file),
      unit: unitOf(file),
      tags: tagCounts(itemsOf(current)).map((t) => t.tag),
      highlights: readHighlights(current.pages[highlightsPathOf(path)]).highlights,
      known: knownNames(current),
      dismissed: before?.dismissed,
      linkTo: ({ page, text }) =>
        placeHref(parentOf(path), { file, page, highlight: null, text }),
      complete: completeWith(send),
      model: ours ? OUR_MODEL : settings.model,
      provider: providerLabel(settings, signedIn),
      budget: budgetFor(!ours && isLocalUrl(settings.baseUrl)),
      written: today(),
      signal,
      progress,
    });
    if (!note.parts.length && !hasProposal(note.proposal))
      throw new Error(
        t("The model wrote nothing Binder could check against the source."),
      );
    // The item may have got another name while the assistant read it.
    const latest = fresh.current;
    const now = pathNow(path);
    if (!latest || !(now in latest.pages)) throw new Error(t("The item is gone."));
    const target = assistantPathOf(now);
    const previous = latest.pages[target];
    const last = previous === undefined ? null : readAssistant(previous);
    // Reading a source again doesn't look for responses: the ones proposed stay.
    const kept = last
      ? last.parts.filter((part) => !part.id || part.id === "responses")
      : [];
    let text = writeAssistant(
      now,
      {
        ...note,
        parts: [...note.parts, ...kept],
        ...(last?.dismissed ? { dismissed: last.dismissed } : {}),
        ...(last?.responsesRead ? { responsesRead: last.responsesRead } : {}),
      },
      previous,
    );
    const fileNow = readItem(now, latest.pages[now]).file;
    if (fileNow && fileNow !== file)
      text = retargetFileLinks({ [target]: text }, file, fileNow)[0]?.[1] ?? text;
    writeSource(target, text);
    if (!unchecked) return null;
    return tn(
      unchecked,
      "{count} statement was left out: its passage isn't in the source.",
      "{count} statements were left out: their passage isn't in the source.",
    );
  };
  /**
   * The assistant looks for responses to the binder's other works in a
   * source: its proposals join what it wrote about the item.
   */
  const startFindingResponses: Start = async (path, signal, progress) => {
    const current = fresh.current;
    if (!current || !(path in current.pages)) throw new Error(t("The item is gone."));
    const entry = readItem(path, current.pages[path]);
    if (!entry.file || !isReadable(entry.file))
      throw new Error(t("It has no PDF or kept page to read."));
    const settings = assistantSnapshot();
    const send = modelFor(settings);
    if (!send) throw new Error(t("Set up the assistant in Settings first."));
    const ours = sourceOf(settings, signedIn) === "scholarkit";
    const file = entry.file;
    progress(t("Reading the text"));
    const pages = indexed.current?.[file]?.pages.length
      ? indexed.current[file].pages
      : await readText(store, file);
    const all = itemsOf(current);
    const everyone = authorsOf(current, all);
    const works = worksOf(all, everyone);
    const from = works.find((work) => work.path === path);
    if (!from) throw new Error(t("Fill in who wrote it first."));
    const index = nameIndexOf(
      everyone,
      entitiesIn(current, all, "person").map(({ name }) => name),
    );
    const answered = worksAnswered(from, works, index, pages);
    const earlier = current.pages[assistantPathOf(path)];
    const before = earlier === undefined ? null : readAssistant(earlier);
    const highlights = readHighlights(current.pages[highlightsPathOf(path)]).highlights;
    const paged = isPaged(file);
    const { responses, unchecked } = await findResponses({
      item: entry,
      about: readBinderInfo(current),
      // Pages someone else wrote, such as a translator's introduction, say nothing for the author.
      pages: pages.map((text, i) =>
        isOwnPage(entry, paged ? i + 1 : null) ? text : "",
      ),
      pdf: paged,
      unit: unitOf(file),
      tags: [],
      highlights: [
        ...highlights,
        ...(before ? proposedHighlights(before) : []),
        ...(before ? proposedEvents(before) : []),
        ...(before ? proposedResponses(before) : []),
      ],
      works: answered.map((work, i) => ({
        id: `W${i + 1}`,
        link: linkTo(work.path),
        label: [work.authors.join(" and "), work.item.title, work.year]
          .filter(Boolean)
          .join(", "),
      })),
      names: (text) =>
        findNames([text], false, index).uses.some(
          (use) =>
            !from.authors.includes(use.who) &&
            answered.some((work) => work.authors.includes(use.who)),
        ),
      dismissed: before?.dismissed,
      linkTo: ({ page, text }) =>
        placeHref(parentOf(path), { file, page, highlight: null, text }),
      complete: completeWith(send),
      model: ours ? OUR_MODEL : settings.model,
      provider: providerLabel(settings, signedIn),
      budget: budgetFor(!ours && isLocalUrl(settings.baseUrl)),
      written: today(),
      signal,
      progress,
    });
    const latest = fresh.current;
    const now = pathNow(path);
    if (!latest || !(now in latest.pages)) throw new Error(t("The item is gone."));
    const target = assistantPathOf(now);
    const previous = latest.pages[target];
    const note: AssistantNote = previous
      ? readAssistant(previous)
      : {
          model: ours ? OUR_MODEL : settings.model,
          provider: providerLabel(settings, signedIn),
          written: today(),
          proposal: {},
          parts: [],
        };
    writeSource(
      target,
      writeAssistant(
        now,
        {
          ...withProposedResponses(
            note,
            [...proposedResponses(note), ...responses],
            unitOf(file),
          ),
          responsesRead: today(),
        },
        previous,
      ),
    );
    if (!unchecked) return null;
    return tn(
      unchecked,
      "{count} response was left out: its passage isn't in the source.",
      "{count} responses were left out: their passage isn't in the source.",
    );
  };
  /**
   * The assistant looks for events in a source it read before, or one that
   * came in before: its proposals join what it wrote about the item.
   */
  const startFindingEvents: Start = async (path, signal, progress) => {
    const current = fresh.current;
    if (!current || !(path in current.pages)) throw new Error(t("The item is gone."));
    const entry = readItem(path, current.pages[path]);
    if (!entry.file || !isReadable(entry.file))
      throw new Error(t("It has no PDF or kept page to read."));
    const settings = assistantSnapshot();
    const send = modelFor(settings);
    if (!send) throw new Error(t("Set up the assistant in Settings first."));
    const ours = sourceOf(settings, signedIn) === "scholarkit";
    const file = entry.file;
    progress(t("Reading the text"));
    const pages = indexed.current?.[file]?.pages.length
      ? indexed.current[file].pages
      : await readText(store, file);
    const earlier = current.pages[assistantPathOf(path)];
    const before = earlier === undefined ? null : readAssistant(earlier);
    const highlights = readHighlights(current.pages[highlightsPathOf(path)]).highlights;
    const { events, names, unchecked } = await findEvents({
      item: entry,
      about: readBinderInfo(current),
      pages,
      pdf: isPaged(file),
      unit: unitOf(file),
      tags: [],
      highlights: [
        ...highlights,
        ...(before ? proposedHighlights(before) : []),
        ...(before ? proposedEvents(before) : []),
      ],
      known: knownNames(current),
      dismissed: before?.dismissed,
      linkTo: ({ page, text }) =>
        placeHref(parentOf(path), { file, page, highlight: null, text }),
      complete: completeWith(send),
      model: ours ? OUR_MODEL : settings.model,
      provider: providerLabel(settings, signedIn),
      budget: budgetFor(!ours && isLocalUrl(settings.baseUrl)),
      written: today(),
      signal,
      progress,
    });
    const latest = fresh.current;
    const now = pathNow(path);
    if (!latest || !(now in latest.pages)) throw new Error(t("The item is gone."));
    const target = assistantPathOf(now);
    const previous = latest.pages[target];
    let note: AssistantNote = previous
      ? readAssistant(previous)
      : {
          model: ours ? OUR_MODEL : settings.model,
          provider: providerLabel(settings, signedIn),
          written: today(),
          proposal: {},
          parts: [],
        };
    note = withProposedEvents(note, [...proposedEvents(note), ...events], unitOf(file));
    note = withNameNotes(note, joinNotes(nameNotes(note), names));
    writeSource(
      target,
      writeAssistant(now, { ...note, eventsRead: today() }, previous),
    );
    if (!unchecked) return null;
    return tn(
      unchecked,
      "{count} statement was left out: its passage isn't in the source.",
      "{count} statements were left out: their passage isn't in the source.",
    );
  };
  /**
   * The assistant works on a concept: it proposes senses, sorts uses, looks
   * for the same idea in other words or writes how the use changes. What it
   * proposes goes into the concept's assistant file, for you to keep or dismiss.
   */
  const startConceptRun: Start = async (key, signal, progress) => {
    const kind = key.slice(0, key.indexOf(":")) as ConceptRun;
    const path = key.slice(key.indexOf(":") + 1);
    const current = fresh.current;
    if (!current || !(path in current.pages))
      throw new Error(t("The concept is gone."));
    const settings = assistantSnapshot();
    const send = modelFor(settings);
    if (!send) throw new Error(t("Set up the assistant in Settings first."));
    const ours = sourceOf(settings, signedIn) === "scholarkit";
    const file = readConceptFile(path, current.pages[path]);
    const kept = readUses(current.pages[usesPathOf(path)], path);
    const notePath = assistantPathOf(path);
    const earlier =
      current.pages[notePath] === undefined
        ? null
        : readConceptNote(current.pages[notePath], path);
    progress(t("Looking through your sources"));
    // An item you keep the assistant away from isn't read here either.
    const sources = conceptSources(
      current,
      itemsOf(current).filter((entry) => entry.assistant),
      indexed.current,
    );
    const writers = hasConceptAuthors
      ? authorsOf(current, itemsOf(current))
      : NO_AUTHORS;
    const found = conceptUses(
      sources,
      matcherOf(file.forms, file.leaveOut),
      kept,
      earlier?.uses,
      findsWith(
        matchersOf(
          file,
          kept.authors,
          (source) => writers.byItem.get(source.item.path) ?? [],
        ),
      ),
    );
    const ask: ConceptAsk = {
      concept: file,
      senses: kept.senses,
      complete: completeWith(send),
      signal,
      budget: budgetFor(!ours && isLocalUrl(settings.baseUrl)),
      progress,
    };
    let change: (note: ConceptNote) => ConceptNote;
    let said: string | null = null;
    let leftOut = 0;
    if (kind === "senses") {
      const { senses } = await proposeSenses({ ...ask, uses: found.uses });
      if (!senses.length)
        said = t("The assistant found no other senses in the uses it read.");
      change = (note) => ({ ...note, senses });
    } else if (kind === "sort") {
      const { uses } = await sortUses({
        ...ask,
        // The uses that wait for you to keep or dismiss a proposal aren't sorted again.
        uses: found.uses.filter((use) => !use.otherWords && !use.proposed),
        dismissed: kept.dismissed,
      });
      if (!uses.length)
        said = t("The assistant couldn't tell the sense of the uses that are left.");
      change = (note) => ({
        ...note,
        uses: [
          ...note.uses.filter(
            (use) => !uses.some((other) => proposalKey(other) === proposalKey(use)),
          ),
          ...uses,
        ],
      });
    } else if (kind === "other") {
      progress(t("Searching by meaning"));
      const results = await (searchEngine as SearchEngine).searchMeaning?.({
        text: [file.name, file.about, ...kept.senses.map((sense) => sense.about)]
          .filter(Boolean)
          .join(". "),
        scope: "sources",
        limit: 12,
      });
      if (!results) throw new Error(t("Search by meaning isn't available now."));
      if (!results.ready)
        throw new Error(
          t(
            "Binder is still getting this binder ready for search by meaning. Try again in a few minutes.",
          ),
        );
      const passages: FoundPassage[] = [];
      for (const group of results.groups) {
        const from = sources.find((entry) => entry.item.path === group.item);
        if (!from) continue;
        for (const hit of group.hits) {
          const page = "n" in hit.place ? hit.place.n : null;
          const whole = from.pages[(page ?? 1) - 1] ?? "";
          const excerpt = hit.excerpt.map((piece) => piece.text).join("");
          passages.push({
            file: from.file,
            page: from.paged ? page : null,
            who: authorsShort(from.item.authors) || from.item.title,
            // A short page whole; of a long one, what search showed.
            text: whole && whole.length <= 1500 ? normalize(whole) : excerpt,
          });
        }
      }
      const result = await otherWords({
        ...ask,
        passages,
        dismissed: kept.dismissed,
        known: new Set(found.uses.map((use) => use.key)),
      });
      leftOut = result.unchecked;
      if (!result.uses.length)
        said = t("The assistant found no passage on the same idea in other words.");
      change = (note) => ({
        ...note,
        uses: [
          ...note.uses,
          ...result.uses.filter(
            (use) =>
              !note.uses.some((other) => proposalKey(other) === proposalKey(use)),
          ),
        ],
      });
    } else if (kind === "differ") {
      const names = askedAuthors.current[path] ?? null;
      const columns = columnsOf(found, writers, kept.authors);
      const result = await differNote({
        ...ask,
        authors: shownColumns(columns, names).map((column) => ({
          name: column.author.name,
          means: column.note?.means ?? "",
          uses: column.uses.filter((use) => !use.proposed),
        })),
      });
      leftOut = result.unchecked;
      change = (note) => ({ ...note, differ: result.change });
    } else {
      const result = await changeNote({
        ...ask,
        uses: found.uses.filter((use) => !use.proposed),
      });
      leftOut = result.unchecked;
      change = (note) => ({ ...note, change: result.change });
    }
    const latest = fresh.current;
    if (!latest || !(path in latest.pages)) throw new Error(t("The concept is gone."));
    const model = ours ? OUR_MODEL : settings.model;
    const provider = providerLabel(settings, signedIn);
    changeConceptNote(path, (note) =>
      change({
        ...(note ?? emptyConceptNote(model, provider, today())),
        model,
        provider,
        written: today(),
      }),
    );
    if (said) return said;
    if (!leftOut) return null;
    return tn(
      leftOut,
      "{count} statement was left out: its passage isn't in the source.",
      "{count} statements were left out: their passage isn't in the source.",
    );
  };
  const runs = useAssistantRuns(startReading);
  /** How many sources the assistant was asked to look in for events, for “3 of 12”. */
  const [eventBatch, setEventBatch] = useState(0);
  const [responseBatch, setResponseBatch] = useState(0);

  // The assistant's conversation: one per open binder, with its tools on the binder.
  const chatHost = useRef<ChatHost | null>(null);
  const [chat] = useState(
    () =>
      new BinderChat(() => chatHost.current!, {
        papers: Boolean(store.searchPapers),
        lookUp: signedIn,
        freePdfs: Boolean(store.openAccessPdfs && store.download),
      }),
  );
  const chatState = useChat(chat);
  // The assistant's dock and related research share the third column: the newer one shows.
  useEffect(() => {
    if (chatState.dockShown) setRelated(false);
  }, [chatState.dockShown]);
  // The text of sources the search index hasn't read yet, read once.
  const readTexts = useRef(new Map<string, Promise<string[]>>());

  /** A source's text, a string a page, for the assistant and the coded export; null when Binder can't read it. */
  const textPagesOf = async (entry: Item): Promise<string[] | null> => {
    const file = entry.file;
    // A picture's text is its one page, once Binder recognized it.
    const picture = file && fresh.current?.pages[extractPathOf(file)];
    const read = picture ? readExtract(picture) : null;
    if (read && !read.pages) return read.text ? [read.text] : null;
    // An interview's transcript is one page: a turn a line, with who speaks.
    if (file && isTranscriptPath(file)) {
      const turns = readTranscript(fresh.current?.pages[file]).turns;
      return turns.length ? [transcriptText(turns)] : null;
    }
    if (!file || !isReadable(file) || !fileSet.has(file)) return null;
    // A scan read on our server: its text fills the pages without any.
    const withScan = (pages: string[] | null) =>
      withExtractPages(pages ?? undefined, read?.pages) ?? null;
    const known = indexed.current?.[file]?.pages;
    if (known?.length) return withScan(known);
    let text = readTexts.current.get(file);
    if (!text) {
      text = readText(store, file);
      readTexts.current.set(file, text);
    }
    return read?.pages ? withScan(await text) : text;
  };
  useEffect(() => {
    chatHost.current = {
      items: () => (fresh.current ? itemsOf(fresh.current) : []),
      allowed: (entry) =>
        Boolean(fresh.current && readBinderInfo(fresh.current).assistant) &&
        entry.assistant,
      about: () => (fresh.current ? readBinderInfo(fresh.current) : NO_QUESTION),
      highlights: (path) =>
        readHighlights(fresh.current?.pages[highlightsPathOf(path)]).highlights,
      topics: () => {
        const current = fresh.current;
        if (!current) return [];
        const files = topicFiles(current);
        return topicsIn(current, itemsOf(current)).map(({ name }) => {
          const file = files.find((entry) => entry.name === name);
          return { name, about: file?.about ?? "", notes: file?.markdown ?? "" };
        });
      },
      pagesOf: textPagesOf,
      searchPapers: store.searchPapers,
      lookUp: (kind, id) => lookUp({ kind, id }, []),
      freePdfs: store.openAccessPdfs,
      canRead: (entry) => Boolean(fresh.current && mayRead(entry, fresh.current)),
      send: () => modelFor(assistantSnapshot()),
      ours: () => sourceOf(assistantSnapshot(), signedIn) === "scholarkit",
      openItem: () => readingItem ?? item,
      readOnly: () => locked.current,
      applyProperties: (path, changes) => applyProperties(path, changes),
      addArgumentMap: (path, argdown) => {
        const source = fresh.current?.pages[path];
        if (source === undefined) throw new Error(t("The item is gone."));
        const page = readPage(source);
        const block = `\`\`\`argdown\n${argdown}\n\`\`\`\n`;
        const markdown = page.markdown.trim()
          ? `${page.markdown.trimEnd()}\n\n${block}`
          : block;
        writeSource(path, writePage({ ...page, markdown }));
        setOpened((n) => n + 1);
      },
      saveNote: async (title, markdown) => {
        const path = await addItem({ title, kind: "note", markdown });
        if (!path) throw new Error(t("The note couldn't be saved."));
        return path;
      },
      keepEvents: (path, events) => {
        markFormat(TIMELINE_FORMAT);
        changeHighlights(path, (list) => withEvents(list, events));
      },
      names: (kind) => {
        const now = fresh.current;
        return now ? nameInfos(now, itemsOf(now), kind) : [];
      },
      concepts: () => {
        const now = fresh.current;
        if (!now) return [];
        // Only the sources the assistant may read count as uses for it.
        const open = itemsOf(now).filter((entry) => mayRead(entry, now));
        let sources: ConceptSource[] | null = null;
        return conceptFiles(now).map((file) => ({
          name: file.name,
          about: file.about,
          forms: file.forms,
          notes: file.markdown,
          senses: readUses(now.pages[usesPathOf(file.path)], file.path).senses,
          uses: () => {
            sources ??= conceptSources(now, open, indexed.current);
            const kept = readUses(now.pages[usesPathOf(file.path)], file.path);
            return conceptUses(
              sources,
              matcherOf(file.forms, file.leaveOut),
              kept,
              [],
              findsWith(
                matchersOf(
                  file,
                  kept.authors,
                  hasConceptAuthors ? authorsOfSource : undefined,
                ),
              ),
            ).uses;
          },
        }));
      },
      ...(hasDebate
        ? {
            debate: () => {
              const now = fresh.current;
              if (!now) return NO_DEBATE;
              const open = itemsOf(now).filter((entry) => mayRead(entry, now));
              const everyone = authorsOf(now, itemsOf(now));
              return debateOf(
                now,
                open,
                everyone,
                conceptSources(now, open, indexed.current),
                nameIndexOf(
                  everyone,
                  entitiesIn(now, open, "person").map(({ name }) => name),
                ),
              );
            },
          }
        : {}),
      keepHighlights: (path, kept) =>
        changeHighlights(path, (list) => {
          const taken = list.map((h) => h.id);
          const added = kept.map((h) => {
            const id = newHighlightId(taken);
            taken.push(id);
            return { ...h, id };
          });
          return [...list, ...added];
        }),
      applyTopics: (entries) => {
        markTopicsFormat();
        for (const entry of entries) {
          const current = fresh.current;
          const source = current?.pages[entry.path];
          if (!current || source === undefined) continue;
          if (entry.highlight) {
            const id = entry.highlight.id;
            const mark = readHighlights(
              current.pages[highlightsPathOf(entry.path)],
            ).highlights.find((h) => h.id === id);
            if (!mark) continue;
            setHighlightTopics(entry.path, id, [
              ...new Set([...(mark.topics ?? []), ...entry.topics]),
            ]);
          } else {
            const now = readItem(entry.path, source).topics;
            changeItem(entry.path, { topics: [...new Set([...now, ...entry.topics])] });
          }
        }
      },
      addPaper: (paper) => addPaper(paper, false),
      savePdf: async (path, doi) => {
        if (!(await findFreePdf(path, doi)))
          throw new Error(
            t("The free PDF couldn't be saved: the publisher may block downloads."),
          );
      },
      readInBackground: (paths) => runs.ask(paths),
      usage: store.usage,
      memory: store.assistantMemory,
    };
  });
  // Our model's plan and month used, for the usage line and reading new sources.
  useEffect(() => {
    if (signedIn) void chat.refreshUsage();
  }, [signedIn, chat]);

  /** Sets what a card of the assistant proposes. */
  const applyProperties = (path: string, changes: PropertyChange[]) => {
    const latestSource = fresh.current?.pages[path];
    if (latestSource === undefined) throw new Error(t("The item is gone."));
    const entry = readItem(path, latestSource);
    const next: ItemChanges = {};
    for (const change of changes) {
      if (change.field === "kind") next.kind = change.after;
      else if (change.field === "authors")
        next.authors = change.after.split(/\s*;\s*/).filter(Boolean);
      else if (change.field === "year") next.year = change.after;
      else if (change.field === "publishedIn") next["published-in"] = change.after;
      else if (change.field === "publisher") next.publisher = change.after;
      else if (change.field === "doi") next.doi = change.after;
      else if (change.field === "tags")
        next.tags = [
          ...new Set([...entry.tags, ...change.after.split(/\s*,\s*/).filter(Boolean)]),
        ];
    }
    if (Object.keys(next).length) changeItem(path, next);
    const title = changes.find((change) => change.field === "title")?.after;
    const now = fresh.current?.pages[path];
    if (title && now !== undefined) {
      writeSource(path, writePage({ ...readPage(now), title }));
      if (path === selected) syncFileName();
    }
  };

  /** Whether the assistant may read an item now. */
  const mayRead = (entry: Item, current: Project) =>
    canRun(assistantSnapshot(), signedIn) &&
    readBinderInfo(current).assistant &&
    entry.assistant &&
    Boolean(entry.file && isReadable(entry.file));

  /** New sources whose text is in go to the assistant, when it reads new sources. */
  const offerNew = (index: TextIndex) => {
    const current = fresh.current;
    if (!current || !newSources.current.size) return;
    const ready: string[] = [];
    for (const path of [...newSources.current]) {
      const now = pathNow(path);
      const source = current.pages[now];
      if (source === undefined) {
        newSources.current.delete(path);
        continue;
      }
      const entry = readItem(now, source);
      if (!entry.file || !index[entry.file]) continue;
      newSources.current.delete(path);
      if (
        readsNewSources() &&
        mayRead(entry, current) &&
        !(assistantPathOf(now) in current.pages)
      )
        ready.push(now);
    }
    if (ready.length) runs.ask(ready);
  };

  /** Writes the assistant's proposal, as accepted, to the item. */
  const acceptProposal = (entry: Item, proposal: Proposal) => {
    changeAssistant(entry.path, (note) => ({ ...note, proposal: {} }));
    const changes: ItemChanges = {};
    if (proposal.kind) changes.kind = proposal.kind;
    if (proposal.authors) changes.authors = proposal.authors;
    if (proposal.year) changes.year = proposal.year;
    if (proposal.tags?.length)
      changes.tags = [...new Set([...entry.tags, ...proposal.tags])];
    if (Object.keys(changes).length) changeItem(entry.path, changes);
    const latestSource = fresh.current?.pages[entry.path];
    if (
      proposal.title &&
      latestSource !== undefined &&
      proposal.title !== entry.title
    ) {
      writeSource(
        entry.path,
        writePage({ ...readPage(latestSource), title: proposal.title }),
      );
      if (entry.path === selected) syncFileName();
    }
  };

  /** Moves a part of what the assistant wrote to the end of the item's notes. */
  const takeOver = (entry: Item, id: PartId) => {
    const written = fresh.current?.pages[assistantPathOf(entry.path)];
    const latestSource = fresh.current?.pages[entry.path];
    if (written === undefined || latestSource === undefined) return;
    const part = partOf(readAssistant(written), id);
    if (!part) return;
    const page = readPage(latestSource);
    // The notes are the reader's own text: the heading goes in in their language.
    const known = PARTS.find((p) => p.id === id)?.heading;
    const heading = known ? t(known) : part.heading;
    const markdown = `${page.markdown.trim() ? `${page.markdown.trimEnd()}\n\n` : ""}## ${heading}\n\n${part.markdown}\n`;
    writeSource(entry.path, writePage({ ...page, markdown }));
    changeAssistant(entry.path, (note) => withPart(note, id, ""));
    setOpened((n) => n + 1);
  };

  /**
   * Keeps highlights, events and responses the assistant proposed, or all of
   * them: they move to the highlights file, as `changed` makes them. The other names the source uses for
   * the people and places on a kept event join their files.
   */
  const keepProposed = (
    entry: Item,
    ids: string[] | "all",
    changed: (h: Highlight) => Highlight = (h) => h,
  ) => {
    const written = fresh.current?.pages[assistantPathOf(entry.path)];
    if (written === undefined) return;
    const note = readAssistant(written);
    const wanted = (h: Highlight) => ids === "all" || ids.includes(h.id);
    const highlights = proposedHighlights(note);
    const events = proposedEvents(note);
    const responses = proposedResponses(note);
    const keep = [
      ...highlights.filter(wanted),
      ...events.filter(wanted),
      ...responses.filter(wanted),
    ].map(changed);
    if (!keep.length) return;
    const keptEvents = events.filter(wanted);
    if (keptEvents.length) markFormat(TIMELINE_FORMAT);
    if (keep.some((h) => h.topics?.length)) markTopicsFormat();
    changeHighlights(entry.path, (list) => {
      const taken = list.map((h) => h.id);
      const added = keep.map((h) => {
        const id = taken.includes(h.id) ? newHighlightId(taken) : h.id;
        taken.push(id);
        return { ...h, id };
      });
      return [...list, ...added];
    });
    // Other names go to the files of those on kept events; a question stays until answered.
    const notes = nameNotes(note);
    const named = (kind: EntityKind, name: string) =>
      keptEvents.some((h) => namesOn(h, kind).includes(name));
    const left: NameNote[] = [];
    for (const n of notes) {
      if (!named(n.kind, n.name) || n.maybe) {
        left.push(n);
        continue;
      }
      const file = entityFiles(fresh.current!, n.kind).find((f) => f.name === n.name);
      writeEntity(n.kind, n.name, { aka: [...(file?.aka ?? []), ...n.aka] });
    }
    const unit = unitOf(entry.file);
    changeAssistant(entry.path, (before) =>
      withNameNotes(
        withProposedResponses(
          withProposedEvents(
            withProposedHighlights(
              before,
              highlights.filter((h) => !wanted(h)),
              unit,
            ),
            events.filter((h) => !wanted(h)),
            unit,
          ),
          responses.filter((h) => !wanted(h)),
          unit,
        ),
        left,
      ),
    );
  };

  /** Dismisses a highlight, an event or a response the assistant proposed: reading again doesn't bring it back. */
  const dismissProposed = (entry: Item, id: string) => {
    const unit = unitOf(entry.file);
    changeAssistant(entry.path, (note) => {
      const response = proposedResponses(note).find((h) => h.id === id);
      if (response)
        return withDismissed(
          withProposedResponses(
            note,
            proposedResponses(note).filter((h) => h.id !== id),
            unit,
          ),
          [responseKey(response)],
        );
      const gone = [...proposedHighlights(note), ...proposedEvents(note)].find(
        (h) => h.id === id,
      );
      if (!gone) return note;
      const events = proposedEvents(note).filter((h) => h.id !== id);
      // A name no proposed event names any longer needs no question.
      const notes = nameNotes(note).filter((n) =>
        events.some((h) => namesOn(h, n.kind).includes(n.name)),
      );
      return withDismissed(
        withNameNotes(
          withProposedEvents(
            withProposedHighlights(
              note,
              proposedHighlights(note).filter((h) => h.id !== id),
              unit,
            ),
            events,
            unit,
          ),
          notes,
        ),
        [passageKey(gone)],
      );
    });
  };

  /**
   * Answers “Same person?”: when they are, the name becomes theirs on the
   * proposed events and in the binder, and joins their other names; when
   * not, the assistant doesn't ask again.
   */
  const answerName = (entry: Item, kind: EntityKind, name: string, same: boolean) => {
    const written = fresh.current?.pages[assistantPathOf(entry.path)];
    if (written === undefined) return;
    const asked = nameNotes(readAssistant(written)).find(
      (n) => n.kind === kind && n.name === name && n.maybe,
    );
    if (!asked?.maybe) return;
    const other = asked.maybe;
    const unit = unitOf(entry.file);
    if (!same) {
      changeAssistant(entry.path, (note) =>
        withDismissed(
          withNameNotes(
            note,
            nameNotes(note).map((n) =>
              n.kind === kind && n.name === name ? { ...n, maybe: undefined } : n,
            ),
          ),
          [differentKey(kind, name, other)],
        ),
      );
      return;
    }
    const key = FOLDER[kind];
    changeAssistant(entry.path, (note) =>
      withNameNotes(
        withProposedEvents(
          note,
          proposedEvents(note).map((h) =>
            h[key]?.includes(name)
              ? {
                  ...h,
                  [key]: [...new Set(h[key]!.map((n) => (n === name ? other : n)))],
                }
              : h,
          ),
          unit,
        ),
        nameNotes(note).filter((n) => !(n.kind === kind && n.name === name)),
      ),
    );
    // Kept already under this name: the two become one.
    if (namesOf(kind).includes(name)) renameEntity(kind, name, other, true);
    const file = entityFiles(fresh.current!, kind).find((f) => f.name === other);
    writeEntity(kind, other, {
      aka: [...(file?.aka ?? []), name, ...asked.aka].filter((n) => n !== other),
    });
  };

  /** Adds a note and puts the caret in its title. */
  const addNote = async (title = "", markdown = "") => {
    const path = await addItem({
      title: title || t("Untitled"),
      kind: "note",
      ...(markdown ? { markdown } : {}),
    }).catch((error: unknown) => {
      setProblem(messageOf(error));
      return null;
    });
    if (!path) return;
    if (!title) {
      // The title is typed on the page: the file is named after it then.
      const latest = fresh.current;
      if (latest) {
        const blank = writePage({ ...readPage(latest.pages[path]), title: "" });
        writeSource(path, blank);
      }
    }
    if (view.kind !== "notes") {
      setView({ kind: "notes" });
      saveView("notes");
    }
    setSelected(path);
    setOpened((n) => n + 1);
    setNavOpen(false);
    requestAnimationFrame(() =>
      title ? focusEditor.current?.() : titleInput.current?.focus(),
    );
  };

  /** Adds works from Zotero to the inbox, skipping the ones in the binder. Gives how many. */
  const addFromZotero = async (
    library: ZoteroLibrary,
    works: ZoteroItem[],
    options: { files: boolean; stay?: boolean },
  ): Promise<{ added: number; withoutFile: number }> => {
    let added = 0;
    let withoutFile = 0;
    for (const work of works) {
      if (inBinder(library.id, work.key)) continue;
      const ref = zoteroReference(work, library.id, []);
      const file = options.files
        ? await zoteroItemFile(library, work.key).catch(() => null)
        : null;
      await addItem(
        {
          ...itemOfReference(ref),
          ...(hasConceptAuthors
            ? {
                translators: zoteroTranslators(work),
                language: languageCode(work.language ?? ""),
              }
            : {}),
          zotero: zoteroLink(library.id, work.key),
          zoteroVersion: work.version,
        },
        file ? { data: new Blob([file.bytes]), extension: extensionOf(file.name) } : {},
      );
      added += 1;
      if (options.files && !file) withoutFile += 1;
    }
    if (added && !options.stay && view.kind !== "inbox") showView({ kind: "inbox" });
    return { added, withoutFile };
  };

  /**
   * Gets the file of an item added from Zotero earlier: from the
   * library it came from, in each Zotero source that is on.
   */
  const fileFromZotero = async (entry: Item) => {
    if (!entry.zotero || entry.file) return;
    const key = zoteroKeyOf(entry.zotero);
    if (!key) return;
    const group = /\/groups\/(\d+)\//.exec(entry.zotero)?.[1];
    setGettingFile(entry.path);
    try {
      const libraries = (await activeSources())
        .flatMap(librariesOf)
        .filter((library) =>
          group ? library.id === `groups/${group}` : !library.group,
        );
      for (const library of libraries) {
        const file = await zoteroItemFile(library, key).catch(() => null);
        if (file) {
          await setOwnFile(entry.path, new File([file.bytes], file.name));
          return;
        }
      }
      setProblem(
        t("Zotero has no PDF for this work. Add it in Zotero, or add a file here."),
      );
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setGettingFile(null);
    }
  };

  const zoteroKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const entry of items) {
      const key = entry.zotero ? zoteroKeyOf(entry.zotero) : null;
      if (key)
        keys.add(
          `${entry.zotero.includes("/groups/") ? entry.zotero.split("/")[4] : ""}/${key}`,
        );
    }
    return keys;
  }, [items]);
  const inBinder = useCallback(
    (library: string, key: string) => {
      const group = /^groups\/(\d+)$/.exec(library)?.[1] ?? "";
      return zoteroKeys.has(`${group}/${key}`);
    },
    [zoteroKeys],
  );

  const remove = (entry: Item) => {
    const current = fresh.current;
    if (!current) return;
    let next = removeFrom(current, entry.path);
    void persist(store.remove(entry.path));
    const ownFile =
      entry.file &&
      stemOf(entry.file) === stemOf(entry.path) &&
      (current.files ?? []).includes(entry.file);
    if (ownFile && entry.file) {
      next = removeFrom(next, entry.file);
      void persist(store.remove(entry.file));
      const extract = extractPathOf(entry.file);
      if (extract in current.pages) {
        next = removeFrom(next, extract);
        void persist(store.remove(extract));
      }
    }
    const recording = entry.recording;
    if (
      recording &&
      stemOf(recording) === stemOf(entry.path) &&
      (current.files ?? []).includes(recording)
    ) {
      next = removeFrom(next, recording);
      void persist(store.remove(recording));
    }
    for (const companion of [
      highlightsPathOf(entry.path),
      assistantPathOf(entry.path),
      transcriptPathOf(entry.path),
    ]) {
      if (!(companion in current.pages)) continue;
      next = removeFrom(next, companion);
      void persist(store.remove(companion));
    }
    if (reading?.path === entry.path) setReading(null);
    commit(next);
    if (selected === entry.path) {
      const at = shown.findIndex((other) => other.path === entry.path);
      const following = alone ? null : (shown[at + 1] ?? shown[at - 1] ?? null);
      setSelected(following?.path ?? null);
      setOpened((n) => n + 1);
    }
  };

  const setQuestion = (changed: Partial<ResearchQuestion>) => {
    const latest = fresh.current;
    if (!latest) return;
    writeSource(BINDER_FILE, writeBinderInfo(latest.pages[BINDER_FILE], changed));
  };

  /**
   * Writes the saved lists, changed from the ones in `binder.md` as it is now.
   * `orders` changes the orders of their items along with them.
   */
  const changeLists = (
    change: (lists: SavedList[]) => SavedList[],
    orders: (source: string) => string = (source) => source,
  ) => {
    const latest = fresh.current;
    if (!latest) return;
    const source = latest.pages[BINDER_FILE];
    const interviews = itemsOf(latest).some((entry) => entry.kind === "interview");
    writeSource(
      BINDER_FILE,
      orders(writeLists(source, change(readLists(source, interviews)))),
    );
  };

  /** Changes the order of the items in the open list, in `binder.md`. */
  const changeOrder = (change: (source: string | undefined, all: Item[]) => string) => {
    // A list the binder starts with is written down once it has an order of its own.
    if (
      view.kind === "list" &&
      !readEntries(fresh.current?.pages[BINDER_FILE], "lists")
    )
      changeLists((current) => current);
    const latest = fresh.current;
    if (!latest) return;
    writeSource(BINDER_FILE, change(latest.pages[BINDER_FILE], itemsOf(latest)));
  };

  /** Puts items of the open list in this order, by their paths: on the reading list, those with one status. */
  const orderItems = (paths: string[]) => {
    const first = shown.find((entry) => entry.path === paths[0]);
    const key = first && orderKeyOf(view, first);
    if (key) changeOrder((source, all) => placeItems(source, view, key, paths, all));
  };

  const sortItemsButton =
    shown.length > 1 ? (
      <SortItems
        compact={view.kind === "reading"}
        byHand={!looked && isByHand(orders, view)}
        onByHand={
          looked
            ? undefined
            : (byHand) =>
                changeOrder((source) => setByHand(source, view, byHand, shown))
        }
      />
    ) : null;

  /** Starts a list with no filters, and its name ready to type. */
  const newList = () => {
    const name = freeListName(lists, t("New list"));
    changeLists(
      (current) => [...current, { name, filters: {}, unknown: [] }],
      (source) => renameOrderedList(source, name, null),
    );
    showView({ kind: "list", name });
    setRenamingList(true);
  };

  /**
   * Changes a list's filters, or where it looks. An open item that is no longer in it makes way
   * for the list's first.
   */
  const changeList = (
    name: string,
    changes: Partial<Pick<SavedList, "filters" | "from">>,
  ) => {
    changeLists((current) =>
      current.map((entry) => (entry.name === name ? { ...entry, ...changes } : entry)),
    );
    const list = lists.find((entry) => entry.name === name);
    if (!selected || !list) return;
    const next = { ...list, ...changes };
    const now =
      outside?.look(next)?.items ?? items.filter((entry) => inList(entry, next));
    if (!now.some((entry) => entry.path === selected)) {
      setSelected(null);
      setOpened((n) => n + 1);
    }
  };

  /** Gives a list another name. Throws when another list has it. */
  const renameList = (name: string, wanted: string) => {
    if (freeListName(lists, wanted, name) !== wanted)
      throw new Error(t("Another list has this name."));
    changeLists(
      (current) =>
        current.map((entry) =>
          entry.name === name ? { ...entry, name: wanted } : entry,
        ),
      (source) => (name === wanted ? source : renameOrderedList(source, name, wanted)),
    );
    setView({ kind: "list", name: wanted });
    saveView(viewKey({ kind: "list", name: wanted }));
  };

  const duplicateList = (name: string) => {
    const copy = freeListName(lists, t("{name} copy", { name }));
    changeLists(
      (current) => {
        const at = current.findIndex((entry) => entry.name === name);
        if (at < 0) return current;
        return [
          ...current.slice(0, at + 1),
          { ...current[at], name: copy },
          ...current.slice(at + 1),
        ];
      },
      (source) => copyOrderedList(source, name, copy),
    );
    showView({ kind: "list", name: copy });
  };

  /** Puts the lists in the sidebar in this order. */
  const reorderLists = (names: string[]) =>
    changeLists((current) => orderLists(current, names));

  const deleteList = (name: string) => {
    changeLists(
      (current) => current.filter((entry) => entry.name !== name),
      (source) => renameOrderedList(source, name, null),
    );
    if (view.kind === "list" && view.name === name) showView({ kind: "inbox" });
  };

  /**
   * A binder with topics is a version 2 binder: `binder.md` says so before
   * the first topic is written, so an older Binder opens it read-only.
   */
  const markTopicsFormat = () => markFormat(TOPICS_FORMAT);

  /** `binder.md` at this version of the format, before what needs it is written. */
  const markFormat = (version: number) => {
    const latest = fresh.current;
    if (!latest) return;
    const before = latest.pages[BINDER_FILE];
    const next = writeBinderFormat(before, version);
    if (next !== before) writeSource(BINDER_FILE, next);
  };

  /** Hides a paper from Suggestions for good, in `binder.md`. */
  const hideSuggestion = (paper: FoundPaper) => {
    const latest = fresh.current;
    if (!latest) return;
    const before = latest.pages[BINDER_FILE];
    const next = writeHiddenSuggestion(before, paper);
    if (next !== before) writeSource(BINDER_FILE, next);
  };

  /** Writes a topic's file, with the topics folder in the binder. */
  const writeTopic = (name: string, changes: TopicChanges) => {
    const latest = fresh.current;
    if (!latest) return;
    markTopicsFormat();
    // Topic groups came with version 4.
    if (changes.group) markFormat(INTERVIEWS_FORMAT);
    const current = fresh.current ?? latest;
    const path =
      topicFiles(current).find((file) => file.name === name)?.path ??
      topicPathFor(name);
    const next = writeTopicFile(current.pages[path], changes);
    if (current.pages[path] === next) return;
    commit({
      ...current,
      folders: current.folders.includes(TOPICS)
        ? current.folders
        : [...current.folders, TOPICS],
      pages: { ...current.pages, [path]: next },
    });
    void persist(store.writePage(path, next));
  };

  /** Makes a topic and opens its page; a topic by that name opens as it is. */
  const newTopic = (wanted: string) => {
    const name = topicName(wanted);
    if (!name) return;
    const there = topicNames.find(
      (other) => other.toLowerCase() === name.toLowerCase(),
    );
    if (!there) {
      writeTopic(name, {});
      const binder = fresh.current?.pages[BINDER_FILE];
      const order = topicOrder(binder);
      if (order.length)
        writeSource(BINDER_FILE, writeTopicOrder(binder, [...order, name]));
    }
    showView({ kind: "topic", name: there ?? name });
  };

  /** Puts a topic in a group, after the group's other topics; "" takes it out of its group. */
  const groupTopic = (name: string, group: string) => {
    writeTopic(name, { group });
    const current = fresh.current;
    if (!current) return;
    const all = topicsIn(current, itemsOf(current));
    writeSource(
      BINDER_FILE,
      writeTopicOrder(current.pages[BINDER_FILE], orderAfterRegroup(all, name, group)),
    );
  };

  /** Puts the topics in the sidebar in this order. */
  const orderTopics = (names: string[]) => {
    markTopicsFormat();
    const latest = fresh.current;
    if (!latest) return;
    writeSource(BINDER_FILE, writeTopicOrder(latest.pages[BINDER_FILE], names));
  };

  /** Gives a topic another name: its file, and every item and highlight on it. */
  const renameTopic = (from: string, wanted: string) => {
    const to = topicName(wanted);
    if (!to || to === from) return;
    if (
      topicNames.some(
        (other) => other !== from && other.toLowerCase() === to.toLowerCase(),
      )
    )
      throw new Error(t("Another topic has this name."));
    const current = fresh.current;
    if (!current) return;
    let next = current;
    for (const [path, text] of topicWrites(current, items, from, to)) {
      next = { ...next, pages: { ...next.pages, [path]: text } };
      void persist(store.writePage(path, text));
    }
    const file = topicFiles(current).find((entry) => entry.name === from);
    if (file) {
      const moved = join(parentOf(file.path), `${to}.md`);
      next = renameIn(next, file.path, moved);
      void persist(store.rename(file.path, moved));
      commit(next);
      relink(next, current.pages, file.path, moved);
    } else commit(next);
    setView({ kind: "topic", name: to });
    saveView(viewKey({ kind: "topic", name: to }));
  };

  /** Takes a topic off every item and highlight; its file goes to the trash. */
  const deleteTopic = (name: string) => {
    const current = fresh.current;
    if (!current) return;
    let next = current;
    for (const [path, text] of topicWrites(current, items, name, null)) {
      next = { ...next, pages: { ...next.pages, [path]: text } };
      void persist(store.writePage(path, text));
    }
    const file = topicFiles(current).find((entry) => entry.name === name);
    if (file) {
      next = removeFrom(next, file.path);
      void persist(store.remove(file.path));
    }
    commit(next);
    if (view.kind === "topic" && view.name === name) showView({ kind: "inbox" });
  };

  /** Writes a person's or place's file, with its folder in the binder. */
  const writeEntity = (kind: EntityKind, name: string, changes: EntityChanges) => {
    if (!fresh.current) return;
    markFormat(TIMELINE_FORMAT);
    const current = fresh.current;
    const folder = FOLDER[kind];
    const path =
      entityFiles(current, kind).find((file) => file.name === name)?.path ??
      entityPathFor(kind, name);
    const next = writeEntityFile(kind, current.pages[path], changes);
    if (current.pages[path] === next) return;
    commit({
      ...current,
      folders: current.folders.includes(folder)
        ? current.folders
        : [...current.folders, folder],
      pages: { ...current.pages, [path]: next },
    });
    void persist(store.writePage(path, next));
  };

  const namesOf = (kind: EntityKind) => (kind === "person" ? peopleNames : placeNames);

  /** Makes a person or place and opens their page; one by that name opens as it is. */
  const newEntity = (kind: EntityKind, wanted: string) => {
    const name = topicName(wanted);
    if (!name) return;
    const there = namesOf(kind).find(
      (other) => other.toLowerCase() === name.toLowerCase(),
    );
    if (!there) writeEntity(kind, name, {});
    showView({ kind, name: there ?? name });
  };

  /**
   * Gives a person or place another name, or merges them into another
   * (`merge`): their file, and every item and highlight that names them.
   */
  const renameEntity = (
    kind: EntityKind,
    from: string,
    wanted: string,
    merge = false,
    /** Opens their page after; not when you answer a question in a list. */
    open = true,
  ) => {
    const to = topicName(wanted);
    if (!to || to === from) return;
    const writer = kind === "person" && authorNames.includes(from);
    const taken = [...namesOf(kind), ...(kind === "person" ? authorNames : [])].find(
      (other) => other !== from && other.toLowerCase() === to.toLowerCase(),
    );
    if (taken && !merge)
      throw new Error(
        kind === "person"
          ? t(
              "Another person has this name. To make them one, use Same as… in the menu.",
            )
          : t(
              "Another place has this name. To make them one, use Same as… in the menu.",
            ),
      );
    const current = fresh.current;
    if (!current) return;
    markFormat(TIMELINE_FORMAT);
    let next = fresh.current ?? current;
    for (const [path, text] of entityWrites(next, itemsOf(next), kind, from, to)) {
      next = { ...next, pages: { ...next.pages, [path]: text } };
      void persist(store.writePage(path, text));
    }
    const files = entityFiles(next, kind);
    const file = files.find((entry) => entry.name === from);
    if (merge) {
      const into = files.find((entry) => entry.name === to);
      const path = into?.path ?? entityPathFor(kind, to);
      const text = mergedEntityFile(
        kind,
        next.pages[path],
        to,
        file ? next.pages[file.path] : undefined,
        from,
      );
      next = { ...next, pages: { ...next.pages, [path]: text } };
      void persist(store.writePage(path, text));
      if (file) {
        next = removeFrom(next, file.path);
        void persist(store.remove(file.path));
      }
      commit(next);
    } else if (file) {
      const moved = join(parentOf(file.path), `${to}.md`);
      next = renameIn(next, file.path, moved);
      void persist(store.rename(file.path, moved));
      commit(next);
      relink(next, current.pages, file.path, moved);
    } else commit(next);
    if (kind === "person" && hasConceptAuthors) {
      // Their sources keep the name they were given: the file says it is the same person.
      if (writer && !merge) {
        const aka = file?.aka ?? [];
        if (!sameSpelling(from, to) && !aka.some((name) => sameSpelling(name, from)))
          writeEntity(kind, to, { aka: [...aka, from] });
        else if (!file) writeEntity(kind, to, {});
      }
      // What you wrote on them in a concept goes with the name.
      for (const { path } of conceptFiles(fresh.current ?? next))
        if (fresh.current?.pages[usesPathOf(path)] !== undefined)
          changeUses(path, (uses) => renamedAuthor(uses, from, to));
    }
    if (!open) return;
    const view: View = writer ? { kind: "author", name: to } : { kind, name: to };
    setView(view);
    saveView(viewKey(view));
  };

  /** Takes a person or place off every item and highlight; their file goes to the trash. */
  const deleteEntity = (kind: EntityKind, name: string) => {
    const current = fresh.current;
    if (!current) return;
    let next = current;
    for (const [path, text] of entityWrites(current, items, kind, name, null)) {
      next = { ...next, pages: { ...next.pages, [path]: text } };
      void persist(store.writePage(path, text));
    }
    const file = entityFiles(current, kind).find((entry) => entry.name === name);
    if (file) {
      next = removeFrom(next, file.path);
      void persist(store.remove(file.path));
    }
    commit(next);
    showView({ kind: kind === "person" ? "people" : "places" });
  };

  /** Writes a concept's file, with the concepts folder in the binder. */
  const writeConcept = (name: string, changes: ConceptChanges) => {
    if (!fresh.current) return;
    // Older Binders don't know these files: they'd show them as items.
    markFormat(CONCEPTS_FORMAT);
    const current = fresh.current;
    const path =
      conceptFiles(current).find((file) => file.name === name)?.path ??
      conceptPathFor(name);
    const next = writeConceptFile(current.pages[path], changes);
    if (current.pages[path] === next) return;
    commit({
      ...current,
      folders: current.folders.includes(CONCEPTS)
        ? current.folders
        : [...current.folders, CONCEPTS],
      pages: { ...current.pages, [path]: next },
    });
    void persist(store.writePage(path, next));
  };

  /** Starts following a term, or changes the forms of a concept, and opens its page. */
  const trackTerm = (term: TrackedTerm, before: string | null) => {
    if (before === null) {
      writeConcept(term.name, {
        about: term.about,
        forms: term.forms,
        leaveOut: term.leaveOut,
      });
      showView({ kind: "concept", name: term.name });
    } else writeConcept(before, { forms: term.forms, leaveOut: term.leaveOut });
    setTracking(null);
  };

  /** A concept's files: its page, what you decided on its uses, and the assistant's. */
  const conceptPaths = (path: string) => [
    path,
    usesPathOf(path),
    assistantPathOf(path),
  ];

  /** Gives a concept another name: its files move with it. */
  const renameConcept = (from: string, wanted: string) => {
    const to = conceptName(wanted);
    if (!to || to === from) return;
    const current = fresh.current;
    if (!current) return;
    const files = conceptFiles(current);
    if (
      files.some(
        (other) => other.name !== from && other.name.toLowerCase() === to.toLowerCase(),
      )
    )
      throw new Error(t("Another concept has this name."));
    const file = files.find((entry) => entry.name === from);
    if (!file) return;
    const moved = join(parentOf(file.path), `${to}.md`);
    let next = current;
    const targets = conceptPaths(moved);
    for (const [index, path] of conceptPaths(file.path).entries()) {
      if (next.pages[path] === undefined) continue;
      next = renameIn(next, path, targets[index]);
      void persist(store.rename(path, targets[index]));
    }
    // What you decided names its concept: the name moves with the file.
    const usesPath = usesPathOf(moved);
    if (next.pages[usesPath] !== undefined) {
      const text = writeUses(readUses(next.pages[usesPath], moved), moved);
      if (text !== next.pages[usesPath]) {
        next = { ...next, pages: { ...next.pages, [usesPath]: text } };
        void persist(store.writePage(usesPath, text));
      }
    }
    commit(next);
    relink(next, current.pages, file.path, moved);
    setView({ kind: "concept", name: to });
    saveView(viewKey({ kind: "concept", name: to }));
  };

  /** Stops following a term: its files go to the trash. The sources stay as they are. */
  const deleteConcept = (name: string) => {
    const current = fresh.current;
    if (!current) return;
    const file = conceptFiles(current).find((entry) => entry.name === name);
    if (!file) return;
    let next = current;
    for (const path of conceptPaths(file.path)) {
      if (next.pages[path] === undefined) continue;
      next = removeFrom(next, path);
      void persist(store.remove(path));
    }
    commit(next);
    showView({ kind: "concepts" });
  };

  /** Changes what you decided on a concept's uses; a file with nothing left in it goes. */
  const changeUses = (path: string, change: (file: UsesFile) => UsesFile) => {
    const current = fresh.current;
    if (!current || current.pages[path] === undefined) return;
    markFormat(CONCEPTS_FORMAT);
    const latest = fresh.current ?? current;
    const usesPath = usesPathOf(path);
    const before = latest.pages[usesPath];
    const file = change(readUses(before, path));
    if (noUses(file)) {
      if (before === undefined) return;
      commit(removeFrom(latest, usesPath));
      void persist(store.remove(usesPath));
      return;
    }
    writeSource(usesPath, writeUses(file, path, before));
  };

  /** Changes what the assistant proposes for a concept; a file with nothing left goes. */
  const changeConceptNote = (
    path: string,
    change: (note: ConceptNote | null) => ConceptNote | null,
  ) => {
    const current = fresh.current;
    if (!current || current.pages[path] === undefined) return;
    const notePath = assistantPathOf(path);
    const before = current.pages[notePath];
    const next = change(before === undefined ? null : readConceptNote(before, path));
    if (!next || noConceptNote(next)) {
      if (before === undefined) return;
      commit(removeFrom(current, notePath));
      void persist(store.remove(notePath));
      return;
    }
    markFormat(CONCEPTS_FORMAT);
    writeSource(notePath, writeConceptNote(next, path));
  };

  /** Puts a highlight on the timeline, corrects it there, or takes it off. */
  const changeEvent = (itemPath: string, id: string, changes: EventChanges) => {
    if (changes.date || changes.people.length || changes.places.length)
      markFormat(TIMELINE_FORMAT);
    if (changes.topics.length) markTopicsFormat();
    changeHighlights(itemPath, (list) =>
      list.map((h) => {
        if (h.id !== id) return h;
        const {
          date: _date,
          event: _event,
          people: _people,
          places: _places,
          topics: _topics,
          ...rest
        } = h;
        void [_date, _event, _people, _places, _topics];
        return {
          ...rest,
          ...(changes.topics.length ? { topics: changes.topics } : {}),
          ...(changes.people.length ? { people: changes.people } : {}),
          ...(changes.places.length ? { places: changes.places } : {}),
          ...(changes.date ? { date: changes.date } : {}),
          ...(changes.date && changes.event ? { event: changes.event } : {}),
        };
      }),
    );
  };

  /** Says what a highlight does with another work, or corrects it. */
  const changeResponse = (itemPath: string, id: string, changes: ResponseChanges) => {
    if (changes.topics.length) markTopicsFormat();
    changeHighlights(itemPath, (list) =>
      list.map((h) => (h.id === id ? asResponse(h, changes) : h)),
    );
  };

  /** Saves the debate, as filtered, as Markdown or CSV. */
  const exportDebate = (kind: "markdown" | "csv", shown: Debate) => {
    const current = fresh.current;
    if (!current) return;
    const saved =
      kind === "csv"
        ? saveTextFile(`${current.name} debate.csv`, CSV, debateCsv(shown))
        : saveTextFile(
            `${current.name} debate.md`,
            MARKDOWN,
            debateMarkdown(shown, {
              title: t("Debate in {name}", { name: current.name }),
              does: (answer) => doesTo(answer.does, answer.to.who, answer.inPart),
              named: (link) =>
                `${t("Names {name}", { name: link.to.who })} · ${namedTimes(link.named.length)}`,
            }),
          );
    saved.catch((error: unknown) => setProblem(messageOf(error)));
  };

  /** Saves the whole timeline as CSV. */
  const exportTimeline = () => {
    const current = fresh.current;
    if (!current) return;
    saveTextFile(`${current.name} timeline.csv`, CSV, timelineCsv(timeline)).catch(
      (error: unknown) => setProblem(messageOf(error)),
    );
  };

  /** Puts a highlight on these topics. */
  const setHighlightTopics = (itemPath: string, id: string, names: string[]) => {
    if (names.length) markTopicsFormat();
    changeHighlights(itemPath, (list) =>
      list.map((h) => {
        if (h.id !== id) return h;
        const { topics: _before, ...rest } = h;
        void _before;
        return names.length ? { ...rest, topics: names } : rest;
      }),
    );
  };

  /** Saves the overview, as shown, as a Markdown table. */
  const exportOverview = (shown: OverviewSources) => {
    const current = fresh.current;
    if (!current) return;
    const text = overviewMarkdown(
      topics,
      topicOverview(current, items, topicNames),
      shown,
      {
        topic: t("Topic"),
        about: t("What it means"),
        papers: t("Papers"),
        other: t("Other"),
        onTopic: t("On topic"),
      },
    );
    saveTextFile(`${current.name} topics.md`, MARKDOWN, text).catch((error: unknown) =>
      setProblem(messageOf(error)),
    );
  };

  /** Saves the open topic's page as one Markdown file. */
  const exportTopic = (name: string) => {
    const current = fresh.current;
    if (!current) return;
    const file = topicFiles(current).find((entry) => entry.name === name) ?? null;
    const text = topicMarkdown(name, file, topicContents(current, items, name), {
      notes: t("Your notes on this topic"),
      sources: t("What your sources say"),
      notesAndThoughts: t("Notes and thoughts"),
      works: t("Works"),
      noHighlights: t("On this topic, without highlights yet."),
    });
    saveTextFile(`${name}.md`, MARKDOWN, text).catch((error: unknown) =>
      setProblem(messageOf(error)),
    );
  };

  /** Adds files pasted or dropped into notes to the binder's attachments folder. */
  const addAttachments = async (files: File[]): Promise<string[]> => {
    const paths: string[] = [];
    for (const file of files) {
      const current = fresh.current;
      if (!current) break;
      const stamp = new Date()
        .toISOString()
        .slice(0, 19)
        .replace("T", " ")
        .replace(/:/g, ".");
      const name = /^image\.\w+$/i.test(file.name)
        ? `Pasted image ${stamp}${file.name.slice(file.name.lastIndexOf("."))}`
        : file.name || `File ${stamp}`;
      const path = freeFilePath(current, ATTACHMENTS, name);
      try {
        await store.writeFile(path, file);
      } catch (error) {
        setProblem(messageOf(error));
        continue;
      }
      const latest = fresh.current ?? current;
      commit({ ...latest, files: [...(latest.files ?? []), path].sort() });
      paths.push(path);
    }
    if (paths.length) setFilesVersion((n) => n + 1);
    return paths;
  };

  const openFile = (path: string) =>
    void store.openFile(path).catch((error: unknown) => setProblem(messageOf(error)));

  // Keys: Cmd/Ctrl + N adds, Cmd/Ctrl + K searches, Cmd/Ctrl + F finds in the open item.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      // An open dialog comes first: nothing opens on top of it.
      const busy = document.querySelector("dialog[open]") !== null;
      if (key === "n" && !event.shiftKey) {
        event.preventDefault();
        if (!locked.current && !busy) setAdding(lastAddTab());
      } else if (key === "k" || (key === "f" && event.shiftKey)) {
        event.preventDefault();
        event.stopPropagation();
        const selection = window.getSelection()?.toString().trim() ?? "";
        setSearching(selection.includes("\n") ? "" : selection);
      } else if (key === "f" && reading) {
        event.preventDefault();
        event.stopPropagation();
        window.dispatchEvent(new Event("binder:find-in-source"));
      } else if (key === "f" && item) {
        event.preventDefault();
        event.stopPropagation();
        const selection = window.getSelection()?.toString().trim() ?? "";
        openFind(selection && !selection.includes("\n") ? selection : undefined);
      }
    };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // The find bar opens on request: from the keys, or from the search.
  useEffect(() => {
    const show = (event: Event) => {
      const { text, replace } = (
        event as CustomEvent<{ text?: string; replace?: boolean }>
      ).detail;
      setFinding((current) => ({
        text: text ?? current?.text ?? "",
        replace: Boolean(replace) || Boolean(current?.replace),
      }));
    };
    window.addEventListener("cursive:find", show);
    return () => window.removeEventListener("cursive:find", show);
  }, []);

  // The citation menu asks for the settings when Zotero isn't set up.
  useEffect(() => {
    const show = () => setSettings("sources");
    window.addEventListener("cursive:settings", show);
    return () => window.removeEventListener("cursive:settings", show);
  }, []);

  // Files dropped on the window, outside the notes, become items.
  const dropFiles = useRef<(files: File[]) => void>(() => {});
  useEffect(() => {
    dropFiles.current = (files) => void addFileItems(files);
  });
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) =>
      event.dataTransfer?.types.includes("Files") ?? false;
    const enter = (event: DragEvent) => {
      if (!hasFiles(event) || locked.current) return;
      depth += 1;
      setDropping(true);
    };
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDropping(false);
    };
    const over = (event: DragEvent) => {
      if (hasFiles(event) && !locked.current) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      depth = 0;
      setDropping(false);
      if (event.defaultPrevented || !hasFiles(event) || locked.current) return;
      event.preventDefault();
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length) dropFiles.current(files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, []);

  const pages = project?.pages;
  const files = project?.files;
  const pageList = useMemo(
    () =>
      linkablePages({ name: "", folders: [], pages: pages ?? {} }).filter(
        (p) => p.path !== BINDER_FILE && !isCompanionPath(p.path),
      ),
    [pages],
  );
  const index = useMemo(() => linkIndex(pages ?? {}), [pages]);
  const linkedFrom = useMemo(
    () => (pages && selected ? backlinks(pages, selected) : []),
    [pages, selected],
  );
  const fileSet = useMemo(() => new Set(files ?? []), [files]);
  /** Whether the reader opens a file: a source Binder reads, or an interview's transcript. */
  const opensInReader = (file: string) =>
    isTranscriptPath(file)
      ? Boolean(project && file in project.pages)
      : isReadable(file) && fileSet.has(file);
  // Charts: pictures in the attachments folder that hold their tables.
  const savePicture = async (path: string | null, name: string, svg: string) => {
    const picture = new File([svg], name, { type: "image/svg+xml" });
    if (path) {
      await store.writeFile(path, picture);
      setFilesVersion((n) => n + 1);
      return path;
    }
    return (await addAttachments([picture]))[0];
  };
  const saveChart = async (path: string | null, { svg, file }: ChartFiles) => {
    const name = `${fileNameFor(file) || t("Chart")}.chart.svg`;
    const made = await savePicture(path, name, svg);
    if (!made) throw new Error(t("The chart couldn’t be saved. Try again."));
    return made;
  };
  const chart = useChartHere({
    read: async (path) => {
      const bytes = await store.readBytes(path);
      if (!bytes) throw new Error(t("The chart couldn’t be read. Try again."));
      return new Uint8Array(bytes);
    },
    save: saveChart,
    onProblem: setProblem,
  });
  const [makeChart, editChart, chartChanged] = [
    chart?.make,
    chart?.edit,
    chart?.changed,
  ];
  // Molecules and reactions: pictures in the attachments folder that hold their drawing.
  const molecule = useMoleculeHere({
    read: async (path) => {
      const bytes = await store.readBytes(path);
      if (!bytes) throw new Error(t("The molecule couldn’t be read. Try again."));
      return new Uint8Array(bytes);
    },
    save: async (path, { svg, name }) => {
      const file = `${fileNameFor(name) || t("Molecule")}.molecule.svg`;
      const made = await savePicture(path, file, svg);
      if (!made) throw new Error(t("The molecule couldn’t be saved. Try again."));
      return made;
    },
    lookup: moleculeNames,
    onProblem: setProblem,
  });
  const [makeMolecule, editMolecule] = [molecule?.make, molecule?.edit];
  // Whether an assistant is set up to draft and check argument maps.
  const canAssist = !readOnly && modelFor(assistant) !== null;
  const docked = assistant.layout === "docked";
  const latest = useRef({ open, addNote, addAttachments, offerNew, openPlace });
  useEffect(() => {
    latest.current = { open, addNote, addAttachments, offerNew, openPlace };
  });
  const workspace = useMemo<Workspace>(
    () => ({
      pages: pageList,
      index,
      active: selected,
      openPage: (path) => latest.current.open(path),
      createPage: (title) => void latest.current.addNote(title),
      files: fileSet,
      filesVersion,
      fileUrl: (path) => store.fileUrl(path),
      openFile: (path) =>
        void store
          .openFile(path)
          .catch((error: unknown) => setProblem(messageOf(error))),
      addFiles: (added) => latest.current.addAttachments(added),
      canAddFiles: true,
      openWork: onOpenWork,
      charts:
        makeChart && editChart && chartChanged && !readOnly
          ? {
              create: async (start) => {
                const made = await makeChart(start);
                return (
                  made && {
                    path: made.path,
                    name: made.files.name,
                    sentence: made.files.sentence?.pieces,
                  }
                );
              },
              edit: async (path) => testedIn(await editChart(path)),
              // A binder doesn't say who else is in it.
              editing: () => null,
              changed: async (path, tables) => {
                const change = await chartChanged(path, tables);
                return (
                  change && {
                    ...change,
                    update: async () => testedIn(await change.update()),
                  }
                );
              },
            }
          : undefined,
      molecules:
        makeMolecule && editMolecule && !readOnly
          ? {
              create: async () => {
                const made = await makeMolecule();
                return made && { path: made.path, name: made.files.name };
              },
              edit: (path) => void editMolecule(path),
              editing: () => null,
            }
          : undefined,
      writing,
      // Argument maps in notes: a passage link opens the source there; Check asks the assistant.
      arguments: {
        openSource: (source) => {
          const href = argumentHref(source);
          if (href && selected) latest.current.openPlace(selected, href);
        },
        check: canAssist
          ? (argdown) => void chat.checkArgument(argdown, docked)
          : undefined,
      },
    }),
    [
      pageList,
      index,
      selected,
      fileSet,
      filesVersion,
      store,
      canAssist,
      chat,
      docked,
      writing,
      onOpenWork,
      makeChart,
      editChart,
      chartChanged,
      makeMolecule,
      editMolecule,
      readOnly,
    ],
  );
  // The notes next to a source: a claim's source is picked in the text, and opens there.
  const readingPath = reading?.path ?? null;
  const readerWorkspace = useMemo<Workspace>(
    () =>
      readingPath === null
        ? workspace
        : {
            ...workspace,
            arguments: {
              ...workspace.arguments,
              openSource: (source) => {
                const href = argumentHref(source);
                if (href) latest.current.openPlace(readingPath, href);
              },
              pickSource: ({ label, signal }) =>
                new Promise<string | null>((resolve) => {
                  const done = (source: string | null) => {
                    setLinking(null);
                    resolve(source);
                  };
                  signal.addEventListener("abort", () => done(null), { once: true });
                  setLinking({ label, resolve: done });
                }),
              pickHint: (label) =>
                t("Select the words in the text, then click Link to {label}.", {
                  label,
                }),
            },
          },
    [workspace, readingPath],
  );
  // Search: the binder as entries, in an index kept in memory.
  const searchFilters = useMemo<SearchFilterOptions>(
    () => ({
      kinds: [
        { value: "", label: t("Any kind") },
        ...KINDS.map((kind) => ({ value: kind.id, label: kindLabel(kind.id) })),
      ],
      statuses: [
        { value: "", label: t("Any status") },
        ...STATUSES.map((status) => ({
          value: status.id,
          label: statusLabel(status.id),
        })),
      ],
      tags: [...new Set(items.flatMap((entry) => entry.tags))].sort((a, b) =>
        a.localeCompare(b),
      ),
      years: items.some((entry) => entry.year),
    }),
    [items],
  );
  // The index on disk in the desktop app, the server's for a binder in your account in the
  // browser, else in memory.
  const searchEngine = useMemo(
    () =>
      store.searchIndex
        ? new IndexSearch(
            store.searchIndex,
            store.searchVectors && store.vectorSource
              ? new VectorMeaning(store.searchVectors, store.vectorSource)
              : undefined,
          )
        : store.searchServer
          ? new ServerSearch(store.searchServer, Date.now, store.searchMeaning)
          : new MemorySearch(),
    [store],
  );
  const [searchVersion, setSearchVersion] = useState(0);
  const searchEntriesNow = useMemo(
    () => (project ? searchEntries(project, textIndex) : []),
    [project, textIndex],
  );
  useEffect(() => {
    let current = true;
    void searchEngine.set(searchEntriesNow).then(() => {
      if (current) setSearchVersion((version) => version + 1);
    });
    return () => {
      current = false;
    };
  }, [searchEngine, searchEntriesNow]);

  // The text of every PDF and kept page, for search: read in the background.
  const readable = useMemo(() => (files ?? []).filter(isReadable), [files]);
  const indexed = useRef<TextIndex | null>(null);
  useEffect(() => {
    let cancelled = false;
    void updateIndex(
      store,
      readable,
      indexed.current,
      (index) => {
        if (cancelled) return;
        indexed.current = index;
        setTextIndex(index);
        latest.current.offerNew(index);
      },
      () => cancelled,
    ).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [store, readable, filesVersion]);

  const readingItem =
    reading && project
      ? (items.find((entry) => entry.path === reading.path) ?? null)
      : null;
  // An interview's recording, to play above its transcript.
  const recordingPath = readingItem?.recording ?? null;
  const [recordingUrl, setRecordingUrl] = useState<{
    path: string;
    url: string | null;
  } | null>(null);
  useEffect(() => {
    if (!recordingPath) return;
    let current = true;
    store.fileUrl(recordingPath).then(
      (url) => current && setRecordingUrl({ path: recordingPath, url }),
      () => current && setRecordingUrl({ path: recordingPath, url: null }),
    );
    return () => {
      current = false;
    };
  }, [store, recordingPath, filesVersion]);
  // A picture made in Automata or as a diagram shows on its item.
  const picturePath =
    item?.file && /\.(?:automata|figure)\.svg$/i.test(item.file) ? item.file : null;
  const [picture, setPicture] = useState<{ path: string; url: string | null } | null>(
    null,
  );
  useEffect(() => {
    if (!picturePath) return;
    let current = true;
    store.fileUrl(picturePath).then(
      (url) => current && setPicture({ path: picturePath, url }),
      () => current && setPicture({ path: picturePath, url: null }),
    );
    return () => {
      current = false;
    };
  }, [store, picturePath, filesVersion]);
  /** The highlights of an item, for the debate. */
  const highlightsOf = useCallback(
    (path: string) => readHighlights(pages?.[highlightsPathOf(path)]).highlights,
    [pages],
  );

  const marksSource =
    readingItem && project
      ? project.pages[highlightsPathOf(readingItem.path)]
      : undefined;
  const readingHighlights = useMemo(
    () => readHighlights(marksSource).highlights,
    [marksSource],
  );
  // Items with a proposal from the assistant, for the lists.
  const proposals = useMemo(() => {
    const found = new Set<string>();
    for (const [path, text] of Object.entries(pages ?? {})) {
      if (/\.assistant\.md$/i.test(path) && hasProposal(readAssistant(text).proposal))
        found.add(path.replace(/\.assistant\.md$/i, ".md"));
    }
    return found;
  }, [pages]);
  /** Names on the assistant's proposed events that may be someone in the binder. */
  const nameQuestions = (only?: Item): NameQuestion[] =>
    (only ? [only] : items).flatMap((entry) => {
      const written = project?.pages[assistantPathOf(entry.path)];
      if (written === undefined || !entry.assistant) return [];
      return nameNotes(readAssistant(written))
        .filter((n) => n.maybe)
        .map((n) => ({
          key: `${entry.path}:${n.kind}:${n.name}`,
          kind: n.kind,
          name: n.name,
          other: n.maybe!,
          ...(only ? {} : { source: entry.title }),
          onAnswer: (same: boolean) => answerName(entry, n.kind, n.name, same),
        }));
    });
  const proposedSource =
    readingItem && project
      ? project.pages[assistantPathOf(readingItem.path)]
      : undefined;
  const readingProposed = useMemo(() => {
    if (!proposedSource) return [];
    const note = readAssistant(proposedSource);
    return [
      ...proposedHighlights(note),
      ...proposedEvents(note),
      ...(hasDebate ? proposedResponses(note) : []),
    ];
  }, [proposedSource]);
  // A transcript is a Markdown file of the binder: the reader gets its text as bytes.
  const transcriptSource =
    readingItem?.file && isTranscriptPath(readingItem.file)
      ? project?.pages[readingItem.file]
      : undefined;
  const readBytes = useCallback(
    (path: string) =>
      isTranscriptPath(path)
        ? Promise.resolve(
            fresh.current && path in fresh.current.pages
              ? (new TextEncoder().encode(fresh.current.pages[path])
                  .buffer as ArrayBuffer)
              : null,
          )
        : store.readBytes(path),
    // A changed transcript is read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, transcriptSource],
  );
  /** Saves a PDF with the text recognized in it; its text is read again, for search and the assistant. */
  const saveRecognized = async (file: string, bytes: Uint8Array) => {
    if (!file) return;
    await store.writeFile(
      file,
      new Blob([bytes as BlobPart], { type: "application/pdf" }),
    );
    const known = indexed.current;
    if (known?.[file]) {
      const { [file]: _gone, ...rest } = known;
      void _gone;
      indexed.current = rest;
    }
    setFilesVersion((n) => n + 1);
  };

  // Scans and pictures get their text by themselves, in the background, on this device.
  const [recognizeOn, setRecognizeOn] = useState(loadRecognizeInBackground);
  const [recognition, setRecognition] = useState<RecognitionState>(IDLE);
  const [recognizer, setRecognizer] = useState<Recognizer | null>(null);
  const [textLanguages, setTextLanguages] = useState(
    () => loadTextLanguages() ?? defaultTextLanguages(),
  );
  /** The title of the item a file belongs to, for what is being recognized. */
  const recognizedName = (path: string) =>
    items.find((item) => item.file === path)?.title ??
    path.slice(path.lastIndexOf("/") + 1);
  // Our server reads them on Plus and Pro, for a binder in your account.
  const [recognizeServerOn, setRecognizeServerOn] = useState(loadRecognizeOnServer);
  const usagePlan = chatState.usage?.plan;
  const serverAllowed = usagePlan === "plus" || usagePlan === "pro";
  // Search by meaning, the same: on Plus and Pro, for a binder in your account.
  const [meaningOn, setMeaningOn] = useState(loadSearchByMeaning);
  // On a computer, the vectors file next to the index, signed in.
  const meaningHere = Boolean(
    store.searchMeaning || (store.searchVectors && store.vectorSource),
  );
  const searchesByMeaning =
    meaningHere && meaningOn && (usagePlan === undefined || serverAllowed);
  // Before the plan is known, the server is asked: it says no on Free.
  const readsOnServer =
    Boolean(store.recognizeOnServer) &&
    recognizeServerOn &&
    (usagePlan === undefined || serverAllowed);
  const recognizeWith = useRef({
    saveRecognized,
    markFormat,
    writeSource,
    readsOnServer,
  });
  useEffect(() => {
    recognizeWith.current = { saveRecognized, markFormat, writeSource, readsOnServer };
  });
  const canRecognize = recognizeOn && !readOnly && Boolean(project);
  useEffect(() => {
    if (!canRecognize) return;
    const next = new Recognizer({
      readBytes: (path) => store.readBytes(path),
      saveScan: (path, bytes) => recognizeWith.current.saveRecognized(path, bytes),
      savePicture: async (path, source) => {
        // Older Binders don't know these files: they'd show them as items.
        recognizeWith.current.markFormat(PICTURE_TEXT_FORMAT);
        recognizeWith.current.writeSource(path, source);
      },
      languages: () => loadTextLanguages() ?? defaultTextLanguages(),
      system: store.systemReader,
      server: store.recognizeOnServer
        ? async (path, hash) => {
            // Turned off in Settings: this device reads it.
            if (!recognizeWith.current.readsOnServer) throw new Error("off");
            await store.recognizeOnServer?.(path, hash);
          }
        : undefined,
    });
    const off = next.subscribe(setRecognition);
    setRecognizer(next);
    return () => {
      off();
      next.close();
      setRecognizer(null);
      setRecognition(IDLE);
    };
  }, [store, canRecognize]);
  useEffect(() => {
    if (!recognizer || !pages) return;
    let cancelled = false;
    void (
      store.fileHashes ? store.fileHashes().catch(() => null) : Promise.resolve(null)
    ).then((hashes) => {
      if (!cancelled)
        recognizer.update(
          recognizeTodo(
            files ?? [],
            textIndex,
            pages,
            hashes,
            recognizer.tried,
            (store.systemReader && systemReadsAll) || readsOnServer
              ? PICTURE_EXTENSIONS
              : DRAWN_PICTURES,
          ),
        );
    });
    return () => {
      cancelled = true;
    };
  }, [store, recognizer, files, pages, textIndex, readsOnServer]);

  const statusText = problem
    ? t("Not saved. {problem}", { problem })
    : (status?.text ?? SAVED[store.place]);
  // "Saved" and "Saved and synced" fade after a moment; what needs attention stays.
  const savedFaded = useFaded(
    statusText,
    !problem && (!status || status.done === true),
  );

  if (!project) {
    return (
      <AppLoading
        mark={<Mark className="size-[22px]" />}
        failed={Boolean(problem)}
        status={
          problem
            ? t("This binder can't be opened: {problem}", { problem })
            : t("Opening your binder…")
        }
      >
        {problem && onSwitchBinder && (
          <button
            type="button"
            onClick={onSwitchBinder}
            className="h-8 rounded-md border bg-background px-3 text-[13px] font-medium hover:bg-muted"
          >
            {t("All binders")}
          </button>
        )}
      </AppLoading>
    );
  }

  if (info.format > FORMAT) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="max-w-sm">
          <p className="text-sm">{t("This binder was made with a newer Binder.")}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("Update Binder to open it. Nothing in the binder was changed.")}
          </p>
          {onSwitchBinder && (
            <button
              type="button"
              onClick={onSwitchBinder}
              className="mt-3 h-8 rounded-md border bg-background px-3 text-[13px] font-medium hover:bg-muted"
            >
              {t("All binders")}
            </button>
          )}
        </div>
      </div>
    );
  }

  const whereOf = (entry: Item): Whereabouts => {
    const names = looked?.where.get(entry.path);
    const mine = names && ownOf(entry);
    return {
      names: names && !mine ? formatList(names) : "",
      zotero: readPlace(entry.path)?.kind === "zotero",
      onAdd: names && !mine ? () => void addOutside(entry) : undefined,
      adding: isArriving(entry.path),
    };
  };
  // A list that looks further offers the tags and topics of every place it looks in.
  const lookedItems = list && looked && outside ? outside.itemsOf(list) : null;
  const allOf = (own: string[], more: (entry: Item) => string[]) =>
    lookedItems && [...new Set([...own, ...lookedItems.flatMap(more)])].sort(byName);
  const outsideTags = allOf(
    tags.map((entry) => entry.tag),
    (entry) => entry.tags,
  );
  const outsideTopics = allOf(topicNames, (entry) => entry.topics);
  const position = (() => {
    if (!item) return null;
    const at = shown.findIndex((entry) => entry.path === item.path);
    return at < 0 ? null : { index: at, total: shown.length };
  })();
  const step = (by: number) => {
    if (!position) return undefined;
    const target = shown[position.index + by];
    return target ? () => open(target.path) : undefined;
  };

  const title = viewTitle(view);
  // A view with nothing in it: a drawing, a few words and, in the inbox, the way to fill it.
  // Inbox and Notes start empty, so they get a drawing; filters and tags keep their icon.
  const emptyView = (
    <EmptyState
      illustration={
        view.kind === "inbox"
          ? "plant"
          : view.kind === "reading"
            ? "lamp"
            : view.kind === "notes"
              ? "pages"
              : undefined
      }
      icon={view.kind === "list" ? <ListFilter aria-hidden /> : <Tag aria-hidden />}
      title={
        view.kind === "inbox"
          ? t("Inbox is empty")
          : view.kind === "reading"
            ? t("Nothing to read yet")
            : view.kind === "notes"
              ? t("No notes yet")
              : view.kind === "list"
                ? t("No items match")
                : t("No items with this tag")
      }
    >
      {view.kind === "inbox" && !readOnly && (
        <button
          type="button"
          className={PRIMARY_BUTTON}
          onClick={() => setAdding(lastAddTab())}
        >
          {t("Add to binder")}
        </button>
      )}
    </EmptyState>
  );

  const assistantNote = (entry: Item | null) => {
    const written = entry ? project.pages[assistantPathOf(entry.path)] : undefined;
    if (written === undefined) return null;
    const note = readAssistant(written);
    // A file that only remembers what you dismissed has nothing to show.
    return isSpent(note) ? null : note;
  };
  const itemNote = assistantNote(item);
  const assistantPanel = item && !isOwnWriting(item.kind) && (
    <AssistantPanel
      key={item.path}
      item={item}
      note={itemNote}
      availability={
        !item.assistant
          ? "item-off"
          : mayRead(item, project) && fileSet.has(item.file ?? "")
            ? "ready"
            : "unavailable"
      }
      receiver={receiverOf(assistant, signedIn)}
      running={runs.state.running?.path === item.path ? runs.state.running.step : null}
      queued={runs.state.queued.includes(item.path)}
      error={runs.state.errors[item.path] ?? null}
      message={runs.state.notes[item.path] ?? null}
      onAsk={() => runs.ask([item.path])}
      onStop={runs.stop}
      onDismissMessage={() => runs.dismiss(item.path)}
      onAccept={(proposal) => acceptProposal(item, proposal)}
      onDismissProposal={() =>
        changeAssistant(item.path, (note) => ({ ...note, proposal: {} }))
      }
      onTakeOver={(part) => takeOver(item, part)}
      onDismissPart={(part) =>
        changeAssistant(item.path, (note) => withPart(note, part, ""))
      }
      onRead={
        item.file && opensInReader(item.file) ? () => readSource(item.path) : undefined
      }
      onItemAssistant={(on) =>
        changeItem(item.path, { assistant: on ? null : "false" })
      }
      readOnly={Boolean(readOnly)}
    />
  );

  const itemLookup = item ? lookupOf(item.doi) : null;
  const relatedId = item && store.related ? relatedIdOf(item) : null;
  const relatedShown = related && relatedId !== null && item !== null;
  const itemDoi = itemLookup?.kind === "doi" ? itemLookup.id : null;
  // An interview made by Rapport names its recording there.
  const rapportId =
    item?.kind === "interview" && project
      ? readTranscript(project.pages[transcriptPathOf(item.path)]).rapport
      : undefined;
  const itemNotice = item && notices.marked(item);
  const itemBinders = item ? links.binders(item) : [];
  const backLabel = board
    ? t("Back to the board")
    : charted
      ? t("Back to the chart")
      : t("Back to {title}", { title });
  const itemView = item && source !== null && (
    <div className="contents" onClickCapture={(event) => followPlace(event, item.path)}>
      <ItemView
        item={item}
        title={readPage(source).title}
        opened={opened}
        textLanguage={
          hasConceptAuthors && item.file && textIndex?.[item.file]
            ? languageOfPages(textIndex[item.file].pages)
            : undefined
        }
        position={alone ? null : position}
        onPrevious={step(-1)}
        onNext={step(1)}
        onBack={() => open(null)}
        alone={charted}
        backLabel={backLabel}
        onTitle={(next) => {
          const latestSource = fresh.current?.pages[item.path];
          if (latestSource === undefined) return;
          writeSource(item.path, writePage({ ...readPage(latestSource), title: next }));
        }}
        onTitleDone={() => void syncFileName()}
        onChange={(changes) => changeItem(item.path, changes)}
        people={peopleNames.length || placeNames.length ? peopleNames : undefined}
        places={peopleNames.length || placeNames.length ? placeNames : undefined}
        onOpenName={(kind, name) => showView({ kind, name })}
        onMarkdown={(markdown) => {
          const latestSource = fresh.current?.pages[item.path];
          if (latestSource === undefined) return;
          writeSource(item.path, writePage({ ...readPage(latestSource), markdown }));
        }}
        onOpenFile={openFile}
        highlights={
          readHighlights(project?.pages[highlightsPathOf(item.path)]).highlights.length
        }
        onOpenLink={openExternal}
        onRelated={
          relatedId
            ? () => {
                if (!related) chat.hide();
                setRelated(!related);
              }
            : undefined
        }
        relatedOpen={relatedShown}
        onRead={
          item.file && opensInReader(item.file)
            ? () => readSource(item.path)
            : undefined
        }
        onKeep={
          !readOnly &&
          store.fetchWeb &&
          item.url &&
          !item.file &&
          !sourceIdOf(item.url) &&
          /^https?:\/\//i.test(item.url)
            ? () => void keepWebPage(item)
            : undefined
        }
        keeping={keeping}
        onFindPdf={
          !readOnly && store.openAccessPdfs && store.download && itemDoi && !item.file
            ? () => void findFreePdf(item.path, itemDoi)
            : undefined
        }
        findingPdf={findingPdf.has(item.path)}
        onFindScan={
          !readOnly &&
          store.sources &&
          !item.file &&
          sourceIdOf(item.url) &&
          isOpenRights(rightsOf(item.rights))
            ? () => void findScan(item)
            : undefined
        }
        gettingScan={gettingScan.has(item.path)}
        scanProblem={scanProblems.get(item.path)}
        noFreePdf={Boolean(itemDoi && noFreePdf.has(itemDoi.toLowerCase()))}
        onChooseFile={
          !readOnly && takesFile(item.kind) ? () => void chooseFile(item) : undefined
        }
        onDropFile={
          !readOnly && takesFile(item.kind) ? (file) => giveFile(item, file) : undefined
        }
        onFileFromZotero={
          !readOnly && takesFile(item.kind) && item.zotero && !item.file
            ? () => void fileFromZotero(item)
            : undefined
        }
        gettingFile={gettingFile === item.path}
        onRemoveFile={
          !readOnly && takesFile(item.kind) && item.file
            ? () => setFileChange({ item, replaceWith: null })
            : undefined
        }
        notice={
          <>
            {itemNotice && (
              <div className="mb-3.5">
                <NoticeBanner
                  notice={itemNotice}
                  onKnown={() => notices.setKnown(itemNotice, true)}
                  onOpen={openExternal}
                />
              </div>
            )}
            {itemBinders.length > 0 && <LinkedBanner binders={itemBinders} />}
          </>
        }
        otherNotes={
          elsewhere &&
          itemBinders.length > 0 && (
            <OtherNotes
              key={`notes:${item.path}`}
              elsewhere={elsewhere}
              item={item}
              binders={itemBinders}
            />
          )
        }
        onAlsoUse={
          mover && elsewhere && !readOnly && !isOwnWriting(item.kind)
            ? () => setAlsoUsing(item)
            : undefined
        }
        onDelete={() => setDeleting(item)}
        onMove={mover && !readOnly ? () => setMoving({ item }) : undefined}
        moveBar={
          fromRapport && !readOnly && item.kind === "interview"
            ? {
                latest: latestBinder?.name ?? null,
                onLatest: () =>
                  latestBinder && setMoving({ item, chosen: latestBinder }),
                onOther: () => setMoving({ item }),
              }
            : undefined
        }
        onListen={
          item.recording && item.file && opensInReader(item.file)
            ? () => readSource(item.path)
            : undefined
        }
        picture={picturePath && picture?.path === picturePath ? picture.url : null}
        onOpenWork={
          onOpenWork && !readOnly && item.file && madeIn(item.file)
            ? () => onOpenWork(item.file!)
            : undefined
        }
        onEditInRapport={
          rapportId && onOpenPage
            ? () => onOpenPage(`/rapport/recordings/${encodeURIComponent(rapportId)}`)
            : undefined
        }
        readOnly={Boolean(readOnly)}
        addedBy={item.addedBy && item.addedBy !== me ? item.addedBy : undefined}
        addedByPerson={people?.find((person) => person.name === item.addedBy)}
        assistant={assistantPanel}
        topics={topicNames}
        onOpenTopic={(name) => showView({ kind: "topic", name })}
        backlinks={linkedFrom}
        focusRef={focusEditor}
        focusEndRef={focusEditorEnd}
        titleRef={titleInput}
      />
    </div>
  );

  const outsideNames = (outsideItem && looked?.where.get(outsideItem.path)) ?? [];
  const outsidePlace = outsideItem && readPlace(outsideItem.path);
  const outsideHere = outsideItem && ownOf(outsideItem);
  const outsideView = outsideItem && elsewhere && (
    <ElsewhereView
      item={outsideItem}
      names={outsideNames}
      shared={
        outsidePlace?.kind === "binder" &&
        Boolean(
          outside?.binders?.find((binder) => binder.id === outsidePlace.id)?.sharedBy,
        )
      }
      elsewhere={elsewhere}
      adding={isArriving(outsideItem.path)}
      onAdd={() => void addOutside(outsideItem)}
      onOpenHere={outsideHere ? () => showItem(outsideHere.path) : undefined}
      onRead={setReadingOutside}
      onOpenLink={openExternal}
      onBack={() => open(null)}
      backLabel={backLabel}
      alone={charted}
    />
  );
  const outsideReader = readingOutside &&
    elsewhere &&
    readingOutside.path === outsideItem?.path && (
      <ElsewhereReader
        source={readingOutside}
        title={outsideItem.title}
        name={outsideNames[0] ?? ""}
        elsewhere={elsewhere}
        actions={
          <AddHere
            adding={isArriving(outsideItem.path)}
            onAdd={() => void addOutside(outsideItem)}
            onOpenHere={outsideHere ? () => showItem(outsideHere.path) : undefined}
          />
        }
        onBack={() => setReadingOutside(null)}
      />
    );

  const checkedLine = list && looked && outside && !readingOutside && !reading && (
    <CheckedLine checked={outside.checked(list)} />
  );

  const assistantProps: AssistantProps = {
    chat,
    openItem: readingItem ?? item,
    source: sourceInfo(assistant, signedIn, chatState.usage, ownReady(assistant), ai),
    onOpenQuote: (card) =>
      readSource(card.path, {
        page: card.page,
        highlight: null,
        find: null,
        passage: quoteWords(card.quote),
      }),
    onOpenItem: showItem,
    onSettings: () => setSettings("assistant"),
    onLayout: (next) => saveAssistant({ ...assistantSnapshot(), layout: next }),
    reading: {
      state: runs.state,
      titleOf: (path) =>
        items.find((entry) => entry.path === path)?.title ?? t("a source"),
      onStop: runs.stop,
    },
  };
  const askButton = (
    <AskAssistantButton
      chat={chat}
      docked={docked}
      readingPath={readingItem?.path ?? null}
    />
  );

  /** What the reader needs to mark responses: found when it is asked for, in the open source only. */
  const responding: Responding | undefined = (() => {
    if (!hasDebate || !project || !readingItem) return undefined;
    const works = worksOf(items, authors);
    const from = works.find((work) => work.path === readingItem.path) ?? null;
    return {
      from,
      works,
      find: workFinder(project, works),
      suggest: (text) =>
        from &&
        suggestWork(
          conceptSources(project, [readingItem], textIndex)[0] ?? null,
          from,
          works,
          nameIndexOf(authors, peopleNames),
          text,
        ),
      citation: (page, ref) => citedPlace(readingItem, { page, ref }),
      onChange: (id, changes) => changeResponse(readingItem.path, id, changes),
      onKeepAs: (id, changes) => {
        if (changes.topics.length) markTopicsFormat();
        keepProposed(readingItem, [id], (h) => asResponse(h, changes));
      },
    };
  })();

  const readingNotice = readingItem && notices.marked(readingItem);
  const readingBinders = readingItem ? links.binders(readingItem) : [];
  const reader = readingItem && readingItem.file && reading && (
    <Reader
      key={readingItem.file}
      title={readingItem.title}
      file={readingItem.file}
      readBytes={readBytes}
      recording={
        recordingPath && recordingUrl?.path === recordingPath ? recordingUrl.url : null
      }
      highlights={readingHighlights}
      numbering={readerNumbering(readingItem)}
      onAddHighlight={(added) =>
        changeHighlights(readingItem.path, (list) => [
          ...list,
          { ...added, id: newHighlightId(list.map((h) => h.id)) },
        ])
      }
      onChangeHighlight={(id, category) =>
        changeHighlights(readingItem.path, (list) =>
          list.map((h) => {
            if (h.id !== id) return h;
            // What it does with another work goes with the category.
            const { response: _response, ...rest } = h;
            void _response;
            return { ...rest, category };
          }),
        )
      }
      responding={responding}
      onRemoveHighlight={(id) =>
        changeHighlights(readingItem.path, (list) => list.filter((h) => h.id !== id))
      }
      topics={topicNames}
      onHighlightTopics={(id, names) => setHighlightTopics(readingItem.path, id, names)}
      onOpenTopic={(name) => showView({ kind: "topic", name })}
      people={peopleNames}
      places={placeNames}
      citation={(h) => citedPlace(readingItem, h)}
      onHighlightEvent={(id, changes) => changeEvent(readingItem.path, id, changes)}
      onOpenName={(kind, name) => showView({ kind, name })}
      nameQuestions={readingItem && !readOnly ? nameQuestions(readingItem) : []}
      proposed={readingProposed}
      onKeepProposed={(ids) => keepProposed(readingItem, ids)}
      onDismissProposed={(id) => dismissProposed(readingItem, id)}
      quoteOf={(highlight) => quoteOf(readingItem, highlight)}
      onSaveFile={(bytes) => saveRecognized(readingItem.file ?? "", bytes)}
      recognizesScans={canRecognize}
      scanReadOnServer={Boolean(
        readingItem.file &&
        isPdf(readingItem.file) &&
        readExtract(project.pages[extractPathOf(readingItem.file)] ?? "")?.pages,
      )}
      onAddToNotes={(highlight) => {
        const editor = notesEditor.current;
        if (!editor) return;
        // Empty notes get the quote in place of their empty line.
        const end = editor.state.doc.content.size;
        editor
          .chain()
          .insertContentAt(
            editor.isEmpty ? { from: 0, to: end } : end,
            quoteOf(readingItem, highlight).html,
          )
          .focus("end")
          .run();
      }}
      target={reading.target}
      notice={
        <>
          {readingNotice && (
            <div
              className="reader-notice"
              data-tone={readingNotice.kind === "retracted" ? "bad" : "warn"}
              role="status"
            >
              <CircleAlert className="size-4 flex-none" aria-hidden />
              <span className="min-w-0 flex-1">{noticeSentence(readingNotice)}</span>
              {readingNotice.notice && (
                <NoticeLink notice={readingNotice} onOpen={openExternal} />
              )}
            </div>
          )}
          {checkedFrom && reading.target.passage && (
            <div className="reader-notice" role="status">
              <BookOpenCheck className="size-4 flex-none" />
              <span className="min-w-0 flex-1">
                {t(
                  "From the citation check in {app}. The marked passage is the one the check went by. Read around it before you change your text.",
                  { app: checkedFrom },
                )}
              </span>
              <button
                type="button"
                className="grid size-6 flex-none place-items-center rounded-md hover:bg-muted hover:text-foreground"
                aria-label={t("Close")}
                onClick={() => setCheckedFrom(null)}
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}
        </>
      }
      actions={askButton}
      readOnly={Boolean(readOnly)}
      onAsk={(selected) => {
        chat.openMenu(
          { path: readingItem.path, text: selected.text, page: selected.page },
          { left: selected.left, top: selected.top },
        );
      }}
      linking={linking?.label ?? null}
      onLink={(selected) => linking?.resolve(passageSource(readingItem, selected))}
      onMapArgument={(selected) =>
        canAssist
          ? void chat.mapArgument({ path: readingItem.path, ...selected }, docked)
          : mapArgument(readingItem, selected)
      }
      onBack={() => setReading(null)}
      backLabel={t("Back to the item")}
      highlightsNote={
        readingBinders.length > 0
          ? t(
              "Highlights stay the same in {binders} too. The topics on them are this binder's own.",
              { binders: formatList(readingBinders.map((binder) => binder.name)) },
            )
          : undefined
      }
      notes={
        <div
          className="reader-notes-page"
          onClickCapture={(event) => followPlace(event, readingItem.path)}
        >
          <WorkspaceProvider value={readerWorkspace}>
            <Editor
              key={`${readingItem.path}:${opened}`}
              markdown={readingItem.markdown}
              readOnly={Boolean(readOnly)}
              editorRef={notesEditor}
              onChange={(change) => {
                const latestSource = fresh.current?.pages[readingItem.path];
                if (latestSource === undefined) return;
                writeSource(
                  readingItem.path,
                  writePage({ ...readPage(latestSource), markdown: change.markdown }),
                );
              }}
            />
          </WorkspaceProvider>
        </div>
      }
    />
  );

  const topicFile =
    topic?.path && project.pages[topic.path] !== undefined
      ? (topicFiles({
          ...project,
          pages: { [topic.path]: project.pages[topic.path] },
        })[0] ?? null)
      : null;
  const topicPage = topic && (
    <TopicPage
      key={topic.name}
      name={topic.name}
      focus={topicFocus}
      file={topicFile}
      contents={topicContents(project, items, topic.name)}
      topics={topicNames}
      readOnly={Boolean(readOnly)}
      opened={opened}
      start={
        <button
          type="button"
          className="menu-button"
          aria-label={t("Show the sidebar")}
          onClick={() => setNavOpen(true)}
        >
          <PanelLeft className="size-4" aria-hidden />
        </button>
      }
      end={
        <>
          {share}
          <button
            type="button"
            className={HEADER_BUTTON}
            disabled={chatState.topic === topic.name && chat.working}
            onClick={() => void chat.askAboutTopic(topic.name, docked)}
          >
            <Sparkles className="size-3.5 text-tint" aria-hidden />
            {t("Ask about {topic}", { topic: topic.name })}
          </button>
          {account}
        </>
      }
      onAbout={(about) => writeTopic(topic.name, { about })}
      groups={[...new Set(topics.map((entry) => entry.group).filter(Boolean))]}
      onGroup={(group) => groupTopic(topic.name, group)}
      onMarkdown={(markdown) => writeTopic(topic.name, { markdown })}
      editorRef={topicEditor}
      quoteOf={(entry, highlight) =>
        quoteOf(entry, highlight, topic.path ? parentOf(topic.path) : TOPICS)
      }
      onOpenItem={showItem}
      canRead={(entry) =>
        Boolean(entry.file && isReadable(entry.file) && fileSet.has(entry.file))
      }
      onRead={(entry, highlight) =>
        readSource(entry.path, {
          page: highlight?.page ?? null,
          highlight: highlight?.id ?? null,
          find: null,
          passage: null,
        })
      }
      onHighlightTopics={(entry, id, names) =>
        setHighlightTopics(entry.path, id, names)
      }
      onOpenTopic={(name) => showView({ kind: "topic", name })}
      onExport={() => exportTopic(topic.name)}
      onRename={(wanted) => renameTopic(topic.name, wanted)}
      onDelete={() => setDeletingTopic(topic.name)}
      onClickCapture={(event) =>
        followPlace(event, topic.path ?? topicPathFor(topic.name))
      }
    />
  );

  const menuButton = (
    <button
      type="button"
      className="menu-button"
      aria-label={t("Show the sidebar")}
      onClick={() => setNavOpen(true)}
    >
      <PanelLeft className="size-4" aria-hidden />
    </button>
  );
  const suggestionWorks = suggestionSources(items);
  const plan = chatState.usage?.plan;
  const suggestionsLocked =
    plan === "free" || plan === "plus" || (plan === undefined && suggestionsRefused);
  const suggestionsPage = view.kind === "suggestions" && store.suggestions && (
    <SuggestionsPage
      sources={suggestionWorks.length}
      locked={suggestionsLocked}
      load={async (refresh) => {
        const key = sourcesKey(suggestionWorks);
        const kept = refresh ? null : keptSuggestions(key);
        if (kept) return kept;
        const answer = await store.suggestions!({ works: suggestionWorks });
        keepSuggestions(key, answer);
        return answer;
      }}
      inBinder={(paper) => paperInBinder(items, paper)}
      hidden={new Set(hiddenSuggestions(project.pages[BINDER_FILE]))}
      onAdd={(paper) => addPaper(paper, false)}
      onHide={hideSuggestion}
      onPlans={onPlans}
      onOpenLink={openExternal}
      onLocked={() => setSuggestionsRefused(true)}
      start={menuButton}
      end={
        <>
          {share}
          {askButton}
          {account}
        </>
      }
      readOnly={Boolean(readOnly)}
    />
  );
  const referencesPage = view.kind === "references" && store.paperNotices && (
    <ReferencesPage
      rows={referenceRows(works, notices, versions)}
      notices={notices}
      versions={versions}
      onUse={
        readOnly
          ? undefined
          : (uses) =>
              uses.forEach(({ work, proposal }) =>
                changeItem(work.id, changesFor(proposal)),
              )
      }
      onOpenItem={showItem}
      onOpenLink={openExternal}
      start={menuButton}
      end={
        <>
          {share}
          {askButton}
          {account}
        </>
      }
    />
  );
  const overview = view.kind === "topics" && (
    <TopicsOverview
      topics={topics}
      rows={topicOverview(project, items, topicNames)}
      readOnly={Boolean(readOnly)}
      onGroup={groupTopic}
      start={menuButton}
      end={
        <>
          {share}
          {askButton}
          {account}
        </>
      }
      onOpenTopic={(name, source) => {
        showView({ kind: "topic", name });
        if (source) setTopicFocus(source);
      }}
      onOpenItem={showItem}
      onExport={exportOverview}
    />
  );

  /** Sources the assistant may read for events and hasn't yet. */
  const eventsPending =
    project && !readOnly
      ? items.filter((entry) => {
          if (isOwnWriting(entry.kind) || !mayRead(entry, project)) return false;
          if (!fileSet.has(entry.file ?? "")) return false;
          const written = project.pages[assistantPathOf(entry.path)];
          return written === undefined || !readAssistant(written).eventsRead;
        })
      : [];
  const eventsLeft =
    runs.state.queued.filter((key) => key.startsWith(EVENTS_RUN)).length +
    (runs.state.running?.path.startsWith(EVENTS_RUN) ? 1 : 0);
  const eventFinder: EventFinder | undefined =
    project &&
    !readOnly &&
    readBinderInfo(project).assistant &&
    canRun(assistant, signedIn)
      ? {
          pending: eventsPending.length,
          running: eventsLeft
            ? {
                done: Math.max(0, eventBatch - eventsLeft),
                total: Math.max(eventBatch, eventsLeft),
              }
            : null,
          receiver: receiverOf(assistant, signedIn),
          onFind: () => {
            setEventBatch(eventsPending.length);
            runs.ask(eventsPending.map((entry) => EVENTS_RUN + entry.path));
          },
          onStop: runs.stop,
        }
      : undefined;
  /** Keeps every event the assistant proposes, in every source. */
  const keepAllEvents = () => {
    const bySource = new Map<string, Item>();
    for (const entry of timelineShown)
      if (entry.proposed) bySource.set(entry.item.path, entry.item);
    for (const entry of bySource.values())
      keepProposed(
        entry,
        timelineShown
          .filter((e) => e.proposed && e.item.path === entry.path)
          .map((e) => e.highlight!.id),
      );
  };

  const entryActions: EntryActions = {
    people: peopleNames,
    places: placeNames,
    topics: topicNames,
    readOnly: Boolean(readOnly),
    onOpen: (entry: TimelineEntry) =>
      entry.highlight &&
      entry.item.file &&
      opensInReader(entry.item.file) &&
      fileSet.has(entry.item.file)
        ? readSource(entry.item.path, {
            page: entry.highlight.page,
            highlight: entry.highlight.id,
            find: null,
            passage: null,
          })
        : showItem(entry.item.path),
    onOpenName: (kind, name) =>
      showView(kind === "topic" ? { kind: "topic", name } : { kind, name }),
    onEdit: (entry, changes) =>
      entry.highlight && changeEvent(entry.item.path, entry.highlight.id, changes),
    onKeepProposed: (entry) =>
      entry.highlight && keepProposed(entry.item, [entry.highlight.id]),
    onDismissProposed: (entry) =>
      entry.highlight && dismissProposed(entry.item, entry.highlight.id),
  };
  const timelinePage = (view.kind === "timeline" ||
    view.kind === "people" ||
    view.kind === "places") && (
    <TimelinePage
      tab={view.kind}
      onTab={(tab) => showView({ kind: tab })}
      entries={timelineShown}
      people={
        // Someone who only wrote a source has their page under Authors.
        hasConceptAuthors
          ? timelinePeople.filter(
              (entry) =>
                entry.sources > 0 ||
                entry.highlights > 0 ||
                !authorNames.includes(entry.name),
            )
          : timelinePeople
      }
      places={places}
      topics={topicNames}
      actions={entryActions}
      onNew={readOnly ? () => undefined : newEntity}
      onExport={exportTimeline}
      questions={readOnly ? [] : nameQuestions()}
      finder={eventFinder}
      onKeepAll={readOnly ? undefined : keepAllEvents}
      onAsk={() => void chat.askAbout({ kind: "timeline" }, docked)}
      start={menuButton}
      end={
        <>
          {share}
          {account}
        </>
      }
    />
  );
  const conceptsPage = view.kind === "concepts" && (
    <ConceptsPage
      binder={project?.name ?? ""}
      concepts={concepts}
      summaries={conceptSummaries}
      progress={allConcepts}
      sources={conceptSourcesNow.length}
      readOnly={Boolean(readOnly)}
      onOpen={(name) => showView({ kind: "concept", name })}
      onTrack={() => setTracking({ concept: null })}
      start={menuButton}
      end={
        <>
          {share}
          {account}
        </>
      }
    />
  );
  const conceptActions: ConceptActions = {
    readOnly: Boolean(readOnly),
    onOpenUse: (use) =>
      opensInReader(use.source.file) && fileSet.has(use.source.file)
        ? readSource(use.source.item.path, {
            page: use.page,
            highlight: null,
            find: null,
            passage: quoteWords(use.sentence),
          })
        : showItem(use.source.item.path),
    onOpenItem: showItem,
    onLeaveOut: (use, out) =>
      concept &&
      changeUses(concept.path, (file) =>
        withLeftOut(file, { ...use, file: use.source.file }, out),
      ),
    onSetDate: (path, dated) => changeItem(path, { dated }),
    onSense: (use, sense) =>
      concept &&
      changeUses(concept.path, (file) =>
        withSense(file, { ...use, file: use.source.file }, sense),
      ),
    onAddSense: (name) =>
      concept && changeUses(concept.path, (file) => addSense(file, name)),
    onChangeSense: (name, changes) =>
      concept && changeUses(concept.path, (file) => changeSense(file, name, changes)),
    onRemoveSense: (name) =>
      concept && changeUses(concept.path, (file) => removeSense(file, name)),
    onKeepSense: (sense) => {
      if (!concept) return;
      changeUses(concept.path, (file) => {
        let next = addSense(file, sense.name, sense.about);
        if (!next.senses.some((entry) => entry.name === sense.name)) return file;
        for (const example of sense.examples)
          next = withSense(
            next,
            { ...example, key: proposalKey(example), otherWords: false },
            sense.name,
          );
        return next;
      });
      changeConceptNote(
        concept.path,
        (note) => note && withoutProposedSense(note, sense.name),
      );
    },
    onDismissSense: (name) =>
      concept &&
      changeConceptNote(
        concept.path,
        (note) => note && withoutProposedSense(note, name),
      ),
    onKeepUses: (uses) => {
      if (!concept) return;
      changeUses(concept.path, (file) =>
        uses.reduce(
          (next, use) =>
            use.proposed
              ? withSense(next, { ...use, file: use.source.file }, use.proposed.sense)
              : next,
          file,
        ),
      );
      changeConceptNote(
        concept.path,
        (note) =>
          note && uses.reduce((next, use) => withoutProposedUse(next, use.key), note),
      );
    },
    onDismissUse: (use) => {
      if (!concept) return;
      // Not proposed again: the uses file remembers.
      changeUses(concept.path, (file) => ({
        ...file,
        dismissed: file.dismissed.includes(use.key)
          ? file.dismissed
          : [...file.dismissed, use.key],
      }));
      changeConceptNote(
        concept.path,
        (note) => note && withoutProposedUse(note, use.key),
      );
    },
    onTakeNote: (kind) => {
      if (!concept || !conceptNote?.[kind].length) return;
      const text = noteMarkdown(conceptNote[kind], concept.path);
      writeConcept(concept.name, {
        markdown: `${concept.markdown.trimEnd()}${concept.markdown.trim() ? "\n\n" : ""}${text}\n`,
      });
      setOpened((n) => n + 1);
      changeConceptNote(concept.path, (note) => note && { ...note, [kind]: [] });
    },
    onDismissNote: (kind) =>
      concept &&
      changeConceptNote(concept.path, (note) => note && { ...note, [kind]: [] }),
    onOpenPlace: ({ file, page, quote }) => {
      const owner = items.find((entry) => entry.file === file);
      if (!owner) return;
      if (opensInReader(file) && fileSet.has(file))
        readSource(owner.path, {
          page,
          highlight: null,
          find: null,
          passage: quoteWords(quote),
        });
      else showItem(owner.path);
    },
    onExport: (kind) => {
      if (!concept || !conceptFound.uses) return;
      (kind === "csv"
        ? saveTextFile(
            `${concept.name}.csv`,
            CSV,
            conceptCsv(conceptFound.uses, hasConceptAuthors ? AUTHOR_CELLS : []),
          )
        : saveTextFile(
            `${concept.name}.md`,
            MARKDOWN,
            conceptMarkdown(
              concept,
              decided,
              conceptFound.uses,
              (conceptColumns ?? []).map(authorLine),
            ),
          )
      ).catch((error: unknown) => setProblem(messageOf(error)));
    },
  };
  const conceptRunning =
    concept && runs.state.running?.path.startsWith(CONCEPT_RUN)
      ? runs.state.running
      : null;
  const conceptKeys = concept
    ? (["senses", "sort", "other", "change", "differ"] as const).map(
        (kind) => `${CONCEPT_RUN}${kind}:${concept.path}`,
      )
    : [];
  const conceptRunKey = conceptKeys.find((key) => key === conceptRunning?.path);
  const conceptSaid = conceptKeys.find(
    (key) => runs.state.errors[key] ?? runs.state.notes[key],
  );
  const conceptAssistant: ConceptAssistant | undefined =
    concept &&
    project &&
    !readOnly &&
    readBinderInfo(project).assistant &&
    canRun(assistant, signedIn)
      ? {
          running: conceptRunKey
            ? {
                kind: conceptRunKey
                  .slice(CONCEPT_RUN.length)
                  .split(":")[0] as ConceptRun,
                step: conceptRunning!.step,
              }
            : null,
          busy: Boolean(runs.state.running) || runs.state.queued.length > 0,
          error: conceptSaid ? (runs.state.errors[conceptSaid] ?? null) : null,
          note: conceptSaid ? (runs.state.notes[conceptSaid] ?? null) : null,
          receiver: receiverOf(assistant, signedIn),
          counts: sourceOf(assistant, signedIn) === "scholarkit",
          otherWords: searchesByMeaning
            ? "on"
            : meaningHere && usagePlan === "free"
              ? "plus"
              : "off",
          onPlans,
          onRun: (kind) => {
            for (const key of conceptKeys) runs.dismiss(key);
            runs.ask([`${CONCEPT_RUN}${kind}:${concept.path}`]);
          },
          onStop: runs.stop,
          onDismiss: () => conceptSaid && runs.dismiss(conceptSaid),
        }
      : undefined;
  /** The assistant suggests forms in Track a term; Binder keeps the ones that find a use. */
  const formSuggester: FormSuggester | undefined =
    project &&
    !readOnly &&
    readBinderInfo(project).assistant &&
    canRun(assistant, signedIn)
      ? {
          receiver: receiverOf(assistant, signedIn),
          counts: sourceOf(assistant, signedIn) === "scholarkit",
          run: async (term, near, signal) => {
            const settings = assistantSnapshot();
            const send = modelFor(settings);
            if (!send) throw new Error(t("Set up the assistant in Settings first."));
            const ours = sourceOf(settings, signedIn) === "scholarkit";
            return suggestForms({
              concept: { ...term, path: "", markdown: "" },
              senses: [],
              complete: completeWith(send),
              signal,
              budget: budgetFor(!ours && isLocalUrl(settings.baseUrl)),
              near,
              counts: (form) => countForm(conceptSourcesNow, form),
            });
          },
        }
      : undefined;
  /** The authors that stand side by side on the open concept. */
  const comparedColumns =
    concept && conceptColumns
      ? shownColumns(conceptColumns, compared[concept.path] ?? null)
      : [];
  /** Asks the assistant how the authors that show differ. */
  const authorsAssistant: ConceptAssistant | undefined = conceptAssistant && {
    ...conceptAssistant,
    onRun: (kind) => {
      if (concept && kind === "differ")
        askedAuthors.current[concept.path] = comparedColumns.map(
          (column) => column.author.name,
        );
      conceptAssistant.onRun(kind);
    },
  };
  const conceptAuthors = concept &&
    hasConceptAuthors &&
    authors.list.length > 0 && {
      on: byAuthor,
      onSwitch: setByAuthor,
      offer: authorsAssistant &&
        comparedColumns.length > 1 &&
        !conceptNote?.differ.length &&
        authorsAssistant.running?.kind !== "differ" && (
          <button
            type="button"
            className={HEADER_BUTTON}
            disabled={authorsAssistant.busy}
            onClick={() => authorsAssistant.onRun("differ")}
          >
            <Sparkles className="size-3.5 text-tint" aria-hidden />
            {t("Describe how they differ")}
          </button>
        ),
      body: (
        <ConceptAuthors
          key={concept.path}
          columns={conceptColumns}
          shown={comparedColumns}
          found={conceptFound.uses}
          senses={decided.senses}
          note={conceptNote}
          assistant={authorsAssistant}
          progress={conceptFound}
          actions={conceptActions}
          onPick={(names) => setCompared((now) => ({ ...now, [concept.path]: names }))}
          onMeans={(name, means) =>
            changeUses(concept.path, (file) => withAuthor(file, name, { means }))
          }
          onOpenAuthor={(name) => showView({ kind: "author", name })}
          onSources={setChangingAuthor}
        />
      ),
    };
  const conceptPage = concept && (
    <ConceptPage
      key={concept.name}
      concept={concept}
      found={conceptFound.uses}
      senses={decided.senses}
      note={conceptNote}
      assistant={conceptAssistant}
      progress={conceptFound}
      actions={conceptActions}
      authors={conceptAuthors || undefined}
      extraForms={
        hasConceptAuthors
          ? decided.authors.flatMap(({ name, forms }) =>
              forms.map((form) => ({ form, author: name })),
            )
          : undefined
      }
      opened={opened}
      editorRef={conceptEditor}
      start={menuButton}
      end={
        <>
          {share}
          <button
            type="button"
            className={HEADER_BUTTON}
            disabled={chat.working}
            onClick={() =>
              void chat.askAbout({ kind: "concept", name: concept.name }, docked)
            }
          >
            <Sparkles className="size-3.5 text-tint" aria-hidden />
            {t("Ask about {name}", { name: concept.name })}
          </button>
          {account}
        </>
      }
      onAbout={(about) => writeConcept(concept.name, { about })}
      onMarkdown={(markdown) => writeConcept(concept.name, { markdown })}
      onEditForms={() => setTracking({ concept: concept.name })}
      onOpenList={() => showView({ kind: "concepts" })}
      onRename={(wanted) => renameConcept(concept.name, wanted)}
      onDelete={() => setDeletingConcept(concept.name)}
      onClickCapture={(event) => followPlace(event, concept.path)}
    />
  );
  const entityKind: EntityKind | null = author
    ? "person"
    : view.kind === "person" || view.kind === "place"
      ? view.kind
      : null;
  /** Who or what the open page is on: an author may have no file yet. */
  const entityShown: { name: string; path: string | null } | null = author
    ? { name: author.name, path: author.file?.path ?? null }
    : entity;
  const textsOfItems = new Map(
    conceptSourcesNow.map((source) => [source.item.path, source]),
  );
  /** Whether Binder still reads one of the author's files: its words come with it. */
  const readingAuthor = Boolean(
    author?.items.some(
      ({ file }) => file && isReadable(file) && fileSet.has(file) && !textIndex?.[file],
    ),
  );
  const vocabulary: VocabularyRow[] | null =
    author && columnsByConcept && !readingAuthor
      ? columnsByConcept.flatMap(({ concept: entry, columns }) => {
          const column = columns.find((other) => other.author.name === author.name);
          if (!column) return [];
          return [
            {
              concept: entry,
              column,
              others: columns
                .filter((other) => other !== column)
                .sort((a, b) => b.uses.length - a.uses.length)
                .map((other) => other.author.short),
            },
          ];
        })
      : null;
  /** Opens a concept by author, with this one and the others who use it most. */
  const compareAuthor = (name: string) => {
    const entry = columnsByConcept?.find((other) => other.concept.name === name);
    if (!author || !entry) return;
    const others = entry.columns
      .filter((column) => column.author.name !== author.name)
      .sort((a, b) => b.uses.length - a.uses.length)
      .slice(0, MOST_COLUMNS - 1)
      .map((column) => column.author.name);
    setCompared((now) => ({ ...now, [entry.concept.path]: [author.name, ...others] }));
    setByAuthor(true);
    showView({ kind: "concept", name });
  };
  const changedAuthor = changingAuthor
    ? authors.list.find((entry) => entry.name === changingAuthor)
    : undefined;
  const changeAuthor = (name: string, changes: AuthorChanges) => {
    for (const { path, changes: details } of changes.items) changeItem(path, details);
    if (changes.aka) writeEntity("person", name, { aka: changes.aka });
    const { forms } = changes;
    if (forms && concept)
      changeUses(concept.path, (file) => withAuthor(file, name, { forms }));
    setChangingAuthor(null);
  };
  const showAuthorsTab = (tab: "list" | "debate") =>
    showView({ kind: tab === "list" ? "authors" : "debate" });
  const authorsPage = hasConceptAuthors && view.kind === "authors" && (
    <AuthorsPage
      binder={project?.name ?? ""}
      authors={authorSummaries(
        authors,
        conceptSourcesNow,
        (entry) =>
          entry.items.flatMap((other) => {
            const { date } = sourceDate(other);
            return date ? [startYear(date)] : [];
          }),
        (allConcepts.found ?? []).map(({ concept: entry, uses }) => ({
          name: entry.name,
          uses,
        })),
      )}
      sources={authors.byItem.size}
      looking={!allConcepts.found && concepts.length > 0}
      questions={
        readOnly
          ? []
          : authors.questions.map(({ name, other }) => ({
              key: `author:${name}:${other}`,
              kind: "person" as const,
              name,
              other,
              onAnswer: (same: boolean) =>
                same
                  ? renameEntity("person", name, other, true, false)
                  : writeEntity("person", other, {
                      notSame: [
                        ...(authors.list.find((entry) => entry.name === other)?.file
                          ?.notSame ?? []),
                        name,
                      ],
                    }),
            }))
      }
      onOpen={(name) => showView({ kind: "author", name })}
      tabs={
        hasDebate && authors.list.length > 0 ? (
          <AuthorTabs tab="list" onTab={showAuthorsTab} />
        ) : undefined
      }
      start={menuButton}
      end={
        <>
          {share}
          {account}
        </>
      }
    />
  );
  const readAt = (
    path: string,
    place: { page: number | null; highlight?: string; passage?: string },
  ) => {
    const file = items.find((entry) => entry.path === path)?.file;
    if (file && opensInReader(file) && fileSet.has(file))
      readSource(path, {
        page: place.page,
        highlight: place.highlight ?? null,
        find: null,
        passage: place.passage ?? null,
      });
    else showItem(path);
  };
  const debateActions: DebateActions = {
    readOnly: Boolean(readOnly),
    works: debateNow.debate.works,
    topics: topicNames,
    onOpenAnswer: ({ from, highlight }) =>
      readAt(from.path, { page: highlight.page, highlight: highlight.id }),
    onOpenNamed: (from, use) =>
      readAt(from.path, { page: use.page, passage: quoteWords(use.sentence) }),
    onOpenWork: (work) => showItem(work.path),
    onMark: (from, use, changes) => {
      const text = debateNow.sources.find((entry) => entry.item.path === from.path);
      if (changes.topics.length) markTopicsFormat();
      changeHighlights(from.path, (list) => [
        ...list,
        asResponse(
          {
            id: newHighlightId(list.map((h) => h.id)),
            category: "response",
            page: use.page,
            text: asWritten(text?.pages[(use.page ?? 1) - 1], use.sentence),
          },
          changes,
        ),
      ]);
    },
    onChange: ({ from, highlight, proposed }, changes) => {
      if (!proposed) return changeResponse(from.path, highlight.id, changes);
      if (changes.topics.length) markTopicsFormat();
      keepProposed(from.item, [highlight.id], (h) => asResponse(h, changes));
    },
    onKeep: ({ from, highlight }) => keepProposed(from.item, [highlight.id]),
    onDismiss: ({ from, highlight }) => dismissProposed(from.item, highlight.id),
  };
  /** Sources that name an earlier author, which the assistant may read and hasn't for this yet. */
  const responsesPending =
    project && !readOnly && hasDebate && view.kind === "debate" && debateNow.ready
      ? debateNow.sources.filter(({ item: entry }) => {
          if (!mayRead(entry, project)) return false;
          if (!debateNow.debate.links.some((link) => link.from.path === entry.path))
            return false;
          const written = project.pages[assistantPathOf(entry.path)];
          const read =
            written === undefined ? "" : readAssistant(written).responsesRead;
          // A work that came in since can be answered too.
          return (
            !read ||
            debateNow.debate.links.some(
              (link) => link.from.path === entry.path && link.to.item.added > read,
            )
          );
        })
      : [];
  const responsesLeft =
    runs.state.queued.filter((key) => key.startsWith(RESPONSES_RUN)).length +
    (runs.state.running?.path.startsWith(RESPONSES_RUN) ? 1 : 0);
  const responseFinder: ResponseFinder | undefined =
    project &&
    !readOnly &&
    readBinderInfo(project).assistant &&
    canRun(assistant, signedIn)
      ? {
          pending: responsesPending.length,
          running: responsesLeft
            ? {
                done: Math.max(0, responseBatch - responsesLeft),
                total: Math.max(responseBatch, responsesLeft),
              }
            : null,
          receiver: receiverOf(assistant, signedIn),
          onFind: () => {
            setResponseBatch(responsesPending.length);
            runs.ask(
              responsesPending.map(({ item: entry }) => RESPONSES_RUN + entry.path),
            );
          },
          onStop: runs.stop,
        }
      : undefined;
  /** Keeps every response the assistant proposes, in every source. */
  const keepAllResponses = () => {
    const bySource = new Map<Item, string[]>();
    for (const { answers } of debateNow.debate.links)
      for (const { from, highlight, proposed } of answers)
        if (proposed)
          bySource.set(from.item, [...(bySource.get(from.item) ?? []), highlight.id]);
    for (const [entry, ids] of bySource) keepProposed(entry, ids);
  };
  const debatePage = hasDebate && view.kind === "debate" && (
    <DebatePage
      debate={debateNow.debate}
      shown={debateShown}
      onShown={setDebateShown}
      names={authorShorts}
      topics={topicNames}
      looking={
        readable.length > Object.keys(textIndex ?? {}).length
          ? t("Reading the text of {done} of {count} files…", {
              done: Object.keys(textIndex ?? {}).length,
              count: readable.length,
            })
          : debateNow.ready
            ? null
            : t("Looking through your sources…")
      }
      silent={
        debateNow.sources.filter(
          ({ item: entry }) =>
            !debateNow.debate.links.some((link) => link.from.path === entry.path),
        ).length
      }
      withoutText={debateNow.debate.works.length - debateNow.sources.length}
      actions={debateActions}
      highlightsOf={highlightsOf}
      onOpenClaim={(path, highlight, page) => readAt(path, { page, highlight })}
      onTab={showAuthorsTab}
      onExport={exportDebate}
      finder={responseFinder}
      onKeepAll={readOnly ? undefined : keepAllResponses}
      onAsk={() => void chat.askAbout({ kind: "debate" }, docked)}
      onMap={
        readOnly
          ? undefined
          : (exchange, left, right) =>
              void addNote(
                t("{author} and {other}", {
                  author: authorShorts.get(left) ?? left,
                  other: authorShorts.get(right) ?? right,
                }),
                exchangeMaps(exchange),
              )
      }
      start={menuButton}
      end={
        <>
          {share}
          {account}
        </>
      }
    />
  );
  const partners =
    author && hasDebate ? partnersOf(debateNow.debate, author.name) : null;
  /** Opens the debate with an author, or with what they and another say to each other. */
  const openDebate = (name: string, other = "") => {
    setDebateShown({ ...FIRST_SHOWN, author: name, other });
    showView({ kind: "debate" });
  };
  const entityFile =
    entityShown && entityKind && entityShown.path && project
      ? (entityFiles(
          {
            ...project,
            pages: { [entityShown.path]: project.pages[entityShown.path] },
          },
          entityKind,
        )[0] ?? null)
      : null;
  const entityPage = entityShown && entityKind && (
    <EntityPage
      key={`${entityKind}:${entityShown.name}`}
      kind={entityKind}
      name={entityShown.name}
      file={entityFile}
      entries={timelineShown.filter((entry) =>
        (entityKind === "person" ? entry.people : entry.places).includes(
          entityShown.name,
        ),
      )}
      contents={entityContents(project, items, entityKind, entityShown.name)}
      actions={entryActions}
      others={(entityKind === "person"
        ? [...new Set([...peopleNames, ...authorNames])].sort((a, b) =>
            a.localeCompare(b),
          )
        : placeNames
      ).filter((name) => name !== entityShown.name)}
      readOnly={Boolean(readOnly)}
      opened={opened}
      editorRef={entityEditor}
      start={menuButton}
      end={
        <>
          {share}
          <button
            type="button"
            className={HEADER_BUTTON}
            disabled={chat.working}
            onClick={() =>
              void chat.askAbout({ kind: entityKind, name: entityShown.name }, docked)
            }
          >
            <Sparkles className="size-3.5 text-tint" aria-hidden />
            {t("Ask about {name}", { name: entityShown.name })}
          </button>
          {account}
        </>
      }
      onAbout={(about) => writeEntity(entityKind, entityShown.name, { about })}
      onAka={(aka) => writeEntity(entityKind, entityShown.name, { aka })}
      onLived={(lived) => writeEntity(entityKind, entityShown.name, { lived })}
      onLocation={(location, ref) =>
        writeEntity(entityKind, entityShown.name, { location, ref })
      }
      findPlaces={store.findPlaces}
      onMarkdown={(markdown) => writeEntity(entityKind, entityShown.name, { markdown })}
      onOpenItem={showItem}
      author={
        author
          ? {
              short: author.short,
              sources: author.items.length,
              vocabulary: (
                <AuthorVocabulary
                  name={author.short}
                  rows={vocabulary}
                  concepts={concepts.length}
                  hasText={author.items.some((entry) => textsOfItems.has(entry.path))}
                  readOnly={Boolean(readOnly)}
                  onMeans={(entry, means) =>
                    changeUses(entry.path, (file) =>
                      withAuthor(file, author.name, { means }),
                    )
                  }
                  onOpenConcept={(name) => showView({ kind: "concept", name })}
                  onCompare={compareAuthor}
                  onTrack={() => setTracking({ concept: null })}
                />
              ),
              works: (
                <>
                  <AuthorWorks
                    author={author}
                    languageOf={(entry) => {
                      const source = textsOfItems.get(entry.path);
                      return entry.language || (source ? languageOf(source) : "");
                    }}
                    onOpen={showItem}
                  />
                  {partners && (
                    <AuthorPartners
                      short={author.short}
                      {...partners}
                      names={authorShorts}
                      onOpen={(name) => openDebate(author.name, name)}
                      onOpenDebate={() => openDebate(author.name)}
                    />
                  )}
                </>
              ),
              onOpenList: () => showView({ kind: "authors" }),
              onSources: () => setChangingAuthor(author.name),
            }
          : undefined
      }
      onOpenTimeline={() => showView({ kind: "timeline" })}
      onRename={(wanted) => renameEntity(entityKind, entityShown.name, wanted)}
      onMerge={(into) => renameEntity(entityKind, entityShown.name, into, true)}
      onDelete={() => setDeletingEntity({ kind: entityKind, name: entityShown.name })}
      onClickCapture={(event) =>
        followPlace(
          event,
          entityShown.path ?? entityPathFor(entityKind, entityShown.name),
        )
      }
    />
  );

  const shell = (
    <div
      className={cn(
        "app",
        navOpen && "nav-open",
        ((docked && chatState.dockShown) || relatedShown) && "has-dock",
      )}
      style={{ "--sidebar-width": `${sidebarWidth}px` } as React.CSSProperties}
    >
      <Sidebar
        switcher={switcher}
        binderName={project.name}
        about={info}
        onAbout={readOnly ? undefined : setQuestion}
        // Someone who wrote a source is found under Authors, however you came to them.
        view={author ? { kind: "author", name: author.name } : view}
        onView={showView}
        onViewMenu={viewMenu}
        counts={counts}
        concepts={concepts.length}
        authors={hasConceptAuthors ? authors.list.length : undefined}
        tags={tags}
        lists={lists.map((entry) => ({
          name: entry.name,
          count:
            outside?.look(entry)?.items.length ??
            items.filter((other) => inList(other, entry)).length,
        }))}
        onNewList={readOnly ? undefined : newList}
        onOrderLists={readOnly ? undefined : reorderLists}
        topics={topics.map((entry) => ({
          name: entry.name,
          count: entry.highlights + entry.items,
          group: entry.group,
        }))}
        onNewTopic={readOnly ? undefined : newTopic}
        onOrderTopics={readOnly ? undefined : orderTopics}
        onAdd={
          readOnly
            ? undefined
            : () => {
                setNavOpen(false);
                setAdding(lastAddTab());
              }
        }
        onSearch={() => {
          setNavOpen(false);
          setSearching("");
        }}
        suggestions={
          store.suggestions ? (suggestionsLocked ? "locked" : "pro") : undefined
        }
        references={
          store.paperNotices && works.length > 0
            ? { alerts: toLookAt(referenceRows(works, notices, versions)) }
            : undefined
        }
        onSettings={() => {
          setNavOpen(false);
          setSettings("general");
        }}
        onRenameBinder={
          onRenameBinder &&
          (async (name) => {
            syncFileName();
            await onRenameBinder(name);
            if (fresh.current) commit({ ...fresh.current, name });
          })
        }
        onSwitchBinder={onSwitchBinder}
        assistantStatus={
          runs.state.running && (
            <div className="assistant-status" role="status">
              <Sparkles
                className="size-3.5 flex-none animate-pulse text-tint"
                aria-hidden
              />
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left"
                title={runs.state.running.step}
                onClick={() => runs.state.running && showItem(runs.state.running.path)}
              >
                {t("Reading {title}", {
                  title:
                    items.find((entry) => entry.path === runs.state.running?.path)
                      ?.title ?? t("a source"),
                })}
                {runs.state.queued.length > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    {tn(runs.state.queued.length, "· {count} more", "· {count} more")}
                  </span>
                )}
              </button>
              <button
                type="button"
                className="h-6 flex-none rounded-[5px] px-1.5 text-xs font-medium text-tint-foreground hover:bg-tint-soft"
                onClick={runs.stop}
              >
                {t("Stop")}
              </button>
            </div>
          )
        }
        width={sidebarWidth}
        onResize={(width) => {
          setSidebarWidth(width);
          saveSidebarWidth(width);
        }}
      />
      <div className="scrim" onClick={() => setNavOpen(false)} />

      <main className="relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[10px] bg-card shadow-[0_1px_2px_oklch(14.5%_0.008_326/5%),0_0_0_1px_var(--border)]">
        {reader ||
          outsideReader ||
          topicPage ||
          overview ||
          suggestionsPage ||
          referencesPage ||
          timelinePage ||
          conceptsPage ||
          conceptPage ||
          authorsPage ||
          debatePage ||
          entityPage || (
            <>
              <header
                className="flex h-11 flex-none items-center gap-2 border-b px-3 text-xs"
                onPointerDown={dragWindow}
              >
                <button
                  type="button"
                  className="menu-button"
                  aria-label={t("Show the sidebar")}
                  onClick={() => setNavOpen(true)}
                >
                  <PanelLeft className="size-4" aria-hidden />
                </button>
                {list && readOnly ? (
                  <h1 className="truncate text-sm font-semibold">{list.name}</h1>
                ) : list ? (
                  <ListName
                    name={list.name}
                    renaming={renamingList}
                    onRenaming={setRenamingList}
                    onRename={(wanted) => renameList(list.name, wanted)}
                  />
                ) : (
                  <h1 className="truncate text-sm font-semibold">{title}</h1>
                )}
                <span className="flex-1 truncate text-muted-foreground tabular-nums">
                  {looked && shown.length > 1
                    ? tn(
                        shown.length,
                        "{count} item, {here} of them in this binder",
                        "{count} items, {here} of them in this binder",
                        { here: looked.here },
                      )
                    : tn(shown.length, "{count} item", "{count} items")}
                </span>
                {view.kind !== "notes" && (
                  <button
                    type="button"
                    className={HEADER_BUTTON}
                    onClick={() => setExporting(true)}
                  >
                    <Upload className="size-3.5" aria-hidden />
                    {t("Export…")}
                  </button>
                )}
                {view.kind === "reading" && !readOnly && sortItemsButton}
                {view.kind === "reading" && (
                  <ShowAs
                    value={layout}
                    options={[
                      { id: "list", label: t("List"), icon: List },
                      { id: "board", label: t("Board"), icon: LayoutGrid },
                    ]}
                    onChange={(next) => {
                      setLayout(next);
                      saveLayout(next);
                      if (next === "board") open(null);
                    }}
                  />
                )}
                {hasChart && list && (
                  <ShowAs
                    value={listLayout}
                    options={[
                      { id: "list", label: t("List"), icon: List },
                      { id: "chart", label: t("Chart"), icon: ChartColumn },
                    ]}
                    onChange={(next) => {
                      setListLayout(next);
                      saveListLayout(next);
                      if (next === "chart") open(null);
                    }}
                  />
                )}
                {share}
                {askButton}
                {account}
              </header>

              {missing && (
                <div className="reader-notice" role="status">
                  <CircleAlert className="size-4 flex-none" aria-hidden />
                  <span className="min-w-0 flex-1">
                    {missing === "interview"
                      ? t(
                          "This interview is no longer in this binder. It was deleted or moved to another binder.",
                        )
                      : t(
                          "This item is no longer in this binder. It was deleted, renamed or moved to another binder.",
                        )}
                  </span>
                  <button
                    type="button"
                    className="grid size-6 flex-none place-items-center rounded-md hover:bg-muted hover:text-foreground"
                    aria-label={t("Close")}
                    onClick={() => setMissing(null)}
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}

              {list && (
                // Read-only, a list's filters show what it holds, and don't change.
                <div className="contents" inert={Boolean(readOnly)}>
                  <FilterBar
                    key={list.name}
                    list={list}
                    tags={outsideTags ?? tags.map((entry) => entry.tag)}
                    topics={outsideTopics ?? topicNames}
                    places={
                      outside && {
                        here: items.length,
                        outside,
                        onChange: (from) => changeList(list.name, { from }),
                      }
                    }
                    onChange={(filters) => changeList(list.name, { filters })}
                    onRename={() => setRenamingList(true)}
                    onDuplicate={() => duplicateList(list.name)}
                    onDelete={() => setDeletingList(list.name)}
                    sort={sortItemsButton}
                  />
                </div>
              )}

              {finding && item && (
                <FindBar
                  text={finding.text}
                  replacing={finding.replace}
                  onClose={() => setFinding(null)}
                />
              )}

              {board ? (
                itemView || (
                  <div className="min-h-0 flex-1 overflow-auto">
                    {shown.length ? (
                      <Board
                        items={shown}
                        onOpen={open}
                        onMenu={itemMenu}
                        onStatus={readOnly ? undefined : setStatus}
                        arrange={(list) => orderedIn(view, sortItems(list), orders)}
                        noticeOf={notices.marked}
                      />
                    ) : (
                      emptyView
                    )}
                  </div>
                )
              ) : shown.length === 0 && !itemView && !outsideView ? (
                emptyView
              ) : charted ? (
                itemView ||
                outsideView || (
                  <Suspense fallback={null}>
                    <ListChart
                      key={list.name}
                      name={list.name}
                      items={shown}
                      onOpen={open}
                      onMenu={itemMenu}
                      onSave={
                        readOnly
                          ? undefined
                          : (files) => saveChart(null, files).then(() => {})
                      }
                      onOpenPage={onOpenPage}
                    />
                  </Suspense>
                )
              ) : (
                <div className={cn("split", (item || outsideItem) && "has-item")}>
                  <div className="list-pane" aria-label={title}>
                    <ItemList
                      items={shown}
                      selected={selected}
                      groups={view.kind === "reading"}
                      showStatus={view.kind !== "inbox" && view.kind !== "reading"}
                      empty={null}
                      onOpen={open}
                      onMenu={itemMenu}
                      proposals={proposals}
                      reading={runs.state.running?.path ?? null}
                      noticeOf={notices.marked}
                      alsoIn={(entry) =>
                        formatList(links.binders(entry).map((binder) => binder.name))
                      }
                      whereOf={looked ? whereOf : undefined}
                      onOrder={
                        !readOnly && !looked && (list || view.kind === "reading")
                          ? orderItems
                          : undefined
                      }
                    />
                  </div>
                  <div className="item-pane">
                    {itemView || outsideView || (
                      <div className="grid flex-1 place-items-center p-6 text-center text-[13px] text-muted-foreground">
                        {shown.length ? t("Pick an item to see it here.") : ""}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

        {readOnly && (
          <div
            className="flex min-h-9 flex-none items-center gap-2 border-t bg-muted px-3.5 py-1.5 text-xs text-muted-foreground"
            role="note"
          >
            <Eye className="size-3.5 flex-none" aria-hidden />
            <span>
              {t(
                "{owner} shares this binder with you. You can read it and its sources, but not change them.",
                { owner: readOnly.owner },
              )}
            </span>
          </div>
        )}
        <footer className="flex h-7 flex-none items-center gap-3.5 border-t px-3.5 text-2xs whitespace-nowrap text-muted-foreground tabular-nums">
          <span
            className={cn(
              "inline-flex min-w-0 items-center gap-1.5 transition-opacity duration-500",
              savedFaded && (checkedLine ? "hidden" : "opacity-0"),
            )}
            role="status"
          >
            <span
              aria-hidden
              className={`size-1.5 flex-none rounded-full ${problem || status?.warn ? "bg-warning" : "bg-success"}`}
            />
            <span className="truncate">{statusText}</span>
          </span>
          {checkedLine}
          {/* The file's path helps where the binder is a folder on this computer. */}
          {item && !topicPage && store.place === "disk" && (
            <span className="path truncate font-mono">{item.path}</span>
          )}
          {topicPage && topic?.path && store.place === "disk" && (
            <span className="path truncate font-mono">{topic.path}</span>
          )}
        </footer>
        {!docked && <AssistantFloatingLayer {...assistantProps} />}
      </main>
      {docked && <AssistantDock {...assistantProps} />}
      {relatedShown && item && relatedId && store.related && (
        <aside className="assistant-dock">
          <RelatedPanel
            key={`${relatedId.idKind}:${relatedId.id}`}
            paper={{
              ...relatedId,
              title: item.title,
              connectedPapers: connectedPapersUrl({ doi: item.doi, title: item.title }),
            }}
            load={(query) => store.related!({ ...relatedId, ...query })}
            inBinder={(paper) => paperInBinder(items, paper)}
            onAdd={(paper) => addPaper(paper, false)}
            onOpenLink={openExternal}
            onPlans={onPlans}
            onClose={() => setRelated(false)}
            readOnly={Boolean(readOnly)}
          />
        </aside>
      )}
      <AssistantMenuLayer
        chat={chat}
        docked={docked}
        papers={Boolean(store.searchPapers)}
      />

      {dropping && <div className="drop-cover">{t("Drop to add to your inbox")}</div>}
      {adding && (
        <AddDialog
          tab={adding}
          onAddText={addText}
          freePdfs={Boolean(store.openAccessPdfs && store.download)}
          onAddFiles={(added) => void addFileItems(added)}
          onAddThought={async (text) => showAdded(await addThought(text))}
          onOpenNote={(text) => {
            const parts = text.trim()
              ? thoughtParts(text)
              : { title: "", markdown: "" };
            void addNote(parts.title, parts.markdown);
          }}
          searchPapers={store.searchPapers}
          keywords={info.keywords}
          paperSearchAccess={store.paperSearchAccess}
          onAddPaper={addPaper}
          sources={store.sources}
          onAddSource={addSource}
          sourceInBinder={(url) => itemAt(url) !== undefined}
          onOpenLink={openExternal}
          zoteroInBinder={inBinder}
          onAddFromZotero={addFromZotero}
          onAddInterview={addInterview}
          binders={
            elsewhere && !readOnly
              ? {
                  elsewhere,
                  inBinder: (source) =>
                    ownOf(itemOfBinderSource("", source)) !== undefined,
                  shared: shared || links.shared,
                  people: (people ?? []).map((person) => person.name),
                  binderName: project.name,
                  onAdded: ([path]) =>
                    path && expect({ from: null, path, show: "inbox" }),
                }
              : undefined
          }
          onSettings={(section) => {
            setAdding(null);
            setSettings(section);
          }}
          onPlans={onPlans}
          onClose={() => setAdding(null)}
        />
      )}
      {chart?.dialog}
      {molecule?.dialog}
      {exporting && (
        <ExportDialog
          binderName={project.name}
          listName={title}
          listItems={looked ? shown.filter((entry) => !readPlace(entry.path)) : shown}
          allItems={items}
          coded={{ project, topics, pagesOf: textPagesOf }}
          onClose={() => setExporting(false)}
        />
      )}
      {fileChange && (
        <ConfirmDialog
          tone={fileChange.replaceWith ? "go" : "danger"}
          title={
            fileChange.replaceWith
              ? t("Replace the file with “{name}”?", {
                  name: fileChange.replaceWith.name,
                })
              : t("Remove the file of “{title}”?", { title: fileChange.item.title })
          }
          body={fileChangeQuestion(
            fileChange.item,
            Boolean(fileChange.replaceWith),
            store.place,
            highlightCount(fileChange.item.path),
          )}
          confirmLabel={fileChange.replaceWith ? t("Replace") : t("Remove file")}
          onCancel={() => setFileChange(null)}
          onConfirm={() => {
            const { item: entry, replaceWith } = fileChange;
            setFileChange(null);
            if (replaceWith) void setOwnFile(entry.path, replaceWith);
            else removeOwnFile(entry.path);
          }}
        />
      )}
      {sameWorkFile && (
        <ConfirmDialog
          tone="go"
          title={t("This PDF is a work in your binder")}
          body={sameWorkQuestion(sameWorkFile.file, sameWorkFile.item)}
          confirmLabel={t("Attach to that item")}
          cancelLabel={t("Add as a new item")}
          onCancel={() => answerSameWork(false)}
          onConfirm={() => answerSameWork(true)}
        />
      )}
      {deletingList !== null && (
        <ConfirmDialog
          title={t("Delete the list “{name}”?", { name: deletingList })}
          body={t("Only the list goes. The items in it stay in your binder.")}
          confirmLabel={t("Delete list")}
          onCancel={() => setDeletingList(null)}
          onConfirm={() => {
            deleteList(deletingList);
            setDeletingList(null);
          }}
        />
      )}
      {deletingTopic !== null && (
        <ConfirmDialog
          title={t("Delete the topic “{name}”?", { name: deletingTopic })}
          body={
            store.place === "disk"
              ? t(
                  "It goes from every highlight, source and note on it; they stay in your binder. Your notes on the topic are moved to the trash on your computer.",
                )
              : t(
                  "It goes from every highlight, source and note on it; they stay in your binder. Your notes on the topic are deleted. You can't undo this.",
                )
          }
          confirmLabel={t("Delete topic")}
          onCancel={() => setDeletingTopic(null)}
          onConfirm={() => {
            deleteTopic(deletingTopic);
            setDeletingTopic(null);
          }}
        />
      )}
      {tracking !== null && (
        <TrackTermDialog
          sources={conceptSourcesNow}
          concept={concepts.find((entry) => entry.name === tracking.concept)}
          taken={concepts.map((entry) => entry.name)}
          suggest={formSuggester}
          onDone={(term) => trackTerm(term, tracking.concept)}
          onClose={() => setTracking(null)}
        />
      )}
      {changedAuthor && (
        <AuthorDialog
          key={changedAuthor.name}
          author={changedAuthor}
          texts={textsOfItems}
          concept={
            concept
              ? {
                  name: concept.name,
                  uses: (conceptFound.uses?.uses ?? []).filter((use) =>
                    authors.byItem
                      .get(use.source.item.path)
                      ?.includes(changedAuthor.name),
                  ),
                  forms:
                    decided.authors.find((entry) => entry.name === changedAuthor.name)
                      ?.forms ?? [],
                }
              : undefined
          }
          onSave={(changes) => changeAuthor(changedAuthor.name, changes)}
          onClose={() => setChangingAuthor(null)}
        />
      )}
      {deletingConcept !== null && (
        <ConfirmDialog
          title={t("Delete the concept “{name}”?", { name: deletingConcept })}
          body={
            store.place === "disk"
              ? t(
                  "Your sources stay as they are. Your notes on the concept, its senses and the uses you sorted are moved to the trash on your computer.",
                )
              : t(
                  "Your sources stay as they are. Your notes on the concept, its senses and the uses you sorted are deleted. You can't undo this.",
                )
          }
          confirmLabel={t("Delete concept")}
          onCancel={() => setDeletingConcept(null)}
          onConfirm={() => {
            deleteConcept(deletingConcept);
            setDeletingConcept(null);
          }}
        />
      )}
      {deletingEntity !== null && (
        <ConfirmDialog
          title={
            deletingEntity.kind === "person"
              ? t("Delete the person “{name}”?", { name: deletingEntity.name })
              : t("Delete the place “{name}”?", { name: deletingEntity.name })
          }
          body={
            store.place === "disk"
              ? t(
                  "It goes from every highlight, source and note that names it; they stay in your binder, and so do their dates. Your notes on it are moved to the trash on your computer.",
                )
              : t(
                  "It goes from every highlight, source and note that names it; they stay in your binder, and so do their dates. Your notes on it are deleted. You can't undo this.",
                )
          }
          confirmLabel={
            deletingEntity.kind === "person" ? t("Delete person") : t("Delete place")
          }
          onCancel={() => setDeletingEntity(null)}
          onConfirm={() => {
            deleteEntity(deletingEntity.kind, deletingEntity.name);
            setDeletingEntity(null);
          }}
        />
      )}
      {moving && mover && (
        <MoveDialog
          title={moving.item.title}
          path={moving.item.path}
          mover={mover}
          chosen={moving.chosen}
          onMoved={() => {
            // The binder hears of it by sync; the item's place goes to the next one now.
            const path = moving.item.path;
            if (reading?.path === path) setReading(null);
            if (selected === path) {
              const at = shown.findIndex((other) => other.path === path);
              const following = alone ? null : (shown[at + 1] ?? shown[at - 1] ?? null);
              setSelected(following?.path ?? null);
              setOpened((n) => n + 1);
            }
          }}
          onClose={() => setMoving(null)}
        />
      )}
      {alsoUsing && mover && elsewhere && (
        <AlsoUseDialog
          item={alsoUsing}
          elsewhere={elsewhere}
          mover={mover}
          shared={shared || links.shared}
          onAdded={links.refresh}
          onClose={() => setAlsoUsing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={t("Delete “{title}”?", { title: deleting.title })}
          body={deleteQuestion(deleting, store.place)}
          confirmLabel={t("Delete")}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            remove(deleting);
            setDeleting(null);
          }}
        >
          {links.binders(deleting).length > 0 && (
            <StaysElsewhere
              binders={links.binders(deleting)}
              here={project.name}
              file={Boolean(deleting.file)}
              notes={Boolean(deleting.markdown.trim())}
            />
          )}
        </ConfirmDialog>
      )}
      {settings !== null && (
        <SettingsDialog
          accountCard={accountSettings}
          sync={sync}
          section={settings}
          theme={theme}
          onClose={() => setSettings(null)}
          openAlexKey={store.openAlexKey}
          account={signedIn}
          memory={store.assistantMemory}
          binderName={project.name}
          writing={writing}
          onPlans={onPlans}
          meaning={
            meaningHere
              ? {
                  on: meaningOn,
                  setOn: (on) => {
                    saveSearchByMeaning(on);
                    setMeaningOn(on);
                  },
                  allowed: usagePlan === undefined || serverAllowed,
                }
              : undefined
          }
          recognition={
            readOnly
              ? undefined
              : {
                  on: recognizeOn,
                  setOn: (on) => {
                    saveRecognizeInBackground(on);
                    setRecognizeOn(on);
                  },
                  languages: textLanguages,
                  setLanguages: (languages) => {
                    saveTextLanguages(languages);
                    setTextLanguages(languages);
                  },
                  state: recognition,
                  pause: (paused) => recognizer?.pause(paused),
                  nameOf: recognizedName,
                  server: store.recognizeOnServer
                    ? {
                        on: recognizeServerOn,
                        setOn: (on) => {
                          saveRecognizeOnServer(on);
                          setRecognizeServerOn(on);
                        },
                        allowed: serverAllowed,
                      }
                    : undefined,
                }
          }
          assistantOn={info.assistant}
          onAssistantOn={(on) => {
            const latestProject = fresh.current;
            if (!latestProject) return;
            writeSource(
              BINDER_FILE,
              writeBinderAssistant(latestProject.pages[BINDER_FILE], on),
            );
            if (!on) runs.stop();
          }}
        />
      )}
      {searching !== null && (
        <SearchDialog
          engine={searchEngine}
          version={searchVersion}
          initial={searching}
          label={t("Search the binder")}
          placeholder={t("reading on screen")}
          hint={t(
            "Search the titles, details and notes of every item, its highlights, topics, and the text of its PDF, EPUB or kept page. Words in any order.",
          )}
          none={(query) => t("No items match “{query}”", { query })}
          scopes={["sources", "notes", "highlights", "topics"]}
          filters={searchFilters}
          status={
            readable.length > Object.keys(textIndex ?? {}).length ? (
              t("Reading the text of {done} of {count} files…", {
                done: Object.keys(textIndex ?? {}).length,
                count: readable.length,
              })
            ) : recognition.current || recognition.paused ? (
              <RecognitionStatus state={recognition} nameOf={recognizedName} />
            ) : undefined
          }
          meaning={searchesByMeaning}
          meaningOffer={
            meaningHere && usagePlan === "free" ? (
              <>
                <span className="flex-1">
                  {t(
                    "With Plus, search also finds passages that say the same in other words.",
                  )}
                </span>
                {onPlans ? (
                  <button type="button" className="sk-settings-badge" onClick={onPlans}>
                    {t("Plus")}
                  </button>
                ) : (
                  <span className="sk-settings-badge">{t("Plus")}</span>
                )}
              </>
            ) : undefined
          }
          iconOf={(group) => <SearchIconOf group={group} />}
          onClose={() => setSearching(null)}
          onOpen={(group, hit, query) => {
            setSearching(null);
            const place = hit?.place ?? { kind: "details" as const };
            if (place.kind === "topic") {
              setReading(null);
              showView({ kind: "topic", name: place.name });
              return;
            }
            if (place.kind === "highlight") {
              readSource(group.item, {
                page: place.n,
                highlight: place.id,
                find: null,
                passage: null,
              });
              return;
            }
            if (
              place.kind === "page" ||
              place.kind === "chapter" ||
              place.kind === "webpage" ||
              place.kind === "transcript"
            ) {
              // A passage found by meaning shares no words to find: it is marked instead.
              const meant = group.meaning && hit ? excerptWords(hit.excerpt) : "";
              readSource(group.item, {
                page: place.kind === "webpage" ? null : place.n,
                highlight: null,
                find: meant ? null : query,
                passage: meant || null,
              });
              return;
            }
            setReading(null);
            showItem(group.item);
            if (!group.meaning) requestAnimationFrame(() => openFind(query));
          }}
        />
      )}
    </div>
  );

  return (
    <WorkspaceProvider value={workspace}>
      <ReferencesProvider markdown={item?.markdown ?? ""} page={selected} live>
        {shell}
      </ReferencesProvider>
    </WorkspaceProvider>
  );
}
