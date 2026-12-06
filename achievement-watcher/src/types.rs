use std::fmt;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

/// Operating mode of the passive achievement watcher.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum WatcherMode {
    /// Actively monitors watch targets only while an external caller reports a running game.
    #[default]
    AutoWhilePlaying,
    /// Continuously monitors all registered watch targets while the watcher is started.
    AlwaysOn,
    /// Passive idle mode: only scans when `trigger_manual_scan()` is invoked.
    Manual,
}

/// Configuration for [`crate::AchievementWatcher`].
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherConfig {
    pub mode: WatcherMode,
    /// Delay after the latest file modification before parsing (recommended 300–500 ms).
    pub debounce_ms: u64,
    /// Poll interval for filesystem metadata checks.
    pub poll_interval_ms: u64,
    /// Spacing between sequential `achievement:unlocked` emissions from the queue.
    pub queue_interval_ms: u64,
    /// Optional Steam Web API key for `ISteamUserStats/GetSchemaForGame/v2`.
    pub steam_api_key: Option<String>,
    /// Optional local directory for caching fetched Steam game schemas offline.
    pub schema_cache_dir: Option<PathBuf>,
    /// Steam localization language parameter (e.g. `"english"`, `"german"`).
    pub language: String,
}

impl Default for WatcherConfig {
    fn default() -> Self {
        Self {
            mode: WatcherMode::AutoWhilePlaying,
            debounce_ms: 400,
            poll_interval_ms: 150,
            queue_interval_ms: 4500,
            steam_api_key: None,
            schema_cache_dir: None,
            language: "english".to_string(),
        }
    }
}

impl WatcherConfig {
    /// Returns a clamped debounce duration (`100..=5000` ms).
    pub fn effective_debounce_ms(&self) -> u64 {
        self.debounce_ms.clamp(100, 5000)
    }

    /// Returns a clamped poll interval (`50..=5000` ms).
    pub fn effective_poll_interval_ms(&self) -> u64 {
        self.poll_interval_ms.clamp(50, 5000)
    }
}

/// A target file or directory registered for passive achievement monitoring.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchTarget {
    /// Caller-defined stable identifier (for example a game ID).
    pub id: String,
    pub game_title: String,
    pub steam_app_id: Option<u32>,
    /// Either a direct achievement file path or a folder containing achievement files.
    pub path: PathBuf,
}

/// One parsed achievement record extracted from a local file.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedAchievement {
    pub api_name: String,
    pub title: Option<String>,
    pub description: Option<String>,
    pub icon_url: Option<String>,
    pub unlocked: bool,
    pub unlocked_at: Option<String>,
}

/// Metadata resolved from the Steam Web API (`GetSchemaForGame/v2`),
/// public Steam Community achievements HTML fallback, or local cache.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchievementMetadata {
    pub api_name: String,
    pub display_name: String,
    #[serde(default)]
    pub description: Option<String>,
    pub icon_url: String,
    #[serde(default)]
    pub icon_gray_url: String,
    #[serde(default)]
    pub global_percent: Option<f32>,
}

/// Typed errors returned by [`crate::SchemaResolver`] when resolving Steam schemas.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SchemaError {
    /// Network, timeout, or non-200 HTTP error (never mislabeled as "No Steam Achievements").
    Http(String),
    /// HTML structure mismatch or Steam error page returned instead of achievements.
    Parse(String),
    /// Local JSON cache read/write failure.
    Io(String),
}

impl fmt::Display for SchemaError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SchemaError::Http(msg) => write!(f, "Steam HTTP error: {msg}"),
            SchemaError::Parse(msg) => write!(f, "Steam schema parse error: {msg}"),
            SchemaError::Io(msg) => write!(f, "Schema cache I/O error: {msg}"),
        }
    }
}

impl std::error::Error for SchemaError {}

/// Snapshot produced when a target file is parsed.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchievementSnapshot {
    pub target_id: String,
    pub file_path: PathBuf,
    pub items: Vec<ParsedAchievement>,
}

/// Payload emitted when an achievement transitions from `locked` to `unlocked`
/// (or when `trigger_test_unlock()` runs).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnlockedAchievementEvent {
    pub target_id: String,
    pub game_title: String,
    pub api_name: String,
    pub title: String,
    pub description: String,
    pub icon_url: String,
    pub unlocked_at: Option<String>,
    pub unlocked_count: usize,
    pub total_count: usize,
    pub is_test: bool,
}

/// Payload emitted after a target file has been parsed and synced against the diff baseline.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchievementsSyncedEvent {
    pub target_id: String,
    pub game_title: String,
    pub file_path: PathBuf,
    pub is_baseline: bool,
    pub achievements: Vec<ParsedAchievement>,
    pub unlocked_count: usize,
    pub total_count: usize,
}

/// Non-fatal error payload emitted when watching or parsing fails.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherErrorEvent {
    pub target_id: Option<String>,
    pub path: Option<PathBuf>,
    pub message: String,
}

/// Typed events emitted by [`crate::AchievementWatcher`].
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "payload")]
pub enum WatcherEvent {
    #[serde(rename = "achievement:unlocked")]
    AchievementUnlocked(UnlockedAchievementEvent),
    #[serde(rename = "achievements:synced")]
    AchievementsSynced(AchievementsSyncedEvent),
    #[serde(rename = "watcher:error")]
    WatcherError(WatcherErrorEvent),
}

/// Point-in-time operational snapshot returned by [`crate::AchievementWatcher::status`].
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatcherStatusSnapshot {
    pub mode: WatcherMode,
    pub running: bool,
    pub active: bool,
    pub active_game_id: Option<String>,
    pub watched_count: usize,
}
