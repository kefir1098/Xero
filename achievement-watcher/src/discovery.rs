//! Passive, read-only discovery of well-known local achievement files.
//!
//! Nothing here writes to disk or touches game folders. It only probes a small
//! set of conventional locations used by popular Steam emulators and local
//! achievement tools, returning entries for files that actually exist. Missing
//! directories/roots are ignored silently.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

/// Where a discovered file comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DiscoveredSourceKind {
    /// A file containing unlock state that can be watched (JSON/INI).
    UnlockFile,
    /// A metadata-only schema file (`steam_settings/achievements.json`).
    Schema,
}

/// A single existing achievement-related file found on disk.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredSource {
    pub path: PathBuf,
    /// Short human-readable origin, e.g. `"Goldberg SteamEmu Saves"`.
    pub label: String,
    /// Parser hint: `"json"` or `"ini"`.
    pub format: String,
    pub kind: DiscoveredSourceKind,
}

/// Known group/emulator sub-folders used under `Documents\Steam` and
/// `%APPDATA%\Steam`. Only these direct children are probed — no full recursive
/// disk scan.
const KNOWN_STEAM_INI_SUBDIRS: &[&str] = &[
    "Goldberg",
    "SteamEmu",
    "SmartSteamEmu",
    "CODEX",
    "PLAZA",
    "SKIDROW",
    "RELOADED",
    "RUNE",
    "EMPRESS",
    "RLD!",
    "ALI213",
    "CPY",
    "PROPHET",
    "TiNYiSO",
    "DARKSiDERS",
    "FLT",
    "TENOKE",
    "Razor1911",
    "GOG",
    "UserData",
    "OnlineFix",
];

/// Passive discovery entry point.
///
/// Reads `%APPDATA%`, `%PUBLIC%`, `%PROGRAMDATA%`, `%USERPROFILE%`, and
/// `%LOCALAPPDATA%` from the environment and probes known locations plus an
/// optional `game_dir` schema file. Never panics and never returns an error;
/// non-existent paths are simply omitted.
pub fn discover_achievement_files(app_id: &str, game_dir: Option<&Path>) -> Vec<DiscoveredSource> {
    let appdata = std::env::var_os("APPDATA").map(PathBuf::from);
    let public = std::env::var_os("PUBLIC").map(PathBuf::from);
    let programdata = std::env::var_os("PROGRAMDATA").map(PathBuf::from);
    let userprofile = std::env::var_os("USERPROFILE").map(PathBuf::from);
    let localappdata = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
    discover_achievement_files_in_all_roots(
        app_id,
        game_dir,
        appdata.as_deref(),
        public.as_deref(),
        programdata.as_deref(),
        userprofile.as_deref(),
        localappdata.as_deref(),
    )
}

/// Testable core of [`discover_achievement_files`] with explicit `%APPDATA%` and `%PUBLIC%` roots.
pub fn discover_achievement_files_in_roots(
    app_id: &str,
    game_dir: Option<&Path>,
    appdata: Option<&Path>,
    public: Option<&Path>,
) -> Vec<DiscoveredSource> {
    discover_achievement_files_in_all_roots(app_id, game_dir, appdata, public, None, None, None)
}

