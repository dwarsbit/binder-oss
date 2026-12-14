import type { ClipPdf } from "@scholarkit/contracts";

/**
 * A paper's PDF, fetched by the extension with the access the reader has: a PDF open in the tab,
 * or the one the page links to, with the browser's cookies for that site, so a library's or a
 * publisher's sign-in counts. The bytes go to the binder as a file (PUT
 * /api/projects/:id/assets/:hash), and the clip names them by their hash. Where the extension
 * can't fetch the link, the server fetches it instead (public internet only).
 */

/** The largest PDF the extension uploads: ASSET_MAX_BYTES on our server. */
export const PDF_MAX_BYTES = 50 * 1024 * 1024;

/** Whether bytes are a PDF: by their first bytes, whatever the site said they are. */
export const isPdfBytes = (bytes: Uint8Array) =>
  bytes.length > 5 &&
  bytes[0] === 0x25 &&
  bytes[1] === 0x50 &&
  bytes[2] === 0x44 &&
  bytes[3] === 0x46 &&
  bytes[4] === 0x2d;

const hex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

/** A PDF's bytes from its address with the reader's cookies, or null when that doesn't work. */
export async function fetchPdf(url: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const response = await fetch(url, { credentials: "include" });
    if (!response.ok) return null;
    const declared = Number(response.headers.get("content-length") ?? Number.NaN);
    if (declared > PDF_MAX_BYTES) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length <= PDF_MAX_BYTES && isPdfBytes(bytes) ? bytes : null;
  } catch {
    return null;
  }
}

/** Whether the tab shows a PDF the content script can't reach, as Firefox's viewer. */
export async function looksLikePdf(url: string): Promise<boolean> {
  if (/\.pdf(?:$|[?#])/i.test(new URL(url).pathname)) return true;
  try {
    const response = await fetch(url, { method: "HEAD", credentials: "include" });
    return (response.headers.get("content-type") ?? "")
      .toLowerCase()
      .startsWith("application/pdf");
  } catch {
    return false;
  }
}

/**
 * Puts a PDF in the binder and answers how the clip names it: by its hash once uploaded, or by
 * its address for the server to fetch when the extension couldn't.
 */
export async function pdfForClip(
  url: string,
  upload: (hash: string, bytes: Uint8Array<ArrayBuffer>) => Promise<void>,
): Promise<ClipPdf> {
  const bytes = await fetchPdf(url);
  if (!bytes) return { url };
  const hash = hex(await crypto.subtle.digest("SHA-256", bytes));
  await upload(hash, bytes);
  return { hash, size: bytes.length };
}
