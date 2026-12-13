//! Tauri IPC command handlers.
//!
//! Each `#[tauri::command]` here is registered in `lib.rs` and called from the
//! React frontend. Commands are grouped by feature:
//!
//! - Library & bootstrap
//! - Artwork import / preview
//! - Dropped-file inspection
//! - Emulators, categories & scan folders
//! - Library scanning
//! - Launching & shell integration
//! - Cover art lookup
//! - Achievements
//! - Watcher status & toast testing

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use rusqlite::Connection;
use tauri::{AppHandle, State};

use crate::achievements::detect_local_steam_app_id;
use crate::assets::{import_artwork_file, read_managed_artwork_data_url, strip_verbatim_prefix};
use crate::cover_finder::find_and_store_game_artwork;
use crate::db;
use crate::goldberg_setup;
use crate::launcher::{launch_and_monitor_game, reveal_in_explorer};
use crate::models::{
    AchievementItem, AchievementUnlockNotice, ArtworkPreviewResult, Category, CoverLookupResult,
    DashboardBootstrap, DroppedFileInspection, EmulatorProfile, GameAchievementsResponse, GameRecord,
    GoldbergRestoreResponse, GoldbergSetupResponse, GoldbergSourceValidation, ScanFolder,
    ScanReport, SteamApiInspection, UpsertEmulatorPayload, UpsertGamePayload,
    UpsertScanFolderPayload, WatcherStatus,
};
use crate::scanner::{inspect_dropped_file as inspect_file_impl, scan_registered_folders};
use crate::xero_achievement_bridge::XeroAchievementBridge;

pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
    pub app_data_dir: PathBuf,
    pub active_game_id: Arc<Mutex<Option<String>>>,
    pub achievement_bridge: Arc<XeroAchievementBridge>,
}

impl AppState {
    fn with_db<T>(&self, f: impl FnOnce(&Connection) -> Result<T, String>) -> Result<T, String> {
        let conn = self
            .db
            .lock()
            .map_err(|_| "Database lock poisoned".to_string())?;
        f(&conn)
    }
}

async fn blocking<T: Send + 'static>(
    label: &str,
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("{label}: {e}"))?
}

fn to_clean_paths(paths: &[PathBuf]) -> Vec<String> {
    paths.iter().map(|p| strip_verbatim_prefix(p)).collect()
}

// ---------------------------------------------------------------------------
// Library & bootstrap
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_dashboard_bootstrap(state: State<'_, AppState>) -> Result<DashboardBootstrap, String> {
    state.with_db(|conn| {
        let active_game_id = state.active_game_id.lock().ok().and_then(|g| g.clone());
        Ok(DashboardBootstrap {
            games: db::list_games(conn)?,
            emulators: db::list_emulators(conn)?,
            categories: db::list_categories(conn)?,
            scan_folders: db::list_scan_folders(conn)?,
            active_game_id,
            app_data_dir: strip_verbatim_prefix(&state.app_data_dir),
        })
    })
}

#[tauri::command]
pub fn upsert_game(state: State<'_, AppState>, payload: UpsertGamePayload) -> Result<GameRecord, String> {
    state.with_db(|conn| db::upsert_game(conn, &state.app_data_dir, payload))
}

#[tauri::command]
pub fn toggle_favorite(state: State<'_, AppState>, game_id: String) -> Result<GameRecord, String> {
    state.with_db(|conn| db::toggle_favorite(conn, &game_id))
}

#[tauri::command]
pub fn delete_game(state: State<'_, AppState>, game_id: String) -> Result<(), String> {
    state.with_db(|conn| db::delete_game(conn, &game_id))
}

// ---------------------------------------------------------------------------
// Artwork import / preview
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn import_artwork(state: State<'_, AppState>, source_path: String, kind: String) -> Result<String, String> {
    import_artwork_file(&state.app_data_dir, &source_path, &kind)
}

#[tauri::command]
pub async fn read_artwork_data_url(state: State<'_, AppState>, file_path: String) -> Result<String, String> {
    let dir = state.app_data_dir.clone();
    blocking("Artwork read task failed", move || read_managed_artwork_data_url(&dir, &file_path)).await
}

