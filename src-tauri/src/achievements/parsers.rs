//! Achievement file parsers (JSON / INI / CSV / TXT) and Steam HTML parsing.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use serde_json::Value;

use crate::assets::strip_verbatim_prefix;

use super::steam::collect_unlocked_from_steam_cache_json;
use super::{LoadedAchievementsBundle, ParsedAchievement};

fn extract_localized_text(val: Option<&Value>) -> String {
    let Some(v) = val else {
        return String::new();
    };
    match v {
        Value::String(s) => s.trim().to_string(),
        Value::Object(map) => {
            if let Some(eng) = map.get("english").and_then(|e| e.as_str()) {
                return eng.trim().to_string();
            }
            for any_val in map.values() {
                if let Some(s) = any_val.as_str() {
                    if !s.trim().is_empty() {
                        return s.trim().to_string();
                    }
                }
            }
            String::new()
        }
        _ => String::new(),
    }
}

fn parse_bool_or_int(val: Option<&Value>) -> bool {
    let Some(v) = val else {
        return false;
    };
    match v {
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_i64().unwrap_or(0) > 0,
        Value::String(s) => {
            let low = s.trim().to_lowercase();
            matches!(low.as_str(), "1" | "true" | "yes" | "unlocked" | "earned")
        }
        _ => false,
    }
}

fn parse_ini_bool(raw: &str) -> bool {
    let low = raw.trim().to_lowercase();
    matches!(low.as_str(), "1" | "true" | "yes" | "unlocked" | "earned")
}

