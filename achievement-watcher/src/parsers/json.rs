use std::collections::HashSet;
use std::path::Path;

use serde_json::Value;

use crate::types::ParsedAchievement;

use super::{format_timestamp, humanize_api_name, AchievementParser};

/// Parses local `.json` achievement files in array, `{ "achievements": [...] }`,
/// or `{ "ACH_ID": { "earned": true } }` / `{ "ACH_ID": true }` key-map layouts.
pub struct JsonAchievementParser;

impl AchievementParser for JsonAchievementParser {
    fn name(&self) -> &'static str {
        "json"
    }

    fn supports(&self, path: &Path, content: &str) -> bool {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        if ext == "json" {
            return true;
        }
        let trimmed = content.trim_start();
        trimmed.starts_with('{') || trimmed.starts_with('[')
    }

    fn parse(&self, content: &str) -> Result<Vec<ParsedAchievement>, String> {
        let root: Value =
            serde_json::from_str(content).map_err(|e| format!("Invalid JSON: {e}"))?;

        if let Some(arr) = root.as_array() {
            let direct = parse_object_array(arr);
            if !direct.is_empty() || arr.is_empty() {
                return Ok(direct);
            }
            let mut steam_cache = Vec::new();
            let mut seen = HashSet::new();
            collect_steam_librarycache_items(&root, &mut steam_cache, &mut seen);
            return Ok(steam_cache);
        }

        if let Some(obj) = root.as_object() {
            if let Some(arr) = obj
                .get("achievements")
                .or_else(|| obj.get("items"))
                .and_then(|v| v.as_array())
            {
                return Ok(parse_object_array(arr));
            }
            if obj.get("bAchieved").is_some() {
                let mut steam_cache = Vec::new();
                let mut seen = HashSet::new();
                collect_steam_librarycache_items(&root, &mut steam_cache, &mut seen);
                if !steam_cache.is_empty() {
                    return Ok(steam_cache);
                }
            }
            let mapped = parse_key_map(obj);
            if !mapped.is_empty() {
                return Ok(mapped);
            }
            if obj.is_empty() {
                return Ok(Vec::new());
            }
            let mut steam_cache = Vec::new();
            let mut seen = HashSet::new();
            collect_steam_librarycache_items(&root, &mut steam_cache, &mut seen);
            return Ok(steam_cache);
        }

        Err("Unsupported JSON structure (expected array or key map)".to_string())
    }
}

fn value_truthy(val: Option<&Value>) -> bool {
    match val {
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_i64().map(|v| v != 0).unwrap_or(false),
        Some(Value::String(s)) => {
            matches!(s.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes" | "unlocked" | "earned")
        }
        _ => false,
    }
}

fn value_timestamp(val: Option<&Value>) -> Option<String> {
    match val {
        Some(Value::Number(n)) => n.as_i64().and_then(format_timestamp),
        Some(Value::String(s)) => {
            let trimmed = s.trim();
            if trimmed.is_empty() || trimmed == "0" {
                return None;
            }
            if let Ok(ts) = trimmed.parse::<i64>() {
                return format_timestamp(ts);
            }
            Some(trimmed.to_string())
        }
        _ => None,
    }
}

fn pick_text(obj: &serde_json::Map<String, Value>, keys: &[&str]) -> Option<String> {
    let val = get_key_case_insensitive(obj, keys)?;
    match val {
        Value::String(s) => Some(s.trim().to_string()).filter(|s| !s.is_empty()),
        Value::Object(map) => map
            .get("english")
            .and_then(|v| v.as_str())
            .or_else(|| map.values().find_map(|v| v.as_str()))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty()),
        _ => None,
    }
}

