# @scholarkit/chart

Turns a table of data into a chart. The app, its dialog in Cursive and Polemic, Binder's lists, Primer's questions and the tools for AI apps all use it. It has no interface and no React, and it draws with the writers of [`@scholarkit/plots`](../plots).

| File         | What it does                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `model.ts`   | A chart with its table: columns of text as they were typed, how the chart is built up, its look                    |
| `cells.ts`   | Reads numbers, dates and missing values from cells, and writes numbers                                             |
| `table.ts`   | Reads what someone pastes and CSV files, writes CSV, and puts columns with groups under each other                 |
| `stats.ts`   | Mean, spread, quartiles, confidence intervals and a straight trend, the same as in R                               |
| `suggest.ts` | The first chart for a table, and what stays when someone picks another kind. Fixed rules, no AI                    |
| `plan.ts`    | What a chart shows in the units of its data, with the numbers of each group and a text for people who can’t see it |
| `layout.ts`  | The plan at a size: every mark in pixels, and the places to point at                                               |
| `colors.ts`  | Six colors that stay apart with color blindness, tints and grays                                                   |
| `tex.ts`     | The same marks for LaTeX, with pgfplots                                                                            |
| `files.ts`   | SVG, PDF, links, and the chart kept in its own file                                                                |
| `open.ts`    | Checks a chart that comes from a file or a link                                                                    |
| `words.ts`   | What a chart says of itself, in English; an app passes its own                                                     |

A file or a link holds the whole table only when `kept` is passed: it can be data of participants, so an app asks first. Vite apps use `src/` without a build. Node services import `@scholarkit/chart/node`, which `pnpm build` makes in `dist/`.
