//! Filesystem scanning: clean title inference, dropped-file inspection, and
//! walking watched folders to insert new library entries.

use std::collections::HashSet;
use std::path::Path;

use chrono::Utc;
use rusqlite::{params, Connection};
use uuid::Uuid;
use walkdir::WalkDir;

use crate::assets::strip_verbatim_prefix;
use crate::cover_finder::normalize_search_title;
use crate::db::{get_emulator_by_id, get_game_by_id, list_emulators, list_scan_folders};
use crate::models::{DroppedFileInspection, ScanFolder, ScanReport};

const IMAGE_EXTENSIONS: &[&str] = &[".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".avif"];
const PC_EXEC_EXTENSIONS: &[&str] = &[".exe", ".lnk", ".bat", ".cmd"];
const IGNORED_EXE_SUBSTRINGS: &[&str] = &[
    "unins000",
    "uninstall",
    "unitycrashhandler",
    "crashhandler",
    "crashreport",
    "vc_redist",
    "vcredist",
    "dxsetup",
    "ndp4",
    "dotnetfx",
    "easyanticheat_eos_setup",
    "battleye",
    "crs-handler",
];

/// Parses a clean, human-friendly display title from a ROM or executable filename stem.
/// Strips parenthetical `(USA)` / `(Rev 1)` and bracketed `[!]` / `[v1.2]` tags,
/// normalizes separators, and collapses extra whitespace.
pub fn parse_clean_title(raw_stem: &str) -> String {
    let mut cleaned = String::with_capacity(raw_stem.len());
    let mut paren_depth = 0usize;
    let mut bracket_depth = 0usize;

    for ch in raw_stem.chars() {
        match ch {
            '(' => paren_depth += 1,
            ')' => {
                paren_depth = paren_depth.saturating_sub(1);
            }
            '[' => bracket_depth += 1,
            ']' => {
                bracket_depth = bracket_depth.saturating_sub(1);
            }
            _ if paren_depth == 0 && bracket_depth == 0 => {
                cleaned.push(ch);
            }
            _ => {}
        }
    }

    let replaced = cleaned.replace('_', " ").replace('.', " ");
    let collapsed = replaced
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .trim()
        .trim_end_matches('-')
        .trim()
        .to_string();

    if collapsed.is_empty() {
        raw_stem.trim().to_string()
    } else {
        normalize_search_title(&collapsed)
    }
}

/// Infers a clean game title from a full file path, preferring `steamapps/common/<Game Folder>`
/// or the parent install directory when the `.exe` stem is cryptic (`isaac-ng`, `game`, `shipping`, etc.).
pub fn infer_title_from_path(path: &Path) -> String {
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled Game");

    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    // Only apply parent-folder smart inference to PC executables/shortcuts, not ROM filenames
    if matches!(ext.as_str(), "exe" | "bat" | "cmd") {
        let components: Vec<String> = path
            .components()
            .filter_map(|c| c.as_os_str().to_str().map(|s| s.to_string()))
            .collect();

        // 1. Check for `.../steamapps/common/<Game Folder>/...`
        for i in 0..components.len().saturating_sub(2) {
            if components[i].eq_ignore_ascii_case("steamapps")
                && components[i + 1].eq_ignore_ascii_case("common")
            {
                let game_folder = &components[i + 2];
                if !game_folder.trim().is_empty() && i + 2 < components.len() - 1 {
                    return parse_clean_title(game_folder);
                }
            }
        }

        // 2. If stem is generic or ends with `-ng` / `-shipping` / `x64`, walk up past `bin`/`win64`/`x64`
        let stem_lower = stem.to_lowercase();
        let cryptic = matches!(
            stem_lower.as_str(),
            "game" | "start" | "play" | "launch" | "launcher" | "client" | "main" | "app"
        ) || stem_lower.ends_with("-ng")
            || stem_lower.contains("shipping")
            || stem.len() <= 4;

        if cryptic {
            let generic_dirs = [
                "bin", "binaries", "win64", "win32", "x64", "x86", "retail", "release", "game",
                "program files", "program files (x86)", "games",
            ];
            let mut cur = path.parent();
            while let Some(dir) = cur {
                if let Some(dir_name) = dir.file_name().and_then(|s| s.to_str()) {
                    let dl = dir_name.to_lowercase();
                    if !generic_dirs.contains(&dl.as_str()) && dir.parent().is_some() {
                        return parse_clean_title(dir_name);
                    }
                }
                cur = dir.parent();
            }
        }
    }

    parse_clean_title(stem)
}

fn is_noise_executable(stem_lower: &str) -> bool {
    IGNORED_EXE_SUBSTRINGS
        .iter()
        .any(|needle| stem_lower.contains(needle))
}

pub fn inspect_dropped_file(
    conn: &Connection,
    raw_path: &str,
) -> Result<DroppedFileInspection, String> {
    let clean_path = strip_verbatim_prefix(Path::new(raw_path.trim()));
    let path = Path::new(&clean_path);

    let file_name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or_default()
        .to_string();

    let extension = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|e| format!(".{}", e.to_lowercase()))
        .unwrap_or_default();

    let working_dir = path
        .parent()
        .map(strip_verbatim_prefix)
        .unwrap_or_default();

    let inferred_title = infer_title_from_path(path);

    if IMAGE_EXTENSIONS.contains(&extension.as_str()) {
        return Ok(DroppedFileInspection {
            file_path: clean_path,
            file_name,
            extension,
            kind: "image".to_string(),
            inferred_title,
            working_dir,
            matched_emulator_id: None,
            inferred_platform: "PC".to_string(),
        });
    }

    if PC_EXEC_EXTENSIONS.contains(&extension.as_str()) {
        return Ok(DroppedFileInspection {
            file_path: clean_path,
            file_name,
            extension,
            kind: "executable".to_string(),
            inferred_title,
            working_dir,
            matched_emulator_id: None,
            inferred_platform: "PC".to_string(),
        });
    }

    // Match against configured or preset emulator profiles by extension
    let emulators = list_emulators(conn)?;
    // Prefer an emulator that already has a configured executable_path first, then any preset match
    let matched = emulators
        .iter()
        .filter(|emu| {
            emu.extensions
                .split(',')
                .any(|ext| ext.trim().eq_ignore_ascii_case(&extension))
        })
        .max_by_key(|emu| if !emu.executable_path.is_empty() { 1 } else { 0 });

    if let Some(emu) = matched {
        return Ok(DroppedFileInspection {
            file_path: clean_path,
            file_name,
            extension,
            kind: "rom".to_string(),
            inferred_title,
            working_dir,
            matched_emulator_id: Some(emu.id.clone()),
            inferred_platform: emu.platform.clone(),
        });
    }

    Ok(DroppedFileInspection {
        file_path: clean_path,
        file_name,
        extension,
        kind: "rom".to_string(),
        inferred_title,
        working_dir,
        matched_emulator_id: None,
        inferred_platform: "PC".to_string(),
    })
}

