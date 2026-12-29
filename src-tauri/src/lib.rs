mod assets;
#[cfg(desktop)]
mod assistant;
#[cfg(desktop)]
mod assistant_server;
#[cfg(desktop)]
mod export;
#[cfg(desktop)]
mod files;
#[cfg(desktop)]
mod history;
#[cfg(desktop)]
mod link;
#[cfg(desktop)]
mod ocr;
#[cfg(desktop)]
mod project;
#[cfg(desktop)]
mod projects;
#[cfg(desktop)]
mod search;
mod share;
#[cfg(desktop)]
mod web;
#[cfg(desktop)]
mod zotero;

use scholarkit_tauri::{account, crash, links};

/// Which app this is, for the code the Scholarkit apps share (packages/tauri-shared).
const APP: scholarkit_tauri::App = scholarkit_tauri::App {
    name: "Binder",
    key: "binder",
    version: env!("CARGO_PKG_VERSION"),
    slow: &[],
    zotero: true,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    scholarkit_tauri::start(APP);
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init());

    // The desktop app keeps its window's size and place, updates itself, and works on folders:
    // the search index, text recognition, Zotero, export and the history. The phone app works on
    // the account's binders through the server (the web app's store), is updated by the store,
    // and sign-in comes back to it through its own link.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(scholarkit_tauri::notify::plugin())
        .manage(std::sync::Arc::new(search_index::Indexes::default()))
        .manage(assistant::Requests::default())
        .invoke_handler(tauri::generate_handler![
            scholarkit_tauri::notify::system_notify,
            search::search_index_hashes,
            ocr::ocr_read,
            search::search_index_update,
            search::search_index_query,
            search::search_vectors_held,
            search::search_vectors_update,
            search::search_vectors_query,
            crash::take_last_crash,
            project::project_load,
            project::project_write_page,
            project::project_create_folder,
            project::project_rename,
            project::project_remove,
            history::project_history_list,
            history::project_history_keep,
            project::project_files,
            project::project_read_file,
            project::project_write_file,
            project::project_open_file,
            projects::binders_list,
            projects::binders_create,
            projects::binders_opened,
            projects::binders_pick,
            projects::binders_rename,
            projects::binders_trash,
            account::account_signed_in,
            account::account_server,
            account::account_sign_in,
            account::account_cancel_sign_in,
            account::account_sign_out,
            account::server_request,
            link::link_load,
            link::link_save,
            link::link_remove,
            files::link_upload_file,
            files::link_download_file,
            zotero::zotero_local_fetch,
            zotero::zotero_key_kept,
            zotero::zotero_cloud_fetch,
            zotero::zotero_local_file,
            zotero::zotero_cloud_file,
            zotero::zotero_key_set,
            zotero::zotero_key_delete,
            zotero::bibtex_pick,
            zotero::bibtex_read,
            export::export_save,
            links::open_in_browser,
            web::web_fetch,
            web::web_download,
            assets::asset_read,
            assistant::assistant_key_exists,
            assistant::assistant_key_set,
            assistant::assistant_key_delete,
            assistant::assistant_models,
            assistant::assistant_chat,
            assistant_server::assistant_turn,
            assistant::assistant_cancel,
        ]);
    #[cfg(mobile)]
    let builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_iap::init())
        .plugin(tauri_plugin_haptics::init())
        .plugin(tauri_plugin_barcode_scanner::init())
        .invoke_handler(tauri::generate_handler![
            crash::take_last_crash,
            account::account_signed_in,
            account::account_server,
            account::account_sign_in,
            account::account_cancel_sign_in,
            account::account_sign_out,
            account::server_request,
            assets::asset_read,
            assets::web_read,
            links::open_in_browser,
            share::phone::share_take,
            share::phone::share_file_read,
        ]);

    builder
        .setup(|app| {
            crash::install(app.handle());
            #[cfg(mobile)]
            account::mobile::install(app.handle());
            #[cfg(mobile)]
            share::install(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Binder");
}
