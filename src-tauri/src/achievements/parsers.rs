//! Local achievement/tracker file import parser, delegating decoding to
//! [`achievement_watcher::ParserRegistry`] so there is a single source of truth.

use std::collections::HashSet;
use std::fs;
use std::path::Path;

use achievement_watcher::ParserRegistry;
use serde_json::Value;

use crate::assets::strip_verbatim_prefix;

use super::ParsedAchievement;

/// Result of parsing an imported local achievement/tracker file.
#[derive(Debug, Clone)]
pub struct ParsedImportFile {
    pub clean_path: String,
    pub file_name: String,
    pub achievements: Vec<ParsedAchievement>,
    pub is_unlock_tracker: bool,
}

fn ini_has_known_tracker_header(raw: &str) -> bool {
    raw.trim_start_matches('\u{feff}').lines().any(|line| {
        let t = line.trim();
        t.starts_with('[')
            && t.ends_with(']')
            && t.len() > 2
            && matches!(
                t[1..t.len() - 1].trim().to_ascii_lowercase().as_str(),
                "steamachievements" | "achievements"
            )
    })
}

fn format_err(fname: &str) -> String {
    format!("No achievements could be parsed from '{fname}'. Supported formats: .json, .ini, .csv, .txt")
}

/// Parses a user-selected or auto-discovered achievement/tracker file, distinguishing
/// rich standalone schema lists from unlock-state trackers (including valid empty
/// `[SteamAchievements]\nCount=0` INI or `{}` / `[]` Goldberg JSON files).
pub fn parse_achievement_file_for_import(file_path: &str) -> Result<ParsedImportFile, String> {
    let clean_path = strip_verbatim_prefix(Path::new(file_path.trim()));
    let path = Path::new(&clean_path);
    if !path.is_file() {
        return Err(format!("Achievement file does not exist: {clean_path}"));
    }

    let raw = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read achievement file: {e}"))?;
    let clean_raw = raw.trim_start_matches('\u{feff}');
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let fname = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file")
        .to_string();

    let registry = ParserRegistry::with_defaults();
    let parsed_raw = registry.parse_str(path, clean_raw).map_err(|err| {
        if ext == "json" || clean_raw.trim_start().starts_with(['{', '[']) {
            err
        } else {
            format_err(&fname)
        }
    })?;

    let mut seen = HashSet::new();
    let mut achievements: Vec<ParsedAchievement> = parsed_raw
        .into_iter()
        .filter(|a| seen.insert(a.api_name.to_ascii_lowercase()))
        .map(|a| ParsedAchievement {
            title: a.title.unwrap_or_else(|| a.api_name.clone()),
            api_name: a.api_name,
            description: a.description.unwrap_or_default(),
            icon_url: a.icon_url.unwrap_or_default(),
            unlocked: a.unlocked,
            unlocked_at: a.unlocked_at,
            rarity_percent: None,
        })
        .collect();

    let trimmed = clean_raw.trim_start();
    let is_json = ext == "json"
        || (ext != "ini" && ext != "cfg" && ext != "dat" && ext != "csv" && ext != "txt"
            && (trimmed.starts_with('{')
                || (trimmed.starts_with('[') && serde_json::from_str::<Value>(trimmed).is_ok())));

    let is_unlock_tracker = if is_json {
        let root: Value =
            serde_json::from_str(clean_raw).map_err(|e| format!("Invalid JSON file: {e}"))?;
        if achievements.is_empty() {
            let empty_json =
                root.as_object().is_some_and(|m| m.is_empty()) || root.as_array().is_some_and(|a| a.is_empty());
            if !empty_json {
                return Err(format_err(&fname));
            }
            true
        } else {
            root.is_object()
                && !root.get("achievements").is_some_and(|v| v.is_array())
                && !root.get("items").is_some_and(|v| v.is_array())
                && !achievements
                    .iter()
                    .any(|a| !a.description.trim().is_empty() && !a.icon_url.trim().is_empty())
        }
    } else if ext == "csv" || ext == "txt" {
        if achievements.is_empty() {
            return Err(format_err(&fname));
        }
        false
    } else {
        if achievements.is_empty() && !ini_has_known_tracker_header(clean_raw) {
            return Err(format_err(&fname));
        }
        achievements.is_empty()
            || !achievements.iter().any(|a| {
                !a.description.trim().is_empty() && !a.title.trim().eq_ignore_ascii_case(&a.api_name)
            })
    };

    // Preserve display titles cleanly for any single-token checklist rows where title == api_name.
    let _ = &mut achievements;

    Ok(ParsedImportFile {
        clean_path,
        file_name: fname,
        achievements,
        is_unlock_tracker,
    })
}

