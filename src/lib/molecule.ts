import {
  askLookup,
  useMolecule,
  type MoleculeHost,
} from "@scholarkit/molecule-editor/host";
import { transportFetch } from "@scholarkit/editor/lib/account";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import { desktopTransport } from "@/lib/server";

type Molecule = ReturnType<typeof useMolecule>;

/** Molecules in notes. Null while Molecule is hidden: vite.config.ts says when. */
export const useMoleculeHere: (host: MoleculeHost) => Molecule | null = __MOLECULE__
  ? useMolecule
  : () => null;

/** Asks our server for names: the desktop app through its Rust side, which adds the token. */
export const moleculeNames = __MOLECULE__
  ? askLookup(
      isDesktop ? transportFetch(desktopTransport, "application/json") : undefined,
    )
  : undefined;
