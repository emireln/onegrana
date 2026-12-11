mod ai;
mod auth;
mod commands;
mod db;
mod error;
mod ledger;
mod secrets;

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

/// The signed-in profile and its private ledger.
pub struct Session {
    pub user: auth::User,
    pub db: rusqlite::Connection,
}

pub struct AppState {
    pub data_dir: PathBuf,
    pub users: Mutex<rusqlite::Connection>,
    pub session: Mutex<Option<Session>>,
    pub ai: ai::Registry,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let users = auth::open(&dir.join("users.db"))?;
            app.manage(AppState { data_dir: dir, users: Mutex::new(users), session: Mutex::new(None), ai: ai::Registry::default() });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::auth_restore,
            commands::auth_exists,
            commands::auth_register,
            commands::auth_login,
            commands::auth_reset,
            commands::auth_logout,
            commands::ledger_is_empty,
            commands::ledger_snapshot,
            commands::ledger_import,
            commands::ledger_upsert_transaction,
            commands::ledger_delete_transaction,
            commands::ledger_reset,
            commands::secret_set,
            commands::secret_delete,
            commands::secret_status,
            commands::ai_list_models,
            commands::ai_chat,
            commands::ai_cancel,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Buckstree");
}