/// Full testable core of [`discover_achievement_files`] across all Windows save roots.
pub fn discover_achievement_files_in_all_roots(
    app_id: &str,
    game_dir: Option<&Path>,
    appdata: Option<&Path>,
    public: Option<&Path>,
    programdata: Option<&Path>,
    userprofile: Option<&Path>,
    localappdata: Option<&Path>,
) -> Vec<DiscoveredSource> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let app_id = app_id.trim();

    if is_safe_app_id(app_id) {
        if let Some(appdata) = appdata {
            push_file(
                &mut out,
                &mut seen,
                appdata
                    .join("Goldberg SteamEmu Saves")
                    .join(app_id)
                    .join("achievements.json"),
                "Goldberg SteamEmu Saves",
                "json",
                DiscoveredSourceKind::UnlockFile,
            );
            push_file(
                &mut out,
                &mut seen,
                appdata
                    .join("GSE Saves")
                    .join(app_id)
                    .join("achievements.json"),
                "GSE Saves",
                "json",
                DiscoveredSourceKind::UnlockFile,
            );
        }

        if let Some(public) = public {
            let steam_docs = public.join("Documents").join("Steam");
            probe_steam_ini_tree(&mut out, &mut seen, &steam_docs, app_id, "Public Documents");

            let online_fix = public.join("Documents").join("OnlineFix").join(app_id);
            push_file(
                &mut out,
                &mut seen,
                online_fix.join("Stats").join("Achievements.ini"),
                "OnlineFix",
                "ini",
                DiscoveredSourceKind::UnlockFile,
            );
            push_file(
                &mut out,
                &mut seen,
                online_fix.join("Achievements.ini"),
                "OnlineFix",
                "ini",
                DiscoveredSourceKind::UnlockFile,
            );
        }

        if let Some(appdata) = appdata {
            let steam_appdata = appdata.join("Steam");
            probe_steam_ini_tree(&mut out, &mut seen, &steam_appdata, app_id, "AppData");

            push_file(
                &mut out,
                &mut seen,
                appdata.join("EMPRESS").join(app_id).join("achievements.ini"),
                "EMPRESS",
                "ini",
                DiscoveredSourceKind::UnlockFile,
            );
            push_file(
                &mut out,
                &mut seen,
                appdata
                    .join("EMPRESS")
                    .join(app_id)
                    .join("remote")
                    .join(app_id)
                    .join("achievements.ini"),
                "EMPRESS",
                "ini",
                DiscoveredSourceKind::UnlockFile,
            );
            push_file(
                &mut out,
                &mut seen,
                appdata
                    .join("SmartSteamEmu")
                    .join(app_id)
                    .join("achievements.ini"),
                "SmartSteamEmu",
                "ini",
                DiscoveredSourceKind::UnlockFile,
            );
        }

        if let Some(programdata) = programdata {
            let steam_programdata = programdata.join("Steam");
            probe_steam_ini_tree(&mut out, &mut seen, &steam_programdata, app_id, "ProgramData");
        }

        if let Some(userprofile) = userprofile {
            let steam_userdocs = userprofile.join("Documents").join("Steam");
            probe_steam_ini_tree(
                &mut out,
                &mut seen,
                &steam_userdocs,
                app_id,
                "User Documents",
            );
        }

        if let Some(localappdata) = localappdata {
            let steam_local = localappdata.join("Steam");
            probe_steam_ini_tree(&mut out, &mut seen, &steam_local, app_id, "LocalAppData");
        }
    }

    // A game-local schema is metadata, never an unlock source; local INI unlock files alongside the game are valid unlock targets.
    if let Some(game_dir) = game_dir {
        push_file(
            &mut out,
            &mut seen,
            game_dir.join("steam_settings").join("achievements.json"),
            "Local steam_settings schema",
            "json",
            DiscoveredSourceKind::Schema,
        );
        for (rel_path, label) in [
            (game_dir.join("achievements.ini"), "Game Folder"),
            (game_dir.join("UserAchievements.ini"), "Game Folder"),
            (game_dir.join("Stats").join("achievements.ini"), "Game Stats Folder"),
            (game_dir.join("steam_settings").join("achievements.ini"), "Local steam_settings"),
        ] {
            push_file(
                &mut out,
                &mut seen,
                rel_path,
                label,
                "ini",
                DiscoveredSourceKind::UnlockFile,
            );
        }
    }

    out
}

/// Builds a stable, unique watch-target ID for an extra (discovered) source.
///
/// The primary target keeps the plain game ID; extras are namespaced with a
/// `::discovered::<hash>` suffix so several files can be watched for one game.
pub fn discovered_target_id(game_id: &str, path: &Path) -> String {
    let normalized = path.to_string_lossy().to_ascii_lowercase();
    let hash = hash_path(&normalized);
    format!("{game_id}::discovered::{hash:016x}")
}

/// Extracts the original game ID from a (possibly namespaced) watch-target ID.
pub fn target_game_id(target_id: &str) -> &str {
    target_id.split_once("::").map(|(game, _)| game).unwrap_or(target_id)
}

