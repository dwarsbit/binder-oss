/** Every DOI in a text, in the order they first appear, without repeats. */
export function doisIn(text: string): string[] {
  // A DOI broken over two lines after its slash, as PDFs often print them.
  const joined = text.replace(/(10\.\d{4,9}\/)\s*\n\s*/g, "$1");
  const found: string[] = [];
  for (const match of joined.matchAll(/\b10\.\d{4,9}\/[^\s"<>]+/g)) {
    const doi = trimDoi(match[0]);
    if (doi.length > doi.indexOf("/") + 1 && !found.some((seen) => sameDoi(seen, doi)))
      found.push(doi);
  }
  return found;
}

/** Whether two DOIs are the same: DOIs don't tell upper and lower case apart. */
export function sameDoi(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** A DOI without the punctuation of the sentence around it, keeping brackets it has itself. */
function trimDoi(doi: string): string {
  for (;;) {
    const last = doi.at(-1);
    if (last && /[.,;:'"’”]/.test(last)) doi = doi.slice(0, -1);
    else if (last === ")" && count(doi, "(") < count(doi, ")")) doi = doi.slice(0, -1);
    else if (last === "]" && count(doi, "[") < count(doi, "]")) doi = doi.slice(0, -1);
    else return doi;
  }
}

function count(text: string, char: string): number {
  return text.split(char).length - 1;
}
