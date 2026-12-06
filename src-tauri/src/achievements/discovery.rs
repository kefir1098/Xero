//! Achievement discovery + the high-level loader used by Tauri commands.

use std::path::{Path, PathBuf};

use crate::assets::strip_verbatim_prefix;

use super::http::{build_http_agent, safe_get_text};
use super::parsers::{load_achievements_from_file, parse_steam_achievements_html};
use super::steam::{
    detect_local_steam_app_id, find_local_steam_cache_file, find_steam_root_from_path,
    lookup_steam_appid_by_title, read_local_steam_unlocked_titles,
};
use super::LoadedAchievementsBundle;

/// Auto-discovers offline achievement files (Goldberg, RUNE/CODEX, SmartSteamEmu, custom JSON/INI)
/// adjacent to the game executable or inside standard Windows emulator save folders.
pub fn discover_local_achievement_file(executable_path: &str) -> Option<PathBuf> {
    let exe = Path::new(executable_path.trim());
    let mut candidate_dirs: Vec<PathBuf> = Vec::new();

    if let Some(parent) = exe.parent() {
        candidate_dirs.push(parent.to_path_buf());
        candidate_dirs.push(parent.join("steam_settings"));
        candidate_dirs.push(parent.join("UserStats"));
        candidate_dirs.push(parent.join("achievements"));
        if let Some(grandparent) = parent.parent() {
            candidate_dirs.push(grandparent.to_path_buf());
            candidate_dirs.push(grandparent.join("steam_settings"));
        }
    }

    let file_names = [
        "achievements.json",
        "achievements.ini",
        "Achievements.ini",
        "UserAchievements.ini",
    ];

    for dir in &candidate_dirs {
        for fname in &file_names {
            let p = dir.join(fname);
            if p.is_file() {
                return Some(p);
            }
        }
    }

    // Check %APPDATA% Goldberg / GSE Saves / SmartSteamEmu if steam_appid is known
    if let Some((appid, _)) = detect_local_steam_app_id(executable_path) {
        if let Ok(appdata) = std::env::var("APPDATA") {
            let base = PathBuf::from(&appdata);
            for folder in ["Goldberg SteamEmu Saves", "GSE Saves", "SmartSteamEmu"] {
                for fname in ["achievements.json", "achievements.ini"] {
                    let p = base.join(folder).join(&appid).join(fname);
                    if p.is_file() {
                        return Some(p);
                    }
                }
            }
        }
        if let Ok(public_dir) = std::env::var("PUBLIC") {
            let base = PathBuf::from(&public_dir).join("Documents").join("Steam");
            for sub in ["CODEX", "RUNE", "EMPRESS", "SKIDROW"] {
                let p = base.join(sub).join(&appid).join("achievements.ini");
                if p.is_file() {
                    return Some(p);
                }
            }
        }
    }

    None
}

/// Discovers and loads achievements for a library game:
/// 1. Checks for local offline achievement files (`achievements.json`, `achievements.ini`, etc.)
/// 2. Checks for local Steam installation (`appmanifest_*.acf`) and syncs `userdata` cache
/// 3. Optionally queries Steam catalog by title if requested (`allow_title_lookup`)
#[allow(dead_code)]
pub fn fetch_achievements_for_game(
    title: &str,
    platform: &str,
    emulator_id: Option<&str>,
    executable_path: &str,
    existing_file_path: &str,
    allow_title_lookup: bool,
) -> Result<LoadedAchievementsBundle, String> {
    // 1. If the game already has a configured local achievement file (or one is auto-discovered nearby), load it!
    let local_file = if !existing_file_path.trim().is_empty()
        && Path::new(existing_file_path.trim()).is_file()
    {
        Some(PathBuf::from(existing_file_path.trim()))
    } else {
        discover_local_achievement_file(executable_path)
    };

    if let Some(ref found_file) = local_file {
        if let Ok(bundle) = load_achievements_from_file(&found_file.to_string_lossy()) {
            return Ok(bundle);
        }
    }

    // 2. Emulated console ROMs without a local achievement file don't use Steam PC achievements
    if emulator_id.is_some() || (!platform.trim().is_empty() && !platform.eq_ignore_ascii_case("pc"))
    {
        return Ok(LoadedAchievementsBundle {
            status: "unsupported".to_string(),
            source: format!("{platform} (Console / ROM)"),
            steam_app_id: None,
            file_path: String::new(),
            achievements: Vec::new(),
        });
    }

    let agent = build_http_agent()?;
    let local_steam = detect_local_steam_app_id(executable_path);

    let (appid, steam_root, source_label) = match local_steam {
        Some((id, root)) => (id, root, "Steam (Installed)".to_string()),
        None => {
            if !allow_title_lookup {
                return Ok(LoadedAchievementsBundle {
                    status: "unsupported".to_string(),
                    source: "PC Disc / Standalone EXE".to_string(),
                    steam_app_id: None,
                    file_path: String::new(),
                    achievements: Vec::new(),
                });
            }
            match lookup_steam_appid_by_title(&agent, title) {
                Some(id) => (
                    id,
                    find_steam_root_from_path(Path::new(executable_path)),
                    "Steam Catalog".to_string(),
                ),
                None => {
                    return Ok(LoadedAchievementsBundle {
                        status: "unsupported".to_string(),
                        source: "PC Disc / Standalone EXE".to_string(),
                        steam_app_id: None,
                        file_path: String::new(),
                        achievements: Vec::new(),
                    });
                }
            }
        }
    };

    let steam_cache_path = find_local_steam_cache_file(steam_root.as_deref(), &appid)
        .map(|p| strip_verbatim_prefix(&p))
        .unwrap_or_default();

    let locally_unlocked = read_local_steam_unlocked_titles(steam_root.as_deref(), &appid);
    let stats_url = format!("https://steamcommunity.com/stats/{appid}/achievements?l=english");

    let Some(html) = safe_get_text(&agent, &stats_url) else {
        return Ok(LoadedAchievementsBundle {
            status: "unsupported".to_string(),
            source: "No Official Achievements".to_string(),
            steam_app_id: Some(appid),
            file_path: steam_cache_path,
            achievements: Vec::new(),
        });
    };

    let achievements = parse_steam_achievements_html(&html, &locally_unlocked);
    if achievements.is_empty() {
        return Ok(LoadedAchievementsBundle {
            status: "unsupported".to_string(),
            source: "No Steam Achievements".to_string(),
            steam_app_id: Some(appid),
            file_path: steam_cache_path,
            achievements: Vec::new(),
        });
    }

    Ok(LoadedAchievementsBundle {
        status: "loaded".to_string(),
        source: source_label,
        steam_app_id: Some(appid),
        file_path: steam_cache_path,
        achievements,
    })
}
