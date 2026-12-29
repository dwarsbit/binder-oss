//! The bytes of a binder's files, such as PDFs, in the account. The server keeps each file by
//! the SHA-256 of its bytes. The desktop app moves them between a folder and the account
//! (`files.rs`); the phone app reads them straight into its window ([`asset_read`]), which keeps
//! a copy on the phone (`packages/mobile/src/file-cache.ts`). The desktop app reads the files of
//! the account's other binders that way.

use crate::account::{server, token_with, OsStore};
use std::time::Duration;

/// A file can take a while: the server takes files up to 50 MB.
const TRANSFER_TIMEOUT: Duration = Duration::from_secs(10 * 60);

pub(crate) fn is_hash(hash: &str) -> bool {
    hash.len() == 64
        && hash
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

pub(crate) fn is_project_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// The address of a file's bytes in the account, and the token to ask with.
pub(crate) fn asset_url(project_id: &str, hash: &str) -> Result<(String, String), String> {
    if !is_project_id(project_id) || !is_hash(hash) {
        return Err("not a file of a binder".into());
    }
    let server = server()?;
    let token = token_with(&server, &OsStore).ok_or("Sign in to your Scholarkit account first.")?;
    Ok((
        format!("{server}/api/projects/{project_id}/assets/{hash}"),
        token,
    ))
}

pub(crate) fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(TRANSFER_TIMEOUT)
        .user_agent(concat!("Binder/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| e.to_string())
}

pub(crate) const OFFLINE: &str = "The server can't be reached. Check your connection.";

/// The bytes of a file of a binder in the account, checked against their hash. The app's window
/// can't add the account's token itself, so it asks the app: the phone for every file, and the
/// desktop app for a source it shows from another binder.
#[tauri::command]
pub async fn asset_read(project_id: String, hash: String) -> Result<tauri::ipc::Response, String> {
    use crate::account::error_message;
    use sha2::{Digest, Sha256};
    let (url, token) = asset_url(&project_id, &hash)?;
    let response = client()?
        .get(url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|_| OFFLINE.to_string())?;
    if !response.status().is_success() {
        return Err(error_message(response).await);
    }
    let bytes = response.bytes().await.map_err(|_| OFFLINE.to_string())?;
    let digest: String = Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if digest != hash {
        return Err("The file arrived damaged. Try again.".into());
    }
    Ok(tauri::ipc::Response::new(bytes.to_vec()))
}

/// What the server read behind a web address, for the phone's window: a line of JSON with the
/// address after redirects and the media type, then the bytes themselves.
#[cfg(any(mobile, test))]
fn framed(url: &str, content_type: &str, bytes: &[u8]) -> Vec<u8> {
    let head = serde_json::json!({ "url": url, "contentType": content_type }).to_string();
    let mut out = Vec::with_capacity(head.len() + 1 + bytes.len());
    out.extend_from_slice(head.as_bytes());
    out.push(b'\n');
    out.extend_from_slice(bytes);
    out
}

/// Fetches a web page or a file behind a link through the account's server, as the browser
/// does. The phone's window can't add the account's token itself, so it asks the app.
#[cfg(mobile)]
#[tauri::command]
pub async fn web_read(url: String) -> Result<tauri::ipc::Response, String> {
    use crate::account::error_message;
    let server = server()?;
    let token = token_with(&server, &OsStore).ok_or("Sign in to your Scholarkit account first.")?;
    let response = client()?
        .post(format!("{server}/api/web/fetch"))
        .bearer_auth(token)
        .json(&serde_json::json!({ "url": url }))
        .send()
        .await
        .map_err(|_| OFFLINE.to_string())?;
    if !response.status().is_success() {
        return Err(error_message(response).await);
    }
    let header = |name: &str| {
        response
            .headers()
            .get(name)
            .and_then(|value| value.to_str().ok())
            .unwrap_or("")
            .to_string()
    };
    let content_type = header("content-type");
    let fetched = header("x-fetched-url");
    let bytes = response.bytes().await.map_err(|_| OFFLINE.to_string())?;
    let address = if fetched.is_empty() { &url } else { &fetched };
    Ok(tauri::ipc::Response::new(framed(
        address,
        &content_type,
        &bytes,
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_what_a_link_holds_for_the_window() {
        let framed = framed("https://example.org/a.pdf", "application/pdf", b"%PDF\n1");
        let end = framed.iter().position(|b| *b == b'\n').unwrap();
        let head: serde_json::Value = serde_json::from_slice(&framed[..end]).unwrap();
        assert_eq!(head["url"], "https://example.org/a.pdf");
        assert_eq!(head["contentType"], "application/pdf");
        assert_eq!(&framed[end + 1..], b"%PDF\n1");
    }

    #[test]
    fn asks_only_for_a_project_file_by_its_hash() {
        assert!(is_hash(&"a".repeat(64)));
        assert!(!is_hash(&"A".repeat(64)));
        assert!(!is_hash("abc"));
        assert!(is_project_id("p_3Fz-9"));
        assert!(!is_project_id("../admin"));
        assert!(!is_project_id(""));
    }
}
