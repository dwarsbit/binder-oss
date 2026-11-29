import type { FoundPaper } from "@scholarkit/contracts";
import { isOwnWriting, type Item } from "./binder";
import { sameWork } from "./items";

/** How the server finds a paper for related research: its DOI, else its PubMed ID. */
export interface RelatedId {
  idKind: "doi" | "pubmed";
  id: string;
}

const bareDoi = (doi: string) =>
  doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");

/**
 * The ID related research looks a source up by; null for notes, thoughts and sources
 * without one. An arXiv paper goes by the DOI arXiv gives every paper.
 */
export function relatedIdOf(item: Item): RelatedId | null {
  if (isOwnWriting(item.kind)) return null;
  const doi = bareDoi(item.doi);
  if (/^10\.\d{4,9}\/\S+$/.test(doi)) return { idKind: "doi", id: doi };
  if (/^\d{1,9}$/.test(item.pmid.trim()))
    return { idKind: "pubmed", id: item.pmid.trim() };
  const arxiv = item.arxiv.trim().replace(/v\d+$/, "");
  if (arxiv) return { idKind: "doi", id: `10.48550/arXiv.${arxiv}` };
  return null;
}

/** Whether the binder holds this paper already, by its DOI, PubMed ID or arXiv ID. */
export function inBinder(items: Item[], paper: FoundPaper): boolean {
  const arxiv = /^10\.48550\/arxiv\.(.+)$/i.exec(paper.doi)?.[1];
  return Boolean(
    (paper.doi && sameWork(items, "doi", paper.doi)) ||
    (paper.pmid && sameWork(items, "pubmed", paper.pmid)) ||
    (arxiv && sameWork(items, "arxiv", arxiv)) ||
    (paper.arxiv && sameWork(items, "arxiv", paper.arxiv)),
  );
}

/** The paper's graph on Connected Papers: by its DOI, else a search for its title. */
export function connectedPapersUrl(paper: { doi: string; title: string }): string {
  const doi = bareDoi(paper.doi);
  return doi
    ? `https://www.connectedpapers.com/api/redirect/doi/${doi.split("/").map(encodeURIComponent).join("/")}`
    : `https://www.connectedpapers.com/search?q=${encodeURIComponent(paper.title)}`;
}
