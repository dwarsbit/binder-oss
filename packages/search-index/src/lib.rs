//! The search index of the Binder and Cursive desktop apps, on Tantivy.
//!
//! The apps build their `SearchEntry` list in TypeScript
//! (`@scholarkit/search`), as for every other engine, and hand the entries
//! that changed to this index. A search answers with the matching entries
//! and their scores; the app groups them per item and cuts the excerpts, so
//! results look the same whichever engine found them.
//!
//! It finds what the memory engine finds (the shared cases in
//! `packages/search/src/cases.json`), and also word forms in 17
//! languages: each entry is stemmed in its own language, a query word in all.

mod vectors;
mod words;

use std::collections::HashMap;
use std::ops::Bound;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tantivy::collector::TopDocs;
use tantivy::directory::MmapDirectory;
use tantivy::query::{
    BooleanQuery, BoostQuery, ConstScoreQuery, DisjunctionMaxQuery, FuzzyTermQuery, Occur,
    PhraseQuery, Query, RangeQuery, TermQuery,
};
use tantivy::schema::{
    Field, IndexRecordOption, Schema, TextFieldIndexing, TextOptions, Value, INDEXED, STORED,
    STRING,
};
use tantivy::tokenizer::{TextAnalyzer, WhitespaceTokenizer};
use tantivy::{doc, Index, IndexReader, IndexWriter, ReloadPolicy, TantivyDocument, Term};

pub use vectors::{Close, Held, Passage, Vectors};
pub use words::{parse_query, ParsedQuery};

/// Bump when the schema or how entries are written changes: an index of
/// another version is built again from scratch.
const VERSION: &str = "1";

/// How much a title (with the byline) counts against the text.
const TITLE_WEIGHT: f32 = 3.0;
/// How much each way of matching a word counts, as in the memory engine.
const EXACT: f32 = 1.0;
const STEM: f32 = 0.9;
const START: f32 = 0.8;
const TYPO: f32 = 0.6;
/// The most entries a search returns, before they are grouped per item.
const MOST_HITS: usize = 2000;
/// The memory the writer may use before it writes to disk.
const WRITER_MEMORY: usize = 30_000_000;

/// One place to search, as `SearchEntry` in `engine.ts` in `@scholarkit/search`. Fields the
/// index doesn't need (place, meta) are left out.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    pub item: String,
    pub title: String,
    #[serde(default)]
    pub byline: String,
    #[serde(default)]
    pub text: String,
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub year: Option<i64>,
    /// What the app knows the entry by: when it changes, the entry is written again.
    #[serde(default)]
    pub hash: String,
}

/// What to leave out, as `SearchFilters` in `engine.ts` in `@scholarkit/search`.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Filters {
    pub kind: Option<String>,
    pub status: Option<String>,
    pub tag: Option<String>,
    pub year_from: Option<i64>,
    pub year_to: Option<i64>,
}

/// A search: the words as typed and the filters.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct SearchQuery {
    pub text: String,
    #[serde(default)]
    pub filters: Option<Filters>,
}

/// A matching entry and how well it matches.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Hit {
    pub id: String,
    pub score: f32,
}

#[derive(Clone, Copy)]
struct Fields {
    id: Field,
    item: Field,
    hash: Field,
    title: Field,
    text: Field,
    title_stems: Field,
    text_stems: Field,
    kind: Field,
    status: Field,
    tag: Field,
    year: Field,
}

fn schema() -> (Schema, Fields) {
    let mut builder = Schema::builder();
    // Words are folded and split here, so the index only splits on spaces.
    let words = |positions: bool| {
        TextOptions::default().set_indexing_options(
            TextFieldIndexing::default()
                .set_tokenizer("words")
                .set_index_option(if positions {
                    IndexRecordOption::WithFreqsAndPositions
                } else {
                    IndexRecordOption::WithFreqs
                }),
        )
    };
    let fields = Fields {
        id: builder.add_text_field("id", STRING | STORED),
        item: builder.add_text_field("item", STRING | STORED),
        hash: builder.add_text_field("hash", STORED),
        title: builder.add_text_field("title", words(true)),
        text: builder.add_text_field("text", words(true)),
        title_stems: builder.add_text_field("title_stems", words(false)),
        text_stems: builder.add_text_field("text_stems", words(false)),
        kind: builder.add_text_field("kind", STRING),
        status: builder.add_text_field("status", STRING),
        tag: builder.add_text_field("tag", STRING),
        year: builder.add_i64_field("year", INDEXED),
    };
    (builder.build(), fields)
}