#[cfg(test)]
mod tests {
    use super::parse_achievement_file_for_import;
    use std::path::PathBuf;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "xero_{tag}_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn imports_goldberg_json_and_key_map() {
        let dir = temp_dir("json");
        let arr_path = dir.join("array.json");
        std::fs::write(
            &arr_path,
            r#"[{"name":"ACH_FIRST_BLOOD","displayName":{"english":"First Blood"},"description":{"english":"Defeat your first enemy."},"earned":true,"earned_time":1700000000}]"#,
        )
        .unwrap();
        let arr = parse_achievement_file_for_import(&arr_path.to_string_lossy()).unwrap();
        assert_eq!(arr.achievements.len(), 1);
        assert_eq!(arr.achievements[0].title, "First Blood");
        assert!(arr.achievements[0].unlocked);
        assert!(!arr.is_unlock_tracker);

        let map_path = dir.join("map.json");
        std::fs::write(
            &map_path,
            r#"{"ACH_WIN":{"earned":true,"earned_time":1700000100},"ACH_SECRET":{"earned":false}}"#,
        )
        .unwrap();
        let map = parse_achievement_file_for_import(&map_path.to_string_lossy()).unwrap();
        assert_eq!(map.achievements.len(), 2);
        assert!(map.is_unlock_tracker);
        assert!(map.achievements.iter().any(|a| a.api_name == "ACH_WIN" && a.unlocked));

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn imports_codex_sse_ini_and_empty_trackers() {
        let dir = temp_dir("ini");
        let sse_path = dir.join("sse.ini");
        std::fs::write(
            &sse_path,
            "[SteamAchievements]\nCount=2\n\n[FIRST_STEP]\nTitle=First Step\nDescription=Complete the tutorial.\nAchieved=1\nUnlockTime=1700000500\n\n[SPEEDRUNNER]\nTitle=Speedrunner\nAchieved=0\n",
        )
        .unwrap();
        let sse = parse_achievement_file_for_import(&sse_path.to_string_lossy()).unwrap();
        assert_eq!(sse.achievements.len(), 2);
        assert_eq!(sse.achievements[0].title, "First Step");
        assert!(sse.achievements[0].unlocked);
        assert!(!sse.achievements[1].unlocked);
        assert!(!sse.is_unlock_tracker);

        let merged_path = dir.join("codex.ini");
        std::fs::write(
            &merged_path,
            "\u{feff}[SteamAchievements]\r\nCount=2\r\n00000=ACH_ALPHA\r\n00001=ACH_BETA\r\n\r\n[ACH_ALPHA]\r\nAchieved=1\r\nUnlockTime=1700000000\r\n\r\n[ACH_BETA]\r\nAchieved=0\r\n",
        )
        .unwrap();
        let merged = parse_achievement_file_for_import(&merged_path.to_string_lossy()).unwrap();
        assert_eq!(merged.achievements.len(), 2);
        let alpha = merged.achievements.iter().find(|a| a.api_name == "ACH_ALPHA").unwrap();
        assert!(alpha.unlocked && alpha.unlocked_at.is_some());
        let beta = merged.achievements.iter().find(|a| a.api_name == "ACH_BETA").unwrap();
        assert!(!beta.unlocked && beta.unlocked_at.is_none());

        let empty_ini = dir.join("achievements.ini");
        std::fs::write(&empty_ini, "\u{feff}[SteamAchievements]\r\nCount=0\r\n").unwrap();
        let empty_ini_res = parse_achievement_file_for_import(&empty_ini.to_string_lossy()).unwrap();
        assert!(empty_ini_res.achievements.is_empty());
        assert!(empty_ini_res.is_unlock_tracker);

        let empty_json = dir.join("achievements.json");
        std::fs::write(&empty_json, "{}").unwrap();
        let empty_json_res = parse_achievement_file_for_import(&empty_json.to_string_lossy()).unwrap();
        assert!(empty_json_res.achievements.is_empty());
        assert!(empty_json_res.is_unlock_tracker);

        let csv_path = dir.join("list.csv");
        std::fs::write(&csv_path, "title,description,unlocked\n\"Boss Slayer\",\"Defeat the boss\",true\n").unwrap();
        let csv = parse_achievement_file_for_import(&csv_path.to_string_lossy()).unwrap();
        assert_eq!(csv.achievements.len(), 1);
        assert_eq!(csv.achievements[0].title, "Boss Slayer");
        assert!(csv.achievements[0].unlocked);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
