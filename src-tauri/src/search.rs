//! The binder's search index (`@scholarkit/search-index`), in the app's data
//! folder: one per binder, under `search/`, named by the binder folder's hash.
//! The app hands it its search entries; it can always be built again.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;

use search_index::{Close, Entry, Held, Hit, Indexes, Passage, SearchQuery};
use sha2::{Digest, Sha256};
use tauri::{Manager, State};

fn folder(app: &tauri::AppHandle, dir: &str) -> Result<PathBuf, String> {
    let real =
        fs::canonicalize(dir).map_err(|e| format!("the binder folder can't be opened: {e}"))?;
    let digest = Sha256::digest(real.to_string_lossy().as_bytes());
    let name: String = digest.iter().take(16).map(|b| format!("{b:02x}")).collect();
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("search")
        .join(name))
}

/// Runs `work` on the binder's index, off the main thread: writing a large
/// binder takes a while.
async fn with_index<T: Send + 'static>(
    app: tauri::AppHandle,
    indexes: State<'_, Arc<Indexes>>,
    dir: String,
    work: impl FnOnce(&search_index::SearchIndex) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let indexes = indexes.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let index = indexes.get(&folder(&app, &dir)?)?;
        work(&index)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Every entry in the index, by id, with its hash.
#[tauri::command]
pub async fn search_index_hashes(
    app: tauri::AppHandle,
    indexes: State<'_, Arc<Indexes>>,
    dir: String,
) -> Result<HashMap<String, String>, String> {
    with_index(app, indexes, dir, |index| index.hashes()).await
}

/// Writes the entries that changed and takes out the ones that are gone.
#[tauri::command]
pub async fn search_index_update(
    app: tauri::AppHandle,
    indexes: State<'_, Arc<Indexes>>,
    dir: String,
    entries: Vec<Entry>,
    removed: Vec<String>,
) -> Result<(), String> {
    with_index(app, indexes, dir, move |index| {
        index.update(&entries, &removed)
    })
    .await
}

/// The entries that match a search, best first.
#[tauri::command]
pub async fn search_index_query(
    app: tauri::AppHandle,
    indexes: State<'_, Arc<Indexes>>,
    dir: String,
    query: SearchQuery,
) -> Result<Vec<Hit>, String> {
    with_index(app, indexes, dir, move |index| index.search(&query)).await
}

/// The model and the hash of each passage the binder's vectors file holds, for search by meaning.
#[tauri::command]
pub async fn search_vectors_held(
    app: tauri::AppHandle,
    indexes: State<'_, Arc<Indexes>>,
    dir: String,
) -> Result<Held, String> {
    with_index(app, indexes, dir, |index| index.vectors().held()).await
}

/// Writes the passages' vectors that changed and takes out the ones that are gone.
#[tauri::command]
pub async fn search_vectors_update(
    app: tauri::AppHandle,
    indexes: State<'_, Arc<Indexes>>,
    dir: String,
    model: String,
    passages: Vec<Passage>,
    removed: Vec<String>,
) -> Result<(), String> {
    with_index(app, indexes, dir, move |index| {
        index.vectors().update(&model, &passages, &removed)
    })
    .await
}

/// The passages closest in meaning to a query's vector, the closest first.
#[tauri::command]
pub async fn search_vectors_query(
    app: tauri::AppHandle,
    indexes: State<'_, Arc<Indexes>>,
    dir: String,
    vector: Vec<f32>,
    limit: usize,
    min_score: f32,
) -> Result<Vec<Close>, String> {
    with_index(app, indexes, dir, move |index| {
        index.vectors().search(&vector, limit, min_score)
    })
    .await
}

/// Removes a binder's index, when the binder goes to the trash.
pub fn forget(app: &tauri::AppHandle, dir: &str) -> Result<(), String> {
    let indexes = app.state::<Arc<Indexes>>();
    indexes.forget(&folder(app, dir)?)
}
