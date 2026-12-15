import { invoke } from "@tauri-apps/api/core";
import {
  EXPORT_FORMATS,
  type ExportFormat,
} from "@scholarkit/editor/references/export";
import { isDesktop } from "@scholarkit/editor/lib/platform";

/**
 * Saves an export as a file. The desktop app asks where, in the
 * system's save dialog; a browser downloads it. Gives false when the
 * save dialog was cancelled.
 */
export async function saveExport(
  name: string,
  format: ExportFormat,
  text: string,
): Promise<boolean> {
  const entry = EXPORT_FORMATS.find((candidate) => candidate.id === format);
  if (!entry) return false;
  return saveTextFile(name, entry, text);
}

/** What a saved file is: the name its kind has in the save dialog, its extension and its media type. */
export interface TextFileKind {
  label: string;
  extension: string;
  mediaType: string;
}

export const MARKDOWN: TextFileKind = {
  label: "Markdown",
  extension: "md",
  mediaType: "text/markdown;charset=utf-8",
};

export const CSV: TextFileKind = {
  label: "CSV",
  extension: "csv",
  mediaType: "text/csv;charset=utf-8",
};

/** Saves text as a file, as `saveExport` does. The desktop app saves only the extensions it knows. */
export async function saveTextFile(
  name: string,
  kind: TextFileKind,
  text: string,
): Promise<boolean> {
  if (isDesktop) {
    return invoke<boolean>("export_save", {
      name,
      format: kind.label,
      extension: kind.extension,
      text,
    }).catch((error: unknown) => {
      throw new Error(typeof error === "string" ? error : String(error));
    });
  }
  const url = URL.createObjectURL(new Blob([text], { type: kind.mediaType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** A REFI-QDA project: coded interviews for NVivo, ATLAS.ti and MAXQDA. */
export const QDPX: TextFileKind = {
  label: "REFI-QDA project",
  extension: "qdpx",
  mediaType: "application/zip",
};

/** A REFI-QDA codebook: the topics alone, as codes. */
export const QDC: TextFileKind = {
  label: "REFI-QDA codebook",
  extension: "qdc",
  mediaType: "application/xml;charset=utf-8",
};

/** Bytes as base64, for the desktop app's save. */
function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** Saves a file that isn't text, such as a zip, as `saveTextFile` saves text. */
export async function saveBinaryFile(
  name: string,
  kind: TextFileKind,
  bytes: Uint8Array,
): Promise<boolean> {
  if (isDesktop) {
    return invoke<boolean>("export_save", {
      name,
      format: kind.label,
      extension: kind.extension,
      bytes: base64(bytes),
    }).catch((error: unknown) => {
      throw new Error(typeof error === "string" ? error : String(error));
    });
  }
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: kind.mediaType }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
