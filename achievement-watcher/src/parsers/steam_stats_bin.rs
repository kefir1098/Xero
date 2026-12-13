use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use crate::types::ParsedAchievement;

use super::{format_timestamp, humanize_api_name, AchievementParser};

const MAX_KV_DEPTH: usize = 16;

/// Parses real-time Steam binary achievement files (`UserGameStats_<userid>_<appid>.bin`)
/// paired with their sibling schema (`UserGameStatsSchema_<appid>.bin`) inside
/// `<SteamRoot>/appcache/stats`.
pub struct SteamStatsBinParser;

impl AchievementParser for SteamStatsBinParser {
    fn name(&self) -> &'static str {
        "steam_stats_bin"
    }

    fn supports(&self, _path: &Path, _content: &str) -> bool {
        false
    }

    fn parse(&self, _content: &str) -> Result<Vec<ParsedAchievement>, String> {
        Err("Binary Steam stats require raw bytes and path context".to_string())
    }

    fn supports_bytes(&self, path: &Path, raw: &[u8]) -> bool {
        !raw.is_empty() && extract_appid_from_user_stats_path(path).is_some()
    }

    fn parse_bytes(&self, path: &Path, raw: &[u8]) -> Result<Vec<ParsedAchievement>, String> {
        let appid = extract_appid_from_user_stats_path(path)
            .ok_or_else(|| "Not a UserGameStats_<userid>_<appid>.bin path".to_string())?;
        let schema_path = find_sibling_schema_path(path, &appid).ok_or_else(|| {
            format!(
                "Missing sibling UserGameStatsSchema_{appid}.bin next to {}",
                path.display()
            )
        })?;
        let schema_bytes = fs::read(&schema_path)
            .map_err(|e| format!("Failed to read schema '{}': {e}", schema_path.display()))?;
        parse_steam_stats_pair(&appid, raw, &schema_bytes)
    }
}

#[derive(Debug, Clone)]
enum KvValue {
    Map(Vec<(String, KvValue)>),
    Str(String),
    Int32(i32),
    Other,
}

impl KvValue {
    fn as_map(&self) -> Option<&[(String, KvValue)]> {
        match self {
            KvValue::Map(entries) => Some(entries),
            _ => None,
        }
    }

    fn as_str(&self) -> Option<&str> {
        match self {
            KvValue::Str(s) => Some(s.as_str()),
            _ => None,
        }
    }

    fn as_i32(&self) -> Option<i32> {
        match self {
            KvValue::Int32(v) => Some(*v),
            _ => None,
        }
    }
}

fn find_kv_field<'a>(entries: &'a [(String, KvValue)], target: &str) -> Option<&'a KvValue> {
    entries
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(target))
        .map(|(_, v)| v)
}

fn read_cstring(data: &[u8], pos: &mut usize) -> Result<String, String> {
    let start = *pos;
    while *pos < data.len() {
        if data[*pos] == 0 {
            let s = String::from_utf8_lossy(&data[start..*pos]).into_owned();
            *pos += 1;
            return Ok(s);
        }
        *pos += 1;
    }
    Err("Unterminated C string in binary KV".to_string())
}

fn read_wstring(data: &[u8], pos: &mut usize) -> Result<String, String> {
    let mut units = Vec::new();
    while *pos + 1 < data.len() {
        let code = u16::from_le_bytes([data[*pos], data[*pos + 1]]);
        *pos += 2;
        if code == 0 {
            return Ok(String::from_utf16_lossy(&units));
        }
        units.push(code);
    }
    Err("Unterminated wide string in binary KV".to_string())
}

fn read_u32_le(data: &[u8], pos: &mut usize) -> Result<u32, String> {
    if *pos + 4 > data.len() {
        return Err("Unexpected EOF reading u32".to_string());
    }
    let val = u32::from_le_bytes([data[*pos], data[*pos + 1], data[*pos + 2], data[*pos + 3]]);
    *pos += 4;
    Ok(val)
}

fn read_i32_le(data: &[u8], pos: &mut usize) -> Result<i32, String> {
    Ok(read_u32_le(data, pos)? as i32)
}

fn read_u64_le(data: &[u8], pos: &mut usize) -> Result<u64, String> {
    if *pos + 8 > data.len() {
        return Err("Unexpected EOF reading u64".to_string());
    }
    let val = u64::from_le_bytes([
        data[*pos],
        data[*pos + 1],
        data[*pos + 2],
        data[*pos + 3],
        data[*pos + 4],
        data[*pos + 5],
        data[*pos + 6],
        data[*pos + 7],
    ]);
    *pos += 8;
    Ok(val)
}

