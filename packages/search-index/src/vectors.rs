//! Search by meaning in the desktop apps: each passage's vector (from an
//! embedding model on our server, see `meaning.ts` in `@scholarkit/search`)
//! kept in one file next to the binder's Tantivy index, `vectors.bin`.
//!
//! A binder has a few thousand passages at most, so a search compares the
//! query with every one of them: no vector index is needed. Each vector is
//! kept as 8-bit numbers with a scale, a quarter of the size of 32-bit ones,
//! which changes a score by less than a hundredth.
//!
//! The file holds the vectors of one model: vectors of another model (a
//! different `model`) replace them all. Like the index, it can always be
//! made again.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};

use crate::Result;

/// The file's first bytes, with its version.
const MAGIC: &[u8; 4] = b"SKV1";

fn failed(error: impl std::fmt::Display) -> String {
    format!("The vectors for search by meaning failed: {error}")
}

/// A passage's vector, as the app hands it over.
#[derive(Debug, Clone, Deserialize)]
pub struct Passage {
    /// The passage's key: its entry's id, `~`, its number.
    pub key: String,
    /// What the app knows the passage's text and model by.
    pub hash: String,
    pub vector: Vec<f32>,
}

/// What the file holds: the model and each passage's hash.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Held {
    pub model: String,
    pub hashes: HashMap<String, String>,
}

/// A passage close in meaning to a query, with a score from 0 to 1: (1 + cosine) / 2, as
/// Meilisearch scores them on the server.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Close {
    pub key: String,
    pub score: f32,
}

struct Record {
    hash: String,
    scale: f32,
    data: Vec<i8>,
}

#[derive(Default)]
struct Loaded {
    model: String,
    dims: usize,
    records: HashMap<String, Record>,
}

/// The vectors of one binder: in a file, or in memory for tests.
pub struct Vectors {
    path: Option<PathBuf>,
    loaded: Mutex<Option<Loaded>>,
}

/// A vector of length one, or None for one of zeros.
fn unit(vector: &[f32]) -> Option<Vec<f32>> {
    let length = vector.iter().map(|x| x * x).sum::<f32>().sqrt();
    (length > 0.0 && length.is_finite()).then(|| vector.iter().map(|x| x / length).collect())
}

fn quantize(vector: &[f32]) -> Option<Record> {
    let unit = unit(vector)?;
    let most = unit.iter().fold(0f32, |most, x| most.max(x.abs()));
    let scale = most / 127.0;
    let data = unit
        .iter()
        .map(|x| (x / scale).round().clamp(-127.0, 127.0) as i8)
        .collect();
    Some(Record {
        hash: String::new(),
        scale,
        data,
    })
}

fn read_u32(input: &mut impl Read) -> std::io::Result<u32> {
    let mut bytes = [0u8; 4];
    input.read_exact(&mut bytes)?;
    Ok(u32::from_le_bytes(bytes))
}

fn read_text(input: &mut impl Read) -> std::io::Result<String> {
    let length = read_u32(input)? as usize;
    let mut bytes = vec![0u8; length];
    input.read_exact(&mut bytes)?;
    String::from_utf8(bytes).map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))
}

fn write_text(output: &mut impl Write, text: &str) -> std::io::Result<()> {
    output.write_all(&(text.len() as u32).to_le_bytes())?;
    output.write_all(text.as_bytes())
}

fn read_file(path: &Path) -> std::io::Result<Loaded> {
    let mut input = std::io::BufReader::new(std::fs::File::open(path)?);
    let mut magic = [0u8; 4];
    input.read_exact(&mut magic)?;
    if &magic != MAGIC {
        return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            "not a vectors file",
        ));
    }
    let model = read_text(&mut input)?;
    let dims = read_u32(&mut input)? as usize;
    let count = read_u32(&mut input)? as usize;
    let mut records = HashMap::with_capacity(count);
    for _ in 0..count {
        let key = read_text(&mut input)?;
        let hash = read_text(&mut input)?;
        let mut scale = [0u8; 4];
        input.read_exact(&mut scale)?;
        let mut data = vec![0u8; dims];
        input.read_exact(&mut data)?;
        records.insert(
            key,
            Record {
                hash,
                scale: f32::from_le_bytes(scale),
                data: data.into_iter().map(|b| b as i8).collect(),
            },
        );
    }
    Ok(Loaded {
        model,
        dims,
        records,
    })
}

fn write_file(path: &Path, loaded: &Loaded) -> std::io::Result<()> {
    // Written beside it first, so a crash never leaves half a file.
    let next = path.with_extension("bin.next");
    {
        let mut output = std::io::BufWriter::new(std::fs::File::create(&next)?);
        output.write_all(MAGIC)?;
        write_text(&mut output, &loaded.model)?;
        output.write_all(&(loaded.dims as u32).to_le_bytes())?;
        output.write_all(&(loaded.records.len() as u32).to_le_bytes())?;
        for (key, record) in &loaded.records {
            write_text(&mut output, key)?;
            write_text(&mut output, &record.hash)?;
            output.write_all(&record.scale.to_le_bytes())?;
            let bytes: Vec<u8> = record.data.iter().map(|&x| x as u8).collect();
            output.write_all(&bytes)?;
        }
        output.flush()?;
    }
    std::fs::rename(&next, path)
}

impl Vectors {
    /// The vectors in the file at `path`, or in memory without one. A file that can't be read is
    /// taken as empty.
    pub fn open(path: Option<PathBuf>) -> Self {
        Self {
            path,
            loaded: Mutex::new(None),
        }
    }

