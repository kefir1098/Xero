pub mod delimited;
pub mod ini;
pub mod json;
pub mod steam_stats_bin;

use std::fs;
use std::path::Path;

use chrono::{DateTime, Utc};

use crate::types::ParsedAchievement;

use self::delimited::DelimitedAchievementParser;
use self::ini::IniAchievementParser;
use self::json::JsonAchievementParser;
use self::steam_stats_bin::SteamStatsBinParser;

/// Trait implemented by modular achievement file parsers.
///
/// Implement this trait and register your parser in [`ParserRegistry::register`]
/// to support additional file formats without changing the watcher core.
pub trait AchievementParser: Send + Sync {
    /// Human-readable format name (e.g. `"json"`, `"ini"`, `"delimited"`).
    fn name(&self) -> &'static str;

    /// Returns `true` when this parser recognizes the file path or content.
    fn supports(&self, path: &Path, content: &str) -> bool;

    /// Parses file contents into normalized [`ParsedAchievement`] records.
    fn parse(&self, content: &str) -> Result<Vec<ParsedAchievement>, String>;

    /// Byte-level support check (override for binary formats or UTF-16 text).
    fn supports_bytes(&self, path: &Path, raw: &[u8]) -> bool {
        let decoded = decode_text_bytes(raw);
        let cleaned = decoded.trim_start_matches('\u{feff}').trim();
        self.supports(path, cleaned)
    }

    /// Byte-level parser entry point (override for binary formats needing path context).
    fn parse_bytes(&self, _path: &Path, raw: &[u8]) -> Result<Vec<ParsedAchievement>, String> {
        let decoded = decode_text_bytes(raw);
        let cleaned = decoded.trim_start_matches('\u{feff}').trim();
        if cleaned.is_empty() {
            return Err("Achievement file is empty".to_string());
        }
        self.parse(cleaned)
    }
}

/// Ordered registry of achievement file parsers.
pub struct ParserRegistry {
    parsers: Vec<Box<dyn AchievementParser>>,
}

impl Default for ParserRegistry {
    fn default() -> Self {
        Self::with_defaults()
    }
}

impl ParserRegistry {
    /// Creates an empty parser registry.
    pub fn new() -> Self {
        Self {
            parsers: Vec::new(),
        }
    }

    /// Creates a registry pre-populated with binary Steam stats, JSON, INI, and CSV/TXT parsers.
    pub fn with_defaults() -> Self {
        let mut registry = Self::new();
        registry.register(Box::new(SteamStatsBinParser));
        registry.register(Box::new(JsonAchievementParser));
        registry.register(Box::new(IniAchievementParser));
        registry.register(Box::new(DelimitedAchievementParser));
        registry
    }

    /// Appends a custom parser to the registry.
    pub fn register(&mut self, parser: Box<dyn AchievementParser>) {
        self.parsers.push(parser);
    }

    /// Reads a file from disk and parses it using the first matching parser.
    pub fn parse_file(&self, path: &Path) -> Result<Vec<ParsedAchievement>, String> {
        let raw = fs::read(path)
            .map_err(|e| format!("Failed to read '{}': {e}", path.display()))?;
        self.parse_bytes(path, &raw)
    }

    /// Parses raw bytes (supporting binary formats, UTF-16LE/BE, and UTF-8) using the first matching parser.
    pub fn parse_bytes(&self, path: &Path, raw: &[u8]) -> Result<Vec<ParsedAchievement>, String> {
        if raw.is_empty() {
            return Err(format!("Achievement file '{}' is empty", path.display()));
        }

        for parser in &self.parsers {
            if parser.supports_bytes(path, raw) {
                match parser.parse_bytes(path, raw) {
                    Ok(items) => return Ok(items),
                    Err(_) => continue,
                }
            }
        }

        Err(format!(
            "No registered parser could decode '{}'",
            path.display()
        ))
    }

    /// Parses an in-memory achievement document using the first matching parser.
    pub fn parse_str(&self, path: &Path, content: &str) -> Result<Vec<ParsedAchievement>, String> {
        self.parse_bytes(path, content.as_bytes())
    }
}

/// Decodes UTF-16LE/BE (with BOM or heuristic BOM-less Windows `WritePrivateProfileStringW` output)
/// or UTF-8 bytes into a clean UTF-8 `String`.
pub(crate) fn decode_text_bytes(raw: &[u8]) -> String {
    if raw.starts_with(&[0xFF, 0xFE]) {
        let units: Vec<u16> = raw[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&units);
    }
    if raw.starts_with(&[0xFE, 0xFF]) {
        let units: Vec<u16> = raw[2..]
            .chunks_exact(2)
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&units);
    }
    if raw.len() >= 4 && raw.len() % 2 == 0 {
        let sample_pairs = (raw.len() / 2).min(16);
        let zero_odd_ascii_even = (0..sample_pairs)
            .filter(|&i| raw[i * 2] != 0 && raw[i * 2 + 1] == 0)
            .count();
        if zero_odd_ascii_even >= 3 {
            let units: Vec<u16> = raw
                .chunks_exact(2)
                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                .collect();
            return String::from_utf16_lossy(&units);
        }
    }
    String::from_utf8_lossy(raw).into_owned()
}

/// Converts a Unix timestamp (seconds) into an RFC 3339 UTC string.
pub(crate) fn format_timestamp(raw: i64) -> Option<String> {
    if raw <= 0 {
        return None;
    }
    DateTime::<Utc>::from_timestamp(raw, 0).map(|dt| dt.to_rfc3339())
}

