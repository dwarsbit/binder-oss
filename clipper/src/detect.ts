import type { Detected } from "./shared";

/**
 * What a page says it is: the identifiers and details of the paper it shows, from the tags
 * publishers add for Google Scholar (citation_*), Dublin Core (DC.*), JSON-LD, and the address.
 * The popup looks the identifiers up through our API; the details here are the fallback.
 */

const DOI = /\b(10\.\d{4,9}\/[^\s"'<>]+)/;
const ARXIV = /^(?:\d{4}\.\d{4,5}|[a-z]+(?:-[a-z]+)?(?:\.[A-Z]{2})?\/\d{7})$/;

/** A DOI from a tag's value or an address, without doi.org and trailing punctuation. */
export function doiIn(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  let text = value.trim();
  try {
    text = decodeURIComponent(text);
  } catch {
    // Not encoded.
  }
  const found = DOI.exec(text)?.[1];
  return found?.replace(/[.,;)\]]+$/, "");
}

/** An arXiv ID, without its version, from an arxiv.org address or a tag's value. */
export function arxivIn(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const fromUrl =
    /arxiv\.org\/(?:abs|pdf|html)\/([^?#]+?)(?:v\d+)?(?:\.pdf)?(?:[?#]|$)/i.exec(
      value,
    )?.[1];
  const id = (fromUrl ?? value.trim().replace(/^arxiv:/i, "")).replace(/v\d+$/, "");
  return ARXIV.test(id) ? id : undefined;
}

/** A PubMed ID from a PubMed address. */
export function pmidIn(url: string): string | undefined {
  return /pubmed\.ncbi\.nlm\.nih\.gov\/(\d{1,9})(?:[/?#]|$)/.exec(url)?.[1];
}

/** "Okafor, Maria" for a name written either way; an organization stays as it is. */
export function familyFirst(name: string): string {
  const clean = name.replace(/\s+/g, " ").trim();
  if (!clean || clean.includes(",")) return clean;
  const parts = clean.split(" ");
  if (parts.length < 2) return clean;
  const family = parts.pop()!;
  return `${family}, ${parts.join(" ")}`;
}

function metas(doc: Document, ...names: string[]): string[] {
  const values: string[] = [];
  for (const name of names) {
    for (const meta of doc.querySelectorAll(
      `meta[name="${name}" i], meta[property="${name}" i]`,
    )) {
      const content = meta.getAttribute("content")?.trim();
      if (content) values.push(content);
    }
  }
  return values;
}

const first = (doc: Document, ...names: string[]) => metas(doc, ...names)[0] ?? "";

/** The scholarly item a page's JSON-LD describes, if any. */
function jsonLdArticle(doc: Document): Record<string, unknown> | null {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown;
    try {
      data = JSON.parse(script.textContent ?? "");
    } catch {
      continue;
    }
    const nodes = (Array.isArray(data) ? data : [data]).flatMap((node) =>
      node && typeof node === "object" && "@graph" in node
        ? ((node as { "@graph": unknown[] })["@graph"] ?? [])
        : [node],
    );
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      const type = (node as { "@type"?: unknown })["@type"];
      const types = Array.isArray(type) ? type : [type];
      if (
        types.some((t) => t === "ScholarlyArticle" || t === "MedicalScholarlyArticle")
      )
        return node as Record<string, unknown>;
    }
  }
  return null;
}

const yearOf = (value: string) => /\b(1[5-9]\d\d|20\d\d)\b/.exec(value)?.[1] ?? "";

/** A page's paper and identifiers, as far as it says. */
export function detect(doc: Document, url: string): Detected {
  const found: Detected = {};
  const ld = jsonLdArticle(doc);
  const ldId = typeof ld?.identifier === "string" ? ld.identifier : "";
  found.doi =
    doiIn(
      first(doc, "citation_doi", "dc.identifier", "prism.doi", "bepress_citation_doi"),
    ) ??
    doiIn(ldId) ??
    (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(url) ? doiIn(url) : undefined);
  found.arxiv = arxivIn(first(doc, "citation_arxiv_id")) ?? arxivIn(url);
  found.pmid = first(doc, "citation_pmid").match(/^\d{1,9}$/)?.[0] ?? pmidIn(url);
  const pdf = first(doc, "citation_pdf_url");
  if (pdf) {
    try {
      found.pdfUrl = new URL(pdf, url).toString();
    } catch {
      // Not an address.
    }
  }

  const title =
    first(doc, "citation_title", "dc.title") ||
    (typeof ld?.headline === "string" ? ld.headline : "");
  if (title) {
    const authors = metas(doc, "citation_author", "dc.creator").map(familyFirst);
    const container = first(
      doc,
      "citation_journal_title",
      "citation_conference_title",
      "citation_inbook_title",
      "prism.publicationname",
    );
    const book = Boolean(first(doc, "citation_isbn")) && !container;
    found.work = {
      type: first(doc, "citation_conference_title")
        ? "conference"
        : first(doc, "citation_dissertation_institution")
          ? "thesis"
          : first(doc, "citation_technical_report_institution")
            ? "report"
            : book
              ? "book"
              : first(doc, "citation_inbook_title")
                ? "chapter"
                : "article",
      author: [...new Set(authors)],
      editor: [],
      title: title.replace(/\s+/g, " ").trim(),
      year: yearOf(
        first(
          doc,
          "citation_publication_date",
          "citation_date",
          "citation_online_date",
          "citation_year",
          "dc.date",
        ),
      ),
      container: found.arxiv && !container ? "arXiv" : container,
      publisher: first(doc, "citation_publisher", "dc.publisher"),
      place: "",
      volume: first(doc, "citation_volume"),
      issue: first(doc, "citation_issue"),
      pages: [first(doc, "citation_firstpage"), first(doc, "citation_lastpage")]
        .filter(Boolean)
        .join("-"),
      doi: found.doi ?? "",
      url,
      isbn: first(doc, "citation_isbn").replace(/[^\dX]/gi, ""),
      arxiv: found.arxiv ?? "",
      pmid: found.pmid ?? "",
    };
  }
  for (const key of Object.keys(found) as Array<keyof Detected>)
    if (found[key] === undefined) delete found[key];
  return found;
}