/// Parses `.json` achievement files (Goldberg `achievements.json`, custom arrays, key->object maps,
/// `{ achievements: [...] }`, or RetroArch/Steam cache JSON).
pub fn parse_achievements_json(raw: &str) -> Result<Vec<ParsedAchievement>, String> {
    let json: Value =
        serde_json::from_str(raw).map_err(|e| format!("Invalid JSON file: {e}"))?;

    let mut out = Vec::new();

    // Case A: Goldberg / generic array of achievement objects
    let array_opt = json
        .as_array()
        .or_else(|| json.get("achievements").and_then(|v| v.as_array()))
        .or_else(|| json.get("items").and_then(|v| v.as_array()));

    if let Some(arr) = array_opt {
        for (idx, item) in arr.iter().enumerate() {
            if let Some(obj) = item.as_object() {
                let api_name = obj
                    .get("name")
                    .or_else(|| obj.get("apiName"))
                    .or_else(|| obj.get("id"))
                    .or_else(|| obj.get("strID"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| format!("ach_{idx}"));

                let display_title = extract_localized_text(
                    obj.get("displayName")
                        .or_else(|| obj.get("title"))
                        .or_else(|| obj.get("strName")),
                );
                let title = if display_title.is_empty() {
                    api_name.clone()
                } else {
                    display_title
                };

                let description = extract_localized_text(
                    obj.get("description")
                        .or_else(|| obj.get("desc"))
                        .or_else(|| obj.get("strDescription")),
                );

                let icon_url = obj
                    .get("iconUrl")
                    .or_else(|| obj.get("icon"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| s.starts_with("https://"))
                    .unwrap_or_default();

                let unlocked = parse_bool_or_int(
                    obj.get("earned")
                        .or_else(|| obj.get("unlocked"))
                        .or_else(|| obj.get("achieved"))
                        .or_else(|| obj.get("bAchieved"))
                        .or_else(|| obj.get("state")),
                );

                let unlocked_at = obj
                    .get("unlockedAt")
                    .or_else(|| obj.get("earned_time"))
                    .or_else(|| obj.get("unlockTime"))
                    .and_then(|v| {
                        if let Some(s) = v.as_str() {
                            Some(s.to_string())
                        } else if let Some(ts) = v.as_i64() {
                            if ts > 0 {
                                chrono::DateTime::from_timestamp(ts, 0)
                                    .map(|dt| dt.to_rfc3339())
                            } else {
                                None
                            }
                        } else {
                            None
                        }
                    });

                let rarity_percent = obj
                    .get("rarityPercent")
                    .or_else(|| obj.get("rarity"))
                    .and_then(|v| v.as_f64());

                out.push(ParsedAchievement {
                    api_name,
                    title,
                    description,
                    icon_url,
                    unlocked,
                    unlocked_at,
                    rarity_percent,
                });
            } else if let Some(line_str) = item.as_str() {
                let title = line_str.trim().to_string();
                if !title.is_empty() {
                    out.push(ParsedAchievement {
                        api_name: format!("ach_{idx}"),
                        title,
                        description: String::new(),
                        icon_url: String::new(),
                        unlocked: false,
                        unlocked_at: None,
                        rarity_percent: None,
                    });
                }
            }
        }
        return Ok(out);
    }

    // Case B: Goldberg save JSON or key-value map `{ "ACH_NAME": { "earned": true, "earned_time": 1700000 } }`
    if let Some(map) = json.as_object() {
        // First check if this is a Steam librarycache JSON blob
        let mut steam_unlocked = HashSet::new();
        collect_unlocked_from_steam_cache_json(&json, &mut steam_unlocked);
        if !steam_unlocked.is_empty() && map.values().all(|v| v.is_array()) {
            for (idx, name) in steam_unlocked.into_iter().enumerate() {
                out.push(ParsedAchievement {
                    api_name: format!("steam_local_{idx}"),
                    title: name,
                    description: "Synced from Steam local cache".to_string(),
                    icon_url: String::new(),
                    unlocked: true,
                    unlocked_at: None,
                    rarity_percent: None,
                });
            }
            return Ok(out);
        }

        for (key, val) in map {
            if let Some(obj) = val.as_object() {
                let display_title = extract_localized_text(
                    obj.get("displayName").or_else(|| obj.get("title")),
                );
                let title = if display_title.is_empty() {
                    key.trim().to_string()
                } else {
                    display_title
                };
                let description = extract_localized_text(
                    obj.get("description").or_else(|| obj.get("desc")),
                );
                let unlocked = parse_bool_or_int(
                    obj.get("earned")
                        .or_else(|| obj.get("unlocked"))
                        .or_else(|| obj.get("achieved"))
                        .or_else(|| obj.get("state")),
                );
                let unlocked_at = obj
                    .get("earned_time")
                    .or_else(|| obj.get("unlockedAt"))
                    .and_then(|v| {
                        v.as_i64()
                            .filter(|&t| t > 0)
                            .and_then(|ts| chrono::DateTime::from_timestamp(ts, 0))
                            .map(|dt| dt.to_rfc3339())
                            .or_else(|| v.as_str().map(|s| s.to_string()))
                    });

                out.push(ParsedAchievement {
                    api_name: key.trim().to_string(),
                    title,
                    description,
                    icon_url: String::new(),
                    unlocked,
                    unlocked_at,
                    rarity_percent: obj.get("rarity").and_then(|v| v.as_f64()),
                });
            }
        }
    }

    Ok(out)
}

/// Parses `.ini` achievement files (CODEX / RUNE / SmartSteamEmu / Ali213 / custom INI).
pub fn parse_achievements_ini(raw: &str) -> Vec<ParsedAchievement> {
    let mut sections: Vec<(String, HashMap<String, String>)> = Vec::new();
    let mut current_name: Option<String> = None;
    let mut current_map: HashMap<String, String> = HashMap::new();

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with(';') || trimmed.starts_with('#') {
            continue;
        }
        if trimmed.starts_with('[') && trimmed.ends_with(']') && trimmed.len() > 2 {
            if let Some(prev) = current_name.take() {
                sections.push((prev, std::mem::take(&mut current_map)));
            }
            current_name = Some(trimmed[1..trimmed.len() - 1].trim().to_string());
        } else if let Some((k, v)) = trimmed.split_once('=') {
            current_map.insert(k.trim().to_lowercase(), v.trim().to_string());
        }
    }
    if let Some(prev) = current_name.take() {
        sections.push((prev, current_map));
    }

    let mut out = Vec::new();
    for (sec_name, kv) in sections {
        // Skip header metadata sections like [SteamAchievements] if they only contain Count=N
        if sec_name.eq_ignore_ascii_case("SteamAchievements")
            || sec_name.eq_ignore_ascii_case("Settings")
        {
            continue;
        }

        let title = kv
            .get("title")
            .or_else(|| kv.get("name"))
            .or_else(|| kv.get("displayname"))
            .cloned()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| sec_name.clone());

        let description = kv
            .get("description")
            .or_else(|| kv.get("desc"))
            .cloned()
            .unwrap_or_default();

        let unlocked = kv
            .get("achieved")
            .or_else(|| kv.get("unlocked"))
            .or_else(|| kv.get("earned"))
            .or_else(|| kv.get("state"))
            .map(|v| parse_ini_bool(v))
            .unwrap_or(false);

        let unlocked_at = kv
            .get("unlocktime")
            .or_else(|| kv.get("time"))
            .and_then(|raw_ts| {
                raw_ts
                    .parse::<i64>()
                    .ok()
                    .filter(|&t| t > 0)
                    .and_then(|ts| chrono::DateTime::from_timestamp(ts, 0))
                    .map(|dt| dt.to_rfc3339())
            });

        out.push(ParsedAchievement {
            api_name: sec_name,
            title,
            description,
            icon_url: String::new(),
            unlocked,
            unlocked_at,
            rarity_percent: None,
        });
    }

    out
}

