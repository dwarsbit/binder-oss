// @vitest-environment node
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { namesOf } from "./epub";
import { typedLookup, urlOf } from "./items";
import { aboutPdf } from "./pdf";

describe("what a PDF says about itself", () => {
  it("is read from its metadata", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    pdf.setTitle("Reading on paper and screens");
    pdf.setAuthor("Pablo Delgado, Cristina Vargas and Ladislao Salmerón");
    const doc = await getDocument({ data: await pdf.save() }).promise;
    const about = aboutPdf((await doc.getMetadata()).info);
    await doc.loadingTask.destroy();
    expect(about.title).toBe("Reading on paper and screens");
    expect(namesOf(about.authors)).toEqual([
      "Delgado, Pablo",
      "Vargas, Cristina",
      "Salmerón, Ladislao",
    ]);
  });

  it("takes names in either order", () => {
    const authors = (Author: string) => aboutPdf({ Title: "A title", Author }).authors;
    expect(authors("Vaswani, Ashish; Shazeer, Noam")).toEqual([
      "Vaswani, Ashish",
      "Shazeer, Noam",
    ]);
    expect(authors("Vaswani, Ashish")).toEqual(["Vaswani, Ashish"]);
    expect(authors("Jane Austen")).toEqual(["Jane Austen"]);
    expect(authors("")).toEqual([]);
    expect(authors("admin")).toEqual([]);
  });

  it("leaves out what a program put there", () => {
    for (const Title of [
      "Microsoft Word - thesis_v3.docx",
      "main.tex",
      "Untitled 1",
      "untitled",
      "Document1",
      "paper",
      undefined,
    ])
      expect(aboutPdf({ Title, Author: "Jane Austen" })).toEqual({
        title: "",
        authors: [],
      });
  });
});

describe("a number typed in Add to binder", () => {
  it("is a PubMed ID, and never a link", () => {
    expect(typedLookup(" 31452104 ")).toEqual({ kind: "pubmed", id: "31452104" });
    expect(typedLookup("9780262035613")).toMatchObject({ kind: "isbn" });
    expect(typedLookup("2026")).toBeNull();
    expect(urlOf("31452104")).toBeNull();
    expect(urlOf("example.org/31452104")).toBe("https://example.org/31452104");
  });
});