fn parse_kv_map(data: &[u8], pos: &mut usize, depth: usize) -> Result<Vec<(String, KvValue)>, String> {
    if depth > MAX_KV_DEPTH {
        return Err("Binary KV nesting exceeded maximum depth".to_string());
    }
    let mut entries = Vec::new();
    while *pos < data.len() {
        let tag = data[*pos];
        *pos += 1;
        if tag == 0x08 || tag == 0x0B {
            return Ok(entries);
        }
        let key = read_cstring(data, pos)?;
        let val = match tag {
            0x00 => KvValue::Map(parse_kv_map(data, pos, depth + 1)?),
            0x01 => KvValue::Str(read_cstring(data, pos)?),
            0x02 => KvValue::Int32(read_i32_le(data, pos)?),
            0x03 => {
                let _ = read_u32_le(data, pos)?;
                KvValue::Other
            }
            0x04 => KvValue::Int32(read_i32_le(data, pos)?),
            0x05 => KvValue::Str(read_wstring(data, pos)?),
            0x06 => {
                let _ = read_u32_le(data, pos)?;
                KvValue::Other
            }
            0x07 => {
                let _ = read_u64_le(data, pos)?;
                KvValue::Other
            }
            other => return Err(format!("Unsupported binary KV tag 0x{other:02x}")),
        };
        entries.push((key, val));
    }
    Ok(entries)
}

fn parse_binary_kv_root(data: &[u8]) -> Result<Vec<(String, KvValue)>, String> {
    let mut pos = 0usize;
    parse_kv_map(data, &mut pos, 0)
}

fn locate_stats_map<'a>(root: &'a [(String, KvValue)], appid: &str) -> Option<&'a [(String, KvValue)]> {
    if let Some(m) = find_kv_field(root, "stats").and_then(KvValue::as_map) {
        return Some(m);
    }
    if let Some(app_map) = find_kv_field(root, appid).and_then(KvValue::as_map) {
        if let Some(m) = find_kv_field(app_map, "stats").and_then(KvValue::as_map) {
            return Some(m);
        }
    }
    for (_, val) in root {
        if let Some(child_map) = val.as_map() {
            if let Some(m) = find_kv_field(child_map, "stats").and_then(KvValue::as_map) {
                return Some(m);
            }
        }
    }
    None
}

fn locate_achievement_times_map<'a>(
    root: &'a [(String, KvValue)],
    appid: &str,
) -> Option<&'a [(String, KvValue)]> {
    if let Some(m) = find_kv_field(root, "AchievementTimes").and_then(KvValue::as_map) {
        return Some(m);
    }
    if let Some(app_map) = find_kv_field(root, appid).and_then(KvValue::as_map) {
        if let Some(m) = find_kv_field(app_map, "AchievementTimes").and_then(KvValue::as_map) {
            return Some(m);
        }
    }
    for (_, val) in root {
        if let Some(child_map) = val.as_map() {
            if let Some(m) = find_kv_field(child_map, "AchievementTimes").and_then(KvValue::as_map) {
                return Some(m);
            }
        }
    }
    None
}

fn extract_localized_text(val: Option<&KvValue>) -> Option<String> {
    let val = val?;
    if let Some(s) = val.as_str() {
        let trimmed = s.trim();
        return (!trimmed.is_empty()).then(|| trimmed.to_string());
    }
    if let Some(map) = val.as_map() {
        if let Some(eng) = find_kv_field(map, "english")
            .and_then(KvValue::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return Some(eng.to_string());
        }
        return map
            .iter()
            .filter_map(|(_, v)| v.as_str().map(str::trim))
            .find(|s| !s.is_empty())
            .map(ToString::to_string);
    }
    None
}

pub(crate) fn extract_appid_from_user_stats_path(path: &Path) -> Option<String> {
    let fname = path.file_name()?.to_str()?;
    let lower = fname.to_ascii_lowercase();
    if !lower.starts_with("usergamestats_")
        || lower.starts_with("usergamestatsschema_")
        || !lower.ends_with(".bin")
    {
        return None;
    }
    let stem = &fname[..fname.len() - 4];
    let (_, appid) = stem.rsplit_once('_')?;
    if !appid.is_empty() && appid.chars().all(|c| c.is_ascii_digit()) {
        Some(appid.to_string())
    } else {
        None
    }
}

