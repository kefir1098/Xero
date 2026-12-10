use std::path::Path;

use crate::types::ParsedAchievement;

use super::AchievementParser;

/// Parses simple delimited achievement files (`.csv` or `.txt`), supporting
/// `,`, `;`, `|`, and `\t` delimiters (`title/api_name, unlocked, description`).
pub struct DelimitedAchievementParser;

fn is_bool_token(s: &str) -> bool {
    matches!(
        s.trim().trim_matches('"').to_ascii_lowercase().as_str(),
        "1" | "true" | "yes" | "unlocked" | "earned" | "0" | "false" | "no" | "locked"
    )
}

fn parse_bool_token(s: &str) -> bool {
    matches!(
        s.trim().trim_matches('"').to_ascii_lowercase().as_str(),
        "1" | "true" | "yes" | "unlocked" | "earned"
    )
}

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
        let mut unlocked_last_from_header: Option<bool> = None;

        for (idx, raw_line) in content.lines().enumerate() {
            let line = raw_line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if idx == 0 {
                let lower = line.to_ascii_lowercase();
                if lower.starts_with("title,")
                    || lower.contains("title") && (lower.contains("unlocked") || lower.contains("name"))
                {
                    let cols: Vec<&str> = lower.split([',', ';', '|', '\t']).map(str::trim).collect();
                    if cols.get(2).is_some_and(|c| c.contains("unlocked")) {
                        unlocked_last_from_header = Some(true);
                    } else if cols.get(1).is_some_and(|c| c.contains("unlocked")) {
                        unlocked_last_from_header = Some(false);
                    }
                    continue;
                }
            }

            let sep = [';', '|', '\t', ','].into_iter().find(|&c| line.contains(c));
            let Some(sep) = sep else {
                let (unlocked, raw_title) = if let Some(rest) = line.strip_prefix("[x]").or_else(|| line.strip_prefix("[X]")) {
                    (true, rest.trim())
                } else if let Some(rest) = line.strip_prefix("[ ]") {
                    (false, rest.trim())
                } else {
                    (false, line)
                };
                if !raw_title.is_empty() {
                    out.push(ParsedAchievement {
                        api_name: raw_title.to_string(),
                        title: Some(raw_title.to_string()),
                        description: None,
                        icon_url: None,
                        unlocked,
                        unlocked_at: None,
                    });
                }
                continue;
            };

            let parts: Vec<&str> = line.split(sep).map(str::trim).collect();
            let raw_title = parts.first().copied().unwrap_or("").trim_matches('"');
            if raw_title.is_empty() {
                continue;
            }

            let col1 = parts.get(1).copied().unwrap_or("");
            let col2 = parts.get(2).copied().unwrap_or("");
            let unlocked_last = unlocked_last_from_header
                .unwrap_or_else(|| !col2.is_empty() && !is_bool_token(col1) && is_bool_token(col2));

            let (unlocked, desc_raw) = if unlocked_last {
                (parse_bool_token(col2), col1)
            } else {
                (parse_bool_token(col1), col2)
            };

            let description = Some(desc_raw.trim_matches('"').to_string()).filter(|s| !s.is_empty());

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