    fn loaded(&self) -> Result<MutexGuard<'_, Option<Loaded>>> {
        let mut guard = self.loaded.lock().map_err(failed)?;
        if guard.is_none() {
            let read = self
                .path
                .as_deref()
                .filter(|path| path.exists())
                .and_then(|path| read_file(path).ok());
            *guard = Some(read.unwrap_or_default());
        }
        Ok(guard)
    }

    fn save(&self, loaded: &Loaded) -> Result<()> {
        match &self.path {
            Some(path) => write_file(path, loaded).map_err(failed),
            None => Ok(()),
        }
    }

    /// The model and each passage's hash: what the app compares its passages with.
    pub fn held(&self) -> Result<Held> {
        let guard = self.loaded()?;
        let loaded = guard.as_ref().expect("loaded");
        Ok(Held {
            model: loaded.model.clone(),
            hashes: loaded
                .records
                .iter()
                .map(|(key, record)| (key.clone(), record.hash.clone()))
                .collect(),
        })
    }

    /// Writes `put`, in place of any with the same key, and takes out `removed`. Vectors of
    /// another model, or of another length, replace all the ones held.
    pub fn update(&self, model: &str, put: &[Passage], removed: &[String]) -> Result<()> {
        let mut guard = self.loaded()?;
        let loaded = guard.as_mut().expect("loaded");
        let dims = put.first().map(|passage| passage.vector.len());
        if loaded.model != model || dims.is_some_and(|dims| dims != loaded.dims) {
            loaded.records.clear();
            loaded.model = model.to_string();
            loaded.dims = dims.unwrap_or(0);
        }
        for key in removed {
            loaded.records.remove(key);
        }
        for passage in put {
            if passage.vector.len() != loaded.dims {
                return Err(failed(format!(
                    "a vector has {} numbers, not {}",
                    passage.vector.len(),
                    loaded.dims
                )));
            }
            if let Some(mut record) = quantize(&passage.vector) {
                record.hash = passage.hash.clone();
                loaded.records.insert(passage.key.clone(), record);
            }
        }
        self.save(loaded)
    }

    /// The passages closest in meaning to `vector`, at least `min_score`, the closest first.
    pub fn search(&self, vector: &[f32], limit: usize, min_score: f32) -> Result<Vec<Close>> {
        let guard = self.loaded()?;
        let loaded = guard.as_ref().expect("loaded");
        let Some(query) = unit(vector).filter(|query| query.len() == loaded.dims) else {
            return Ok(Vec::new());
        };
        let mut found: Vec<Close> = loaded
            .records
            .iter()
            .filter_map(|(key, record)| {
                let dot: f32 = record
                    .data
                    .iter()
                    .zip(&query)
                    .map(|(&x, q)| x as f32 * q)
                    .sum();
                let score = (1.0 + dot * record.scale) / 2.0;
                (score >= min_score).then(|| Close {
                    key: key.clone(),
                    score,
                })
            })
            .collect();
        found.sort_by(|a, b| b.score.total_cmp(&a.score).then_with(|| a.key.cmp(&b.key)));
        found.truncate(limit);
        Ok(found)
    }

    /// Takes out every vector, as when the index is made again.
    pub fn clear(&self) -> Result<()> {
        let mut guard = self.loaded.lock().map_err(failed)?;
        *guard = Some(Loaded::default());
        if let Some(path) = &self.path {
            if path.exists() {
                std::fs::remove_file(path).map_err(failed)?;
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn passage(key: &str, vector: &[f32]) -> Passage {
        Passage {
            key: key.into(),
            hash: format!("h-{key}"),
            vector: vector.to_vec(),
        }
    }

    #[test]
    fn finds_the_closest_passages_first() {
        let vectors = Vectors::open(None);
        vectors
            .update(
                "m",
                &[
                    passage("a~0", &[1.0, 0.0, 0.0]),
                    passage("b~0", &[0.8, 0.6, 0.0]),
                    passage("c~0", &[0.0, 0.0, 1.0]),
                ],
                &[],
            )
            .unwrap();
        let found = vectors.search(&[2.0, 0.1, 0.0], 10, 0.6).unwrap();
        let keys: Vec<_> = found.iter().map(|close| close.key.as_str()).collect();
        assert_eq!(keys, ["a~0", "b~0"]);
        assert!((found[0].score - 0.9994).abs() < 0.01);
    }

    #[test]
    fn keeps_them_in_a_file_and_replaces_another_models() {
        let folder = std::env::temp_dir().join(format!("skv-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let path = folder.join("vectors.bin");
        {
            let vectors = Vectors::open(Some(path.clone()));
            vectors
                .update(
                    "m1",
                    &[passage("a~0", &[1.0, 0.0]), passage("b~0", &[0.0, 1.0])],
                    &[],
                )
                .unwrap();
            vectors.update("m1", &[], &["b~0".into()]).unwrap();
        }
        let vectors = Vectors::open(Some(path.clone()));
        let held = vectors.held().unwrap();
        assert_eq!(held.model, "m1");
        assert_eq!(held.hashes.len(), 1);
        assert_eq!(held.hashes["a~0"], "h-a~0");
        vectors
            .update("m2", &[passage("c~0", &[0.0, 1.0, 0.0])], &[])
            .unwrap();
        let held = vectors.held().unwrap();
        assert_eq!(held.model, "m2");
        assert_eq!(held.hashes.keys().collect::<Vec<_>>(), ["c~0"]);
        // Vectors of two lengths at once can't be kept together.
        assert!(vectors
            .update(
                "m2",
                &[passage("d~0", &[1.0, 0.0, 0.0]), passage("e~0", &[1.0])],
                &[]
            )
            .is_err());
        vectors.clear().unwrap();
        assert!(!path.exists());
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
