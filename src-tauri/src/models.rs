//! Serde payloads exchanged between the Rust backend and the React frontend.
//!
//! All structs serialize with `camelCase` fields so they map directly onto the
//! TypeScript types in `src/types.ts`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameRecord {
    pub id: String,
    pub title: String,
    pub platform: String,
    pub emulator_id: Option<String>,
    pub executable_path: String,
    pub working_dir: String,
    pub launch_args: String,
    pub description: String,
    pub release_year: Option<i32>,
    pub genre: String,
    pub cover_path: String,
    pub banner_path: String,
    pub is_favorite: bool,
    pub playtime_seconds: i64,
    pub last_played: Option<String>,
    pub created_at: String,
    pub category_ids: Vec<String>,
    pub achievement_status: String,
    pub achievement_source: String,
    pub achievement_file_path: String,
    #[serde(default)]
    pub steam_app_id: String,
    pub achievements_unlocked: i64,
    pub achievements_total: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertGamePayload {
    pub id: Option<String>,
    pub title: String,
    pub platform: String,
    pub emulator_id: Option<String>,
    pub executable_path: String,
    pub working_dir: String,
    pub launch_args: String,
    pub description: String,
    pub release_year: Option<i32>,
    pub genre: String,
    pub cover_path: String,
    pub banner_path: String,
    pub is_favorite: bool,
    #[serde(default)]
    pub category_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmulatorProfile {
    pub id: String,
    pub name: String,
    pub platform: String,
    pub executable_path: String,
    pub args_template: String,
    pub extensions: String,
    pub is_preset: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertEmulatorPayload {
    pub id: Option<String>,
    pub name: String,
    pub platform: String,
    pub executable_path: String,
    pub args_template: String,
    pub extensions: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    pub sort_order: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanFolder {
    pub id: String,
    pub folder_path: String,
    pub scan_mode: String,
    pub emulator_id: Option<String>,
    pub extensions: String,
    pub recursive_depth: i32,
    pub last_scanned: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertScanFolderPayload {
    pub id: Option<String>,
    pub folder_path: String,
    pub scan_mode: String,
    pub emulator_id: Option<String>,
    pub extensions: String,
    pub recursive_depth: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanReport {
    pub scanned_files: usize,
    pub added_count: usize,
    pub skipped_count: usize,
    pub added_games: Vec<GameRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DroppedFileInspection {
    pub file_path: String,
    pub file_name: String,
    pub extension: String,
    pub kind: String,
    pub inferred_title: String,
    pub working_dir: String,
    pub matched_emulator_id: Option<String>,
    pub inferred_platform: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardBootstrap {
    pub games: Vec<GameRecord>,
    pub emulators: Vec<EmulatorProfile>,
    pub categories: Vec<Category>,
    pub scan_folders: Vec<ScanFolder>,
    pub active_game_id: Option<String>,
    pub app_data_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameSessionEvent {
    pub status: String,
    pub game_id: String,
    pub session_seconds: i64,
    pub game: Option<GameRecord>,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoverLookupResult {
    pub found: bool,
    pub source: String,
    pub cover_path: String,
    pub banner_path: String,
    pub game: GameRecord,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtworkPreviewResult {
    pub found: bool,
    pub source: String,
    pub cover_path: String,
    pub banner_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchievementItem {
    pub id: String,
    pub game_id: String,
    pub api_name: String,
    pub title: String,
    pub description: String,
    pub icon_url: String,
    pub unlocked: bool,
    pub unlocked_at: Option<String>,
    pub rarity_percent: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameAchievementsResponse {
    pub game: GameRecord,
    pub achievements: Vec<AchievementItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchievementUnlockNotice {
    pub game_id: String,
    pub game_title: String,
    pub achievement_title: String,
    pub description: String,
    pub icon_url: String,
    pub unlocked_count: i64,
    pub total_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherStatus {
    pub mode: String, // "off" | "running_only" | "always"
    pub active: bool,
    pub watched_count: usize,
}

/// Result of validating a user-selected local Goldberg DLL directory.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldbergSourceValidation {
    pub dir: String,
    pub exists: bool,
    pub valid: bool,
    pub has_api32: bool,
    pub has_api64: bool,
    pub status_label: String,
}

/// One `steam_api(64).dll` found inside a game folder.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamApiDllInfo {
    pub path: String,
    pub file_name: String,
    pub backup_path: String,
    pub backup_exists: bool,
    pub source_path: String,
    pub source_available: bool,
}

/// Result of the read-only Goldberg/source inspection used by the Achievements Hub.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamApiInspection {
    pub game_dir: String,
    pub dlls: Vec<SteamApiDllInfo>,
    pub is_active: bool,
    pub source_dir: String,
    pub source_api32: bool,
    pub source_api64: bool,
    /// Detected Steam App ID (ASCII digits) or an empty string.
    pub app_id: String,
}

/// Result of enabling the opt-in Goldberg setup.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldbergSetupResponse {
    pub game: GameRecord,
    pub app_id: String,
    pub achievement_file_path: String,
    pub backup_paths: Vec<String>,
    pub copied_paths: Vec<String>,
    pub watch_paths: Vec<String>,
}

/// Result of restoring the original `steam_api(64).dll` files.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoldbergRestoreResponse {
    pub game: GameRecord,
    pub restored_paths: Vec<String>,
    pub removed_app_id_file: bool,
}



