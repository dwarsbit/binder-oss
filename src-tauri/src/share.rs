//! Save to Binder from another app's Share button, on the phone.
//!
//! Android hands Binder what was shared as a send intent; `MainActivity.kt` turns it into the
//! app's own address, `com.dwarsbit.binder:/share?text=…` for text and links, or
//! `…/share?file=<name>&type=<media type>` for a PDF or EPUB it copied into the app's cache
//! folder (`shared/`). The window takes it with `share_take` and reads a file with
//! `share_file_read`, which removes the copy. A file larger than a binder takes isn't read: the
//! window is told so, and the copy goes.

/// What another app shared with Binder.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[cfg_attr(not(any(mobile, test)), allow(dead_code))]
pub struct Shared {
    /// The text or link, with the page's title before it where the app gave one.
    pub text: Option<String>,
    /// The file's name in the cache folder's `shared/`.
    pub file: Option<String>,
    /// The file's media type.
    #[serde(rename = "type")]
    pub media_type: Option<String>,
    /// The file is larger than a binder takes, so it wasn't kept.
    pub large: bool,
}

/// The largest file a share brings in, in bytes: what a binder takes (50 MB).
#[cfg(any(mobile, test))]
const MOST_FILE: u64 = 50 * 1024 * 1024;

/// The longest text a share brings in, in characters: a title with a link, or a passage. The
/// rest is left out.
#[cfg(any(mobile, test))]
const MOST_TEXT: usize = 4000;

/// The share in one of the app's addresses; none for any other address.
#[cfg(any(mobile, test))]
pub fn parse(url: &url::Url) -> Option<Shared> {
    if url.scheme() != "com.dwarsbit.binder" || url.path() != "/share" {
        return None;
    }
    let mut shared = Shared {
        text: None,
        file: None,
        media_type: None,
        large: false,
    };
    for (key, value) in url.query_pairs() {
        let value = value.trim().to_string();
        if value.is_empty() {
            continue;
        }
        match key.as_ref() {
            "text" => shared.text = Some(value.chars().take(MOST_TEXT).collect()),
            "file" if is_file_name(&value) => shared.file = Some(value),
            "type" => shared.media_type = Some(value),
            _ => {}
        }
    }
    (shared.text.is_some() || shared.file.is_some()).then_some(shared)
}

/// Whether a file of this many bytes is more than a share brings in.
#[cfg(any(mobile, test))]
fn is_too_large(bytes: u64) -> bool {
    bytes > MOST_FILE
}

/// A bare file name, so a share can't name a file outside `shared/`.
#[cfg(any(mobile, test))]
fn is_file_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 200
        && name != "."
        && name != ".."
        && !name.contains(['/', '\\', '\0'])
}

#[cfg(mobile)]
pub mod phone {
    use super::{parse, Shared};
    use std::sync::Mutex;
    use tauri::{Emitter, Manager};

    /// The share that waits for the window, the latest one only.
    static PENDING: Mutex<Option<Shared>> = Mutex::new(None);

    /// Keeps what the app is opened with, and tells the window a share is there.
    pub fn install(app: &tauri::AppHandle) {
        use tauri_plugin_deep_link::DeepLinkExt;
        // Opened by a share, before the window listened.
        if let Ok(Some(urls)) = app.deep_link().get_current() {
            for url in urls {
                keep(&url);
            }
        }
        let handle = app.clone();
        app.deep_link().on_open_url(move |event| {
            let mut any = false;
            for url in event.urls() {
                any |= keep(&url);
            }
            if any {
                let _ = handle.emit("share", ());
            }
        });
    }

    fn keep(url: &url::Url) -> bool {
        match parse(url) {
            Some(shared) => {
                *PENDING.lock().unwrap() = Some(shared);
                true
            }
            None => false,
        }
    }

    /// Where a shared file waits: the cache folder's `shared/`.
    fn waiting(app: &tauri::AppHandle, name: &str) -> Result<std::path::PathBuf, String> {
        Ok(app
            .path()
            .app_cache_dir()
            .map_err(|error| error.to_string())?
            .join("shared")
            .join(name))
    }

    /// The share that waits, once: the next call gives none until another app shares again. A
    /// file that is too large is marked so and removed.
    #[tauri::command]
    pub fn share_take(app: tauri::AppHandle) -> Option<Shared> {
        let mut shared = PENDING.lock().unwrap().take()?;
        if let Some(path) = shared
            .file
            .as_deref()
            .and_then(|name| waiting(&app, name).ok())
        {
            if std::fs::metadata(&path).is_ok_and(|file| super::is_too_large(file.len())) {
                let _ = std::fs::remove_file(&path);
                shared.large = true;
            }
        }
        Some(shared)
    }

    /// The bytes of a shared file, which is then removed from the cache folder.
    #[tauri::command]
    pub fn share_file_read(
        app: tauri::AppHandle,
        name: String,
    ) -> Result<tauri::ipc::Response, String> {
        if !super::is_file_name(&name) {
            return Err("This isn't a shared file.".into());
        }
        let path = waiting(&app, &name)?;
        if std::fs::metadata(&path).is_ok_and(|file| super::is_too_large(file.len())) {
            let _ = std::fs::remove_file(&path);
            return Err("This file is larger than 50 MB.".into());
        }
        let bytes = std::fs::read(&path)
            .map_err(|_| "The shared file is gone. Share it again.".to_string())?;
        let _ = std::fs::remove_file(&path);
        Ok(tauri::ipc::Response::new(bytes))
    }
}

#[cfg(mobile)]
pub use phone::install;

#[cfg(test)]
mod tests {
    use super::*;

    fn shared(address: &str) -> Option<Shared> {
        parse(&url::Url::parse(address).unwrap())
    }

    #[test]
    fn reads_a_shared_link_or_file() {
        assert_eq!(
            shared("com.dwarsbit.binder:/share?text=Cooling%20the%20city%0Ahttps%3A%2F%2Fdoi.org%2F10.1%2Fx"),
            Some(Shared {
                text: Some("Cooling the city\nhttps://doi.org/10.1/x".into()),
                file: None,
                media_type: None,
                large: false,
            })
        );
        assert_eq!(
            shared("com.dwarsbit.binder:/share?file=paper.pdf&type=application%2Fpdf"),
            Some(Shared {
                text: None,
                file: Some("paper.pdf".into()),
                media_type: Some("application/pdf".into()),
                large: false,
            })
        );
    }

    #[test]
    fn ignores_other_addresses_and_paths() {
        assert_eq!(shared("com.dwarsbit.binder:/callback?code=1&state=2"), None);
        assert_eq!(shared("com.dwarsbit.binder:/share?text=%20"), None);
        // A long text comes in up to a length, cut between characters.
        let long = shared(&format!(
            "com.dwarsbit.binder:/share?text={}",
            "%C3%A9".repeat(5000)
        ));
        assert_eq!(
            long.and_then(|s| s.text).map(|t| t.chars().count()),
            Some(4000)
        );
        assert_eq!(shared("https://scholarkit.app/share?text=x"), None);
        assert_eq!(
            shared("com.dwarsbit.binder:/share?file=..%2F..%2Fsecret"),
            None
        );
        assert_eq!(shared("com.dwarsbit.binder:/share?file=.."), None);
    }

    #[test]
    fn takes_files_up_to_what_a_binder_takes() {
        assert!(!is_too_large(0));
        assert!(!is_too_large(50 * 1024 * 1024));
        assert!(is_too_large(50 * 1024 * 1024 + 1));
    }
}