// ---------------------------------------------------------------------------
// Dropped-file inspection
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn inspect_dropped_file(state: State<'_, AppState>, file_path: String) -> Result<DroppedFileInspection, String> {
    state.with_db(|conn| inspect_file_impl(conn, &file_path))
}

// ---------------------------------------------------------------------------
// Emulators, categories & scan folders
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn upsert_emulator(state: State<'_, AppState>, payload: UpsertEmulatorPayload) -> Result<EmulatorProfile, String> {
    state.with_db(|conn| db::upsert_emulator(conn, payload))
}

#[tauri::command]
pub fn delete_emulator(state: State<'_, AppState>, emulator_id: String) -> Result<(), String> {
    state.with_db(|conn| db::delete_emulator(conn, &emulator_id))
}

#[tauri::command]
pub fn create_category(state: State<'_, AppState>, name: String) -> Result<Category, String> {
    state.with_db(|conn| db::create_category(conn, &name))
}

#[tauri::command]
pub fn delete_category(state: State<'_, AppState>, category_id: String) -> Result<(), String> {
    state.with_db(|conn| db::delete_category(conn, &category_id))
}

#[tauri::command]
pub fn set_game_categories(state: State<'_, AppState>, game_id: String, category_ids: Vec<String>) -> Result<GameRecord, String> {
    state.with_db(|conn| {
        db::set_game_categories(conn, &game_id, &category_ids)?;
        db::get_game_by_id(conn, &game_id)
    })
}

#[tauri::command]
pub fn upsert_scan_folder(state: State<'_, AppState>, payload: UpsertScanFolderPayload) -> Result<ScanFolder, String> {
    state.with_db(|conn| db::upsert_scan_folder(conn, payload))
}

#[tauri::command]
pub fn delete_scan_folder(state: State<'_, AppState>, folder_id: String) -> Result<(), String> {
    state.with_db(|conn| db::delete_scan_folder(conn, &folder_id))
}

// ---------------------------------------------------------------------------
// Library scanning
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn scan_libraries(state: State<'_, AppState>, folder_id: Option<String>) -> Result<ScanReport, String> {
    state.with_db(|conn| scan_registered_folders(conn, folder_id.as_deref()))
}

// ---------------------------------------------------------------------------
// Launching & shell integration
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn launch_game(
    app: AppHandle,
    state: State<'_, AppState>,
    game_id: String,
    minimize_window: bool,
) -> Result<GameRecord, String> {
    launch_and_monitor_game(
        app,
        Arc::clone(&state.db),
        Arc::clone(&state.active_game_id),
        Arc::clone(&state.achievement_bridge),
        game_id,
        minimize_window,
    )
}

#[tauri::command]
pub fn open_containing_folder(file_path: String) -> Result<(), String> {
    reveal_in_explorer(&file_path)
}

// ---------------------------------------------------------------------------
// Cover art lookup
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn find_cover_for_game(
    state: State<'_, AppState>,
    game_id: String,
    overwrite_existing: bool,
    search_query: Option<String>,
    update_title: Option<bool>,
) -> Result<CoverLookupResult, String> {
    let db = Arc::clone(&state.db);
    let app_data_dir = state.app_data_dir.clone();

    blocking("Cover lookup task failed", move || {
        let mut game = {
            let conn = db.lock().map_err(|_| "Database lock poisoned".to_string())?;
            if let Some(q) = search_query.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                if update_title.unwrap_or(false) {
                    let _ = db::update_game_title(&conn, &game_id, q);
                }
            }
            db::get_game_by_id(&conn, &game_id)?
        };

        if !overwrite_existing && !game.cover_path.trim().is_empty() {
            return Ok(CoverLookupResult {
                found: false,
                source: "Already Set".to_string(),
                cover_path: game.cover_path.clone(),
                banner_path: game.banner_path.clone(),
                game,
            });
        }

        let effective_title = search_query
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&game.title)
            .to_string();
        let need_banner = game.banner_path.trim().is_empty() || overwrite_existing;

        if let Some(art) = find_and_store_game_artwork(
            &app_data_dir,
            &effective_title,
            &game.platform,
            &game.executable_path,
            need_banner,
        )? {
            let conn = db.lock().map_err(|_| "Database lock poisoned".to_string())?;
            let banner_opt = (!art.banner_path.is_empty()).then_some(art.banner_path.as_str());
            game = db::update_game_artwork(&conn, &game_id, &art.cover_path, banner_opt)?;
            return Ok(CoverLookupResult {
                found: true,
                source: art.source,
                cover_path: game.cover_path.clone(),
                banner_path: game.banner_path.clone(),
                game,
            });
        }

        Ok(CoverLookupResult {
            found: false,
            source: String::new(),
            cover_path: game.cover_path.clone(),
            banner_path: game.banner_path.clone(),
            game,
        })
    })
    .await
}

