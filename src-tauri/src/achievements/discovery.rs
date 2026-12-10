//! Local achievement file auto-discovery next to the game executable.

use std::path::{Path, PathBuf};

use super::steam::detect_local_steam_app_id;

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

    // Check standard Windows emulator save folders across all known roots once App ID is known
    if let Some((appid, _)) = detect_local_steam_app_id(executable_path) {
        for source in achievement_watcher::discover_achievement_files(&appid, exe.parent()) {
            if source.kind == achievement_watcher::DiscoveredSourceKind::UnlockFile {
                return Some(source.path);
            }
        }
    }

    None
}
