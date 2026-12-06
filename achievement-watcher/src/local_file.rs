//! Local, human-editable achievement tracking files.
//!
//! When a Steam schema is resolved, this module writes a small JSON file that
//! mirrors [`crate::parsers::json::JsonAchievementParser`]'s object-array layout.
//! Every achievement starts locked so a user can open the file and toggle
//! individual `"earned"` flags to exercise the watcher.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::types::{AchievementMetadata, SchemaError};

/// Subdirectory (under the watcher data/cache dir) that holds generated files.
pub const LOCAL_ACHIEVEMENTS_DIR: &str = "local_achievements";

/// One entry in the generated JSON file.
///
/// Field names deliberately match the keys read by
/// [`crate::parsers::json::JsonAchievementParser`]:
/// - `name`        -> `ParsedAchievement::api_name`
/// - `displayName` -> `ParsedAchievement::title`
/// - `description` -> `ParsedAchievement::description`
/// - `icon`        -> `ParsedAchievement::icon_url`
/// - `earned`      -> `ParsedAchievement::unlocked`
#[derive(Serialize)]
struct LocalAchievementEntry<'a> {
    name: &'a str,
    #[serde(rename = "displayName")]
    display_name: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    description: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    icon: Option<&'a str>,
    earned: bool,
}

#[derive(Serialize)]
struct LocalAchievementFile<'a> {
    achievements: Vec<LocalAchievementEntry<'a>>,
}

/// Builds a filesystem-safe slug for a game name.
///
/// Lowercases ASCII letters, turns whitespace/hyphens into `_`, drops every
/// other special character, collapses repeated separators, and trims leading or
/// trailing separators. Empty results fall back to `"game"`.
///
/// ```
/// # use achievement_watcher::local_file::slugify_game_name;
/// assert_eq!(slugify_game_name("Metro 2033 Redux"), "metro_2033_redux");
/// assert_eq!(slugify_game_name("Elden Ring"), "elden_ring");
/// ```
pub fn slugify_game_name(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut prev_sep = false;

    for ch in name.chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_alphanumeric() {
            out.push(lower);
            prev_sep = false;
        } else if !prev_sep && !out.is_empty() {
            out.push('_');
            prev_sep = true;
        }
    }

    let slug = out.trim_matches('_').to_string();
    if slug.is_empty() {
        "game".to_string()
    } else {
        slug
    }
}

/// Ensures a local tracking file exists for `game_name` and returns its path.
///
/// The file is created at `<dir>/local_achievements/<slug>.json`. If it already
/// exists it is left untouched, so manual edits (earned flags, timestamps) are
/// never overwritten by a later schema refresh.
pub fn ensure_local_achievement_file(
    dir: &Path,
    game_name: &str,
    schema: &[AchievementMetadata],
) -> Result<PathBuf, SchemaError> {
    let folder = dir.join(LOCAL_ACHIEVEMENTS_DIR);
    let file_name = format!("{}.json", slugify_game_name(game_name));
    let path = folder.join(file_name);

    if path.is_file() {
        return Ok(path);
    }

    fs::create_dir_all(&folder).map_err(|e| {
        SchemaError::Io(format!(
            "Failed to create local achievements dir '{}': {e}",
            folder.display()
        ))
    })?;

    let achievements = schema
        .iter()
        .filter(|meta| !meta.api_name.trim().is_empty())
        .map(|meta| LocalAchievementEntry {
            name: meta.api_name.trim(),
            display_name: meta.display_name.trim(),
            description: meta
                .description
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty()),
            icon: {
                let icon = meta.icon_url.trim();
                if icon.is_empty() {
                    None
                } else {
                    Some(icon)
                }
            },
            earned: false,
        })
        .collect();

    let payload = LocalAchievementFile { achievements };
    let mut json = serde_json::to_string_pretty(&payload)
        .map_err(|e| SchemaError::Parse(format!("Failed to serialize local achievements: {e}")))?;
    json.push('\n');

    fs::write(&path, json).map_err(|e| {
        SchemaError::Io(format!(
            "Failed to write local achievements file '{}': {e}",
            path.display()
        ))
    })?;

    Ok(path)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::{ensure_local_achievement_file, slugify_game_name};
    use crate::parsers::ParserRegistry;
    use crate::types::AchievementMetadata;

    fn temp_dir(label: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "aw_local_file_{label}_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn sample_schema() -> Vec<AchievementMetadata> {
        vec![
            AchievementMetadata {
                api_name: "2033_air_bender".to_string(),
                display_name: "Air Bender".to_string(),
                description: Some("Kill 50 humans with pneumatic weapons.".to_string()),
                icon_url: "https://example.invalid/air.jpg".to_string(),
                icon_gray_url: String::new(),
                global_percent: Some(6.8),
            },
            AchievementMetadata {
                api_name: "2033_cowboy".to_string(),
                display_name: "Cowboy".to_string(),
                description: None,
                icon_url: String::new(),
                icon_gray_url: String::new(),
                global_percent: None,
            },
        ]
    }

    #[test]
    fn slugifies_game_names() {
        assert_eq!(slugify_game_name("Metro 2033 Redux"), "metro_2033_redux");
        assert_eq!(slugify_game_name("Elden Ring"), "elden_ring");
        assert_eq!(slugify_game_name("  Hello---World!!  "), "hello_world");
        assert_eq!(slugify_game_name("***"), "game");
    }

    #[test]
    fn creates_parseable_file_with_all_achievements_locked() {
        let dir = temp_dir("parse");

        let path = ensure_local_achievement_file(&dir, "Metro 2033 Redux", &sample_schema())
            .expect("file should be created");

        assert_eq!(
            path.file_name().and_then(|n| n.to_str()),
            Some("metro_2033_redux.json")
        );
        assert_eq!(
            path.parent().and_then(|p| p.file_name()).and_then(|n| n.to_str()),
            Some("local_achievements")
        );

        let registry = ParserRegistry::with_defaults();
        let parsed = registry
            .parse_file(&path)
            .expect("generated file must parse with the JSON parser");

        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].api_name, "2033_air_bender");
        assert_eq!(parsed[0].title.as_deref(), Some("Air Bender"));
        assert_eq!(
            parsed[0].description.as_deref(),
            Some("Kill 50 humans with pneumatic weapons.")
        );
        assert_eq!(
            parsed[0].icon_url.as_deref(),
            Some("https://example.invalid/air.jpg")
        );
        assert!(!parsed[0].unlocked);
        assert!(!parsed[1].unlocked);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn does_not_overwrite_existing_file() {
        let dir = temp_dir("no_overwrite");

        let path = ensure_local_achievement_file(&dir, "Elden Ring", &sample_schema()).unwrap();

        // Simulate a user editing the file: unlock one entry and add a marker.
        let edited = r#"{"achievements":[{"name":"USER_EDIT","displayName":"Manual","earned":true}]}"#;
        fs::write(&path, edited).unwrap();

        let again = ensure_local_achievement_file(&dir, "Elden Ring", &sample_schema()).unwrap();
        assert_eq!(again, path);
        assert_eq!(fs::read_to_string(&again).unwrap(), edited);

        let _ = fs::remove_dir_all(&dir);
    }
}
