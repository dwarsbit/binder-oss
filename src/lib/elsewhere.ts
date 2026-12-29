import {
  ADD_SOURCES_MAX,
  type AddSourcesResponse,
  type BinderLinksResponse,
  type BinderSource,
  type ReadSourceResponse,
  type SourceCopiesResponse,
} from "@scholarkit/contracts";
import type { CitableBinder } from "@scholarkit/contracts";
import { ServerError } from "@scholarkit/editor/lib/account";
import { activeSources } from "@scholarkit/editor/references/sources";
import {
  librariesOf,
  zoteroCollectionItems,
  zoteroLibraryItems,
  type ZoteroItem,
  type ZoteroLibrary,
} from "@scholarkit/editor/references/zotero";
import { hasLinkedSources } from "./linked-sources";
import type { BinderServer } from "./server";
import type { LocalFiles } from "./server-store";

/** Another binder of the account, or one shared with it. */
export interface OtherBinder {
  id: string;
  name: string;
  /** Whose it is, when someone shared it with you. */
  sharedBy?: string;
  /** How many sources it holds. */
  works: number;
}

/** What another binder holds, as it was when it was last asked. */
export interface HeldSources {
  version: string;
  sources: BinderSource[];
  /** Whether others see that binder too: what comes from it is a copy of its own. */
  shared: boolean;
  /** False when the server couldn't be reached: this is what the binder held before. */
  fresh: boolean;
  /** Whether it is another version than the one this page had. */
  changed: boolean;
}

/** What a Zotero library or collection holds, as this device reads it. */
export interface HeldWorks {
  /** The library on this device; null when it isn't set up here. */
  library: ZoteroLibrary | null;
  works: ZoteroItem[];
  /** False when Zotero couldn't be reached: this is what it held before. */
  fresh: boolean;
}

/** A binder a source is in too, and how you have it there. */
export type SourceCopy = SourceCopiesResponse["copies"][number];

/**
 * The account's other binders: what they hold, adding sources from them, and reading a source
 * where it is. The server keeps a source that is in several binders in step.
 */
export interface Elsewhere {
  /** The other binders, as they were last time when the server can't be reached. */
  binders(): Promise<OtherBinder[]>;
  sources(binder: string): Promise<HeldSources>;
  /** A Zotero library, or one collection of it, read on this device. */
  zotero(library: string, collection: string | null): Promise<HeldWorks>;
  /** Which sources of this binder are in your other binders too, by their `linked` ID. */
  links(): Promise<BinderLinksResponse>;
  /** Whether others see a binder. */
  isShared(binder: string): Promise<boolean>;
  /** The other binders the source at `path` is in, with your notes there. */
  copies(path: string): Promise<SourceCopy[]>;
  read(binder: string, path: string): Promise<ReadSourceResponse>;
  bytes(binder: string, hash: string): Promise<ArrayBuffer | null>;
  /** Adds sources of the binder `from` to `to`, a few at a time. */
  add(
    from: string,
    paths: string[],
    options: { to?: string; highlights: boolean },
  ): Promise<AddSourcesResponse>;
  /** The binder that is open. */
  here: string;
  /** Opens another binder at a source. */
  open(binder: string, item: string): void;
}

/** What is kept for when the server can't be reached. */
function keptFiles(local: LocalFiles | undefined, account: string) {
  const key = (name: string) => `elsewhere/${account}/${name}`;
  return {
    async read<T>(name: string): Promise<T | null> {
      try {
        const bytes = await local?.get(key(name));
        return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as T) : null;
      } catch {
        return null;
      }
    },
    write(name: string, value: unknown) {
      const bytes = new TextEncoder().encode(JSON.stringify(value));
      void local?.set(key(name), bytes.buffer as ArrayBuffer).catch(() => {});
    },
  };
}

/**
 * The library with this ID, in the Zotero sources that are on. Your own library is `local` in the
 * Zotero app and `users/123` at zotero.org: either stands for the other.
 */
