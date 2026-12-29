import type { ItemMover } from "@/components/MoveDialog";
import { invoke } from "@tauri-apps/api/core";
import type {
  AddSourcesRequest,
  AddSourcesResponse,
  BinderLinksResponse,
  BinderSourcesResponse,
  LookedUpPlace,
  MobileMinVersionResponse,
  OpenAccessResponse,
  PlaceLookupResponse,
  ReadSourceResponse,
  RelatedQuery,
  RelatedResponse,
  SourceDetails,
  SourceCopiesResponse,
  SourceDetailsResponse,
  SourceSearchQuery,
  SourceSearchResponse,
  SuggestionsRequest,
  SuggestionsResponse,
} from "@scholarkit/contracts";
import {
  AccountServer,
  ServerError,
  type Answer,
  type Transport,
  failedMessage,
} from "@scholarkit/editor/lib/account";
import { toBase64 } from "@scholarkit/editor/lib/project-doc";
import type { MeaningResults, SearchQuery, SearchResults } from "@scholarkit/search";
import { currentLanguage, t } from "@scholarkit/i18n";
import type { OpenAlexKeyStore } from "./store";

export {
  browserTransport,
  ServerError,
  type Account,
  type ServerProject,
} from "@scholarkit/editor/lib/account";

/** A search as the server's search route takes it. */
function searchParams(query: SearchQuery): URLSearchParams {
  const params = new URLSearchParams({ q: query.text });
  if (query.scope) params.set("scope", query.scope);
  if (query.limit) params.set("limit", String(query.limit));
  for (const [key, value] of Object.entries(query.filters ?? {}))
    if (value !== undefined && value !== "") params.set(key, String(value));
  return params;
}

/** The bytes behind a web address, as the server fetched them. */
export interface WebFile {
  /** The address after redirects. */
  url: string;
  /** The media type the site gave, without its parameters. */
  contentType: string;
  bytes: ArrayBuffer;
}

/** A search for sources, without the filters that aren't set. */
export type SourceQuery = Pick<SourceSearchQuery, "q"> & Partial<SourceSearchQuery>;

/** A media type without its parameters: "text/html; charset=utf-8" is "text/html". */
const mediaTypeOf = (header: string) => header.split(";")[0].trim().toLowerCase();

/**
 * What the phone app hands over for a link: a line of JSON with the address after redirects and
 * the media type, then the bytes (`src-tauri/src/assets.rs`).
 */
export function readWebFile(answer: ArrayBuffer): WebFile {
  const end = new Uint8Array(answer).indexOf(10);
  const { url, contentType } = JSON.parse(
    new TextDecoder().decode(answer.slice(0, end)),
  ) as { url: string; contentType: string };
  return {
    url,
    contentType: mediaTypeOf(contentType),
    bytes: answer.slice(end + 1),
  };
}

/**
 * The server as the desktop app reaches it: through the app, which adds
 * the account's token. The window never sees the token.
 */
export const desktopTransport: Transport = async (method, path, body) => {
  try {
    return await invoke<Answer>("server_request", {
      method,
      path,
      json: body && "json" in body ? JSON.stringify(body.json) : null,
      bytes: body && "bytes" in body ? toBase64(body.bytes) : null,
    });
  } catch (error) {
    throw new ServerError(
      0,
      "offline",
      typeof error === "string" ? error : String(error),
    );
  }
};

/**
 * The Scholarkit server: the account and its binders (projects of the
 * app "binder"), in the browser and in the desktop app. In the browser,
 * also the links it fetches for the binder, since a page there can't
 * read another site.
 */
export class BinderServer extends AccountServer {
  constructor(send: Transport) {
    super(send, "binder", t("Sign in to your Scholarkit account first."));
  }

  /** The oldest phone app version the server still works with: GET /api/mobile/min-version. */
  async mobileMinVersion(): Promise<string> {
    const answer = await this.call<MobileMinVersionResponse>(
      "GET",
      "/api/mobile/min-version?app=binder",
    );
    return answer.min;
  }

  /** Moves an item, with its files, from one binder of the account to another. */
  moveItem(
    binder: string,
    item: string,
    to: string,
  ): Promise<{ binder: string; item: string }> {
    return this.call("POST", `/api/binders/${encodeURIComponent(binder)}/items/move`, {
      json: { item, to },
    });
  }

  /** What a binder holds; `sources` is null when it is still the version asked with. */
  binderSources(binder: string, version?: string): Promise<BinderSourcesResponse> {
    const query = version ? `?version=${encodeURIComponent(version)}` : "";
    return this.call(
      "GET",
      `/api/binders/${encodeURIComponent(binder)}/sources${query}`,
    );
  }

