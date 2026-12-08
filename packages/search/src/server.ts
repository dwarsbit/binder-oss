import { MemorySearch } from "./memory.js";
import type {
  SearchEngine,
  SearchEntry,
  SearchQuery,
  SearchResults,
} from "./engine.js";

/** How long after the server failed it is asked again, in ms. */
const RETRY_MS = 60_000;

/**
 * A search engine that asks the server's index (Binder in the browser:
 * GET /api/binders/:id/search). The server groups the results as every
 * engine does; the app's own title and line under it win for the items it
 * knows, in its language. While the server doesn't answer, the memory
 * engine searches the entries the app has, and the server is asked again a
 * minute later.
 */
export class ServerSearch implements SearchEngine {
  private entries: SearchEntry[] = [];
  private known = new Map<string, { title: string; meta?: string }>();
  private fallback: MemorySearch | null = null;
  private failedAt = 0;

  constructor(
    private readonly ask: (query: SearchQuery) => Promise<SearchResults>,
    private readonly now: () => number = Date.now,
  ) {}

  /** Whether the memory engine answers, because the server didn't. */
  get failed() {
    return this.fallback !== null && this.now() - this.failedAt < RETRY_MS;
  }

  /** The entries the app has: for its own labels, and for when the server is away. */
  async set(entries: SearchEntry[]): Promise<void> {
    this.entries = entries;
    this.known = new Map(
      entries.map((entry) => [
        entry.item,
        { title: entry.title, ...(entry.meta ? { meta: entry.meta } : {}) },
      ]),
    );
    if (this.fallback) await this.fallback.set(entries);
  }

  async search(query: SearchQuery): Promise<SearchResults> {
    if (!this.failed) {
      try {
        const results = await this.ask(query);
        return {
          ...results,
          groups: results.groups.map((group) => ({
            ...group,
            ...this.known.get(group.item),
          })),
        };
      } catch (error) {
        console.error(error);
        this.failedAt = this.now();
      }
    }
    if (!this.fallback) {
      this.fallback = new MemorySearch();
      await this.fallback.set(this.entries);
    }
    return this.fallback.search(query);
  }
}
