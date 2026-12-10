use std::collections::HashMap;
use std::path::Path;

use crate::types::ParsedAchievement;

use super::{format_timestamp, humanize_api_name, AchievementParser};

/// Parses section-based (`[ACH_ID]\nAchieved=1\nUnlockTime=...`),
/// indexed (`[SteamAchievements]\nCount=1\n00000=ACH_ID`), and
/// flat key-value (`ACH_ID=1` or `[Achievements]\nACH_ID=1`) INI files.
pub struct IniAchievementParser;

fn is_header_list_section(name: &str) -> bool {
    name.eq_ignore_ascii_case("steamachievements")
        || name.eq_ignore_ascii_case("achievements")
        || name.eq_ignore_ascii_case("general")
        || name.eq_ignore_ascii_case("settings")
}

fn is_achievement_tracker_header(name: &str) -> bool {
    name.eq_ignore_ascii_case("steamachievements") || name.eq_ignore_ascii_case("achievements")
}

fn upsert_achievement(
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
        let trimmed = content.trim_start_matches('\u{feff}').trim_start();
        trimmed.starts_with('[') || trimmed.lines().any(|l| l.contains('='))
    }

    fn parse(&self, content: &str) -> Result<Vec<ParsedAchievement>, String> {
        let content = content.trim_start_matches('\u{feff}');
        let mut sections: Vec<(String, HashMap<String, String>, Vec<(String, String)>)> =
            Vec::new();
        let mut loose_pairs: Vec<(String, String)> = Vec::new();
        let mut current_section: Option<(String, HashMap<String, String>, Vec<(String, String)>)> =
            None;
        let mut has_known_header_section = false;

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
                    if is_achievement_tracker_header(&section_name) {
                        has_known_header_section = true;
                    }
                    current_section = Some((section_name, HashMap::new(), Vec::new()));
                }
                continue;
            }
            if let Some((k, v)) = line.split_once('=') {
                let key = k.trim().to_string();
                let val = v.trim().to_string();
                if let Some((_, ref mut map, ref mut ordered)) = current_section {
                    map.insert(key.to_ascii_lowercase(), val.clone());
                    if !key.is_empty() {
                        ordered.push((key, val));
                    }
                } else if !key.is_empty() {
                    loose_pairs.push((key, val));
                }
            }
        }
        if let Some(last) = current_section {
            sections.push(last);
        }

        let mut out = Vec::new();
        let mut index_by_key: HashMap<String, usize> = HashMap::new();

        // Pass 1: header/list sections ([SteamAchievements], [Achievements], etc.)
        for (sec_name, _, ordered) in &sections {
            if !is_header_list_section(sec_name) {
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
                    upsert_achievement(
                        &mut out,
                        &mut index_by_key,
                        ParsedAchievement {
                            api_name: api_name.to_string(),
                            title: Some(humanize_api_name(api_name)),
                            description: None,
                            icon_url: None,
                            unlocked: true,
                            unlocked_at: None,
                        },
                    );
                } else {
                    let unlocked = parse_ini_bool(val);
                    upsert_achievement(
                        &mut out,
                        &mut index_by_key,
                        ParsedAchievement {
                            api_name: orig_key.clone(),
                            title: Some(humanize_api_name(orig_key)),
                            description: None,
                            icon_url: None,
                            unlocked,
                            unlocked_at: None,
                        },
                    );
                }
            }
        }

        // Pass 2: named achievement sections ([ACH_ID]), overriding index-only entries
        for (sec_name, map, _) in sections {
            if is_header_list_section(&sec_name) {
                continue;
            }

            let unlocked_raw = map
                .get("achieved")
                .or_else(|| map.get("unlocked"))
                .or_else(|| map.get("earned"))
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

            upsert_achievement(
                &mut out,
                &mut index_by_key,
                ParsedAchievement {
                    api_name: sec_name,
                    title,
                    description,
                    icon_url: None,
                    unlocked,
                    unlocked_at: unlock_time,
                },
            );
        }

        for (key, val) in loose_pairs {
            let unlocked = parse_ini_bool(&val);
            upsert_achievement(
                &mut out,
                &mut index_by_key,
                ParsedAchievement {
                    api_name: key.clone(),
                    title: Some(humanize_api_name(&key)),
                    description: None,
                    icon_url: None,
                    unlocked,
                    unlocked_at: None,
                },
            );
        }

        if out.is_empty() && !has_known_header_section {
            return Err("No achievement entries found in INI content".to_string());
        }

        Ok(out)
    }
}

fn parse_ini_bool(raw: &str) -> bool {
    matches!(
        raw.trim().to_ascii_lowercase().as_str(),
        "1" | "true" | "yes" | "unlocked" | "earned"
    )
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

    #[test]
    fn parses_empty_steam_achievements_count_zero() {
        let plain = "[SteamAchievements]\nCount=0\n";
        let parsed = IniAchievementParser
            .parse(plain)
            .expect("Empty SteamAchievements INI should be accepted");
        assert!(parsed.is_empty());

        let with_bom = "\u{feff}[SteamAchievements]\r\nCount=0\r\n";
        let parsed_bom = IniAchievementParser
            .parse(with_bom)
            .expect("UTF-8 BOM + CRLF empty INI should be accepted");
        assert!(parsed_bom.is_empty());
    }

    #[test]
    fn parses_codex_rune_indexed_steam_achievements() {
        let content = "[SteamAchievements]\r\nCount=2\r\n00000=ACH_A\r\n00001=ACH_B\r\n";
        let parsed = IniAchievementParser.parse(content).unwrap();
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].api_name, "ACH_A");
        assert!(parsed[0].unlocked);
        assert_eq!(parsed[1].api_name, "ACH_B");
        assert!(parsed[1].unlocked);
    }

    #[test]
    fn merges_indexed_and_section_entries_without_duplicates() {
        let content = "\
[SteamAchievements]
Count=2
00000=ACH_A
00001=ACH_B

[ACH_A]
Achieved=1
UnlockTime=1700000000

[ACH_B]
Achieved=0
";
        let parsed = IniAchievementParser.parse(content).unwrap();
        assert_eq!(parsed.len(), 2);

        let a = parsed.iter().find(|x| x.api_name == "ACH_A").unwrap();
        assert!(a.unlocked);
        assert!(a.unlocked_at.is_some());

        let b = parsed.iter().find(|x| x.api_name == "ACH_B").unwrap();
        assert!(!b.unlocked);
        assert!(b.unlocked_at.is_none());
    }

    #[test]
    fn baseline_diff_emits_first_unlock_after_count_zero() {
        let mut tracker = crate::diff::BaselineDiffTracker::new();

        let empty = IniAchievementParser
            .parse("[SteamAchievements]\nCount=0\n")
            .unwrap();
        let baseline = tracker.apply_snapshot("game-ini", &empty);
        assert!(baseline.is_baseline);
        assert!(baseline.newly_unlocked.is_empty());

        let unlocked_snapshot = IniAchievementParser
            .parse("[SteamAchievements]\nCount=1\n00000=ACH_FIRST\n")
            .unwrap();
        let diff = tracker.apply_snapshot("game-ini", &unlocked_snapshot);
        assert!(!diff.is_baseline);
        assert_eq!(diff.newly_unlocked.len(), 1);
        assert_eq!(diff.newly_unlocked[0].api_name, "ACH_FIRST");
    }
}
