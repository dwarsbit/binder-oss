// Keeps the work behind a picture inside its file, so that the app can open the file again.

import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";

/** The most that comes out of a file, whatever it says it holds, unless its app needs more. */
const MOST = 1_000_000;

/** Anything JSON can hold as one line of plain text, behind a name such as "formula-sheet". */
export function pack(name: string, value: unknown): string {
  let text = "";
  for (const byte of zlibSync(strToU8(JSON.stringify(value)), { level: 9 }))
    text += String.fromCharCode(byte);
  return `${name}:${btoa(text)}`;
}

/** What `pack` put in a file, an SVG, a PDF or LaTeX code, or null. Its reader still checks it. */
export function unpack(name: string, file: string | Uint8Array, most = MOST): unknown {
  const text = typeof file === "string" ? file : strFromU8(file, true);
  const found = new RegExp(`(?<![\\w-])${name}:([A-Za-z0-9+/=]+)`).exec(text);
  if (!found) return null;
  try {
    const bytes = Uint8Array.from(atob(found[1]), (c) => c.charCodeAt(0));
    return JSON.parse(strFromU8(unzlibSync(bytes, { out: new Uint8Array(most) })));
  } catch {
    return null;
  }
}