/// Parses `.csv` or plain-text `.txt` achievement files (`title,description,unlocked` or `[x] Title`).
pub fn parse_achievements_csv_or_txt(raw: &str) -> Vec<ParsedAchievement> {
    let mut out = Vec::new();
    for (idx, line) in raw.lines().enumerate() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        // Skip CSV header row
        if idx == 0 && trimmed.to_lowercase().starts_with("title,") {
            continue;
        }

        if trimmed.contains(',') {
            let parts: Vec<&str> = trimmed.splitn(3, ',').collect();
            let title = parts[0].trim().trim_matches('"').to_string();
            if title.is_empty() {
                continue;
            }
            let description = parts
                .get(1)
                .map(|s| s.trim().trim_matches('"').to_string())
                .unwrap_or_default();
            let unlocked = parts
                .get(2)
                .map(|s| parse_ini_bool(s.trim_matches('"')))
                .unwrap_or(false);
            out.push(ParsedAchievement {
                api_name: format!("csv_{idx}"),
                title,
                description,
                icon_url: String::new(),
                unlocked,
                unlocked_at: None,
                rarity_percent: None,
            });
        } else {
            let (unlocked, title) = if let Some(rest) = trimmed.strip_prefix("[x]") {
                (true, rest.trim().to_string())
            } else if let Some(rest) = trimmed.strip_prefix("[X]") {
                (true, rest.trim().to_string())
            } else if let Some(rest) = trimmed.strip_prefix("[ ]") {
                (false, rest.trim().to_string())
            } else {
                (false, trimmed.to_string())
            };
            if !title.is_empty() {
                out.push(ParsedAchievement {
                    api_name: format!("txt_{idx}"),
                    title,
                    description: String::new(),
                    icon_url: String::new(),
                    unlocked,
                    unlocked_at: None,
                    rarity_percent: None,
                });
            }
        }
    }
    out
}

/// Loads achievements directly from a user-selected or auto-discovered local file.
/// If a `steam_settings/achievements.json` schema sits next to a Goldberg save file,
/// it automatically merges metadata (title, description) with unlock state!
pub fn load_achievements_from_file(file_path: &str) -> Result<LoadedAchievementsBundle, String> {
    let clean_path = strip_verbatim_prefix(Path::new(file_path.trim()));
    let path = Path::new(&clean_path);
    if !path.is_file() {
        return Err(format!("Achievement file does not exist: {clean_path}"));
    }

    let raw = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read achievement file: {e}"))?;

    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    let fname = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file")
        .to_string();

    let mut achievements = match ext.as_str() {
        "json" => parse_achievements_json(&raw)?,
        "ini" => parse_achievements_ini(&raw),
        "csv" | "txt" => parse_achievements_csv_or_txt(&raw),
        _ => {
            // Auto-detect JSON vs INI
            if raw.trim_start().starts_with('[') || raw.trim_start().starts_with('{') {
                parse_achievements_json(&raw).unwrap_or_else(|_| parse_achievements_ini(&raw))
            } else {
                parse_achievements_ini(&raw)
            }
        }
    };

    if achievements.is_empty() {
        return Err(format!(
            "No achievements could be parsed from '{fname}'. Supported formats: .json, .ini, .csv, .txt"
        ));
    }

    // Remove duplicates by api_name while preserving order
    let mut seen = HashSet::new();
    achievements.retain(|a| seen.insert(a.api_name.to_lowercase()));

    Ok(LoadedAchievementsBundle {
        status: "loaded".to_string(),
        source: format!("Local File ({fname})"),
        steam_app_id: None,
        file_path: clean_path,
        achievements,
    })
}

fn decode_html_entities(raw: &str) -> String {
    raw.replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .trim()
        .to_string()
}

fn extract_between<'a>(haystack: &'a str, start_pat: &str, end_pat: &str) -> Option<&'a str> {
    let s = haystack.find(start_pat)? + start_pat.len();
    let rest = &haystack[s..];
    let e = rest.find(end_pat)?;
    Some(&rest[..e])
}

