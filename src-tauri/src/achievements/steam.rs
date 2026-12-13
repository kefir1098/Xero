//! Steam install detection and local `userdata` achievement-cache lookups.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::cover_finder::{normalize_search_title, safe_get_text};

/// Metadata parsed from a local emulator configuration file (`steam_emu.ini`,
/// `codex.cfg`, `rune.ini`, etc.).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LocalEmuConfig {
    pub app_id: String,
    pub user_name: Option<String>,
    pub is_codex_like: bool,
}

const CODEX_CONFIG_NAMES: &[&str] = &[
    "steam_emu.ini",
    "codex.cfg",
    "rune.ini",
    "skidrow.ini",
    "hlm.ini",
    "flt.ini",
    "steam_api.ini",
    "steam_api64.ini",
];

const OTHER_EMU_CONFIG_NAMES: &[&str] = &[
    "tenoke.ini",
    "SmartSteamEmu.ini",
    "OnlineFix.ini",
    "ALI213.ini",
];

fn clean_ini_value(raw: &str) -> String {
    let no_inline_comment = raw
        .split('#')
        .next()
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("");
    no_inline_comment
        .trim()
        .trim_matches('"')
        .trim_matches('\'')
        .trim()
        .to_string()
}

/// Parses an emulator INI config (`steam_emu.ini`, `codex.cfg`, `rune.ini`, etc.)
/// extracting its numeric `AppId` (or `RealAppId` / `ID`) and optional `UserName`.
pub fn parse_emu_ini_config(raw: &str, is_codex_like: bool) -> Option<LocalEmuConfig> {
    let clean_raw = raw.trim_start_matches('\u{feff}');
    let mut app_id: Option<String> = None;
    let mut user_name: Option<String> = None;

    for raw_line in clean_raw.lines() {
        let line = raw_line.trim();
        if line.is_empty()
            || line.starts_with('#')
            || line.starts_with(';')
            || (line.starts_with('[') && line.ends_with(']'))
        {
            continue;
        }
        let Some((k, v)) = line.split_once('=') else {
            continue;
        };
        let key = k.trim();
        let val = clean_ini_value(v);
        if val.is_empty() {
            continue;
        }

        if key.eq_ignore_ascii_case("appid")
            || key.eq_ignore_ascii_case("realappid")
            || key.eq_ignore_ascii_case("id")
        {
            if app_id.is_none()
                && val.chars().all(|c| c.is_ascii_digit())
                && val.parse::<u32>().is_ok()
            {
                app_id = Some(val);
            }
        } else if (key.eq_ignore_ascii_case("username") || key.eq_ignore_ascii_case("accountname"))
            && user_name.is_none()
            && val
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        {
            user_name = Some(val);
        }
    }

    app_id.map(|id| LocalEmuConfig {
        app_id: id,
        user_name,
        is_codex_like,
    })
}

fn check_dir_for_emu_config(dir: &Path) -> Option<LocalEmuConfig> {
    for (names, is_codex_like) in [(CODEX_CONFIG_NAMES, true), (OTHER_EMU_CONFIG_NAMES, false)] {
        for fname in names {
            let candidate = dir.join(fname);
            if candidate.is_file() {
                if let Ok(raw) = fs::read_to_string(&candidate) {
                    if let Some(cfg) = parse_emu_ini_config(&raw, is_codex_like) {
                        return Some(cfg);
                    }
                }
            }
        }
    }
    None
}

fn classify_emu_config_filename(name: &str) -> Option<bool> {
    if CODEX_CONFIG_NAMES
        .iter()
        .any(|c| c.eq_ignore_ascii_case(name))
    {
        Some(true)
    } else if OTHER_EMU_CONFIG_NAMES
        .iter()
        .any(|c| c.eq_ignore_ascii_case(name))
    {
        Some(false)
    } else {
        None
    }
}