fn probe_steam_ini_tree(
    out: &mut Vec<DiscoveredSource>,
    seen: &mut HashSet<String>,
    base: &Path,
    app_id: &str,
    root_label: &str,
) {
    push_file(
        out,
        seen,
        base.join(app_id).join("achievements.ini"),
        root_label,
        "ini",
        DiscoveredSourceKind::UnlockFile,
    );

    let mut probe_subdir = |app_dir: PathBuf, label: &str| {
        push_file(
            out,
            seen,
            app_dir.join("achievements.ini"),
            label,
            "ini",
            DiscoveredSourceKind::UnlockFile,
        );
        push_file(
            out,
            seen,
            app_dir.join("remote").join("achievements.ini"),
            label,
            "ini",
            DiscoveredSourceKind::UnlockFile,
        );
        push_file(
            out,
            seen,
            app_dir.join("stats").join("achievements.ini"),
            label,
            "ini",
            DiscoveredSourceKind::UnlockFile,
        );
    };

    for sub in KNOWN_STEAM_INI_SUBDIRS {
        probe_subdir(base.join(sub).join(app_id), sub);
    }

    // Also probe dynamic direct child directories (e.g. custom UserName profiles from steam_emu.ini).
    if let Ok(entries) = std::fs::read_dir(base) {
        let mut checked = 0usize;
        for entry in entries.flatten() {
            if checked >= 32 {
                break;
            }
            let Ok(ft) = entry.file_type() else {
                continue;
            };
            if !ft.is_dir() {
                continue;
            }
            let name = entry.file_name();
            let name_str = name.to_string_lossy();
            if KNOWN_STEAM_INI_SUBDIRS
                .iter()
                .any(|known| known.eq_ignore_ascii_case(&name_str))
            {
                continue;
            }
            checked += 1;
            probe_subdir(entry.path().join(app_id), &name_str);
        }
    }
}

fn push_file(
    out: &mut Vec<DiscoveredSource>,
    seen: &mut HashSet<String>,
    path: PathBuf,
    label: &str,
    format: &str,
    kind: DiscoveredSourceKind,
) {
    if !path.is_file() {
        return;
    }
    let key = path.to_string_lossy().to_ascii_lowercase();
    if !seen.insert(key) {
        return;
    }
    out.push(DiscoveredSource {
        path,
        label: label.to_string(),
        format: format.to_string(),
        kind,
    });
}

