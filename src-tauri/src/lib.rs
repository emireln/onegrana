mod ai;
mod commands;
mod db;
mod error;
mod ledger;
mod secrets;

use std::sync::Mutex;
use tauri::Manager;

pub struct AppState {
    pub db: Mutex<rusqlite::Connection>,
    pub ai: ai::Registry,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("buckstree.db"))?;
            app.manage(AppState { db: Mutex::new(conn), ai: ai::Registry::default() });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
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
