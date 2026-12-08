//! Achievement discovery and parsing for local/Steam PC games.
//!
//! Split into focused submodules:
//!
//! - `steam`     — Steam install detection and local `userdata` cache lookups
//! - `parsers`   — JSON / INI / CSV / TXT and Steam HTML parsers
//! - `discovery` — orchestrates local-file and Steam lookups for a library game
//! - `http`      — hardened HTTPS agent and redirect-checked GET helper
//!
//! Public items are re-exported here so callers keep using `crate::achievements::…`.

mod discovery;
mod http;
mod parsers;
mod steam;

pub use discovery::{discover_local_achievement_file, fetch_achievements_for_game};
pub(crate) use http::build_http_agent;
pub use parsers::{
    load_achievements_from_file, parse_achievement_file_for_import,
    parse_achievements_csv_or_txt, parse_achievements_ini, parse_achievements_json,
    parse_steam_achievements_html, parse_watched_file_unlocks, ParsedImportFile,
};
pub(crate) use steam::{
    find_local_steam_cache_file, find_steam_root_from_path, lookup_steam_appid_by_title,
    read_local_steam_unlocked_titles,
};
pub use steam::{detect_local_emu_config, detect_local_steam_app_id, parse_emu_ini_config, LocalEmuConfig};

/// A single achievement parsed from a local file or a Steam achievements page.
#[derive(Debug, Clone)]
pub struct ParsedAchievement {
    pub api_name: String,
    pub title: String,
    pub description: String,
    pub icon_url: String,
    pub unlocked: bool,
    pub unlocked_at: Option<String>,
    pub rarity_percent: Option<f64>,
}

/// Result of loading achievements for a game, including where they came from.
#[derive(Debug, Clone)]
pub struct LoadedAchievementsBundle {
    pub status: String, // "loaded" | "unsupported"
    pub source: String, // e.g. "Local File (achievements.json)", "Steam (Installed)"
    pub steam_app_id: Option<String>,
    pub file_path: String,
    pub achievements: Vec<ParsedAchievement>,
}