/// Rejects empty IDs and anything that could escape the expected folder.
fn is_safe_app_id(app_id: &str) -> bool {
    !app_id.is_empty()
        && app_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Small stable FNV-1a hash (no extra dependencies).
fn hash_path(value: &str) -> u64 {
    let mut hash = 0xcbf2_9ce4_8422_2325u64;
    for byte in value.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::{
        discover_achievement_files_in_all_roots, discover_achievement_files_in_roots,
        discovered_target_id, target_game_id, DiscoveredSourceKind,
    };

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "aw_discovery_{label}_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    use std::path::PathBuf;

    #[test]
    fn discovers_only_existing_known_files() {
        let root = temp_dir("known");
        let appdata = root.join("appdata");
        let public = root.join("public");
        let game_dir = root.join("game");

        let goldberg = appdata
            .join("Goldberg SteamEmu Saves")
            .join("286690")
            .join("achievements.json");
        fs::create_dir_all(goldberg.parent().unwrap()).unwrap();
        fs::write(&goldberg, "{}").unwrap();

        let codex = public
            .join("Documents")
            .join("Steam")
            .join("CODEX")
            .join("286690")
            .join("achievements.ini");
        fs::create_dir_all(codex.parent().unwrap()).unwrap();
        fs::write(&codex, "[ACH]\nAchieved=0\n").unwrap();

        let schema = game_dir.join("steam_settings").join("achievements.json");
        fs::create_dir_all(schema.parent().unwrap()).unwrap();
        fs::write(&schema, "[]").unwrap();

        let onlinefix = public
            .join("Documents")
            .join("OnlineFix")
            .join("286690")
            .join("Stats")
            .join("Achievements.ini");
        fs::create_dir_all(onlinefix.parent().unwrap()).unwrap();
        fs::write(&onlinefix, "[SteamAchievements]\nCount=0\n").unwrap();

        let empress = appdata
            .join("EMPRESS")
            .join("286690")
            .join("achievements.ini");
        fs::create_dir_all(empress.parent().unwrap()).unwrap();
        fs::write(&empress, "[SteamAchievements]\nCount=0\n").unwrap();

        let sse = appdata
            .join("SmartSteamEmu")
            .join("286690")
            .join("achievements.ini");
        fs::create_dir_all(sse.parent().unwrap()).unwrap();
        fs::write(&sse, "[SteamAchievements]\nCount=0\n").unwrap();

        let found =
            discover_achievement_files_in_roots("286690", Some(&game_dir), Some(&appdata), Some(&public));

        assert_eq!(found.len(), 6);
        assert!(found.iter().any(|s| s.path == goldberg
            && s.kind == DiscoveredSourceKind::UnlockFile
            && s.format == "json"));
        assert!(found.iter().any(|s| s.path == codex
            && s.kind == DiscoveredSourceKind::UnlockFile
            && s.format == "ini"));
        assert!(found.iter().any(|s| s.path == onlinefix
            && s.kind == DiscoveredSourceKind::UnlockFile
            && s.format == "ini"));
        assert!(found.iter().any(|s| s.path == empress
            && s.kind == DiscoveredSourceKind::UnlockFile
            && s.format == "ini"));
        assert!(found.iter().any(|s| s.path == sse
            && s.kind == DiscoveredSourceKind::UnlockFile
            && s.format == "ini"));
        assert!(found
            .iter()
            .any(|s| s.path == schema && s.kind == DiscoveredSourceKind::Schema));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn missing_roots_and_unsafe_ids_do_not_panic() {
        let root = temp_dir("missing");
        let game_dir = root.join("empty_game");

        assert!(discover_achievement_files_in_roots(
            "999999",
            Some(&game_dir),
            Some(&root.join("nope_appdata")),
            Some(&root.join("nope_public")),
        )
        .is_empty());

        // Path traversal attempts are ignored entirely.
        assert!(discover_achievement_files_in_roots(
            "../escape",
            None,
            Some(&root),
            Some(&root),
        )
        .is_empty());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn discovers_codex_files_in_programdata_and_user_documents() {
        let root = temp_dir("all_roots");
        let programdata = root.join("programdata");
        let userprofile = root.join("userprofile");

        let pd_codex = programdata
            .join("Steam")
            .join("CODEX")
            .join("286690")
            .join("achievements.ini");
        fs::create_dir_all(pd_codex.parent().unwrap()).unwrap();
        fs::write(&pd_codex, "[SteamAchievements]\nCount=0\n").unwrap();

        let ud_codex = userprofile
            .join("Documents")
            .join("Steam")
            .join("CODEX")
            .join("286690")
            .join("achievements.ini");
        fs::create_dir_all(ud_codex.parent().unwrap()).unwrap();
        fs::write(&ud_codex, "[SteamAchievements]\nCount=0\n").unwrap();

        let found = discover_achievement_files_in_all_roots(
            "286690",
            None,
            None,
            None,
            Some(&programdata),
            Some(&userprofile),
            None,
        );
        assert_eq!(found.len(), 2);
        assert!(found
            .iter()
            .any(|s| s.path == pd_codex && s.kind == DiscoveredSourceKind::UnlockFile));
        assert!(found
            .iter()
            .any(|s| s.path == ud_codex && s.kind == DiscoveredSourceKind::UnlockFile));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn target_ids_round_trip_to_game_id() {
        let path = PathBuf::from(r"C:\Saves\286690\achievements.json");
        let extra = discovered_target_id("game-42", &path);
        assert!(extra.starts_with("game-42::discovered::"));
        assert_eq!(target_game_id(&extra), "game-42");
        assert_eq!(target_game_id("game-42"), "game-42");
    }
}