  /** Which sources of a binder are in the account's other binders too. */
  binderLinks(binder: string): Promise<BinderLinksResponse> {
    return this.call("GET", `/api/binders/${encodeURIComponent(binder)}/links`);
  }

  /** The other binders a source is in, with the notes on it there. */
  async sourceCopies(
    binder: string,
    item: string,
  ): Promise<SourceCopiesResponse["copies"]> {
    const answer = await this.call<SourceCopiesResponse>(
      "GET",
      `/api/binders/${encodeURIComponent(binder)}/items/copies?item=${encodeURIComponent(item)}`,
    );
    return answer.copies;
  }

  /** One source of a binder, to read where it is. */
  readSource(binder: string, item: string): Promise<ReadSourceResponse> {
    return this.call(
      "GET",
      `/api/binders/${encodeURIComponent(binder)}/items/source?item=${encodeURIComponent(item)}`,
    );
  }

  /** Adds sources of another binder to this one: ADD_SOURCES_MAX at most. */
  addSources(binder: string, request: AddSourcesRequest): Promise<AddSourcesResponse> {
    return this.call("POST", `/api/binders/${encodeURIComponent(binder)}/items/add`, {
      json: request,
    });
  }

  /** The binder Rapport saves new recordings in; null when it has none, or can't be asked. */
  async rapportBinder(): Promise<string | null> {
    const found = await this.call<{ binder: string | null }>(
      "GET",
      "/api/rapport/settings",
    ).catch(() => null);
    return found?.binder ?? null;
  }

  /**
   * Links to free PDFs of the work with this DOI, best first. The server
   * asks Unpaywall; the app never does. Empty when there is none.
   */
  async openAccessPdfs(doi: string): Promise<string[]> {
    try {
      const answer = await this.call<OpenAccessResponse>(
        "GET",
        `/api/lookup/open-access?doi=${encodeURIComponent(doi)}`,
      );
      return answer.pdfs;
    } catch (error) {
      if (error instanceof ServerError && error.status === 404) return [];
      throw error;
    }
  }

  /**
   * Places of this name and where they are, in the interface's language.
   * The server asks Wikidata, then the World Historical Gazetteer.
   */
  async findPlaces(name: string): Promise<LookedUpPlace[]> {
    const lang = currentLanguage().slice(0, 2);
    const answer = await this.call<PlaceLookupResponse>(
      "GET",
      `/api/lookup/place?q=${encodeURIComponent(name.trim())}&lang=${
        ["nl", "de", "fr", "es"].includes(lang) ? lang : "en"
      }`,
    );
    return answer.places;
  }

  /**
   * Searches a binder in the server's index: words in any order, word
   * forms and typos, results grouped per item (GET /api/binders/:id/search).
   */
  /**
   * Asks the server to read the text of a scan or a picture in a binder
   * (POST /api/binders/:id/recognize). It answers at once; the text comes
   * into the binder next to the file. Throws a ServerError when the device
   * should read it instead.
   */
  async recognize(id: string, path: string, hash: string): Promise<void> {
    await this.call("POST", `/api/binders/${encodeURIComponent(id)}/recognize`, {
      json: { path, hash },
    });
  }

  searchBinder(id: string, query: SearchQuery): Promise<SearchResults> {
    return this.call<SearchResults>(
      "GET",
      `/api/binders/${encodeURIComponent(id)}/search?${searchParams(query).toString()}`,
    );
  }

  /** The passages closest in meaning (Plus and Pro): GET /api/binders/:id/search?meaning=1. */
  searchBinderMeaning(id: string, query: SearchQuery): Promise<MeaningResults> {
    const params = searchParams(query);
    params.set("meaning", "1");
    return this.call<MeaningResults>(
      "GET",
      `/api/binders/${encodeURIComponent(id)}/search?${params.toString()}`,
    );
  }

  /** Vectors for texts, for search by meaning on a computer (Plus and Pro): POST /api/embed. */
  embed(texts: string[]): Promise<{ model: string; vectors: number[][] }> {
    return this.call("POST", "/api/embed", { json: { texts } });
  }

  /** The vectors the server made for a binder's passages, a page at a time (Plus and Pro). */
  binderVectors(
    id: string,
    offset: number,
    limit: number,
  ): Promise<{
    model: string;
    passages: Array<{ passage: string; hash: string; vector: number[] }>;
    total: number;
  }> {
    return this.call(
      "GET",
      `/api/binders/${encodeURIComponent(id)}/vectors?offset=${offset}&limit=${limit}`,
    );
  }

