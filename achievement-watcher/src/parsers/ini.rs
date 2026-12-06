use std::collections::HashMap;
use std::path::Path;

use crate::types::ParsedAchievement;

use super::{format_timestamp, humanize_api_name, AchievementParser};

/// Parses section-based (`[ACH_ID]\nAchieved=1\nUnlockTime=...`) and
/// flat key-value (`ACH_ID=1` or `[Achievements]\nACH_ID=1`) INI files.
pub struct IniAchievementParser;

impl AchievementParser for IniAchievementParser {
    fn name(&self) -> &'static str {
        "ini"
    }

    fn supports(&self, path: &Path, content: &str) -> bool {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        if matches!(ext.as_str(), "ini" | "cfg" | "dat") {
            return true;
        }
        let trimmed = content.trim_start();
        trimmed.starts_with('[') || trimmed.lines().any(|l| l.contains('='))
    }

    fn parse(&self, content: &str) -> Result<Vec<ParsedAchievement>, String> {
        let mut sections: Vec<(String, HashMap<String, String>)> = Vec::new();
        let mut loose_pairs: Vec<(String, String)> = Vec::new();
        let mut current_section: Option<(String, HashMap<String, String>)> = None;

        for raw_line in content.lines() {
            let line = raw_line.trim();
            if line.is_empty() || line.starts_with('#') || line.starts_with(';') {
                continue;
            }
            if line.starts_with('[') && line.ends_with(']') {
                if let Some(prev) = current_section.take() {
                    sections.push(prev);
                }
                let section_name = line[1..line.len() - 1].trim().to_string();
                if !section_name.is_empty() {
                    current_section = Some((section_name, HashMap::new()));
                }
                continue;
            }
            if let Some((k, v)) = line.split_once('=') {
                let key = k.trim().to_string();
                let val = v.trim().to_string();
                if let Some((_, ref mut map)) = current_section {
                    map.insert(key.to_ascii_lowercase(), val.clone());
                    // Preserve original case key in a sibling lookup if needed for flat [Achievements]
                    map.insert(format!("__orig__{key}"), val);
                } else if !key.is_empty() {
                    loose_pairs.push((key, val));
                }
            }
        }
        if let Some(last) = current_section {
            sections.push(last);
        }

        let mut out = Vec::new();

        for (sec_name, map) in sections {
            if sec_name.eq_ignore_ascii_case("steamachievements")
                || sec_name.eq_ignore_ascii_case("achievements")
                || sec_name.eq_ignore_ascii_case("general")
                || sec_name.eq_ignore_ascii_case("settings")
            {
                // Flat key-value list inside [Achievements]
                for (k, v) in &map {
                    if let Some(orig_key) = k.strip_prefix("__orig__") {
                        if orig_key.eq_ignore_ascii_case("count") {
                            continue;
                        }
                        let unlocked = parse_ini_bool(v);
                        out.push(ParsedAchievement {
                            api_name: orig_key.to_string(),
                            title: Some(humanize_api_name(orig_key)),
                            description: None,
                            icon_url: None,
                            unlocked,
                            unlocked_at: None,
                        });
                    }
                }
                continue;
            }

            let unlocked_raw = map
                .get("achieved")
                .or_else(|| map.get("unlocked"))
                .or_else(|| map.get("state"))
                .map(String::as_str)
                .unwrap_or("0");
            let unlocked = parse_ini_bool(unlocked_raw);

            let unlock_time = if unlocked {
                map.get("unlocktime")
                    .or_else(|| map.get("unlockedtime"))
                    .or_else(|| map.get("time"))
                    .and_then(|s| s.parse::<i64>().ok())
                    .and_then(format_timestamp)
            } else {
                None
            };

            let title = map
                .get("title")
                .or_else(|| map.get("displayname"))
                .or_else(|| map.get("name"))
                .cloned()
                .filter(|s| !s.is_empty())
                .or_else(|| Some(humanize_api_name(&sec_name)));

            let description = map
                .get("description")
                .or_else(|| map.get("desc"))
                .cloned()
                .filter(|s| !s.is_empty());

            out.push(ParsedAchievement {
                api_name: sec_name,
                title,
                description,
                icon_url: None,
                unlocked,
                unlocked_at: unlock_time,
            });
        }

        for (key, val) in loose_pairs {
            let unlocked = parse_ini_bool(&val);
            out.push(ParsedAchievement {
                api_name: key.clone(),
                title: Some(humanize_api_name(&key)),
                description: None,
                icon_url: None,
                unlocked,
                unlocked_at: None,
            });
        }

        if out.is_empty() {
            return Err("No achievement entries found in INI content".to_string());
        }

        Ok(out)
    }
}

fn parse_ini_bool(raw: &str) -> bool {
    matches!(raw.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes")
}

#[cfg(test)]
mod tests {
    use super::IniAchievementParser;
    use crate::parsers::AchievementParser;

    #[test]
    fn parses_standard_ini_with_achieved_and_unlock_time() {
        let content = "[ACH_TANK]\nAchieved=1\nUnlockTime=1700000000\n\n[ACH_SNEAK]\nAchieved=0\nUnlockTime=1700000100\n";

        let parsed = IniAchievementParser.parse(content).expect("INI must parse");
        assert_eq!(parsed.len(), 2);

        let tank = parsed.iter().find(|a| a.api_name == "ACH_TANK").unwrap();
        assert!(tank.unlocked);
        assert!(tank.unlocked_at.is_some());

        let sneak = parsed.iter().find(|a| a.api_name == "ACH_SNEAK").unwrap();
        assert!(!sneak.unlocked);
        assert_eq!(sneak.unlocked_at, None);
    }

    #[test]
    fn parses_ini_case_insensitive_achieved_unlocked_and_missing_time() {
        let content = "[ACH_ONE]\nAchieved=true\n\n[ACH_TWO]\nUnlocked=1\n\n[ACH_THREE]\nachieved=0\n";

        let parsed = IniAchievementParser.parse(content).unwrap();
        assert_eq!(parsed.len(), 3);

        assert!(parsed.iter().any(|a| a.api_name == "ACH_ONE" && a.unlocked));
        assert!(parsed.iter().any(|a| a.api_name == "ACH_TWO" && a.unlocked));
        assert!(parsed
            .iter()
            .any(|a| a.api_name == "ACH_THREE" && !a.unlocked));
    }
}
