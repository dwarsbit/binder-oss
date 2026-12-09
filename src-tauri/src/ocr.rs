//! Text recognition for the window: the picture's bytes come as the request's body, the
//! languages (as Tesseract names them: "nld+eng") in its `languages` header. Answers null when
//! the system has no reader for them, and the window reads with Tesseract instead.

mod read;

pub use read::Read;

#[tauri::command]
pub async fn ocr_read(request: tauri::ipc::Request<'_>) -> Result<Option<Read>, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("the picture's bytes are missing".into());
    };
    let languages = request
        .headers()
        .get("languages")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("eng")
        .to_string();
    let bytes = bytes.clone();
    // The systems' readers block while they read: on a thread of their own.
    tauri::async_runtime::spawn_blocking(move || read::read(&bytes, &languages))
        .await
        .map_err(|error| error.to_string())?
}