/// A search index, on disk in its own folder or in memory.
pub struct SearchIndex {
    fields: Fields,
    reader: IndexReader,
    writer: Mutex<IndexWriter>,
    vectors: Vectors,
}

pub type Result<T> = std::result::Result<T, String>;

fn failed(error: impl std::fmt::Display) -> String {
    format!("The search index failed: {error}")
}

impl SearchIndex {
    /// The index in `folder`, made there if it isn't yet. An index of another
    /// version, or one that can't be read, is made again: it can always be
    /// built from the entries.
    pub fn open(folder: &Path) -> Result<Self> {
        let version = folder.join("version");
        let current = std::fs::read_to_string(&version).ok();
        if current.as_deref() != Some(VERSION) && folder.exists() {
            std::fs::remove_dir_all(folder).map_err(failed)?;
        }
        std::fs::create_dir_all(folder).map_err(failed)?;
        let (schema, _) = schema();
        let open = || -> tantivy::Result<Index> {
            let directory = MmapDirectory::open(folder)?;
            Index::open_or_create(directory, schema.clone())
        };
        let index = match open() {
            Ok(index) => index,
            Err(_) => {
                std::fs::remove_dir_all(folder).map_err(failed)?;
                std::fs::create_dir_all(folder).map_err(failed)?;
                open().map_err(failed)?
            }
        };
        std::fs::write(&version, VERSION).map_err(failed)?;
        Self::with(index, Some(folder.join("vectors.bin")))
    }

    /// An index in memory, for tests.
    pub fn in_memory() -> Result<Self> {
        let (schema, _) = schema();
        Self::with(Index::create_in_ram(schema), None)
    }

    fn with(index: Index, vectors: Option<PathBuf>) -> Result<Self> {
        let (_, fields) = schema();
        index
            .tokenizers()
            .register("words", TextAnalyzer::from(WhitespaceTokenizer::default()));
        let writer = index.writer(WRITER_MEMORY).map_err(failed)?;
        let reader = index
            .reader_builder()
            .reload_policy(ReloadPolicy::Manual)
            .try_into()
            .map_err(failed)?;
        Ok(Self {
            fields,
            reader,
            writer: Mutex::new(writer),
            vectors: Vectors::open(vectors),
        })
    }

    /// The passages' vectors for search by meaning, in a file next to the index.
    pub fn vectors(&self) -> &Vectors {
        &self.vectors
    }

    /// Every entry's id and hash: what the app compares its entries with.
    pub fn hashes(&self) -> Result<HashMap<String, String>> {
        let searcher = self.reader.searcher();
        let mut found = HashMap::new();
        for segment in searcher.segment_readers() {
            let store = segment.get_store_reader(64).map_err(failed)?;
            let alive = segment.alive_bitset();
            for doc in 0..segment.max_doc() {
                if alive.is_some_and(|set| !set.is_alive(doc)) {
                    continue;
                }
                let document: TantivyDocument = store.get(doc).map_err(failed)?;
                let text = |field| {
                    document
                        .get_first(field)
                        .and_then(|value| value.as_str())
                        .unwrap_or_default()
                        .to_string()
                };
                found.insert(text(self.fields.id), text(self.fields.hash));
            }
        }
        Ok(found)
    }

