# @scholarkit/molecule

Draws chemical structures and reactions, and knows what they are. The app, its dialog in Cursive and Polemic, Primer's questions and the tools for AI apps all use it. It has no interface and no React, and it draws with the writers of [`@scholarkit/plots`](../plots).

| File           | What it does                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `model.ts`     | A drawing: atoms, bonds, reaction arrows, notes, curved arrows, and the names and amounts of molecules |
| `elements.ts`  | All elements with their weights, and how many bonds and hydrogens an atom takes                        |
| `groups.ts`    | Short names such as OMe and CO₂H, with the atoms they stand for                                        |
| `graph.ts`     | Which atoms belong together: neighbors, molecules and rings                                            |
| `facts.ts`     | Formula, masses and the share of each element                                                          |
| `check.ts`     | Atoms with too many bonds, and what puts them right                                                    |
| `reaction.ts`  | What reacts to what, whether both sides add up, and what is missing                                    |
| `amounts.ts`   | From grams to moles, equivalents and the yield                                                         |
| `edit.ts`      | Every change to a drawing: bonds, rings, moving, turning, joining                                      |
| `room.ts`      | Keeps the distances in a reaction when its molecules get another shape                                 |
| `draw.ts`      | A drawing as marks at their places, in the sizes journals ask for                                      |
| `files.ts`     | SVG, PDF, links, and the drawing kept in its own file                                                  |
| `tex.ts`       | The same drawing for LaTeX, with chemfig                                                               |
| `molfile.ts`   | Molfile, for other chemistry programs                                                                  |
| `open.ts`      | Checks a drawing that comes from a file or a link                                                      |
| `words.ts`     | What is in a drawing, for people who can’t see it                                                      |
| `common.ts`    | Molecules that people draw often, by the names they type                                               |
| `chemistry.ts` | Reads SMILES and Molfile, lays out molecules, tells R from S, and compares molecules                   |
| `mechanism.ts` | Follows curved arrows and compares the result with what is drawn                                       |

The last two use [OpenChemLib](https://github.com/cheminfo/openchemlib-js) (BSD-3-Clause), a download of about 340 kB. They aren’t in the main entry, so that an app can load them when it needs them: `@scholarkit/molecule/chemistry` and `@scholarkit/molecule/mechanism`. Vite apps use `src/` without a build. Node services import `@scholarkit/molecule/node`, which has everything and which `pnpm build` makes in `dist/`.

Formulas and exact masses were compared with OpenChemLib for 3,161 molecules, and R and S for 2,920 stereocenters. They were all the same.
