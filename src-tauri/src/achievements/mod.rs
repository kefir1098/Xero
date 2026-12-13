//! Achievement discovery, Steam install lookup, and file-import parsing.

mod discovery;
mod parsers;
mod steam;

pub use discovery::discover_local_achievement_file;
pub use parsers::{parse_achievement_file_for_import, ParsedImportFile};
pub(crate) use steam::{
    find_local_steam_cache_file, find_local_steam_stats_bin_files, find_steam_root_from_path,
    lookup_steam_appid_by_title, read_local_steam_unlocked_titles,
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
