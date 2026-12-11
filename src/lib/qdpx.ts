import { strToU8, zipSync } from "fflate";

/**
 * REFI-QDA files, the exchange format of NVivo, ATLAS.ti, MAXQDA and
 * other tools for qualitative research: a project (.qdpx, a zip with
 * `project.qde` and the sources' text) and a codebook alone (.qdc).
 * Binder's topics are the codes here, its topic groups the code sets.
 * See https://www.qdasoftware.org for the standard.
 */

/** A code: a topic, with what it means, its group and your notes on it. */
export interface QdaCode {
  name: string;
  description: string;
  /** The code set it is in; empty when none. */
  group: string;
  /** Your notes on the topic, as a memo on the code; empty for none. */
  memo: string;
}

/** A coded passage of a source's text, from `start` up to `end`, in characters. */
export interface QdaSelection {
  start: number;
  end: number;
  /** The codes it is on, by name. */
  codes: string[];
  /** Notes on the passage, each as a memo on it. */
  memos: Array<{ name: string; text: string }>;
}

/** A source as plain text: an interview's transcript, or a paper's text. */
export interface QdaSource {
  name: string;
  text: string;
  /** The codes the whole source is on, by name. */
  codes: string[];
  selections: QdaSelection[];
}

export interface QdaProject {
  name: string;
  codes: QdaCode[];
  sources: QdaSource[];
  created: Date;
}

/** Makes the GUIDs the files name their parts by; tests give their own. */
export type NewGuid = () => string;

const PROJECT_NS = "urn:QDA-XML:project:1.0";
const CODEBOOK_NS = "urn:QDA-XML:codebook:1.0";
const ORIGIN = "Binder";

/** Text as XML may hold it: escaped, without the control characters XML 1.0 refuses. */
export function xmlText(text: string): string {
  return (
    text
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
  );
}

/** How many characters, counted as the standard does (Unicode code points), come before a place in a string. */
export function codePointAt(text: string, index: number): number {
  let count = 0;
  for (let at = 0; at < index && at < text.length; at++) {
    const unit = text.charCodeAt(at);
    // The second half of a surrogate pair is part of the same character.
    if (unit >= 0xdc00 && unit <= 0xdfff && at > 0) {
      const before = text.charCodeAt(at - 1);
      if (before >= 0xd800 && before <= 0xdbff) continue;
    }
    count++;
  }
  return count;
}

/** The codes as XML, one line each, with their GUIDs. */
function codesXml(
  codes: QdaCode[],
  guids: Map<string, string>,
  memoGuids: Map<string, string> | null,
  indent: string,
): string[] {
  const lines: string[] = [];
  for (const code of codes) {
    const description = code.description
      ? `<Description>${xmlText(code.description)}</Description>`
      : "";
    const memo = memoGuids?.get(code.name);
    const noteRef = memo ? `<NoteRef targetGUID="${memo}"/>` : "";
    const attributes = `guid="${guids.get(code.name)}" name="${xmlText(code.name)}" isCodable="true"`;
    lines.push(
      description || noteRef
        ? `${indent}<Code ${attributes}>${description}${noteRef}</Code>`
        : `${indent}<Code ${attributes}/>`,
    );
  }
  return lines;
}

/** The groups of the codes, in the order of their first code. */
function groupsOf(codes: QdaCode[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const code of codes) {
    if (!code.group) continue;
    groups.set(code.group, [...(groups.get(code.group) ?? []), code.name]);
  }
  return groups;
}

/** A codebook alone, as a .qdc file: the codes with what they mean, and their groups as sets. */
export function codebookXml(
  codes: QdaCode[],
  newGuid: NewGuid = () => crypto.randomUUID(),
): string {
  const guids = new Map(codes.map((code) => [code.name, newGuid()]));
  const lines = [
    `<?xml version="1.0" encoding="utf-8"?>`,
    `<CodeBook xmlns="${CODEBOOK_NS}" origin="${ORIGIN}">`,
    `  <Codes>`,
    ...codesXml(codes, guids, null, "    "),
    `  </Codes>`,
  ];
  const groups = groupsOf(codes);
  if (groups.size) {
    lines.push(`  <Sets>`);
    for (const [name, members] of groups)
      lines.push(
        `    <Set guid="${newGuid()}" name="${xmlText(name)}">${members
          .map((member) => `<MemberCode guid="${guids.get(member)}"/>`)
          .join("")}</Set>`,
      );
    lines.push(`  </Sets>`);
  }
  lines.push(`</CodeBook>`, "");
  return lines.join("\n");
}

