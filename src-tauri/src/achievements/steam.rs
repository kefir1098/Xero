//! Steam install detection and local `userdata` achievement-cache lookups.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::cover_finder::normalize_search_title;

use super::http::safe_get_text;

/// Detects whether a local game executable belongs to a Steam installation
/// (`steamapps/common/<InstallDir>` -> `steamapps/appmanifest_<appid>.acf` or `steam_appid.txt`).
pub fn detect_local_steam_app_id(executable_path: &str) -> Option<(String, Option<PathBuf>)> {
    let exe = Path::new(executable_path.trim());
    let parent = exe.parent()?;

    // 1. Check `steam_appid.txt` next to the executable or in `steam_settings`
    for candidate in [
        parent.join("steam_appid.txt"),
        parent.join("steam_settings").join("steam_appid.txt"),
    ] {
        if candidate.is_file() {
            if let Ok(raw) = fs::read_to_string(&candidate) {
                let trimmed = raw.trim();
                if !trimmed.is_empty() && trimmed.chars().all(|c| c.is_ascii_digit()) {
                    let steam_root = find_steam_root_from_path(exe);
                    return Some((trimmed.to_string(), steam_root));
                }
            }
        }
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
pub(super) fn find_steam_root_from_path(exe: &Path) -> Option<PathBuf> {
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
    let default_steam = PathBuf::from(r"C:\Program Files (x86)\Steam");
    if default_steam.is_dir() {
        Some(default_steam)
    } else {
        None
    }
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

/// Finds Steam's cached achievement JSON for an app under any `userdata/<id>` profile.
pub(super) fn find_local_steam_cache_file(steam_root: Option<&Path>, appid: &str) -> Option<PathBuf> {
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
pub(super) fn read_local_steam_unlocked_titles(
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
pub(super) fn lookup_steam_appid_by_title(agent: &ureq::Agent, title: &str) -> Option<String> {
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
}
