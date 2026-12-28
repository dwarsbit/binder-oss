import { isShown } from "@scholarkit/features";
import {
  askLookup,
  useMolecule,
  type MoleculeHost,
} from "@scholarkit/molecule-editor/host";
import { transportFetch } from "@scholarkit/editor/lib/account";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import { desktopTransport } from "@/lib/server";

type Molecule = ReturnType<typeof useMolecule>;

const hasMolecule = __MOLECULE__ && isShown("molecule");

/** Molecules in notes. Null while Molecule is hidden. */
export const useMoleculeHere: (host: MoleculeHost) => Molecule | null =
  __MOLECULE__ && hasMolecule ? useMolecule : () => null;

/** Asks our server for names: the desktop app through its Rust side, which adds the token. */
export const moleculeNames =
  __MOLECULE__ && hasMolecule
    ? askLookup(
        isDesktop ? transportFetch(desktopTransport, "application/json") : undefined,
      )
    : undefined;