fn find_sibling_schema_path(user_stats_path: &Path, appid: &str) -> Option<PathBuf> {
    let parent = user_stats_path.parent()?;
    let expected = format!("UserGameStatsSchema_{appid}.bin");
    let direct = parent.join(&expected);
    if direct.is_file() {
        return Some(direct);
    }
    let entries = fs::read_dir(parent).ok()?;
    for entry in entries.flatten() {
        let name = entry.file_name();
        if name.to_string_lossy().eq_ignore_ascii_case(&expected) && entry.path().is_file() {
            return Some(entry.path());
        }
    }
    None
}

/// Parses a `UserGameStats_<userid>_<appid>.bin` + `UserGameStatsSchema_<appid>.bin` pair.
pub fn parse_steam_stats_pair(
    appid: &str,
    user_bytes: &[u8],
    schema_bytes: &[u8],
) -> Result<Vec<ParsedAchievement>, String> {
    let schema_root = parse_binary_kv_root(schema_bytes)?;
    let schema_stats = locate_stats_map(&schema_root, appid)
        .ok_or_else(|| "Steam binary schema missing 'stats' section".to_string())?;

    let user_root = parse_binary_kv_root(user_bytes)?;
    let user_stats = locate_stats_map(&user_root, appid).unwrap_or(&[]);
    let ach_times = locate_achievement_times_map(&user_root, appid);

    let mut stat_words: HashMap<String, u32> = HashMap::new();
    for (stat_id, stat_val) in user_stats {
        if let Some(stat_map) = stat_val.as_map() {
            if let Some(data_i32) = find_kv_field(stat_map, "data").and_then(KvValue::as_i32) {
                stat_words.insert(stat_id.clone(), data_i32 as u32);
            }
        }
    }

    let mut out = Vec::new();
    for (stat_id, stat_val) in schema_stats {
        let Some(stat_map) = stat_val.as_map() else {
            continue;
        };
        let Some(bits_map) = find_kv_field(stat_map, "bits").and_then(KvValue::as_map) else {
            continue;
        };

        let stat_word = stat_words.get(stat_id).copied().unwrap_or(0);
        let stat_times = ach_times
            .and_then(|m| find_kv_field(m, stat_id))
            .and_then(KvValue::as_map);

        for (bit_entry_key, bit_val) in bits_map {
            let Some(bit_map) = bit_val.as_map() else {
                continue;
            };
            let Some(bit_idx) = find_kv_field(bit_map, "bit")
                .and_then(KvValue::as_i32)
                .and_then(|v| u32::try_from(v).ok())
                .or_else(|| bit_entry_key.parse::<u32>().ok())
                .filter(|&idx| idx < 32)
            else {
                continue;
            };

            let Some(api_name) = find_kv_field(bit_map, "name")
                .and_then(KvValue::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                continue;
            };

            let display_map = find_kv_field(bit_map, "display").and_then(KvValue::as_map);
            let title = display_map
                .and_then(|d| extract_localized_text(find_kv_field(d, "name")))
                .or_else(|| Some(humanize_api_name(api_name)));
            let description =
                display_map.and_then(|d| extract_localized_text(find_kv_field(d, "desc")));
            let icon_url = display_map
                .and_then(|d| find_kv_field(d, "icon").and_then(KvValue::as_str))
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|icon| {
                    if icon.starts_with("http://") || icon.starts_with("https://") {
                        icon.to_string()
                    } else {
                        format!(
                            "https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/{appid}/{icon}"
                        )
                    }
                });

            let unlocked = ((stat_word >> bit_idx) & 1) != 0;
            let bit_key = bit_idx.to_string();
            let unlocked_at = if unlocked {
                stat_times
                    .and_then(|tm| {
                        find_kv_field(tm, &bit_key)
                            .or_else(|| find_kv_field(tm, bit_entry_key))
                            .and_then(KvValue::as_i32)
                    })
                    .and_then(|ts| format_timestamp(i64::from(ts)))
            } else {
                None
            };

            out.push(ParsedAchievement {
                api_name: api_name.to_string(),
                title,
                description,
                icon_url,
                unlocked,
                unlocked_at,
            });
        }
    }

    Ok(out)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::{parse_steam_stats_pair, SteamStatsBinParser};
    use crate::parsers::AchievementParser;

    fn push_cstring(buf: &mut Vec<u8>, s: &str) {
        buf.extend_from_slice(s.as_bytes());
        buf.push(0);
    }

    fn push_kv_str(buf: &mut Vec<u8>, key: &str, val: &str) {
        buf.push(0x01);
        push_cstring(buf, key);
        push_cstring(buf, val);
    }

    fn push_kv_i32(buf: &mut Vec<u8>, key: &str, val: i32) {
        buf.push(0x02);
        push_cstring(buf, key);
        buf.extend_from_slice(&val.to_le_bytes());
    }

    fn push_kv_map(buf: &mut Vec<u8>, key: &str, build: impl FnOnce(&mut Vec<u8>)) {
        buf.push(0x00);
        push_cstring(buf, key);
        build(buf);
        buf.push(0x08);
    }

    fn make_schema_bin() -> Vec<u8> {
        let mut buf = Vec::new();
        push_kv_map(&mut buf, "1245620", |app| {
            push_kv_map(app, "stats", |stats| {
                push_kv_map(stats, "1", |stat1| {
                    push_kv_map(stat1, "bits", |bits| {
                        push_kv_map(bits, "0", |b0| {
                            push_kv_i32(b0, "bit", 0);
                            push_kv_str(b0, "name", "ACH_BOSS_1");
                            push_kv_map(b0, "display", |disp| {
                                push_kv_map(disp, "name", |n| push_kv_str(n, "english", "Margit"));
                                push_kv_map(disp, "desc", |d| {
                                    push_kv_str(d, "english", "Defeat Margit")
                                });
                                push_kv_str(disp, "icon", "boss1.jpg");
                            });
                        });
                        push_kv_map(bits, "1", |b1| {
                            push_kv_i32(b1, "bit", 1);
                            push_kv_str(b1, "name", "ACH_BOSS_2");
                            push_kv_map(b1, "display", |disp| {
                                push_kv_str(disp, "name", "Godrick");
                            });
                        });
                    });
                });
            });
        });
        buf.push(0x08);
        buf
    }

    fn make_user_stats_bin(word: i32, bit0_time: Option<i32>) -> Vec<u8> {
        let mut buf = Vec::new();
        push_kv_map(&mut buf, "UserGameStats", |root| {
            push_kv_map(root, "stats", |stats| {
                push_kv_map(stats, "1", |stat1| {
                    push_kv_i32(stat1, "data", word);
                });
            });
            if let Some(ts) = bit0_time {
                push_kv_map(root, "AchievementTimes", |times| {
                    push_kv_map(times, "1", |stat1| {
                        push_kv_i32(stat1, "0", ts);
                    });
                });
            }
        });
        buf.push(0x08);
        buf
    }

    #[test]
    fn decodes_steam_binary_schema_and_bitmask_unlocks() {
        let schema = make_schema_bin();

        let locked = make_user_stats_bin(0, None);
        let parsed_locked = parse_steam_stats_pair("1245620", &locked, &schema).unwrap();
        assert_eq!(parsed_locked.len(), 2);
        assert!(!parsed_locked[0].unlocked);
        assert!(!parsed_locked[1].unlocked);

        // Unlock bit 1 (`ACH_BOSS_2`) while bit 0 unlocks cleanly with timestamp
        let unlocked = make_user_stats_bin(0b11, Some(1_700_000_000));
        let parsed = parse_steam_stats_pair("1245620", &unlocked, &schema).unwrap();
        assert_eq!(parsed.len(), 2);
        assert!(parsed[0].unlocked);
        assert_eq!(parsed[0].title.as_deref(), Some("Margit"));
        assert_eq!(parsed[0].description.as_deref(), Some("Defeat Margit"));
        assert_eq!(
            parsed[0].icon_url.as_deref(),
            Some("https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/1245620/boss1.jpg")
        );
        assert!(parsed[0].unlocked_at.is_some());
        assert!(parsed[1].unlocked);
        assert_eq!(parsed[1].title.as_deref(), Some("Godrick"));
    }

    #[test]
    fn resolves_sibling_schema_file_via_parser_trait() {
        let dir: PathBuf = std::env::temp_dir().join(format!(
            "aw_steam_bin_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let schema_path = dir.join("UserGameStatsSchema_1245620.bin");
        let user_path = dir.join("UserGameStats_999_1245620.bin");
        fs::write(&schema_path, make_schema_bin()).unwrap();
        let user_bytes = make_user_stats_bin(0b01, Some(1_700_000_123));
        fs::write(&user_path, &user_bytes).unwrap();

        let parser = SteamStatsBinParser;
        assert!(parser.supports_bytes(&user_path, &user_bytes));
        assert!(!parser.supports_bytes(&schema_path, &make_schema_bin()));

        let parsed = parser.parse_bytes(&user_path, &user_bytes).unwrap();
        assert_eq!(parsed.len(), 2);
        assert!(parsed[0].unlocked);
        assert!(!parsed[1].unlocked);

        let _ = fs::remove_dir_all(&dir);
    }
}
