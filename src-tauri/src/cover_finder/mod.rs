//! Cover-art discovery pipeline.
//!
//! Submodules:
//!
//! - `local`      — sibling/folder artwork checks (offline first)
//! - `providers`  — Steam, GOG, Libretro and Wikipedia lookups
//! - `score`      — title normalization and candidate ranking
//! - `validation` — HTTPS host allowlist and image magic-byte checks
//! - `http`       — hardened HTTP client + image download helper
//!
//! Public items are re-exported here so callers keep using `crate::cover_finder::…`.

mod http;
mod local;
mod providers;
mod score;
mod validation;

use std::path::Path;

pub(crate) use http::{build_http_agent, safe_get_text};
use local::check_local_folder_artwork;
use providers::{
    search_gog_artwork, search_libretro_boxart, search_steam_artwork, search_wikipedia_boxart,
};

pub use score::normalize_search_title;
pub use validation::{is_allowed_artwork_url, sniff_safe_raster_extension};

/// A downloaded/imported artwork pair plus the provider it came from.
#[derive(Debug, Clone)]
pub struct DiscoveredArtwork {
    pub cover_path: String,
    pub banner_path: String,
    pub source: String,
}

/// Discovers and downloads cover art (and optional 16:9 banner) into `%APPDATA%/AuroraDesk/assets/`.
pub fn find_and_store_game_artwork(
    app_data_dir: &Path,
    title: &str,
    platform: &str,
    executable_path: &str,
    need_banner: bool,
) -> Result<Option<DiscoveredArtwork>, String> {
    // 1. Check offline sibling / folder artwork first
    if let Some(local) = check_local_folder_artwork(app_data_dir, executable_path) {
        return Ok(Some(local));
    }

    let query = normalize_search_title(title);
    if query.is_empty() {
        return Ok(None);
    }

    let agent = build_http_agent()?;
    let is_pc = platform.trim().is_empty() || platform.trim().eq_ignore_ascii_case("pc");

    if is_pc {
        if let Some(steam) = search_steam_artwork(&agent, &query, app_data_dir, need_banner) {
            return Ok(Some(steam));
        }
        if let Some(gog) = search_gog_artwork(&agent, &query, app_data_dir, need_banner) {
            return Ok(Some(gog));
        }
        if let Some(wiki) = search_wikipedia_boxart(&agent, &query, platform, app_data_dir) {
            return Ok(Some(wiki));
        }
    } else {
        // Console / Emulator titles: console box art first, then the stores,
        // with Wikipedia as the final fallback.
        if let Some(retro) = search_libretro_boxart(&agent, &query, platform, app_data_dir) {
            return Ok(Some(retro));
        }
        if let Some(steam) = search_steam_artwork(&agent, &query, app_data_dir, need_banner) {
            return Ok(Some(steam));
        }
        if let Some(gog) = search_gog_artwork(&agent, &query, app_data_dir, need_banner) {
            return Ok(Some(gog));
        }
        if let Some(wiki) = search_wikipedia_boxart(&agent, &query, platform, app_data_dir) {
            return Ok(Some(wiki));
        }
    }

    Ok(None)
}
