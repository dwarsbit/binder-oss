import type { Drawing } from "@scholarkit/molecule";
import { t } from "@scholarkit/i18n";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { MoleculeFiles } from "./files";
import type { Lookup } from "./Search";

// The dialog and the engine are large: they load when someone makes or opens a drawing.
const parts = () => import("./lazy");
const Dialog = lazy(() =>
  parts().then(({ MoleculeDialog }) => ({ default: MoleculeDialog })),
);

export type { MoleculeFiles } from "./files";
export type { Lookup, Names } from "./Search";
export { moleculeCodes, withMoleculeCode, type MoleculeCode } from "./code";
export { askLookup } from "./server";

/** The drawing in LaTeX code of ours as an SVG picture, or null when there is none. */
export async function moleculePicture(code: string): Promise<string | null> {
  const { drawingIn, moleculeFiles } = await parts();
  const drawing = drawingIn(code);
  return drawing && moleculeFiles(drawing).svg;
}

/** What Molecule needs from an app and its project. */
export interface MoleculeHost {
  /** A drawing's file. Rejects when it can't be read. */
  read: (path: string) => Promise<string | Uint8Array>;
  /**
   * Keeps a drawing: at `path`, or as a new file. Gives its path. With `asCode` someone chose
   * LaTeX code over a picture.
   */
  save: (path: string | null, files: MoleculeFiles, asCode: boolean) => Promise<string>;
  lookup?: Lookup;
  /** For a paper: a new drawing can go in as LaTeX code too, and a picture has its size on paper. */
  code?: boolean;
  /** The first name of someone else who has the drawing open in the dialog now. */
  editing?: (path: string) => string | null;
  /** Tells the others which drawing is open here; null once it closes. */
  onEditing?: (path: string | null) => void;
  /** A drawing couldn't be opened. */
  onProblem: (message: string) => void;
}

interface Open {
  /** Null for a drawing that has no file. */
  path: string | null;
  /** For LaTeX code that is in the document: puts new code in its place. */
  replace?: (files: MoleculeFiles) => void;
  /** The LaTeX code isn't what Molecule wrote any more. */
  byHand?: boolean;
  drawing: Drawing;
  /** With the drawing once it is kept; with null when the dialog closes without. */
  done: (kept: KeptMolecule | null) => void;
}

/** A drawing that the dialog kept, and where. */
export interface KeptMolecule {
  path: string;
  files: MoleculeFiles;
}

/** Molecule in an app's documents: the dialog, and what opens it. */
export function useMolecule(host: MoleculeHost): {
  /** A new drawing, empty or of `start`. */
  make: (start?: { drawing?: Drawing; name?: string }) => Promise<KeptMolecule | null>;
  edit: (path: string) => Promise<KeptMolecule | null>;
  /** Changes a drawing that is in the document as LaTeX code. `replace` throws when it can't. */
  editCode: (code: string, replace: (files: MoleculeFiles) => void) => Promise<void>;
  dialog: ReactNode;
} {
  const [open, setOpen] = useState<Open | null>(null);
  const latest = useRef(host);
  useEffect(() => {
    latest.current = host;
  });

  const make = useCallback(
    async ({ drawing, name = "" }: { drawing?: Drawing; name?: string } = {}) => {
      try {
        const { newDrawing } = await parts();
        return await new Promise<KeptMolecule | null>((done) =>
          setOpen({ path: null, drawing: drawing ?? newDrawing(name), done }),
        );
      } catch {
        latest.current.onProblem(
          t("Molecule couldn’t be opened. Check your connection and try again."),
        );
        return null;
      }
    },
    [],
  );

  const edit = useCallback(async (path: string) => {
    const { read, onEditing, onProblem } = latest.current;
    try {
      const [file, { drawingIn }] = await Promise.all([read(path), parts()]);
      const drawing = drawingIn(file);
      if (!drawing) throw new Error(path);
      onEditing?.(path);
      return await new Promise<KeptMolecule | null>((done) =>
        setOpen({ path, drawing, done }),
      );
    } catch {
      onProblem(
        t("{name} can’t be opened. The file may be damaged or gone.", {
          name: path.slice(path.lastIndexOf("/") + 1),
        }),
      );
      return null;
    }
  }, []);

  const editCode = useCallback(
    async (code: string, replace: (files: MoleculeFiles) => void) => {
      const { onProblem } = latest.current;
      try {
        const { drawingIn, moleculeFiles } = await parts();
        const drawing = drawingIn(code);
        if (!drawing) return onProblem(t("The drawing in this code is damaged."));
        const flat = (text: string) => text.replace(/\s+/g, " ");
        const byHand = flat(moleculeFiles(drawing).tex()) !== flat(code);
        setOpen({ path: null, drawing, replace, byHand, done: () => {} });
      } catch {
        onProblem(
          t("Molecule couldn’t be opened. Check your connection and try again."),
        );
      }
    },
    [],
  );

  const close = () => {
    open?.done(null);
    setOpen(null);
    host.onEditing?.(null);
  };
  return {
    make,
    edit,
    editCode,
    dialog: open && (
      <Suspense fallback={null}>
        <Dialog
          key={open.drawing.id}
          drawing={open.drawing}
          lookup={host.lookup}
          code={host.code && !open.path && !open.replace}
          existing={open.path !== null || open.replace !== undefined}
          byHand={open.byHand}
          editing={open.path ? (host.editing?.(open.path) ?? null) : null}
          onSave={async (drawing, asCode) => {
            const { moleculeFiles } = await parts();
            const files = moleculeFiles(drawing, host.code ? 1 : undefined);
            if (open.replace) return open.replace(files);
            open.done({ path: await host.save(open.path, files, asCode), files });
          }}
          onClose={close}
        />
      </Suspense>
    ),
  };
}