async function zoteroLibrary(id: string): Promise<ZoteroLibrary | null> {
  const all = (await activeSources()).flatMap(librariesOf);
  return (
    all.find((library) => library.id === id) ??
    (id.startsWith("groups/") ? undefined : all.find((library) => !library.group)) ??
    null
  );
}

const isOffline = (error: unknown) =>
  !(error instanceof ServerError) || error.status === 0 || error.status >= 500;

/** The account's binders besides `here`; undefined while the feature is hidden. */
export function serverElsewhere(
  server: BinderServer,
  here: string,
  {
    account,
    local,
    bytes,
    open,
  }: {
    /** Whose binders they are: what is kept on this device is kept for them. */
    account: string;
    /** Where what the binders hold is kept, for when the server can't be reached. */
    local?: LocalFiles;
    /** The bytes of a file of a binder in the account, by their hash. */
    bytes: (binder: string, hash: string) => Promise<ArrayBuffer | null>;
    open: (binder: string, item: string) => void;
  },
): Elsewhere | undefined {
  if (!hasLinkedSources) return undefined;
  const kept = keptFiles(local, account);
  const held = new Map<string, HeldSources>();
  const asking = new Map<string, Promise<HeldSources>>();

  const ask = async (binder: string): Promise<HeldSources> => {
    const known =
      held.get(binder) ?? (await kept.read<HeldSources>(`sources/${binder}`));
    try {
      const answer = await server.binderSources(binder, known?.version);
      const now: HeldSources = {
        version: answer.version,
        shared: answer.shared,
        sources: answer.sources ?? known?.sources ?? [],
        fresh: true,
        changed: held.get(binder)?.version !== answer.version,
      };
      held.set(binder, now);
      if (answer.sources) kept.write(`sources/${binder}`, now);
      return now;
    } catch (error) {
      if (known && isOffline(error)) return { ...known, fresh: false, changed: true };
      throw error;
    }
  };

  return {
    here,
    open,
    bytes,
    async binders() {
      let all: CitableBinder[];
      try {
        all = await server.citableBinders();
        kept.write("binders", all);
      } catch (error) {
        const before = await kept.read<CitableBinder[]>("binders");
        if (!before || !isOffline(error)) throw error;
        all = before;
      }
      return all
        .filter((binder) => binder.id !== here)
        .map((binder) => ({
          id: binder.id,
          name: binder.name,
          sharedBy: binder.shared ? binder.owner.name : undefined,
          works: binder.works,
        }));
    },
    sources(binder) {
      const already = asking.get(binder);
      if (already) return already;
      const asked = ask(binder).finally(() => asking.delete(binder));
      asking.set(binder, asked);
      return asked;
    },
    async zotero(id, collection) {
      const library = await zoteroLibrary(id);
      if (!library) return { library, works: [], fresh: true };
      const name = `zotero/${library.id}/${collection ?? ""}`;
      try {
        const works = collection
          ? await zoteroCollectionItems(library, collection)
          : await zoteroLibraryItems(library);
        kept.write(name, works);
        return { library, works, fresh: true };
      } catch (error) {
        const before = await kept.read<ZoteroItem[]>(name);
        if (!before) throw error;
        return { library, works: before, fresh: false };
      }
    },
    links: () => server.binderLinks(here),
    isShared: async (binder) => (await server.binderLinks(binder)).shared,
    copies: (path) => server.sourceCopies(here, path),
    read: (binder, path) => server.readSource(binder, path),
    async add(from, paths, { to = here, highlights }) {
      const all: AddSourcesResponse = { items: [], inStep: true };
      for (let at = 0; at < paths.length; at += ADD_SOURCES_MAX) {
        const some = await server.addSources(to, {
          from,
          items: paths.slice(at, at + ADD_SOURCES_MAX),
          highlights,
        });
        all.items.push(...some.items);
        all.inStep &&= some.inStep;
      }
      return all;
    },
  };
}