#[tauri::command]
pub async fn find_artwork_by_title(
    state: State<'_, AppState>,
    title: String,
    platform: String,
    executable_path: Option<String>,
) -> Result<ArtworkPreviewResult, String> {
    let dir = state.app_data_dir.clone();
    let exe = executable_path.unwrap_or_default();
    blocking("Artwork preview lookup failed", move || {
        Ok(find_and_store_game_artwork(&dir, &title, &platform, &exe, true)?
            .map(|art| ArtworkPreviewResult {
                found: true,
                source: art.source,
                cover_path: art.cover_path,
                banner_path: art.banner_path,
            })
            .unwrap_or(ArtworkPreviewResult {
                found: false,
                source: String::new(),
                cover_path: String::new(),
                banner_path: String::new(),
            }))
    })
    .await
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_game_achievements(state: State<'_, AppState>, game_id: String) -> Result<Vec<AchievementItem>, String> {
    state.with_db(|conn| db::list_game_achievements(conn, &game_id))
}

#[tauri::command]
pub async fn load_game_achievements(
    state: State<'_, AppState>,
    game_id: String,
    allow_title_lookup: bool,
) -> Result<GameAchievementsResponse, String> {
    let bridge = Arc::clone(&state.achievement_bridge);
    blocking("Load achievements task failed", move || {
        bridge.load_game_achievements(&game_id, allow_title_lookup)
    })
    .await
}

#[tauri::command]
pub async fn import_achievements_from_file(
    state: State<'_, AppState>,
    game_id: String,
    file_path: String,
) -> Result<GameAchievementsResponse, String> {
    let bridge = Arc::clone(&state.achievement_bridge);
    blocking("Import achievements from file failed", move || {
        bridge.import_achievements_from_file(&game_id, &file_path)
    })
    .await
}

#[tauri::command]
pub fn reset_game_achievement_status(state: State<'_, AppState>, game_id: String) -> Result<GameRecord, String> {
    let game = state.with_db(|conn| db::reset_achievement_status(conn, &game_id))?;
    state.achievement_bridge.sync_unlocked_cache_for_game(&game_id);
    Ok(game)
}

// ---------------------------------------------------------------------------
// Opt-in Goldberg setup (Bring-Your-Own-DLLs)
// ---------------------------------------------------------------------------

/// Derives the game folder from the persisted record. Commands resolve paths
/// server-side so the IPC surface never exposes an arbitrary write target.
fn resolve_game_dir(game: &GameRecord) -> Result<PathBuf, String> {
    let working = game.working_dir.trim();
    if !working.is_empty() {
        return Ok(PathBuf::from(working));
    }

    let executable = game.executable_path.trim();
    if executable.is_empty() {
        return Err("This game has no executable path. Edit it and set one first.".to_string());
    }

    Path::new(executable)
        .parent()
        .map(Path::to_path_buf)
        .filter(|parent| !parent.as_os_str().is_empty())
        .ok_or_else(|| "Could not determine the game folder.".to_string())
}

fn inspected_app_id(game: &GameRecord) -> String {
    detect_local_steam_app_id(&game.executable_path)
        .map(|(id, _)| id)
        .filter(|id| !id.is_empty() && id.chars().all(|c| c.is_ascii_digit()))
        .or_else(|| goldberg_setup::app_id_from_save_path(&game.achievement_file_path))
        .unwrap_or_default()
}

#[tauri::command]
pub fn validate_goldberg_source_dir(dir: String) -> GoldbergSourceValidation {
    goldberg_setup::validate_goldberg_source_dir(Path::new(dir.trim()))
}

#[tauri::command]
pub fn inspect_game_steam_api(
    state: State<'_, AppState>,
    game_id: String,
    goldberg_source_dir: Option<String>,
) -> Result<SteamApiInspection, String> {
    let game = state.with_db(|conn| db::get_game_by_id(conn, &game_id))?;
    let game_dir = resolve_game_dir(&game)?;
    let source_dir = goldberg_source_dir
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from);

    let mut inspection = goldberg_setup::inspect_game_steam_api(&game_dir, source_dir.as_deref())?;
    if inspection.app_id.is_empty() {
        inspection.app_id = inspected_app_id(&game);
    }
    Ok(inspection)
}