/// Detects an emulator config file (`steam_emu.ini`, `codex.cfg`, `rune.ini`, etc.)
/// near a game's executable and extracts its Steam App ID and emulator type.
pub fn detect_local_emu_config(executable_path: &str) -> Option<LocalEmuConfig> {
    let exe = Path::new(executable_path.trim());
    let parent = exe.parent()?;

    // Check immediate directory and up to two parent directories first.
    let mut dirs = vec![parent];
    if let Some(p1) = parent.parent() {
        dirs.push(p1);
        if let Some(p2) = p1.parent() {
            dirs.push(p2);
        }
    }
    for dir in dirs {
        if let Some(cfg) = check_dir_for_emu_config(dir) {
            return Some(cfg);
        }
    }

    // Bounded shallow walk below exe.parent() (handles nested Binaries/Win64 layouts).
    for (visited, entry) in walkdir::WalkDir::new(parent)
        .max_depth(3)
        .follow_links(false)
        .into_iter()
        .filter_map(Result::ok)
        .enumerate()
    {
        if visited >= 400 {
            break;
        }
        if !entry.file_type().is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy();
        let Some(is_codex_like) = classify_emu_config_filename(&name) else {
            continue;
        };
        if let Ok(raw) = fs::read_to_string(entry.path()) {
            if let Some(cfg) = parse_emu_ini_config(&raw, is_codex_like) {
                return Some(cfg);
            }
        }
    }

    None
}