  /**
   * Related research for one paper (Plus and Pro): the papers like it, the papers it cites or
   * the papers that cite it, as the server finds them at OpenAlex.
   */
  related(query: RelatedQuery): Promise<RelatedResponse> {
    const params = new URLSearchParams({
      kind: query.kind,
      idKind: query.idKind,
      id: query.id,
      page: String(query.page),
      sort: query.sort,
    });
    return this.call<RelatedResponse>(
      "GET",
      `/api/lookup/related?${params.toString()}`,
    );
  }

  /**
   * Suggestions for the whole binder (Pro): the papers outside it that its papers point to
   * most, from their DOIs and PubMed IDs. The server keeps nothing.
   */
  suggestions(request: SuggestionsRequest): Promise<SuggestionsResponse> {
    return this.call<SuggestionsResponse>("POST", "/api/lookup/suggestions", {
      json: request,
    });
  }

  /** Sources in open collections (GET /api/lookup/sources), on every plan. */
  searchSources(query: SourceQuery): Promise<SourceSearchResponse> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query))
      if (value !== undefined && value !== "") params.set(key, String(value));
    return this.sourceCall(`/api/lookup/sources?${params.toString()}`);
  }

  /** One source, with its scan when it may be added; null when there is none any more. */
  async sourceDetails(id: string): Promise<SourceDetails | null> {
    try {
      const answer = await this.sourceCall<SourceDetailsResponse>(
        `/api/lookup/source?id=${encodeURIComponent(id)}`,
      );
      return answer.source;
    } catch (error) {
      if (error instanceof ServerError && error.status === 404) return null;
      throw error;
    }
  }

  private async sourceCall<T>(path: string): Promise<T> {
    try {
      return await this.call<T>("GET", path);
    } catch (error) {
      if (!(error instanceof ServerError)) throw error;
      const message = {
        401: t("Sign in to your Scholarkit account to search for sources."),
        429: t("Too many searches at once. Wait a moment."),
        502: t("The collections didn't answer. Try again later."),
      }[error.status];
      throw message ? new ServerError(error.status, error.code, message) : error;
    }
  }

  /** The bytes of a scan, from the address its details gave. Same origin only. */
  async sourceScan(path: string): Promise<Blob> {
    let response: Response;
    try {
      response = await fetch(path, { credentials: "same-origin" });
      if (response.ok) return await response.blob();
    } catch {
      throw new ServerError(
        0,
        "offline",
        t("The server can't be reached. Check your connection."),
      );
    }
    const error = (await response.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new ServerError(
      response.status,
      error?.error ?? "error",
      error?.message || failedMessage(response.status),
    );
  }

  /** Fetches a web address on the server. Same origin only, signed in by the session cookie. */
  async fetchWeb(url: string): Promise<WebFile> {
    let response: Response;
    try {
      response = await fetch("/api/web/fetch", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
    } catch {
      throw new ServerError(
        0,
        "offline",
        t("The server can't be reached. Check your connection."),
      );
    }
    if (!response.ok) {
      const error = (await response.json().catch(() => null)) as {
        error?: string;
        message?: string;
      } | null;
      throw new ServerError(
        response.status,
        error?.error ?? "error",
        error?.message || failedMessage(response.status),
      );
    }
    return {
      url: response.headers.get("x-fetched-url") ?? url,
      contentType: mediaTypeOf(response.headers.get("content-type") ?? ""),
      bytes: await response.arrayBuffer(),
    };
  }
}

/** The OpenAlex key kept with the account, as the store hands it to Binder. */
export const openAlexKeyOf = (server: BinderServer): OpenAlexKeyStore => ({
  get: () => server.openAlexKey(),
  save: (key) => server.saveOpenAlexKey(key),
  forget: () => server.forgetOpenAlexKey(),
});

/** Moving items from the binder `id` to the account's other binders, through the server. */
export function serverMover(
  server: BinderServer,
  id: string,
  open: (binder: string, item: string) => void,
): ItemMover {
  return {
    targets: async () =>
      (await server.projects())
        .filter((binder) => binder.writable && binder.id !== id)
        .map((binder) => ({
          id: binder.id,
          name: binder.name,
          sharedBy: binder.role === "owner" ? undefined : binder.owner.name,
          updatedAt: binder.updatedAt,
        })),
    move: (path, to) => server.moveItem(id, path, to),
    open,
    savesFromRapport: async () => (await server.rapportBinder()) === id,
  };
}
