//! Save to Binder from another app's Share button, on the phone.
//!
//! Android hands Binder what was shared as a send intent; `MainActivity.kt` turns it into the
//! app's own address, `com.dwarsbit.binder:/share?text=…` for text and links, or
//! `…/share?file=<name>&type=<media type>` for a PDF or EPUB it copied into the app's cache
//! folder (`shared/`). The window takes it with `share_take` and reads a file with
//! `share_file_read`, which removes the copy.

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
}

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
    };
    for (key, value) in url.query_pairs() {
        let value = value.trim().to_string();
        if value.is_empty() {
            continue;
        }
        match key.as_ref() {
            "text" => shared.text = Some(value),
            "file" if is_file_name(&value) => shared.file = Some(value),
            "type" => shared.media_type = Some(value),
            _ => {}
        }
    }
    (shared.text.is_some() || shared.file.is_some()).then_some(shared)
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

    /// The share that waits, once: the next call gives none until another app shares again.
    #[tauri::command]
    pub fn share_take() -> Option<Shared> {
        PENDING.lock().unwrap().take()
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
        let path = app
            .path()
            .app_cache_dir()
            .map_err(|error| error.to_string())?
            .join("shared")
            .join(&name);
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
            })
        );
        assert_eq!(
            shared("com.dwarsbit.binder:/share?file=paper.pdf&type=application%2Fpdf"),
            Some(Shared {
                text: None,
                file: Some("paper.pdf".into()),
                media_type: Some("application/pdf".into()),
            })
        );
    }

    #[test]
    fn ignores_other_addresses_and_paths() {
        assert_eq!(shared("com.dwarsbit.binder:/callback?code=1&state=2"), None);
        assert_eq!(shared("com.dwarsbit.binder:/share?text=%20"), None);
        assert_eq!(shared("https://scholarkit.app/share?text=x"), None);
        assert_eq!(
            shared("com.dwarsbit.binder:/share?file=..%2F..%2Fsecret"),
            None
        );
        assert_eq!(shared("com.dwarsbit.binder:/share?file=.."), None);
    }
}
