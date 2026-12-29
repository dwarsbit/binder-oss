/**
 * Whether two sources are the same work: by an ID they share, else by title, year and first
 * author. The server has the same rules (apps/api/src/binder-same.ts): keep them in step.
 */

/** What a source is told apart by. */
export interface Work {
  title: string;
  year: string;
  authors: string[];
  doi: string;
  isbn: string;
  arxiv: string;
  pmid: string;
}

const plain = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The keys a work is known by: works are the same when they share one. */
export function sourceKeys(work: Work): string[] {
  const doi = work.doi
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .trim()
    .toLowerCase();
  const isbn = work.isbn.replace(/[\s-]/g, "").toUpperCase();
  const arxiv = work.arxiv.trim().replace(/v\d+$/, "").toLowerCase();
  const pmid = work.pmid.trim();
  const year = work.year.trim();
  const title = plain(work.title);
  const family = plain((work.authors[0] ?? "").split(",")[0]);
  return [
    doi && `doi:${doi}`,
    // Chapters of one book share its ISBN.
    isbn && `isbn:${isbn}:${title}`,
    arxiv && `arxiv:${arxiv}`,
    pmid && `pmid:${pmid}`,
    title && (family || year) && `work:${title}:${family}:${year}`,
  ].filter(Boolean);
}
