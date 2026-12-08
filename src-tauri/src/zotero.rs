//! Zotero for citing, as in Polemic (dwarsbit/polemic,
//! src-tauri/src/zotero.rs). Zotero's local API (127.0.0.1:23119)
//! drops connections that carry an Origin header, so the webview can
//! never fetch it directly: requests go through here instead, as plain
//! HTTP on the loopback interface. The API keys of Zotero cloud
//! libraries live in the system's credential store.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

const NO_ANSWER: &str = "Zotero stopped answering. Check that Zotero is open and try again.";

const HOST: &str = "127.0.0.1:23119";

/// Split an HTTP response into its status code and body.
fn parse_response(raw: &[u8]) -> Result<(u16, String), String> {
    let text = String::from_utf8_lossy(raw);
    let (head, body) = match text.find("\r\n\r\n") {
        Some(index) => (&text[..index], text[index + 4..].to_string()),
        None => return Err("Zotero gave an answer Binder can't read. Try again.".into()),
    };
    let status = head
        .split_whitespace()
        .nth(1)
        .and_then(|code| code.parse::<u16>().ok())
        .ok_or("Zotero gave an answer Binder can't read. Try again.")?;
    Ok((status, body))
}

/// GET one path of the local Zotero API; returns the JSON body.
/// No Origin header is sent, so Zotero answers instead of dropping
/// the connection as it does for webview fetches.
pub fn local_get(path: &str, query: &str) -> Result<String, String> {
    // Both go into the raw request line: allow only URL-safe characters,
    // so neither can smuggle extra headers or requests.
    let path_ok = path
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-'));
    let query_ok = query
        .chars()
        .all(|c| c.is_ascii_graphic() && !matches!(c, '#'));
    if !path_ok || !query_ok {
        return Err("invalid Zotero request".into());
    }
    let mut stream = TcpStream::connect(HOST).map_err(|_| {
        "Could not reach Zotero. Check that Zotero is open on this computer.".to_string()
    })?;
    stream
        .set_read_timeout(Some(Duration::from_secs(5)))
        .map_err(|_| NO_ANSWER.to_string())?;
    let request = format!(
        "GET /api/{path}?{query} HTTP/1.1\r\nHost: localhost:23119\r\nAccept: application/json\r\nConnection: close\r\n\r\n"
    );
    stream
        .write_all(request.as_bytes())
        .map_err(|_| NO_ANSWER.to_string())?;
    let mut raw = Vec::new();
    stream
        .read_to_end(&mut raw)
        .map_err(|_| NO_ANSWER.to_string())?;
    let (status, body) = parse_response(&raw)?;
    if !(200..300).contains(&status) {
        return Err(format!(
            "Zotero answered {status}. Check that Zotero is up to date."
        ));
    }
    Ok(body)
}

/// One GET against the local Zotero API, for the webview.
#[tauri::command]
pub fn zotero_local_fetch(path: String, query: String) -> Result<String, String> {
    local_get(&path, &query)
}

/// A key's entry in the credential store: one per source.
fn key_entry(id: &str) -> Result<keyring::Entry, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("invalid source".into());
    }
    keyring::Entry::new("binder", &format!("zotero:{id}")).map_err(|e| e.to_string())
}

