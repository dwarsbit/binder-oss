// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { arxivIn, detect, doiIn, familyFirst, pmidIn } from "./detect";

const page = (head: string) =>
  new DOMParser().parseFromString(
    `<html><head>${head}</head><body></body></html>`,
    "text/html",
  );

describe("what a page says it is", () => {
  it("reads a journal's citation tags", () => {
    const found = detect(
      page(`
        <meta name="citation_title" content="Feedback timing and learning gains">
        <meta name="citation_author" content="Okafor, Maria">
        <meta name="citation_author" content="Jonas Lindqvist">
        <meta name="citation_journal_title" content="Open Review of Education">
        <meta name="citation_publication_date" content="2026/03/14">
        <meta name="citation_volume" content="14">
        <meta name="citation_firstpage" content="112">
        <meta name="citation_lastpage" content="131">
        <meta name="citation_doi" content="doi:10.5555/oer.2026.0417">
        <meta name="citation_pdf_url" content="/article/417/pdf">`),
      "https://journal.test/article/417",
    );
    expect(found.doi).toBe("10.5555/oer.2026.0417");
    expect(found.pdfUrl).toBe("https://journal.test/article/417/pdf");
    expect(found.work).toMatchObject({
      type: "article",
      title: "Feedback timing and learning gains",
      author: ["Okafor, Maria", "Lindqvist, Jonas"],
      container: "Open Review of Education",
      year: "2026",
      volume: "14",
      pages: "112-131",
      url: "https://journal.test/article/417",
    });
  });

  it("finds IDs in addresses and JSON-LD", () => {
    expect(detect(page(""), "https://arxiv.org/abs/2101.00001v2").arxiv).toBe(
      "2101.00001",
    );
    expect(detect(page(""), "https://pubmed.ncbi.nlm.nih.gov/31452104/").pmid).toBe(
      "31452104",
    );
    expect(detect(page(""), "https://doi.org/10.1000/xyz.1").doi).toBe("10.1000/xyz.1");
    expect(
      detect(
        page(
          `<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"ScholarlyArticle","headline":"A study","identifier":"https://doi.org/10.1234/abc"}]}</script>`,
        ),
        "https://site.test/a",
      ),
    ).toMatchObject({ doi: "10.1234/abc", work: { title: "A study" } });
    expect(detect(page("<title>Blog</title>"), "https://blog.test/post")).toEqual({});
  });

  it("cleans identifiers and names", () => {
    expect(doiIn("https://doi.org/10.1000%2Fabc.")).toBe("10.1000/abc");
    expect(arxivIn("https://arxiv.org/pdf/2101.00001v3.pdf")).toBe("2101.00001");
    expect(arxivIn("hep-th/9901001")).toBe("hep-th/9901001");
    expect(arxivIn("not an id")).toBeUndefined();
    expect(pmidIn("https://example.org/123")).toBeUndefined();
    expect(familyFirst("Maria  Okafor")).toBe("Okafor, Maria");
    expect(familyFirst("UNESCO")).toBe("UNESCO");
  });
});