/// Looks up the first key (in caller-defined priority order) while ignoring
/// ASCII case. Some Goldberg/Steam emulator files use `Earned`, `EARNED`, or
/// `earned` interchangeably.
fn get_key_case_insensitive<'a>(
    obj: &'a serde_json::Map<String, Value>,
    keys: &[&str],
) -> Option<&'a Value> {
    keys.iter().find_map(|candidate| {
        obj.iter()
            .find(|(key, _)| key.eq_ignore_ascii_case(candidate))
            .map(|(_, value)| value)
    })
}

fn parse_entry_obj(api_name: String, obj: &serde_json::Map<String, Value>) -> ParsedAchievement {
    let unlocked = value_truthy(get_key_case_insensitive(
        obj,
        &["earned", "achieved", "unlocked", "bAchieved", "state"],
    ));
    let unlocked_at = if unlocked {
        value_timestamp(get_key_case_insensitive(
            obj,
            &["earned_time", "unlocktime", "unlocked_at", "unlockedAt", "rtUnlocked"],
        ))
    } else {
        None
    };
    let title = pick_text(obj, &["displayName", "display_name", "title", "strName"])
        .or_else(|| Some(humanize_api_name(&api_name)));
    let description = pick_text(obj, &["description", "desc", "strDescription"]);
    let icon_url = pick_text(obj, &["icon_url", "iconUrl", "icon", "icongray"]);

    ParsedAchievement {
        api_name,
        title,
        description,
        icon_url,
        unlocked,
        unlocked_at,
    }
}

fn parse_object_array(arr: &[Value]) -> Vec<ParsedAchievement> {
    let mut out = Vec::with_capacity(arr.len());
    for (idx, item) in arr.iter().enumerate() {
        if let Some(obj) = item.as_object() {
            let api_name = pick_text(obj, &["name", "api_name", "apiName", "id", "strID"])
                .unwrap_or_else(|| format!("ACH_{idx}"));
            out.push(parse_entry_obj(api_name, obj));
        } else if let Some(raw) = item.as_str() {
            let title = raw.trim();
            if !title.is_empty() {
                out.push(ParsedAchievement {
                    api_name: format!("ACH_{idx}"),
                    title: Some(title.to_string()),
                    description: None,
                    icon_url: None,
                    unlocked: false,
                    unlocked_at: None,
                });
            }
        }
    }
    out
}

fn parse_key_map(map: &serde_json::Map<String, Value>) -> Vec<ParsedAchievement> {
    let mut out = Vec::with_capacity(map.len());
    for (key, val) in map {
        if let Some(obj) = val.as_object() {
            out.push(parse_entry_obj(key.clone(), obj));
        } else if val.is_boolean() || val.is_number() || val.is_string() {
            out.push(ParsedAchievement {
                api_name: key.clone(),
                title: Some(humanize_api_name(key)),
                description: None,
                icon_url: None,
                unlocked: value_truthy(Some(val)),
                unlocked_at: None,
            });
        }
    }
    out
}

