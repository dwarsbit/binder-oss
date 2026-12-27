# @scholarkit/plots

Draws a plot: axes with round numbers, lines, shades, points, and a legend. [`@scholarkit/formula`](../formula) turns formulas into such a picture; this package knows nothing of formulas or sheets, so that another app can draw its own. It has no interface and no text.

| File         | What it does                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `picture.ts` | The picture: a frame with its axes (`frameOf`), what stands on it, and the legend under it (`withLegend`) |
| `ticks.ts`   | Round numbers along a side, and π/2, π, 3π/2                                                              |
| `trace.ts`   | Follows a function in pieces, with a gap where it jumps or has no value                                   |
| `contour.ts` | The line where a function of x and y is 0, and the area where it is above that                            |
| `fit.ts`     | The line, power, or function of someone's own that lies closest to points, with R²                        |
| `draw.ts`    | A picture as SVG and as PDF, in the colors of a `Look`                                                    |
| `marks.ts`   | The writers of SVG and PDF: lines, areas, dots and text, for a picture of another kind too                |
| `tex.ts`     | A picture for LaTeX, with pgfplots                                                                        |
| `times.ts`   | How wide text is in Times and Helvetica, which every reader of PDF has                                    |
| `kept.ts`    | The work behind a picture, kept in its file under the app's own name                                      |

Everything in a picture is in pixels from the top left. `frame.toX` and `frame.toY` give the place of a value. Vite apps use `src/` without a build. Node gets `dist/`, which `pnpm build` makes.
