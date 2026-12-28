# @scholarkit/molecule-editor

The screens of Molecule, on the engine in [`packages/molecule`](../molecule/README.md), with all its
words. Molecule, Cursive and Polemic use it, so a change here is a change to all three.

- `MoleculeView`: a drawing with everything to make it: the canvas and its tools, the facts and
  checks beside it, and the table of amounts under a reaction. With `plain` it is only the canvas,
  for a question that someone answers by drawing
- `MoleculeDialog`: the same over a document
- `Picture`: only the drawing, in the colors of the page
- `readFile`, `drawingFrom`: drawings from Molfiles, SD files, SMILES and the files that hold them
- `moleculeFiles`: a drawing as the files a document needs. The SVG and the LaTeX code hold the
  drawing, so that it opens again

What a press, a drag and a click do with each tool is in `src/gestures.ts`, without any interface.
What the checks say is in `src/words.ts`.

The app that shows it finds molecules by name: `lookup` asks our server, never a source itself.
Without it, only the common molecules in `packages/molecule` are found.

An app that puts molecules in documents imports `useMolecule` from `@scholarkit/molecule-editor/host`.
It loads the rest, with its styles and the chemistry engine, once someone opens a drawing. Other apps
import `@scholarkit/molecule-editor/molecule.css` in their CSS. It uses the app's own tokens, such as
`--tint`, and follows dark mode by the class `dark`.

New texts go in the catalogs of each app that shows them: run `pnpm i18n` there.
