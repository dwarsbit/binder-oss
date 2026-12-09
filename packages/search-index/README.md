# Search index

The search index of the Binder and Cursive desktop apps: a Rust crate on [Tantivy](https://github.com/quickwit-oss/tantivy). Both apps' `src-tauri` use it by path. The public mirrors get a copy under `packages/search-index`, and `scripts/mirror.mjs` points the path at it.

The apps build their search entries in TypeScript (`SearchEntry` in `@scholarkit/search`), as they do for every engine. They send the index only the entries that changed (`IndexSearch` in `@scholarkit/search/indexed`). A search returns the matching entries and their scores. The app groups them per item and cuts the excerpts, so results look the same whichever engine found them.

- **Where:** one index per binder or project, in the app's data folder under `search/`, named after a hash of the folder's path. It can always be built again: an index of an older `VERSION`, or one that can't be read, is made again from scratch.
- **Words:** folded the way `engine.ts` in `@scholarkit/search` folds them (lower case, without accents). Every query word must match, in one of four ways, each counting a little less than the one before:
  1. as typed;
  2. as another form of the word;
  3. as the start of a word, for the word still being typed;
  4. with one letter wrong from 5 letters, or two from 9.
- **Word forms:** each entry is stemmed in its own language, detected with whatlang (plus English when the language is unsure). A query word is stemmed in all 17 languages.
- **Meaning:** `vectors.bin` in the same folder keeps each passage's vector for search by meaning (`vectors.rs`; `VectorMeaning` in `@scholarkit/search/vectors`). The vectors come from our server, and the file holds one model's. Each vector is stored as 8-bit numbers with a scale. A search compares the query with every passage, since a binder has a few thousand at most. It scores them as Meilisearch does, (1 + cosine) / 2.
- **Tests:** `cargo test` runs the shared cases in `packages/search/src/cases.json`, which the memory engine and the server pass too.
