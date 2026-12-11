mod ai;
mod auth;
mod commands;
mod db;
mod error;
mod ledger;
mod secrets;

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Theme, WindowEvent};

const TRAY_ID: &str = "main";
const TRAY_DARK: &[u8] = include_bytes!("../icons/tray-dark.png");
const TRAY_LIGHT: &[u8] = include_bytes!("../icons/tray-light.png");

/// White-trunk mark on dark system chrome, black-trunk mark on light.
fn tray_icon(theme: Theme) -> tauri::Result<Image<'static>> {
    Image::from_bytes(if theme == Theme::Light { TRAY_LIGHT } else { TRAY_DARK })
}

fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Buckstree", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let theme = app.get_webview_window("main").and_then(|w| w.theme().ok()).unwrap_or(Theme::Dark);
    TrayIconBuilder::with_id(TRAY_ID)
        .icon(tray_icon(theme)?)
        .tooltip("Buckstree")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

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
            build_tray(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::ThemeChanged(theme) = event {
                if let Some(tray) = window.app_handle().tray_by_id(TRAY_ID) {
                    let _ = tray.set_icon(tray_icon(*theme).ok());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::auth_restore,
            commands::auth_exists,
            commands::auth_register,
            commands::auth_login,
            commands::auth_reset,
            commands::auth_set_locale,
            commands::auth_logout,
            commands::ledger_is_empty,
            commands::ledger_snapshot,
            commands::ledger_import,
            commands::ledger_upsert_transaction,
            commands::ledger_upsert_transactions,
            commands::ledger_delete_transaction,
            commands::ledger_upsert_account,
            commands::ledger_delete_account,
            commands::ledger_set_budget,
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
