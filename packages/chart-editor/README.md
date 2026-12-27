# @scholarkit/chart-editor

The screens of Chart, on the engine in [`packages/chart`](../chart/README.md), with all its words.
Chart, Cursive and Polemic use it, so a change here is a change to all three.

- `ChartView`: a chart with everything to make it: its table, its settings and the numbers under it
- `ChartDialog`: the same over a document
- `Picture`: only the chart, with the numbers of what the pointer is on. Binder shows its lists
  with it
- `readFile`, `chartOf`, `pasted`: tables from CSV and Excel files, the clipboard, and charts from
  the files that hold them
- `chartFiles`: a chart as the files a document needs. The SVG holds the table; the PDF doesn't,
  because a paper goes to others

An app that puts charts in documents imports `useChart` from `@scholarkit/chart-editor/host`. It
loads the rest, with its styles, once someone opens a chart. Other apps import
`@scholarkit/chart-editor/chart.css` in their CSS. It uses the app's own tokens, such as `--tint`,
and follows dark mode by the class `dark`.

New texts go in the catalogs of each app that shows them: run `pnpm i18n` there.