/// Extracts achievement items from Steam's nested `userdata/<id>/config/librarycache/<appid>.json`
/// tuple/object structure (`{"strID": ..., "strName": ..., "strDescription": ..., "bAchieved": ..., "rtUnlocked": ...}`).
fn collect_steam_librarycache_items(
    val: &Value,
    out: &mut Vec<ParsedAchievement>,
    seen: &mut HashSet<String>,
) {
    match val {
        Value::Object(map) => {
            if map.contains_key("bAchieved") {
                let api_name = map
                    .get("strID")
                    .and_then(|v| v.as_str())
                    .or_else(|| map.get("strName").and_then(|v| v.as_str()))
                    .map(str::trim)
                    .filter(|s| !s.is_empty());

                if let Some(api) = api_name {
                    let dedup_key = api.to_ascii_lowercase();
                    if seen.insert(dedup_key) {
                        let title = map
                            .get("strName")
                            .and_then(|v| v.as_str())
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(ToString::to_string)
                            .or_else(|| Some(humanize_api_name(api)));
                        let description = map
                            .get("strDescription")
                            .and_then(|v| v.as_str())
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(ToString::to_string);
                        let unlocked = value_truthy(map.get("bAchieved"));
                        let unlocked_at = if unlocked {
                            value_timestamp(map.get("rtUnlocked"))
                        } else {
                            None
                        };
                        out.push(ParsedAchievement {
                            api_name: api.to_string(),
                            title,
                            description,
                            icon_url: None,
                            unlocked,
                            unlocked_at,
                        });
                    }
                }
            }
            for v in map.values() {
                collect_steam_librarycache_items(v, out, seen);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                collect_steam_librarycache_items(v, out, seen);
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::JsonAchievementParser;
    use crate::parsers::AchievementParser;

    #[test]
    fn parses_goldberg_json_with_case_insensitive_keys_and_timestamps() {
        let content = r#"{
            "ACH_TANK": {
                "earned": true,
                "earned_time": 1700000000
            },
            "ACH_SNEAK": {
                "EARNED": false,
                "Earned_Time": 1700000100
            },
            "ACH_CASE": {
                "Achieved": "true"
            }
        }"#;

        let parsed = JsonAchievementParser
            .parse(content)
            .expect("Goldberg JSON must parse");

        assert_eq!(parsed.len(), 3);
        let tank = parsed.iter().find(|a| a.api_name == "ACH_TANK").unwrap();
        assert!(tank.unlocked);
        assert!(tank.unlocked_at.is_some());

        let sneak = parsed.iter().find(|a| a.api_name == "ACH_SNEAK").unwrap();
        assert!(!sneak.unlocked);
        assert_eq!(sneak.unlocked_at, None);

        let case = parsed.iter().find(|a| a.api_name == "ACH_CASE").unwrap();
        assert!(case.unlocked);
    }

    #[test]
    fn parses_goldberg_json_array_with_missing_optional_fields() {
        let content = r#"[
            {"NAME": "ACH_ONE", "EARNED": false},
            {"name": "ACH_TWO", "DisplayName": "Second", "Icon": "x.jpg", "earned": true}
        ]"#;

        let parsed = JsonAchievementParser.parse(content).unwrap();
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].api_name, "ACH_ONE");
        assert_eq!(parsed[0].title.as_deref(), Some("Ach One"));
        assert_eq!(parsed[0].description, None);
        assert!(!parsed[0].unlocked);

        assert_eq!(parsed[1].title.as_deref(), Some("Second"));
        assert_eq!(parsed[1].icon_url.as_deref(), Some("x.jpg"));
        assert!(parsed[1].unlocked);
    }

    #[test]
    fn parses_steam_librarycache_nested_json() {
        let content = r#"[
            ["achievements", {
                "data": {
                    "vecAchieved": [
                        {
                            "strID": "ACH_BOSS_1",
                            "strName": "First Boss",
                            "strDescription": "Defeated the first boss",
                            "bAchieved": true,
                            "rtUnlocked": 1700000200
                        }
                    ],
                    "vecUnachieved": [
                        {
                            "strID": "ACH_BOSS_2",
                            "strName": "Second Boss",
                            "strDescription": "Defeated the second boss",
                            "bAchieved": false,
                            "rtUnlocked": 0
                        }
                    ]
                }
            }]
        ]"#;

        let parsed = JsonAchievementParser
            .parse(content)
            .expect("Steam librarycache JSON must parse");
        assert_eq!(parsed.len(), 2);
        let first = parsed.iter().find(|a| a.api_name == "ACH_BOSS_1").unwrap();
        assert!(first.unlocked);
        assert!(first.unlocked_at.is_some());
        assert_eq!(first.title.as_deref(), Some("First Boss"));
        assert_eq!(first.description.as_deref(), Some("Defeated the first boss"));

        let second = parsed.iter().find(|a| a.api_name == "ACH_BOSS_2").unwrap();
        assert!(!second.unlocked);
        assert_eq!(second.unlocked_at, None);
    }
}