    /// Writes `entries`, in place of any with the same id, and takes out `removed`.
    pub fn update(&self, entries: &[Entry], removed: &[String]) -> Result<()> {
        let f = self.fields;
        let mut writer = self.writer.lock().map_err(failed)?;
        for id in removed {
            writer.delete_term(Term::from_field_text(f.id, id));
        }
        for entry in entries {
            writer.delete_term(Term::from_field_text(f.id, &entry.id));
            let title = words::words(&format!("{}\n{}", entry.title, entry.byline));
            let text = words::words(&entry.text);
            // The entry's language, from all of it: a title alone says too little.
            let languages = words::languages_of(&format!("{}. {}", entry.title, entry.text));
            let mut document = doc!(
                f.id => entry.id.as_str(),
                f.item => entry.item.as_str(),
                f.hash => entry.hash.as_str(),
                f.title => title.join(" "),
                f.text => text.join(" "),
                f.title_stems => words::stems(&title, &languages).join(" "),
                f.text_stems => words::stems(&text, &languages).join(" "),
            );
            if let Some(kind) = &entry.kind {
                document.add_text(f.kind, kind);
            }
            if let Some(status) = &entry.status {
                document.add_text(f.status, status);
            }
            for tag in &entry.tags {
                document.add_text(f.tag, tag);
            }
            if let Some(year) = entry.year {
                document.add_i64(f.year, year);
            }
            writer.add_document(document).map_err(failed)?;
        }
        writer.commit().map_err(failed)?;
        self.reader.reload().map_err(failed)
    }

    /// Takes out every entry.
    pub fn clear(&self) -> Result<()> {
        let mut writer = self.writer.lock().map_err(failed)?;
        writer.delete_all_documents().map_err(failed)?;
        writer.commit().map_err(failed)?;
        self.reader.reload().map_err(failed)
    }

    /// The entries that match, best first. Every word must match: as typed,
    /// as another form of it, with a letter or two wrong, or, for the word
    /// still being typed, as the start of a word.
    pub fn search(&self, query: &SearchQuery) -> Result<Vec<Hit>> {
        let parsed = parse_query(&query.text);
        if parsed.words.is_empty() {
            return Ok(Vec::new());
        }
        let f = self.fields;
        let mut clauses: Vec<(Occur, Box<dyn Query>)> = Vec::new();
        let last = parsed.words.len() - 1;
        for (at, word) in parsed.words.iter().enumerate() {
            let typing = parsed.typing && at == last;
            clauses.push((Occur::Must, Box::new(self.word_query(word, typing))));
        }
        for word in &parsed.without {
            for (field, stems) in [(f.title, f.title_stems), (f.text, f.text_stems)] {
                clauses.push((Occur::MustNot, term(field, word)));
                for stem in words::stems_everywhere(word) {
                    clauses.push((Occur::MustNot, term(stems, &stem)));
                }
            }
        }
        for phrase in &parsed.phrases {
            let either: Vec<(Occur, Box<dyn Query>)> = [f.title, f.text]
                .into_iter()
                .map(|field| (Occur::Should, phrase_query(field, phrase)))
                .collect();
            // A phrase only narrows: its words already count.
            clauses.push((
                Occur::Must,
                Box::new(ConstScoreQuery::new(
                    Box::new(BooleanQuery::new(either)),
                    0.0,
                )),
            ));
        }
        if let Some(filters) = &query.filters {
            for (field, value) in [
                (f.kind, &filters.kind),
                (f.status, &filters.status),
                (f.tag, &filters.tag),
            ] {
                if let Some(value) = value {
                    clauses.push((Occur::Must, filter(term(field, value))));
                }
            }
            if filters.year_from.is_some() || filters.year_to.is_some() {
                let bound = |year: Option<i64>| match year {
                    Some(year) => Bound::Included(Term::from_field_i64(f.year, year)),
                    None => Bound::Unbounded,
                };
                clauses.push((
                    Occur::Must,
                    filter(Box::new(RangeQuery::new(
                        bound(filters.year_from),
                        bound(filters.year_to),
                    ))),
                ));
            }
        }

        let searcher = self.reader.searcher();
        let top = searcher
            .search(
                &BooleanQuery::new(clauses),
                &TopDocs::with_limit(MOST_HITS).order_by_score(),
            )
            .map_err(failed)?;
        let mut hits = Vec::with_capacity(top.len());
        for (score, address) in top {
            let document: TantivyDocument = searcher.doc(address).map_err(failed)?;
            if let Some(id) = document.get_first(f.id).and_then(|value| value.as_str()) {
                hits.push(Hit {
                    id: id.to_string(),
                    score,
                });
            }
        }
        Ok(hits)
    }