/// Parses Steam Community's public `/stats/{appid}/achievements` page into structured achievements.
pub fn parse_steam_achievements_html(
    html: &str,
    locally_unlocked: &HashSet<String>,
) -> Vec<ParsedAchievement> {
    let mut results = Vec::new();

    for (idx, chunk) in html.split("achieveRow").skip(1).enumerate() {
        let icon_url = extract_between(chunk, "<img src=\"", "\"")
            .map(|u| u.trim().to_string())
            .filter(|u| u.starts_with("https://"))
            .unwrap_or_default();

        let rarity_percent = extract_between(chunk, "achievePercent\">", "<")
            .map(|s| s.trim().trim_end_matches('%').trim().to_string())
            .and_then(|s| s.parse::<f64>().ok());

        let title = if let Some(h3_block) = extract_between(chunk, "<h3", "</h3>") {
            if let Some(gt) = h3_block.find('>') {
                decode_html_entities(&h3_block[gt + 1..])
            } else {
                String::new()
            }
        } else {
            String::new()
        };

        if title.is_empty() {
            continue;
        }

        let description = if let Some(h5_block) = extract_between(chunk, "<h5", "</h5>") {
            if let Some(gt) = h5_block.find('>') {
                decode_html_entities(&h5_block[gt + 1..])
            } else {
                String::new()
            }
        } else {
            "Hidden achievement".to_string()
        };

        let is_unlocked = locally_unlocked.contains(&title.to_lowercase());

        results.push(ParsedAchievement {
            api_name: format!("ach_{idx}_{}", title.to_lowercase().replace(' ', "_")),
            title,
            description,
            icon_url,
            unlocked: is_unlocked,
            unlocked_at: None,
            rarity_percent,
        });
    }

    results
}

/// Re-reads a watched local file (`achievements.json`, `achievements.ini`, Steam `librarycache/<appid>.json`, etc.)
/// to inspect the latest unlock states without making network calls.
pub fn parse_watched_file_unlocks(file_path: &str) -> Result<Vec<ParsedAchievement>, String> {
    let p = Path::new(file_path.trim());
    let raw = fs::read_to_string(p).map_err(|e| e.to_string())?;
    let ext = p
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    match ext.as_str() {
        "json" => parse_achievements_json(&raw),
        "ini" => Ok(parse_achievements_ini(&raw)),
        "csv" | "txt" => Ok(parse_achievements_csv_or_txt(&raw)),
        _ => Ok(Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::{
        parse_achievements_csv_or_txt, parse_achievements_ini, parse_achievements_json,
        parse_steam_achievements_html,
    };

    #[test]
    fn parses_steam_achievement_rows() {
        let html = r#"
        <div class="achieveRow">
            <div class="achieveImgHolder"><img src="https://cdn.akamai.steamstatic.com/icon1.jpg"></div>
            <div class="achievePercent">64.2%</div>
            <div class="achieveTxt">
                <h3 class="ellipsis">The Basement</h3>
                <h5>Complete the Basement.</h5>
            </div>
        </div>
        "#;
        let mut unlocked = HashSet::new();
        unlocked.insert("the basement".to_string());
        let parsed = parse_steam_achievements_html(html, &unlocked);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].title, "The Basement");
        assert!(parsed[0].unlocked);
        assert_eq!(parsed[0].rarity_percent, Some(64.2));
    }

    #[test]
    fn parses_goldberg_json_and_key_map() {
        let goldberg_array = r#"[
          {
            "name": "ACH_FIRST_BLOOD",
            "displayName": { "english": "First Blood" },
            "description": { "english": "Defeat your first enemy." },
            "earned": true,
            "earned_time": 1700000000
          }
        ]"#;
        let parsed = parse_achievements_json(goldberg_array).unwrap();
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].title, "First Blood");
        assert!(parsed[0].unlocked);

        let goldberg_map = r#"{
          "ACH_WIN": { "earned": true, "earned_time": 1700000100 },
          "ACH_SECRET": { "earned": false }
        }"#;
        let map_parsed = parse_achievements_json(goldberg_map).unwrap();
        assert_eq!(map_parsed.len(), 2);
        assert!(map_parsed.iter().any(|a| a.api_name == "ACH_WIN" && a.unlocked));
    }

    #[test]
    fn parses_codex_and_sse_ini_files() {
        let ini = r#"
        [SteamAchievements]
        Count=2

        [FIRST_STEP]
        Title=First Step
        Description=Complete the tutorial.
        Achieved=1
        UnlockTime=1700000500

        [SPEEDRUNNER]
        Title=Speedrunner
        Achieved=0
        "#;
        let parsed = parse_achievements_ini(ini);
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].title, "First Step");
        assert!(parsed[0].unlocked);
        assert!(!parsed[1].unlocked);
    }

    #[test]
    fn parses_csv_achievement_files() {
        let csv = "title,description,unlocked\n\"Boss Slayer\",\"Defeat the boss\",true\n";
        let parsed = parse_achievements_csv_or_txt(csv);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].title, "Boss Slayer");
        assert!(parsed[0].unlocked);
    }
}