/// Whether a Zotero cloud source has a key in the credential store. The
/// key itself never goes to the webview: a script there could send it
/// anywhere. Requests that need it go through `zotero_cloud_fetch`.
#[tauri::command]
pub fn zotero_key_kept(id: String) -> Result<bool, String> {
    match key_entry(&id)?.get_password() {
        Ok(value) => Ok(!value.is_empty()),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

/// The address of one read of the Zotero web API: a path such as
/// `users/123/items/top` or `keys/current` on api.zotero.org, nowhere else.
fn cloud_url(path: &str, query: &str) -> Result<url::Url, String> {
    let invalid = || "invalid Zotero request".to_string();
    let path_ok = !path.is_empty()
        && path
            .split('/')
            .all(|part| !part.is_empty() && part.chars().all(|c| c.is_ascii_alphanumeric()));
    if !path_ok {
        return Err(invalid());
    }
    let mut url =
        url::Url::parse(&format!("https://api.zotero.org/{path}")).map_err(|_| invalid())?;
    url.set_query(Some(query).filter(|q| !q.is_empty()));
    if url.host_str() != Some("api.zotero.org") {
        return Err(invalid());
    }
    Ok(url)
}

/// What zotero.org answered: the webview words the errors.
#[derive(serde::Serialize)]
pub struct CloudAnswer {
    status: u16,
    body: String,
}

/// One GET of the Zotero web API with a source's kept key, added here.
#[tauri::command]
pub async fn zotero_cloud_fetch(
    id: String,
    path: String,
    query: String,
) -> Result<CloudAnswer, String> {
    let url = cloud_url(&path, &query)?;
    let key = match key_entry(&id)?.get_password() {
        Ok(key) => key,
        Err(keyring::Error::NoEntry) => String::new(),
        Err(e) => return Err(e.to_string()),
    };
    let response = reqwest::Client::new()
        .get(url)
        .header("Accept", "application/json")
        .header("Zotero-API-Key", key)
        .header("Zotero-API-Version", "3")
        .timeout(Duration::from_secs(8))
        .send()
        .await
        .map_err(|_| "zotero.org didn't answer. Check your connection.".to_string())?;
    let status = response.status().as_u16();
    let body = response
        .text()
        .await
        .map_err(|_| "zotero.org didn't answer. Check your connection.".to_string())?;
    Ok(CloudAnswer { status, body })
}

#[tauri::command]
pub fn zotero_key_set(id: String, key: String) -> Result<(), String> {
    key_entry(&id)?
        .set_password(key.trim())
        .map_err(|_| "The key couldn't be kept in your system's credential store.".to_string())
}

#[tauri::command]
pub fn zotero_key_delete(id: String) -> Result<(), String> {
    match key_entry(&id)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// The most a BibTeX file may hold: far more than any library exports.
const BIB_LIMIT: u64 = 32 * 1024 * 1024;

/// Whether a path names a BibTeX file, by its extension.
fn is_bib(path: &std::path::Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("bib"))
}

/// The BibTeX files the reader picked in Settings, kept on this side: the
/// page names a file to read, but only the system's file dialog adds one.
fn picked_file(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("bib-files.json"))
}

fn picked(app: &tauri::AppHandle) -> Vec<std::path::PathBuf> {
    picked_file(app)
        .ok()
        .and_then(|file| std::fs::read(file).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

/// Asks for a BibTeX file in the system's file dialog and remembers it, so
/// `bibtex_read` will read it. Gives its path, or nothing when the reader
/// cancels.
#[tauri::command]
pub async fn bibtex_pick(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let Some(chosen) = app
        .dialog()
        .file()
        .set_title("Add a BibTeX file")
        .add_filter("BibTeX", &["bib"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = chosen
        .into_path()
        .map_err(|_| "Binder can't read a file from there.".to_string())?;
    if !is_bib(&path) {
        return Err("Only a .bib file can be read.".into());
    }
    // Kept as the file it is in the end, links resolved.
    let real = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
    let mut known = picked(&app);
    if !known.contains(&real) {
        known.push(real);
        let file = picked_file(&app)?;
        if let Some(dir) = file.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let json = serde_json::to_vec(&known).map_err(|e| e.to_string())?;
        std::fs::write(file, json).map_err(|e| e.to_string())?;
    }
    Ok(Some(path.display().to_string()))
}

/// What a picked BibTeX file holds. A path that doesn't lead to a file
/// picked in Settings, a link included, is refused: the page can only name
/// files the reader chose.
fn read_picked(known: &[std::path::PathBuf], path: &str) -> Result<String, String> {
    let path = std::path::PathBuf::from(path);
    if !path.is_absolute() || !is_bib(&path) {
        return Err("Only a .bib file can be read.".into());
    }
    let gone = || {
        format!(
            "{} is gone. Pick the file again in Settings.",
            path.display()
        )
    };
    let meta = std::fs::symlink_metadata(&path).map_err(|_| gone())?;
    let real = std::fs::canonicalize(&path).map_err(|_| gone())?;
    if meta.file_type().is_symlink() || !known.contains(&real) {
        return Err(NOT_PICKED.into());
    }
    if !meta.is_file() || meta.len() > BIB_LIMIT {
        return Err("This file is too large to read.".into());
    }
    let bytes = std::fs::read(&real).map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

/// Why a file isn't read: it wasn't picked in Settings with this version.
pub const NOT_PICKED: &str =
    "Choose this file again with the arrows next to it: Binder reads only files you pick in Settings.";

/// The text of a BibTeX file the reader picked in Settings. It is read
/// again on each search, so a file a reference manager keeps exporting
/// stays current.
#[tauri::command]
pub fn bibtex_read(app: tauri::AppHandle, path: String) -> Result<String, String> {
    read_picked(&picked(&app), &path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cloud_requests_only_reach_zotero() {
        assert_eq!(
            cloud_url("users/42/items/top", "format=json&limit=100")
                .unwrap()
                .as_str(),
            "https://api.zotero.org/users/42/items/top?format=json&limit=100"
        );
        assert_eq!(
            cloud_url("keys/current", "").unwrap().as_str(),
            "https://api.zotero.org/keys/current"
        );
        for path in [
            "",
            "/users/1",
            "users/../keys",
            "users//1",
            "@evil.example/x",
            "users/1?x=y",
            "a.b/c",
        ] {
            assert!(cloud_url(path, "").is_err(), "{path}");
        }
        assert!(cloud_url("users/1/items", "a#b")
            .unwrap()
            .fragment()
            .is_none());
    }

    #[test]
    fn reads_only_picked_bib_files() {
        let dir = std::env::temp_dir().join(format!("binder-bib-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let bib = dir.join("library.bib");
        std::fs::write(&bib, "@book{a, title = {A}}").unwrap();
        let other = dir.join("other.bib");
        std::fs::write(&other, "@book{b, title = {B}}").unwrap();
        let notes = dir.join("notes.txt");
        std::fs::write(&notes, "secret").unwrap();
        let real = |path: &std::path::Path| std::fs::canonicalize(path).unwrap();
        let known = vec![real(&bib), real(&notes)];
        let read = |path: &std::path::Path| read_picked(&known, &path.display().to_string());
        assert_eq!(read(&bib).unwrap(), "@book{a, title = {A}}");
        assert_eq!(read(&other).unwrap_err(), NOT_PICKED);
        assert!(read(&notes).is_err());
        assert!(read_picked(&known, "library.bib").is_err());
        #[cfg(unix)]
        {
            // A picked file that became a link to another one is refused.
            std::fs::remove_file(&bib).unwrap();
            std::os::unix::fs::symlink(&other, &bib).unwrap();
            assert_eq!(read(&bib).unwrap_err(), NOT_PICKED);
        }
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn parses_status_and_body() {
        let raw = b"HTTP/1.0 200 OK\r\nContent-Type: application/json\r\n\r\n[{\"key\":\"A\"}]";
        let (status, body) = parse_response(raw).unwrap();
        assert_eq!(status, 200);
        assert_eq!(body, "[{\"key\":\"A\"}]");
    }

    #[test]
    fn rejects_error_status() {
        let raw = b"HTTP/1.0 404 Not Found\r\n\r\n[]";
        let (status, _) = parse_response(raw).unwrap();
        assert_eq!(status, 404);
    }

    #[test]
    fn rejects_request_smuggling() {
        assert!(local_get("users/0/items HTTP/1.1\r\nX: y", "").is_err());
        assert!(local_get("users/0/items", "q=a\r\nX: y").is_err());
        assert!(local_get("users/0/items", "q=a b").is_err());
    }

    #[test]
    fn names_keys_by_source_only() {
        assert!(key_entry("").is_err());
        assert!(key_entry("a/b").is_err());
        assert!(key_entry("account").is_ok());
    }

    #[test]
    fn rejects_incomplete_response() {
        assert!(parse_response(b"HTTP/1.0 200 OK\r\n").is_err());
    }

    /// Hits the real local Zotero server; run explicitly with
    /// `cargo test zotero -- --ignored`.
    #[test]
    #[ignore = "needs a running Zotero with the API enabled"]
    fn live_probe_answers_items() {
        let body = local_get("users/0/items", "limit=1").unwrap();
        assert!(body.starts_with('['));
    }
}