pub fn scan_registered_folders(
    conn: &Connection,
    only_folder_id: Option<&str>,
) -> Result<ScanReport, String> {
    let all_folders = list_scan_folders(conn)?;
    let folders: Vec<ScanFolder> = match only_folder_id {
        Some(target_id) => all_folders
            .into_iter()
            .filter(|f| f.id == target_id)
            .collect(),
        None => all_folders,
    };

    // Load all existing executable_path values (lowercased for Windows case-insensitive dedupe)
    let mut existing_paths: HashSet<String> = {
        let mut stmt = conn
            .prepare("SELECT executable_path FROM games")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        let mut set = HashSet::new();
        for r in rows {
            if let Ok(p) = r {
                set.insert(p.to_lowercase());
            }
        }
        set
    };

    let mut scanned_files = 0usize;
    let mut skipped_count = 0usize;
    let mut added_games = Vec::new();
    let now = Utc::now().to_rfc3339();

    for folder in folders {
        let root_path = Path::new(&folder.folder_path);
        if !root_path.is_dir() {
            continue;
        }

        let allowed_exts: HashSet<String> = folder
            .extensions
            .split(',')
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty())
            .map(|s| if s.starts_with('.') { s } else { format!(".{s}") })
            .collect();

        let (platform, emulator_id) = if folder.scan_mode == "emulator" {
            if let Some(ref emu_id) = folder.emulator_id {
                let emu = get_emulator_by_id(conn, emu_id)?;
                (emu.platform, Some(emu.id))
            } else {
                ("Emulator".to_string(), None)
            }
        } else {
            ("PC".to_string(), None)
        };

        // WalkDir depth 1 = direct children of root_path; add recursive_depth on top
        let max_depth = 1usize.saturating_add(folder.recursive_depth.max(0) as usize);

        for entry in WalkDir::new(root_path)
            .max_depth(max_depth)
            .follow_links(false)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            if !entry.file_type().is_file() {
                continue;
            }

            let path = entry.path();
            let ext = path
                .extension()
                .and_then(|s| s.to_str())
                .map(|s| format!(".{}", s.to_lowercase()))
                .unwrap_or_default();

            if !allowed_exts.contains(&ext) {
                continue;
            }

            scanned_files += 1;

            let stem = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or_default();

            if folder.scan_mode == "pc" && ext == ".exe" && is_noise_executable(&stem.to_lowercase())
            {
                skipped_count += 1;
                continue;
            }

            let clean_file_path = strip_verbatim_prefix(path);
            let key = clean_file_path.to_lowercase();
            if existing_paths.contains(&key) {
                skipped_count += 1;
                continue;
            }

            let title = infer_title_from_path(path);
            let working_dir = path
                .parent()
                .map(strip_verbatim_prefix)
                .unwrap_or_default();

            let new_id = Uuid::new_v4().to_string();
            let insert_res = conn.execute(
                "INSERT INTO games (
                    id, title, platform, emulator_id, executable_path, working_dir,
                    launch_args, description, release_year, genre, cover_path, banner_path,
                    is_favorite, playtime_seconds, last_played, created_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, '', '', NULL, '', '', '', 0, 0, NULL, ?7)",
                params![
                    new_id,
                    title,
                    platform,
                    emulator_id,
                    clean_file_path,
                    working_dir,
                    now
                ],
            );

            if insert_res.is_ok() {
                existing_paths.insert(key);
                if let Ok(record) = get_game_by_id(conn, &new_id) {
                    added_games.push(record);
                }
            } else {
                skipped_count += 1;
            }
        }

        let _ = conn.execute(
            "UPDATE scan_folders SET last_scanned = ?2 WHERE id = ?1",
            params![folder.id, now],
        );
    }

    Ok(ScanReport {
        scanned_files,
        added_count: added_games.len(),
        skipped_count,
        added_games,
    })
}

#[cfg(test)]
mod tests {
    use std::path::Path;
    use super::{infer_title_from_path, parse_clean_title};

    #[test]
    fn strips_rom_brackets_and_normalizes_separators() {
        assert_eq!(
            parse_clean_title("Burnout_3_-_Takedown (USA) [!]"),
            "Burnout 3 - Takedown"
        );
        assert_eq!(
            parse_clean_title("The.Legend.of.Zelda.Wind.Waker (Europe) (En,Fr,De)"),
            "The Legend of Zelda Wind Waker"
        );
        assert_eq!(parse_clean_title("Halo_Combat_Evolved"), "Halo Combat Evolved");
    }

    #[test]
    fn infers_steam_common_folder_name_over_cryptic_exe() {
        let p = Path::new(
            r"C:\Program Files (x86)\Steam\steamapps\common\The Binding of Isaac Rebirth\isaac-ng.exe",
        );
        assert_eq!(infer_title_from_path(p), "The Binding of Isaac Rebirth");
    }
}

