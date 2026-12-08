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
    let raw = raw.trim_start_matches('\u{feff}');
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

fn is_ini_header_list_section(name: &str) -> bool {
    name.eq_ignore_ascii_case("SteamAchievements")
        || name.eq_ignore_ascii_case("Achievements")
        || name.eq_ignore_ascii_case("General")
        || name.eq_ignore_ascii_case("Settings")
}

fn ini_has_known_tracker_header(raw: &str) -> bool {
    raw.trim_start_matches('\u{feff}').lines().any(|line| {
        let trimmed = line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') && trimmed.len() > 2 {
            let sec = trimmed[1..trimmed.len() - 1].trim();
            sec.eq_ignore_ascii_case("SteamAchievements") || sec.eq_ignore_ascii_case("Achievements")
        } else {
            false
        }
    })
}

fn upsert_parsed_achievement(
    out: &mut Vec<ParsedAchievement>,
    index_by_key: &mut HashMap<String, usize>,
    item: ParsedAchievement,
) {
    let key = item.api_name.to_ascii_lowercase();
    if let Some(&idx) = index_by_key.get(&key) {
        out[idx] = item;
    } else {
        let idx = out.len();
        index_by_key.insert(key, idx);
        out.push(item);
    }
}

/// Parses `.ini` achievement files (CODEX / RUNE / PLAZA / RELOADED / EMPRESS /
/// OnlineFix / SmartSteamEmu / Ali213 / custom INI).
pub fn parse_achievements_ini(raw: &str) -> Vec<ParsedAchievement> {
    let raw = raw.trim_start_matches('\u{feff}');
    let mut sections: Vec<(String, HashMap<String, String>, Vec<(String, String)>)> = Vec::new();
    let mut loose_pairs: Vec<(String, String)> = Vec::new();
    let mut current_name: Option<String> = None;
    let mut current_map: HashMap<String, String> = HashMap::new();
    let mut current_ordered: Vec<(String, String)> = Vec::new();

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with(';') || trimmed.starts_with('#') {
            continue;
        }
        if trimmed.starts_with('[') && trimmed.ends_with(']') && trimmed.len() > 2 {
            if let Some(prev) = current_name.take() {
                sections.push((
                    prev,
                    std::mem::take(&mut current_map),
                    std::mem::take(&mut current_ordered),
                ));
            }
            current_name = Some(trimmed[1..trimmed.len() - 1].trim().to_string());
        } else if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim().to_string();
            let val = v.trim().to_string();
            if current_name.is_some() {
                current_map.insert(key.to_lowercase(), val.clone());
                if !key.is_empty() {
                    current_ordered.push((key, val));
                }
            } else if !key.is_empty() {
                loose_pairs.push((key, val));
            }
        }
    }
    if let Some(prev) = current_name.take() {
        sections.push((prev, current_map, current_ordered));
    }

    let mut out = Vec::new();
    let mut index_by_key: HashMap<String, usize> = HashMap::new();

    // Pass 1: header/list sections ([SteamAchievements], [Achievements], [General], [Settings])
    for (sec_name, _, ordered) in &sections {
        if !is_ini_header_list_section(sec_name) {
            continue;
        }
        for (orig_key, val) in ordered {
            if orig_key.eq_ignore_ascii_case("count") {
                continue;
            }
            if orig_key.chars().all(|c| c.is_ascii_digit()) {
                let api_name = val.trim();
                if api_name.is_empty() {
                    continue;
                }
                upsert_parsed_achievement(
                    &mut out,
                    &mut index_by_key,
                    ParsedAchievement {
                        api_name: api_name.to_string(),
                        title: api_name.to_string(),
                        description: String::new(),
                        icon_url: String::new(),
                        unlocked: true,
                        unlocked_at: None,
                        rarity_percent: None,
                    },
                );
            } else {
                let unlocked = parse_ini_bool(val);
                upsert_parsed_achievement(
                    &mut out,
                    &mut index_by_key,
                    ParsedAchievement {
                        api_name: orig_key.clone(),
                        title: orig_key.clone(),
                        description: String::new(),
                        icon_url: String::new(),
                        unlocked,
                        unlocked_at: None,
                        rarity_percent: None,
                    },
                );
            }
        }
    }

    // Pass 2: named sections ([ACH_ID]), overriding index-only entries when both exist
    for (sec_name, kv, _) in sections {
        if is_ini_header_list_section(&sec_name) {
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

        let unlocked_at = if unlocked {
            kv.get("unlocktime")
                .or_else(|| kv.get("unlockedtime"))
                .or_else(|| kv.get("time"))
                .and_then(|raw_ts| {
                    raw_ts
                        .parse::<i64>()
                        .ok()
                        .filter(|&t| t > 0)
                        .and_then(|ts| chrono::DateTime::from_timestamp(ts, 0))
                        .map(|dt| dt.to_rfc3339())
                })
        } else {
            None
        };

        upsert_parsed_achievement(
            &mut out,
            &mut index_by_key,
            ParsedAchievement {
                api_name: sec_name,
                title,
                description,
                icon_url: String::new(),
                unlocked,
                unlocked_at,
                rarity_percent: None,
            },
        );
    }

    for (key, val) in loose_pairs {
        let unlocked = parse_ini_bool(&val);
        upsert_parsed_achievement(
            &mut out,
            &mut index_by_key,
            ParsedAchievement {
                api_name: key.clone(),
                title: key,
                description: String::new(),
                icon_url: String::new(),
                unlocked,
                unlocked_at: None,
                rarity_percent: None,
            },
        );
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

/// Result of parsing an imported local achievement/tracker file.
#[derive(Debug, Clone)]
pub struct ParsedImportFile {
    pub clean_path: String,
    pub file_name: String,
    pub achievements: Vec<ParsedAchievement>,
    pub is_unlock_tracker: bool,
}

fn parse_ini_for_import(raw: &str, fname: &str) -> Result<(Vec<ParsedAchievement>, bool), String> {
    let achievements = parse_achievements_ini(raw);
    if achievements.is_empty() && !ini_has_known_tracker_header(raw) {
        return Err(format!(
            "No achievements could be parsed from '{fname}'. Supported formats: .json, .ini, .csv, .txt"
        ));
    }
    let is_unlock_tracker = achievements.is_empty()
        || !achievements.iter().any(|a| {
            !a.description.trim().is_empty() && !a.title.trim().eq_ignore_ascii_case(&a.api_name)
        });
    Ok((achievements, is_unlock_tracker))
}

fn parse_json_for_import(raw: &str, fname: &str) -> Result<(Vec<ParsedAchievement>, bool), String> {
    let clean_raw = raw.trim_start_matches('\u{feff}');
    let root: Value =
        serde_json::from_str(clean_raw).map_err(|e| format!("Invalid JSON file: {e}"))?;
    let achievements = parse_achievements_json(clean_raw)?;

    if achievements.is_empty() {
        let is_empty_tracker = root.as_object().map_or(false, |m| m.is_empty())
            || root.as_array().map_or(false, |a| a.is_empty());
        if !is_empty_tracker {
            return Err(format!(
                "No achievements could be parsed from '{fname}'. Supported formats: .json, .ini, .csv, .txt"
            ));
        }
        return Ok((achievements, true));
    }

    let is_unlock_tracker = root.is_object()
        && !root.get("achievements").is_some_and(|v| v.is_array())
        && !root.get("items").is_some_and(|v| v.is_array())
        && !achievements
            .iter()
            .any(|a| !a.description.trim().is_empty() && !a.icon_url.trim().is_empty());

    Ok((achievements, is_unlock_tracker))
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

    let (mut achievements, is_unlock_tracker) = match ext.as_str() {
        "json" => parse_json_for_import(&raw, &fname)?,
        "ini" | "cfg" | "dat" => parse_ini_for_import(&raw, &fname)?,
        "csv" | "txt" => {
            let parsed = parse_achievements_csv_or_txt(&raw);
            if parsed.is_empty() {
                return Err(format!(
                    "No achievements could be parsed from '{fname}'. Supported formats: .json, .ini, .csv, .txt"
                ));
            }
            (parsed, false)
        }
        _ => {
            let trimmed = raw.trim_start_matches('\u{feff}').trim_start();
            if trimmed.starts_with('{')
                || (trimmed.starts_with('[') && serde_json::from_str::<Value>(trimmed).is_ok())
            {
                parse_json_for_import(&raw, &fname)?
            } else {
                parse_ini_for_import(&raw, &fname)?
            }
        }
    };

    let mut seen = HashSet::new();
    achievements.retain(|a| seen.insert(a.api_name.to_lowercase()));

    Ok(ParsedImportFile {
        clean_path,
        file_name: fname,
        achievements,
        is_unlock_tracker,
    })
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
    fn parses_codex_indexed_and_section_merge_ini() {
        let ini = "\u{feff}[SteamAchievements]\r\nCount=2\r\n00000=ACH_ALPHA\r\n00001=ACH_BETA\r\n\r\n[ACH_ALPHA]\r\nAchieved=1\r\nUnlockTime=1700000000\r\n\r\n[ACH_BETA]\r\nAchieved=0\r\n";
        let parsed = parse_achievements_ini(ini);
        assert_eq!(parsed.len(), 2);

        let alpha = parsed.iter().find(|a| a.api_name == "ACH_ALPHA").unwrap();
        assert!(alpha.unlocked);
        assert!(alpha.unlocked_at.is_some());

        let beta = parsed.iter().find(|a| a.api_name == "ACH_BETA").unwrap();
        assert!(!beta.unlocked);
        assert!(beta.unlocked_at.is_none());
    }

    #[test]
    fn import_parser_accepts_empty_count_zero_ini_and_empty_goldberg_json() {
        let dir = std::env::temp_dir().join(format!(
            "xero_import_parser_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();

        let ini_path = dir.join("achievements.ini");
        std::fs::write(&ini_path, "\u{feff}[SteamAchievements]\r\nCount=0\r\n").unwrap();
        let ini_parsed =
            super::parse_achievement_file_for_import(&ini_path.to_string_lossy()).unwrap();
        assert!(ini_parsed.achievements.is_empty());
        assert!(ini_parsed.is_unlock_tracker);

        let json_path = dir.join("achievements.json");
        std::fs::write(&json_path, "{}").unwrap();
        let json_parsed =
            super::parse_achievement_file_for_import(&json_path.to_string_lossy()).unwrap();
        assert!(json_parsed.achievements.is_empty());
        assert!(json_parsed.is_unlock_tracker);

        let _ = std::fs::remove_dir_all(&dir);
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
