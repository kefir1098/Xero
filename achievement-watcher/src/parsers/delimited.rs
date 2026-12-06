use std::path::Path;

use crate::types::ParsedAchievement;

use super::AchievementParser;

/// Parses simple delimited achievement files (`.csv` or `.txt`), supporting
/// `,`, `;`, `|`, and `\t` delimiters (`title/api_name, unlocked, description`).
pub struct DelimitedAchievementParser;

impl AchievementParser for DelimitedAchievementParser {
    fn name(&self) -> &'static str {
        "delimited"
    }

    fn supports(&self, path: &Path, _content: &str) -> bool {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        matches!(ext.as_str(), "csv" | "txt")
    }

    fn parse(&self, content: &str) -> Result<Vec<ParsedAchievement>, String> {
        let mut out = Vec::new();
        for (idx, raw_line) in content.lines().enumerate() {
            let line = raw_line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if idx == 0 {
                let lower = line.to_ascii_lowercase();
                if lower.contains("title") && (lower.contains("unlocked") || lower.contains("name")) {
                    continue;
                }
            }

            let sep = if line.contains(';') {
                ';'
            } else if line.contains('|') {
                '|'
            } else if line.contains('\t') {
                '\t'
            } else {
                ','
            };

            let parts: Vec<&str> = line.split(sep).map(str::trim).collect();
            let raw_title = parts.first().copied().unwrap_or("").trim_matches('"');
            if raw_title.is_empty() {
                continue;
            }

            let unlocked = parts
                .get(1)
                .map(|s| {
                    matches!(
                        s.trim_matches('"').to_ascii_lowercase().as_str(),
                        "1" | "true" | "yes" | "unlocked"
                    )
                })
                .unwrap_or(false);

            let description = parts
                .get(2)
                .map(|s| s.trim_matches('"').to_string())
                .filter(|s| !s.is_empty());

            out.push(ParsedAchievement {
                api_name: raw_title.to_string(),
                title: Some(raw_title.to_string()),
                description,
                icon_url: None,
                unlocked,
                unlocked_at: None,
            });
        }

        if out.is_empty() {
            return Err("No achievement rows found in delimited file".to_string());
        }
        Ok(out)
    }
}