/// Detects whether a local game executable belongs to a Steam or Steam-emulator installation
/// (`steam_appid.txt` / `steam_settings/steam_appid.txt`, `steam_emu.ini` / `codex.cfg`, or
/// `steamapps/common/<InstallDir>` -> `steamapps/appmanifest_<appid>.acf`).
pub fn detect_local_steam_app_id(executable_path: &str) -> Option<(String, Option<PathBuf>)> {
    let exe = Path::new(executable_path.trim());
    let parent = exe.parent()?;

    // 1. Check `steam_appid.txt` next to the executable, in parent, or in `steam_settings`
    let mut appid_candidates = vec![
        parent.join("steam_appid.txt"),
        parent.join("steam_settings").join("steam_appid.txt"),
    ];
    if let Some(gp) = parent.parent() {
        appid_candidates.push(gp.join("steam_appid.txt"));
        appid_candidates.push(gp.join("steam_settings").join("steam_appid.txt"));
    }

    for candidate in appid_candidates {
        if candidate.is_file() {
            if let Ok(raw) = fs::read_to_string(&candidate) {
                let trimmed = raw.trim().trim_start_matches('\u{feff}');
                if !trimmed.is_empty() && trimmed.chars().all(|c| c.is_ascii_digit()) {
                    let steam_root = find_steam_root_from_path(exe);
                    return Some((trimmed.to_string(), steam_root));
                }
            }
        }
    }

    // 2. Check CODEX / RUNE / SmartSteamEmu / OnlineFix emulator INI configs
    if let Some(cfg) = detect_local_emu_config(executable_path) {
        return Some((cfg.app_id, find_steam_root_from_path(exe)));
    }

    // 2. Check `.../steamapps/common/<GameDir>/...` and scan `steamapps/appmanifest_*.acf`
    let mut ancestors: Vec<&Path> = Vec::new();
    let mut cur = Some(exe);
    while let Some(p) = cur {
        ancestors.push(p);
        cur = p.parent();
    }
    ancestors.reverse();

    for i in 0..ancestors.len().saturating_sub(2) {
        let seg_a = ancestors[i].file_name().and_then(|s| s.to_str()).unwrap_or("");
        let seg_b = ancestors[i + 1]
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("");

        if seg_a.eq_ignore_ascii_case("steamapps") && seg_b.eq_ignore_ascii_case("common") {
            let install_dir_name = ancestors[i + 2]
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("");
            let steamapps_dir = ancestors[i];
            let steam_root = steamapps_dir.parent().map(|p| p.to_path_buf());

            if let Ok(entries) = fs::read_dir(steamapps_dir) {
                for entry in entries.flatten() {
                    let fname = entry.file_name();
                    let fname_str = fname.to_string_lossy();
                    if fname_str.starts_with("appmanifest_") && fname_str.ends_with(".acf") {
                        if let Ok(acf) = fs::read_to_string(entry.path()) {
                            let acf_install = extract_acf_field(&acf, "installdir");
                            let acf_appid = extract_acf_field(&acf, "appid");
                            if let (Some(inst), Some(appid)) = (acf_install, acf_appid) {
                                if inst.eq_ignore_ascii_case(install_dir_name) {
                                    return Some((appid, steam_root));
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    None
}

/// Walks up from the executable to find the Steam root (parent of `steamapps`),
/// falling back to the default Windows install location.
pub(crate) fn find_steam_root_from_path(exe: &Path) -> Option<PathBuf> {
    let mut cur = exe.parent();
    while let Some(dir) = cur {
        if dir
            .file_name()
            .and_then(|s| s.to_str())
            .map(|n| n.eq_ignore_ascii_case("steamapps"))
            .unwrap_or(false)
        {
            return dir.parent().map(|p| p.to_path_buf());
        }
        cur = dir.parent();
    }
    for candidate in [
        r"C:\Program Files (x86)\Steam",
        r"C:\Program Files\Steam",
        r"D:\Steam",
        r"E:\Steam",
    ] {
        let p = PathBuf::from(candidate);
        if p.is_dir() {
            return Some(p);
        }
    }
    None
}

/// Extracts a quoted field value (`"key" "value"`) from a Valve ACF manifest.
fn extract_acf_field(acf_text: &str, key: &str) -> Option<String> {
    let needle = format!("\"{key}\"");
    for line in acf_text.lines() {
        let trimmed = line.trim();
        if trimmed.to_lowercase().starts_with(&needle.to_lowercase()) {
            let parts: Vec<&str> = trimmed.split('"').collect();
            if parts.len() >= 4 {
                return Some(parts[3].trim().to_string());
            }
        }
    }
    None
}

/// Finds real-time Steam binary achievement files (`<SteamRoot>/appcache/stats/UserGameStats_<userid>_<appid>.bin`),
/// which Steam updates immediately during gameplay (unlike `librarycache/<appid>.json`).
pub(crate) fn find_local_steam_stats_bin_files(
    steam_root: Option<&Path>,
    appid: &str,
) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let appid = appid.trim();
    if appid.is_empty() || !appid.chars().all(|c| c.is_ascii_digit()) {
        return out;
    }
    let Some(root) = steam_root else {
        return out;
    };
    let stats_dir = root.join("appcache").join("stats");
    let Ok(entries) = fs::read_dir(&stats_dir) else {
        return out;
    };
    let suffix = format!("_{appid}.bin");
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let lower = entry.file_name().to_string_lossy().to_ascii_lowercase();
        if lower.starts_with("usergamestats_")
            && !lower.starts_with("usergamestatsschema_")
            && lower.ends_with(&suffix)
        {
            out.push(path);
        }
    }
    out
}

/// Finds Steam's cached achievement JSON for an app under any `userdata/<id>` profile.
pub(crate) fn find_local_steam_cache_file(steam_root: Option<&Path>, appid: &str) -> Option<PathBuf> {
    let root = steam_root?;
    let userdata = root.join("userdata");
    let users = fs::read_dir(userdata).ok()?;
    for user_dir in users.flatten() {
        let cache_file = user_dir
            .path()
            .join("config")
            .join("librarycache")
            .join(format!("{appid}.json"));
        if cache_file.is_file() {
            return Some(cache_file);
        }
    }
    None
}

/// Reads locally cached unlocked achievement names from Steam's `userdata/<id>/config/librarycache/<appid>.json`.
pub(crate) fn read_local_steam_unlocked_titles(
    steam_root: Option<&Path>,
    appid: &str,
) -> HashSet<String> {
    let mut unlocked_names = HashSet::new();
    let Some(root) = steam_root else {
        return unlocked_names;
    };
    let userdata = root.join("userdata");
    let Ok(users) = fs::read_dir(userdata) else {
        return unlocked_names;
    };

    for user_dir in users.flatten() {
        let cache_file = user_dir
            .path()
            .join("config")
            .join("librarycache")
            .join(format!("{appid}.json"));
        if !cache_file.is_file() {
            continue;
        }
        let Ok(raw) = fs::read_to_string(&cache_file) else {
            continue;
        };
        let Ok(json) = serde_json::from_str::<Value>(&raw) else {
            continue;
        };
        collect_unlocked_from_steam_cache_json(&json, &mut unlocked_names);
    }

    unlocked_names
}

/// Recursively collects achieved achievement names/IDs from Steam cache JSON.
pub(super) fn collect_unlocked_from_steam_cache_json(val: &Value, out: &mut HashSet<String>) {
    match val {
        Value::Object(map) => {
            let achieved = map
                .get("bAchieved")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if achieved {
                if let Some(name) = map.get("strName").and_then(|v| v.as_str()) {
                    out.insert(name.trim().to_lowercase());
                }
                if let Some(id) = map.get("strID").and_then(|v| v.as_str()) {
                    out.insert(id.trim().to_lowercase());
                }
            }
            for v in map.values() {
                collect_unlocked_from_steam_cache_json(v, out);
            }
        }
        Value::Array(arr) => {
            for item in arr {
                collect_unlocked_from_steam_cache_json(item, out);
            }
        }
        _ => {}
    }
}

/// Looks up a Steam App ID via the public store search API, matching on title.
pub(crate) fn lookup_steam_appid_by_title(agent: &ureq::Agent, title: &str) -> Option<String> {
    let query = normalize_search_title(title);
    if query.is_empty() {
        return None;
    }
    let url = format!(
        "https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US",
        urlencoding::encode(&query)
    );
    let body = safe_get_text(agent, &url)?;
    let json: Value = serde_json::from_str(&body).ok()?;
    let items = json.get("items")?.as_array()?;
    let q_lower = query.to_lowercase();

    for item in items.iter().take(4) {
        let id = item.get("id")?.as_u64()?;
        let name = item.get("name")?.as_str()?.to_lowercase();
        if name == q_lower || name.contains(&q_lower) || q_lower.contains(&name) {
            return Some(id.to_string());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::extract_acf_field;

    #[test]
    fn parses_acf_fields_cleanly() {
        let sample = r#"
        "AppState"
        {
            "appid"		"250900"
            "name"		"The Binding of Isaac: Rebirth"
            "installdir"		"The Binding of Isaac Rebirth"
        }
        "#;
        assert_eq!(extract_acf_field(sample, "appid").as_deref(), Some("250900"));
        assert_eq!(
            extract_acf_field(sample, "installdir").as_deref(),
            Some("The Binding of Isaac Rebirth")
        );
    }

    #[test]
    fn parses_codex_steam_emu_ini_with_bom_comments_and_username() {
        let sample = "\u{feff}### Game Settings\r\n[Settings]\r\nAppId=1245620 # Elden Ring\r\nUserName=CODEX\r\nLanguage=english\r\n";
        let parsed = super::parse_emu_ini_config(sample, true).unwrap();
        assert_eq!(parsed.app_id, "1245620");
        assert_eq!(parsed.user_name.as_deref(), Some("CODEX"));
        assert!(parsed.is_codex_like);
    }

    #[test]
    fn detects_local_emu_config_from_parent_or_nested_folder() {
        let root = std::env::temp_dir().join(format!(
            "xero_emu_cfg_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let exe_dir = root.join("Game").join("Binaries").join("Win64");
        fs::create_dir_all(&exe_dir).unwrap();
        let exe = exe_dir.join("game-Win64-Shipping.exe");
        fs::write(&exe, "").unwrap();
        let cfg_path = root.join("Game").join("steam_emu.ini");
        fs::write(&cfg_path, "[Settings]\nAppId=286690\nUserName=PlayerOne\n").unwrap();

        let found = super::detect_local_emu_config(&exe.to_string_lossy()).unwrap();
        assert_eq!(found.app_id, "286690");
        assert_eq!(found.user_name.as_deref(), Some("PlayerOne"));
        assert!(found.is_codex_like);

        let (id, _) = super::detect_local_steam_app_id(&exe.to_string_lossy()).unwrap();
        assert_eq!(id, "286690");

        let _ = fs::remove_dir_all(&root);
    }
}
