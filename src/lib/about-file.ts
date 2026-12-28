import { isEpub, isPdf } from "./text";
import { authorsOf, namesOf, openEpub } from "./epub";
import type { NewItem } from "./binder";
import { pdfAbout } from "./pdf";

/**
 * What a file says about itself, for its item: an EPUB its book, a PDF its title and authors.
 * Nothing when it can't be read, so the item is named after the file.
 */
export async function aboutFile(file: File): Promise<Partial<NewItem>> {
  try {
    if (isEpub(file.name)) {
      const book = openEpub(await file.arrayBuffer());
      return {
        authors: authorsOf(book),
        year: book.year,
        publisher: book.publisher,
        isbn: book.isbn,
        ...(book.title && { title: book.title }),
      };
    }
    if (isPdf(file.name)) {
      const { title, authors } = await pdfAbout(await file.arrayBuffer());
      return title ? { title, authors: namesOf(authors) } : {};
    }
  } catch {
    // Added by its file name.
  }
  return {};
}