/// Turns raw API identifiers like `FIRST_BOSS_CLEAR` into `First Boss Clear`.
pub(crate) fn humanize_api_name(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return "Achievement".to_string();
    }
    trimmed
        .replace(['_', '-'], " ")
        .split_whitespace()
        .map(|word| {
            let mut chars = word.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => {
                    format!("{}{}", first.to_uppercase(), chars.as_str().to_lowercase())
                }
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::ParserRegistry;

    #[test]
    fn parses_json_array_and_key_map() {
        let registry = ParserRegistry::with_defaults();

        let array_json = r#"[
            {"name":"ACH_WIN","displayName":"First Victory","description":"Win once","earned":true,"earned_time":1700000000},
            {"name":"ACH_FAIL","displayName":"Never Give Up","earned":false}
        ]"#;
        let parsed = registry
            .parse_str(Path::new("achievements.json"), array_json)
            .expect("array json should parse");
        assert_eq!(parsed.len(), 2);
        assert!(parsed[0].unlocked);
        assert!(parsed[0].unlocked_at.is_some());
        assert_eq!(parsed[0].title.as_deref(), Some("First Victory"));
        assert!(!parsed[1].unlocked);

        let map_json = r#"{
            "ACH_SPEED": {"earned": true, "earned_time": 1700000500},
            "ACH_SECRET": {"earned": false}
        }"#;
        let parsed_map = registry
            .parse_str(Path::new("achievements.json"), map_json)
            .expect("key-map json should parse");
        assert_eq!(parsed_map.len(), 2);
        assert!(parsed_map.iter().any(|a| a.api_name == "ACH_SPEED" && a.unlocked));
    }

    #[test]
    fn parses_ini_sections_and_flat_pairs() {
        let registry = ParserRegistry::with_defaults();

        let section_ini = "[ACH_ALPHA]\nAchieved=1\nUnlockTime=1700000100\n\n[ACH_BETA]\nAchieved=0\n";
        let parsed = registry
            .parse_str(Path::new("achievements.ini"), section_ini)
            .expect("section ini should parse");
        assert_eq!(parsed.len(), 2);
        assert!(parsed[0].unlocked);
        assert!(parsed[0].unlocked_at.is_some());
        assert!(!parsed[1].unlocked);

        let flat_ini = "[Achievements]\nCount=2\nFIRST_STEP=1\nSECOND_STEP=0\n";
        let parsed_flat = registry
            .parse_str(Path::new("achievements.ini"), flat_ini)
            .expect("flat ini should parse");
        assert_eq!(parsed_flat.len(), 2);
        assert!(parsed_flat
            .iter()
            .any(|a| a.api_name == "FIRST_STEP" && a.unlocked));
    }

    #[test]
    fn parses_delimited_csv() {
        let registry = ParserRegistry::with_defaults();
        let csv = "title,unlocked,description\nFirst Step,true,Enter the world\nBoss Down,false,Defeat guardian\n";
        let parsed = registry
            .parse_str(Path::new("list.csv"), csv)
            .expect("csv should parse");
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].title.as_deref(), Some("First Step"));
        assert!(parsed[0].unlocked);
        assert!(!parsed[1].unlocked);

        let desc_first = "title,description,unlocked\n\"Boss Slayer\",\"Defeat the boss\",true\n";
        let parsed_desc_first = registry
            .parse_str(Path::new("list.csv"), desc_first)
            .expect("title,description,unlocked csv should parse");
        assert_eq!(parsed_desc_first[0].title.as_deref(), Some("Boss Slayer"));
        assert_eq!(
            parsed_desc_first[0].description.as_deref(),
            Some("Defeat the boss")
        );
        assert!(parsed_desc_first[0].unlocked);

        let checklist = "[x] Clear Stage 1\n[ ] Beat Final Boss\n";
        let parsed_txt = registry
            .parse_str(Path::new("list.txt"), checklist)
            .expect("checklist txt should parse");
        assert_eq!(parsed_txt.len(), 2);
        assert!(parsed_txt[0].unlocked);
        assert!(!parsed_txt[1].unlocked);
    }

    #[test]
    fn parses_utf16le_ini_with_and_without_bom() {
        let registry = ParserRegistry::with_defaults();
        let text = "[ACH_UTF16]\r\nAchieved=1\r\nUnlockTime=1700000200\r\n";

        let mut with_bom = vec![0xFF, 0xFE];
        for unit in text.encode_utf16() {
            with_bom.extend_from_slice(&unit.to_le_bytes());
        }
        let parsed_bom = registry
            .parse_bytes(Path::new("achievements.ini"), &with_bom)
            .expect("UTF-16LE BOM ini should parse");
        assert_eq!(parsed_bom.len(), 1);
        assert_eq!(parsed_bom[0].api_name, "ACH_UTF16");
        assert!(parsed_bom[0].unlocked);

        let without_bom = with_bom[2..].to_vec();
        let parsed_no_bom = registry
            .parse_bytes(Path::new("achievements.ini"), &without_bom)
            .expect("BOM-less UTF-16LE ini should parse");
        assert_eq!(parsed_no_bom.len(), 1);
        assert_eq!(parsed_no_bom[0].api_name, "ACH_UTF16");
        assert!(parsed_no_bom[0].unlocked);
    }
}