/** A project's files: `project.qde` and each source's text in `sources/`, by path. */
export function qdpxFiles(
  project: QdaProject,
  newGuid: NewGuid = () => crypto.randomUUID(),
): Record<string, string> {
  const when = project.created.toISOString().replace(/\.\d{3}Z$/, "Z");
  const codes = project.codes.filter((code) => code.name);
  const guids = new Map(codes.map((code) => [code.name, newGuid()]));
  const notes: string[] = [];
  const note = (name: string, text: string) => {
    const guid = newGuid();
    notes.push(
      `    <Note guid="${guid}" name="${xmlText(name)}" creationDateTime="${when}"><PlainTextContent>${xmlText(text)}</PlainTextContent></Note>`,
    );
    return guid;
  };
  const memoGuids = new Map<string, string>();
  for (const code of codes)
    if (code.memo.trim()) memoGuids.set(code.name, note(code.name, code.memo.trim()));

  const files: Record<string, string> = {};
  const sources: string[] = [];
  const coding = (names: string[], indent: string) =>
    names
      .filter((name) => guids.has(name))
      .map(
        (name) =>
          `${indent}<Coding guid="${newGuid()}" creationDateTime="${when}"><CodeRef targetGUID="${guids.get(name)}"/></Coding>`,
      );
  for (const source of project.sources) {
    const guid = newGuid();
    files[`sources/${guid}.txt`] = source.text;
    sources.push(
      `    <TextSource guid="${guid}" name="${xmlText(source.name)}" plainTextPath="internal://${guid}.txt" creationDateTime="${when}">`,
    );
    for (const selection of source.selections) {
      const start = codePointAt(source.text, selection.start);
      const end = codePointAt(source.text, selection.end);
      const passage = source.text.slice(selection.start, selection.end);
      const name = passage.length > 60 ? `${passage.slice(0, 57).trimEnd()}…` : passage;
      sources.push(
        `      <PlainTextSelection guid="${newGuid()}" name="${xmlText(name)}" startPosition="${start}" endPosition="${end}" creationDateTime="${when}">`,
        ...coding(selection.codes, "        "),
        ...selection.memos.map(
          (memo) => `        <NoteRef targetGUID="${note(memo.name, memo.text)}"/>`,
        ),
        `      </PlainTextSelection>`,
      );
    }
    sources.push(...coding(source.codes, "      "), `    </TextSource>`);
  }

  const lines = [
    `<?xml version="1.0" encoding="utf-8"?>`,
    `<Project xmlns="${PROJECT_NS}" name="${xmlText(project.name)}" origin="${ORIGIN}" creationDateTime="${when}">`,
    `  <CodeBook>`,
    `    <Codes>`,
    ...codesXml(codes, guids, memoGuids, "      "),
    `    </Codes>`,
    `  </CodeBook>`,
  ];
  if (sources.length) lines.push(`  <Sources>`, ...sources, `  </Sources>`);
  if (notes.length) lines.push(`  <Notes>`, ...notes, `  </Notes>`);
  const groups = groupsOf(codes);
  if (groups.size) {
    lines.push(`  <Sets>`);
    for (const [name, members] of groups)
      lines.push(
        `    <Set guid="${newGuid()}" name="${xmlText(name)}">${members
          .map((member) => `<MemberCode targetGUID="${guids.get(member)}"/>`)
          .join("")}</Set>`,
      );
    lines.push(`  </Sets>`);
  }
  lines.push(`</Project>`, "");
  files["project.qde"] = lines.join("\n");
  return files;
}

/** A project as a .qdpx file. */
export function qdpx(project: QdaProject, newGuid?: NewGuid): Uint8Array {
  const files = qdpxFiles(project, newGuid);
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
    ),
    { level: 6 },
  );
}