    /// The ways one query word matches, of which the best counts.
    fn word_query(&self, word: &str, typing: bool) -> DisjunctionMaxQuery {
        let f = self.fields;
        let stems = words::stems_everywhere(word);
        let typos = words::typos_allowed(word);
        let mut ways: Vec<Box<dyn Query>> = Vec::new();
        for (field, stem_field, weight) in [
            (f.title, f.title_stems, TITLE_WEIGHT),
            (f.text, f.text_stems, 1.0),
        ] {
            ways.push(boost(term(field, word), weight * EXACT));
            for stem in &stems {
                ways.push(boost(term(stem_field, stem), weight * STEM));
            }
            let raw = Term::from_field_text(field, word);
            if typing {
                ways.push(boost(
                    Box::new(FuzzyTermQuery::new_prefix(raw.clone(), 0, true)),
                    weight * START,
                ));
            }
            if typos > 0 {
                ways.push(boost(
                    Box::new(FuzzyTermQuery::new(raw.clone(), typos, true)),
                    weight * TYPO,
                ));
                // A typo in the part typed so far: “studn” for “studnets”.
                if typing {
                    ways.push(boost(
                        Box::new(FuzzyTermQuery::new_prefix(raw, typos, true)),
                        weight * TYPO,
                    ));
                }
            }
        }
        DisjunctionMaxQuery::with_tie_breaker(ways, 0.1)
    }
}

fn term(field: Field, text: &str) -> Box<dyn Query> {
    Box::new(TermQuery::new(
        Term::from_field_text(field, text),
        IndexRecordOption::WithFreqs,
    ))
}

fn boost(query: Box<dyn Query>, by: f32) -> Box<dyn Query> {
    Box::new(BoostQuery::new(query, by))
}

/// A query that narrows without adding to the score.
fn filter(query: Box<dyn Query>) -> Box<dyn Query> {
    Box::new(ConstScoreQuery::new(query, 0.0))
}

fn phrase_query(field: Field, words: &[String]) -> Box<dyn Query> {
    if words.len() == 1 {
        return term(field, &words[0]);
    }
    let terms = words
        .iter()
        .map(|word| Term::from_field_text(field, word))
        .collect();
    Box::new(PhraseQuery::new(terms))
}

/// The indexes an app has open, by folder: the last few, so switching back
/// and forth between two binders doesn't open them again each time.
#[derive(Default)]
pub struct Indexes {
    open: Mutex<Vec<(PathBuf, Arc<SearchIndex>)>>,
}

/// How many indexes stay open.
const KEPT_OPEN: usize = 2;

impl Indexes {
    /// The index in `folder`, opened if it isn't yet.
    pub fn get(&self, folder: &Path) -> Result<Arc<SearchIndex>> {
        let mut open = self.open.lock().map_err(failed)?;
        if let Some(at) = open.iter().position(|(path, _)| path == folder) {
            let kept = open.remove(at);
            let index = kept.1.clone();
            open.push(kept);
            return Ok(index);
        }
        // Close the oldest first, so its writer lets go of the folder.
        while open.len() >= KEPT_OPEN {
            open.remove(0);
        }
        let index = Arc::new(SearchIndex::open(folder)?);
        open.push((folder.to_path_buf(), index.clone()));
        Ok(index)
    }

    /// Closes the index in `folder` and removes it from disk.
    pub fn forget(&self, folder: &Path) -> Result<()> {
        self.open
            .lock()
            .map_err(failed)?
            .retain(|(path, _)| path != folder);
        if folder.exists() {
            std::fs::remove_dir_all(folder).map_err(failed)?;
        }
        Ok(())
    }
}
