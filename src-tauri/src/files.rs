//! Moving the bytes of a binder's files, such as PDFs, between the
//! folder and the binder in the account (`FileTransfer` in
//! `packages/editor/src/lib/link-sync.ts`). The server keeps each file
//! by the SHA-256 of its bytes, so the same PDF is sent once.

use crate::account::error_message;
use crate::assets::{asset_url, client, OFFLINE};
use crate::project::{hash_file, resolve, write_atomic};
use sha2::{Digest, Sha256};

/// Why the server didn't take a file: "full" when the owner's account
/// has no room left, "too-large" when it takes no file this large.
/// None for any other answer, which is an error.
pub fn refusal(status: u16, body: &str) -> Option<&'static str> {
    if status != 413 {
        return None;
    }
    let code = serde_json::from_str::<serde_json::Value>(body)
        .ok()
        .and_then(|value| {
            value
                .get("error")
                .and_then(|e| e.as_str())
                .map(String::from)
        });
    match code.as_deref() {
        Some("quota_exceeded") => Some("full"),
        _ => Some("too-large"),
    }
}

/// Sends a file of the folder to the binder in the account. A file
/// that changed since it was hashed is not sent: the next sync sends it.
/// Answers "sent", or why the server didn't take it ([`refusal`]): the
/// file then stays in the folder only.
#[tauri::command]
pub async fn link_upload_file(
    app: tauri::AppHandle,
    dir: String,
    path: String,
    project_id: String,
    hash: String,
    content_type: String,
) -> Result<&'static str, String> {
    crate::projects::check_open(&app, &dir)?;
    let (url, token) = asset_url(&project_id, &hash)?;
    let target = resolve(&dir, &path)?;
    let bytes = std::fs::read(&target).map_err(|e| format!("can't read {path}: {e}"))?;
    let digest: String = Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    if digest != hash {
        return Err(format!("{path} changed while it was synced"));
    }
    let response = client()?
        .put(url)
        .bearer_auth(token)
        .header("content-type", content_type)
        .body(bytes)
        .send()
        .await
        .map_err(|_| OFFLINE.to_string())?;
    let status = response.status();
    if status.is_success() {
        return Ok("sent");
    }
    if status.as_u16() == 413 {
        let body = response.text().await.unwrap_or_default();
        return Ok(refusal(413, &body).unwrap_or("too-large"));
    }
    Err(error_message(response).await)
}

/// Writes a file from the project in the account into the folder.
#[tauri::command]
pub async fn link_download_file(
    app: tauri::AppHandle,
    dir: String,
    path: String,
    project_id: String,
    hash: String,
) -> Result<(), String> {
    crate::projects::check_open(&app, &dir)?;
    let (url, token) = asset_url(&project_id, &hash)?;
    let target = resolve(&dir, &path)?;
    // The folder has these bytes already.
    if target.is_file() && hash_file(&target).ok().as_deref() == Some(hash.as_str()) {
        return Ok(());
    }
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
        return Err(format!("{path} arrived damaged; the next sync tries again"));
    }
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("can't create the folder: {e}"))?;
    }
    write_atomic(&target, &bytes).map_err(|e| format!("can't write {path}: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_a_full_account_from_a_file_too_large() {
        let full =
            r#"{"error":"quota_exceeded","message":"The project owner's server storage is full"}"#;
        assert_eq!(refusal(413, full), Some("full"));
        assert_eq!(
            refusal(413, r#"{"error":"asset_too_large"}"#),
            Some("too-large")
        );
        assert_eq!(refusal(413, "<html>proxy</html>"), Some("too-large"));
        assert_eq!(refusal(500, full), None);
    }
}
