//! Aurora Desk Tauri backend.
//!
//! Module map:
//!
//! - `commands`     — Tauri IPC command handlers exposed to the React frontend
//! - `db`           — SQLite persistence (schema, games, emulators, categories, …)
//! - `scanner`      — filesystem scanning and dropped-file inspection
//! - `launcher`     — game process spawning and session monitoring
//! - `watcher`      — background achievement-file watcher and toast window
//! - `achievements` — achievement discovery/parsing
//! - `cover_finder` — cover-art discovery/download
//! - `assets`       — managed artwork storage helpers
//! - `models`       — serde payloads shared with the frontend
//!
//! `run()` wires the plugins, app state, background watcher, and command handler
//! registration together.

pub mod achievements;
pub mod assets;
pub mod commands;
pub mod cover_finder;
pub mod db;
pub mod goldberg_setup;
pub mod launcher;
pub mod models;
pub mod scanner;
pub mod watcher;
pub mod xero_achievement_bridge;

use std::sync::{Arc, Mutex};
use std::time::Duration;

use tauri::Manager;

use assets::ensure_assets_dirs;
use commands::AppState;
use db::{init_database, resolve_aurora_data_dir};
use xero_achievement_bridge::XeroAchievementBridge;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_data_dir =
        resolve_aurora_data_dir().expect("Failed to resolve %APPDATA%/AuroraDesk directory");
    ensure_assets_dirs(&app_data_dir).expect("Failed to initialize %APPDATA%/AuroraDesk/assets");
    let conn = init_database(&app_data_dir).expect("Failed to initialize AuroraDesk library.db");

    let db_arc = Arc::new(Mutex::new(conn));
    let active_arc = Arc::new(Mutex::new(None));

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(move |app| {
            let bridge = Arc::new(XeroAchievementBridge::new(
                app.handle().clone(),
                Arc::clone(&db_arc),
                &app_data_dir,
            ));
            let state = AppState {
                db: Arc::clone(&db_arc),
                app_data_dir: app_data_dir.clone(),
                active_game_id: Arc::clone(&active_arc),
                achievement_bridge: bridge,
            };
            app.manage(state);

            // Fail-safe reveal in case the frontend fails to call `show()` on startup.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(1500));
                if let Some(win) = handle.get_webview_window("main") {
                    if !win.is_visible().unwrap_or(true) {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
            });

            // Pre-warm the achievement toast WebView2 overlay in the background.
            let prewarm_handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(1200));
                crate::watcher::prewarm_toast_window(&prewarm_handle);
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_dashboard_bootstrap,
            commands::upsert_game,
            commands::toggle_favorite,
            commands::delete_game,
            commands::import_artwork,
            commands::read_artwork_data_url,
            commands::inspect_dropped_file,
            commands::upsert_emulator,
            commands::delete_emulator,
            commands::create_category,
            commands::delete_category,
            commands::set_game_categories,
            commands::upsert_scan_folder,
            commands::delete_scan_folder,
            commands::scan_libraries,
            commands::launch_game,
            commands::open_containing_folder,
            commands::find_cover_for_game,
            commands::find_artwork_by_title,
            commands::get_game_achievements,
            commands::load_game_achievements,
            commands::import_achievements_from_file,
            commands::reset_game_achievement_status,
            commands::toggle_achievement,
            commands::validate_goldberg_source_dir,
            commands::inspect_game_steam_api,
            commands::enable_goldberg_setup,
            commands::restore_original_steam_api,
            commands::get_watcher_status,
            commands::set_watcher_mode,
            commands::test_achievement_toast,
            commands::get_pending_achievement_toast,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running Aurora Desk Tauri application");
}
