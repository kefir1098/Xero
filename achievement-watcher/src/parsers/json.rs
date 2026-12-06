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
            return Ok(parse_object_array(arr));
        }

        if let Some(obj) = root.as_object() {
            if let Some(arr) = obj.get("achievements").and_then(|v| v.as_array()) {
                return Ok(parse_object_array(arr));
            }
            return Ok(parse_key_map(obj));
        }

        Err("Unsupported JSON structure (expected array or key map)".to_string())
    }
}

fn value_truthy(val: Option<&Value>) -> bool {
    match val {
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_i64().map(|v| v != 0).unwrap_or(false),
        Some(Value::String(s)) => {
            matches!(s.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes")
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

fn pick_str<'a>(obj: &'a serde_json::Map<String, Value>, keys: &[&str]) -> Option<&'a str> {
    get_key_case_insensitive(obj, keys)
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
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

fn parse_object_array(arr: &[Value]) -> Vec<ParsedAchievement> {
    let mut out = Vec::with_capacity(arr.len());
    for (idx, item) in arr.iter().enumerate() {
        let Some(obj) = item.as_object() else {
            continue;
        };

        let api_name = pick_str(obj, &["name", "api_name", "apiName", "id"])
            .map(ToString::to_string)
            .unwrap_or_else(|| format!("ACH_{idx}"));

        let title = pick_str(obj, &["displayName", "display_name", "title"])
            .map(ToString::to_string)
            .or_else(|| Some(humanize_api_name(&api_name)));

        let description = pick_str(obj, &["description", "desc"]).map(ToString::to_string);
        let icon_url =
            pick_str(obj, &["icon", "icon_url", "iconUrl", "icongray"]).map(ToString::to_string);

        let unlocked = value_truthy(get_key_case_insensitive(
            obj,
            &["earned", "achieved", "unlocked", "state"],
        ));

        let unlocked_at = if unlocked {
            value_timestamp(get_key_case_insensitive(
                obj,
                &["earned_time", "unlocktime", "unlocked_at", "unlockedAt"],
            ))
        } else {
            None
        };

        out.push(ParsedAchievement {
            api_name,
            title,
            description,
            icon_url,
            unlocked,
            unlocked_at,
        });
    }
    out
}

fn parse_key_map(map: &serde_json::Map<String, Value>) -> Vec<ParsedAchievement> {    let mut out = Vec::with_capacity(map.len());
    for (key, val) in map {
        if let Some(obj) = val.as_object() {
            let unlocked = value_truthy(get_key_case_insensitive(
                obj,
                &["earned", "achieved", "unlocked", "state"],
            ));
            let unlocked_at = if unlocked {
                value_timestamp(get_key_case_insensitive(
                    obj,
                    &["earned_time", "unlocktime", "unlocked_at", "unlockedAt"],
                ))
            } else {
                None
            };
            let title = pick_str(obj, &["displayName", "display_name", "title"])
                .map(ToString::to_string)
                .or_else(|| Some(humanize_api_name(key)));
            let description = pick_str(obj, &["description", "desc"]).map(ToString::to_string);
            let icon_url =
                pick_str(obj, &["icon", "icon_url", "iconUrl"]).map(ToString::to_string);

            out.push(ParsedAchievement {
                api_name: key.clone(),
                title,
                description,
                icon_url,
                unlocked,
                unlocked_at,
            });
        } else if val.is_boolean() || val.is_number() || val.is_string() {
            let unlocked = value_truthy(Some(val));
            out.push(ParsedAchievement {
                api_name: key.clone(),
                title: Some(humanize_api_name(key)),
                description: None,
                icon_url: None,
                unlocked,
                unlocked_at: None,
            });
        }
    }
    out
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
}