#[tauri::command]
pub fn enable_goldberg_setup(
    state: State<'_, AppState>,
    game_id: String,
    app_id: String,
    goldberg_source_dir: String,
) -> Result<GoldbergSetupResponse, String> {
    let game = state.with_db(|conn| db::get_game_by_id(conn, &game_id))?;
    let source = goldberg_source_dir.trim();
    if source.is_empty() {
        return Err("Select a local Goldberg or CODEX folder in Settings first.".to_string());
    }

    let outcome = goldberg_setup::enable_goldberg_setup(&resolve_game_dir(&game)?, &app_id, Path::new(source))?;
    let app_id_num = outcome
        .app_id
        .parse::<u32>()
        .map_err(|_| "Invalid Steam App ID.".to_string())?;

    let updated = if outcome.achievement_path.as_os_str().is_empty() {
        game
    } else {
        let path = strip_verbatim_prefix(&outcome.achievement_path);
        state.with_db(|conn| db::set_game_achievement_file_path(conn, &game_id, &path))?
    };

    state
        .achievement_bridge
        .register_goldberg_sources(&updated, app_id_num, &outcome.watch_paths);

    Ok(GoldbergSetupResponse {
        game: updated,
        app_id: outcome.app_id,
        achievement_file_path: strip_verbatim_prefix(&outcome.achievement_path),
        backup_paths: to_clean_paths(&outcome.backup_paths),
        copied_paths: to_clean_paths(&outcome.copied_paths),
        watch_paths: to_clean_paths(&outcome.watch_paths),
    })
}

#[tauri::command]
pub fn restore_original_steam_api(
    state: State<'_, AppState>,
    game_id: String,
) -> Result<GoldbergRestoreResponse, String> {
    let game = state.with_db(|conn| db::get_game_by_id(conn, &game_id))?;
    let outcome = goldberg_setup::restore_original_steam_api(&resolve_game_dir(&game)?)?;

    let old_app_id = goldberg_setup::app_id_from_save_path(&game.achievement_file_path)
        .or_else(|| {
            let id = inspected_app_id(&game);
            (!id.is_empty()).then_some(id)
        })
        .and_then(|id| id.parse::<u32>().ok());

    let updated = if goldberg_setup::is_managed_emu_save_path(&game.achievement_file_path) {
        state.with_db(|conn| db::set_game_achievement_file_path(conn, &game_id, ""))?
    } else {
        game
    };

    state
        .achievement_bridge
        .unregister_goldberg_sources(&game_id, old_app_id);

    Ok(GoldbergRestoreResponse {
        game: updated,
        restored_paths: to_clean_paths(&outcome.restored_paths),
        removed_app_id_file: outcome.removed_app_id_file,
    })
}

// ---------------------------------------------------------------------------
// Watcher status & toast testing
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_watcher_status(state: State<'_, AppState>) -> WatcherStatus {
    state.achievement_bridge.status()
}

#[tauri::command]
pub fn set_watcher_mode(state: State<'_, AppState>, mode: String) -> WatcherStatus {
    state.achievement_bridge.set_mode_str(&mode)
}

#[tauri::command]
pub fn test_achievement_toast(state: State<'_, AppState>, game_title: Option<String>) {
    state.achievement_bridge.trigger_test_unlock(game_title);
}

#[tauri::command]
pub fn get_pending_achievement_toast() -> Option<AchievementUnlockNotice> {
    crate::watcher::get_pending_achievement_toast()
}

#[tauri::command]
pub fn toggle_achievement(state: State<'_, AppState>, achievement_id: String) -> Result<GameAchievementsResponse, String> {
    let resp = state.with_db(|conn| {
        let (game, achievements) = db::toggle_achievement(conn, &achievement_id)?;
        Ok(GameAchievementsResponse { game, achievements })
    })?;
    state.achievement_bridge.sync_unlocked_cache_for_game(&resp.game.id);
    Ok(resp)
}

