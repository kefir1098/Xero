//! Achievement rows: listing, replacing from a loaded bundle, unlock syncing,
//! and manual toggles.

use std::collections::{HashMap, HashSet};

use chrono::Utc;
use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::achievements::{LoadedAchievementsBundle, ParsedAchievement};
use crate::models::{AchievementItem, AchievementUnlockNotice, GameRecord};

use super::games::get_game_by_id;

/// Lists a game's achievements, unlocked first and then by rarity/title.
pub fn list_game_achievements(
    conn: &Connection,
    game_id: &str,
) -> Result<Vec<AchievementItem>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, game_id, api_name, title, description, icon_url, unlocked, unlocked_at, rarity_percent
             FROM game_achievements
             WHERE game_id = ?1
             ORDER BY unlocked DESC, COALESCE(rarity_percent, 0) DESC, title COLLATE NOCASE ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![game_id], |row| {
            let unl: i32 = row.get(6)?;
            Ok(AchievementItem {
                id: row.get(0)?,
                game_id: row.get(1)?,
                api_name: row.get(2)?,
                title: row.get(3)?,
                description: row.get(4)?,
                icon_url: row.get(5)?,
                unlocked: unl != 0,
                unlocked_at: row.get(7)?,
                rarity_percent: row.get(8)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Replaces a game's achievement rows from a freshly loaded bundle while preserving
/// unlocks the user already earned manually.
pub fn store_loaded_achievements(
    conn: &Connection,
    game_id: &str,
    bundle: &LoadedAchievementsBundle,
) -> Result<(GameRecord, Vec<AchievementItem>), String> {
    // Preserve any achievements the user previously marked unlocked
    let existing = list_game_achievements(conn, game_id)?;
    let mut manually_unlocked: HashMap<String, Option<String>> = HashMap::new();
    for item in existing {
        if item.unlocked {
            manually_unlocked.insert(item.title.to_lowercase(), item.unlocked_at);
        }
    }

    conn.execute(
        "DELETE FROM game_achievements WHERE game_id = ?1",
        params![game_id],
    )
    .map_err(|e| format!("Failed to refresh game achievements: {e}"))?;

    let now = Utc::now().to_rfc3339();
    for ach in &bundle.achievements {
        let prev = manually_unlocked.get(&ach.title.to_lowercase());
        let is_unlocked = ach.unlocked || prev.is_some();
        let unlocked_at = if is_unlocked {
            prev.and_then(|v| v.clone())
                .or_else(|| ach.unlocked_at.clone())
                .or_else(|| Some(now.clone()))
        } else {
            None
        };

        conn.execute(
            "INSERT INTO game_achievements (
                id, game_id, api_name, title, description, icon_url, unlocked, unlocked_at, rarity_percent
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                Uuid::new_v4().to_string(),
                game_id,
                ach.api_name,
                ach.title,
                ach.description,
                ach.icon_url,
                if is_unlocked { 1 } else { 0 },
                unlocked_at,
                ach.rarity_percent
            ],
        )
        .map_err(|e| format!("Failed to insert achievement '{}': {e}", ach.title))?;
    }

    let steam_app_id = bundle.steam_app_id.as_deref().unwrap_or("").trim();
    conn.execute(
        "UPDATE games
         SET achievement_status = ?2,
             achievement_source = ?3,
             achievement_file_path = ?4,
             steam_app_id = COALESCE(NULLIF(?5, ''), steam_app_id)
         WHERE id = ?1",
        params![
            game_id,
            bundle.status,
            bundle.source,
            bundle.file_path,
            steam_app_id
        ],
    )
    .map_err(|e| format!("Failed to update game achievement status: {e}"))?;

    let game = get_game_by_id(conn, game_id)?;
    let list = list_game_achievements(conn, game_id)?;
    Ok((game, list))
}

/// Resets a game's achievement status back to the unloaded default.
pub fn reset_achievement_status(
    conn: &Connection,
    game_id: &str,
) -> Result<GameRecord, String> {
    let existing = get_game_by_id(conn, game_id)?;
    let default_source = if existing.emulator_id.is_some() {
        "Emulator / Console ROM"
    } else {
        "PC Disc / Standalone"
    };

    conn.execute(
        "DELETE FROM game_achievements WHERE game_id = ?1",
        params![game_id],
    )
    .map_err(|e| format!("Failed to clear game achievements: {e}"))?;

    conn.execute(
        "UPDATE games
         SET achievement_status = 'unloaded',
             achievement_source = ?2,
             achievement_file_path = ''
         WHERE id = ?1",
        params![game_id, default_source],
    )
    .map_err(|e| format!("Failed to reset achievement status: {e}"))?;

    get_game_by_id(conn, game_id)
}

/// Persists the file path the watcher should poll for a game.
pub fn set_game_achievement_file_path(
    conn: &Connection,
    game_id: &str,
    file_path: &str,
) -> Result<GameRecord, String> {
    conn.execute(
        "UPDATE games SET achievement_file_path = ?2 WHERE id = ?1",
        params![game_id, file_path.trim()],
    )
    .map_err(|e| format!("Failed to save achievement file path: {e}"))?;
    get_game_by_id(conn, game_id)
}

/// Normalizes an achievement identifier or title to lowercase ASCII alphanumerics
/// so minor formatting differences (e.g. `ACH_FOO_BAR` vs `Foo Bar`) still match.
fn normalize_achievement_key(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

/// Finds a stored achievement row by `api_name`, `title`, cross-match, or
/// normalized alphanumeric key so live unlock notifications always get the
/// rich icon, title, and description saved in SQLite.
pub fn find_game_achievement_metadata(
    conn: &Connection,
    game_id: &str,
    api_name: &str,
    title: &str,
) -> Result<Option<AchievementItem>, String> {
    let items = list_game_achievements(conn, game_id)?;
    let api_lower = api_name.trim().to_ascii_lowercase();
    let title_lower = title.trim().to_ascii_lowercase();

    if !api_lower.is_empty() {
        if let Some(found) = items
            .iter()
            .find(|item| !item.api_name.trim().is_empty() && item.api_name.trim().eq_ignore_ascii_case(&api_lower))
        {
            return Ok(Some(found.clone()));
        }
    }

    if !title_lower.is_empty() {
        if let Some(found) = items
            .iter()
            .find(|item| !item.title.trim().is_empty() && item.title.trim().eq_ignore_ascii_case(&title_lower))
        {
            return Ok(Some(found.clone()));
        }
    }

    if !api_lower.is_empty() || !title_lower.is_empty() {
        if let Some(found) = items.iter().find(|item| {
            (!api_lower.is_empty() && item.title.trim().eq_ignore_ascii_case(&api_lower))
                || (!title_lower.is_empty() && item.api_name.trim().eq_ignore_ascii_case(&title_lower))
        }) {
            return Ok(Some(found.clone()));
        }
    }

    let api_norm = normalize_achievement_key(api_name);
    let title_norm = normalize_achievement_key(title);
    if !api_norm.is_empty() || !title_norm.is_empty() {
        if let Some(found) = items.iter().find(|item| {
            let item_api_norm = normalize_achievement_key(&item.api_name);
            let item_title_norm = normalize_achievement_key(&item.title);
            (!api_norm.is_empty()
                && (item_api_norm == api_norm || item_title_norm == api_norm))
                || (!title_norm.is_empty()
                    && (item_title_norm == title_norm || item_api_norm == title_norm))
        }) {
            return Ok(Some(found.clone()));
        }
    }

    Ok(None)
}

/// Compares newly parsed file unlocks against existing SQLite `game_achievements`,
/// persists newly unlocked items, and returns notification payloads for each newly unlocked achievement.
pub fn sync_watched_unlocks(
    conn: &Connection,
    game_id: &str,
    parsed: &[ParsedAchievement],
) -> Result<(GameRecord, Vec<AchievementUnlockNotice>), String> {
    let existing = list_game_achievements(conn, game_id)?;
    let game_before = get_game_by_id(conn, game_id)?;
    let now = Utc::now().to_rfc3339();

    let mut newly_unlocked: Vec<(String, String, String)> = Vec::new();

    if existing.is_empty() && !parsed.is_empty() {
        // First population from a watched file
        for ach in parsed {
            let unlocked_at = if ach.unlocked {
                ach.unlocked_at.clone().or_else(|| Some(now.clone()))
            } else {
                None
            };
            conn.execute(
                "INSERT OR IGNORE INTO game_achievements (
                    id, game_id, api_name, title, description, icon_url, unlocked, unlocked_at, rarity_percent
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    Uuid::new_v4().to_string(),
                    game_id,
                    ach.api_name,
                    ach.title,
                    ach.description,
                    ach.icon_url,
                    if ach.unlocked { 1 } else { 0 },
                    unlocked_at,
                    ach.rarity_percent
                ],
            )
            .map_err(|e| e.to_string())?;
            if ach.unlocked {
                newly_unlocked.push((
                    ach.title.clone(),
                    ach.description.clone(),
                    ach.icon_url.clone(),
                ));
            }
        }
        conn.execute(
            "UPDATE games SET achievement_status = 'loaded' WHERE id = ?1",
            params![game_id],
        )
        .map_err(|e| e.to_string())?;
    } else {
        // Diff unlocked flags by api_name, title, or normalized alphanumeric key
        let unlocked_keys: HashSet<String> = parsed
            .iter()
            .filter(|a| a.unlocked)
            .flat_map(|a| {
                [
                    a.api_name.trim().to_lowercase(),
                    a.title.trim().to_lowercase(),
                    normalize_achievement_key(&a.api_name),
                    normalize_achievement_key(&a.title),
                ]
            })
            .filter(|k| !k.is_empty())
            .collect();

        for item in &existing {
            if item.unlocked {
                continue;
            }
            let item_api_norm = normalize_achievement_key(&item.api_name);
            let item_title_norm = normalize_achievement_key(&item.title);
            if unlocked_keys.contains(&item.api_name.trim().to_lowercase())
                || unlocked_keys.contains(&item.title.trim().to_lowercase())
                || (!item_api_norm.is_empty() && unlocked_keys.contains(&item_api_norm))
                || (!item_title_norm.is_empty() && unlocked_keys.contains(&item_title_norm))
            {
                conn.execute(
                    "UPDATE game_achievements SET unlocked = 1, unlocked_at = ?2 WHERE id = ?1",
                    params![item.id, now],
                )
                .map_err(|e| e.to_string())?;
                newly_unlocked.push((
                    item.title.clone(),
                    item.description.clone(),
                    item.icon_url.clone(),
                ));
            }
        }
    }

    let updated_game = get_game_by_id(conn, game_id)?;
    let notices = newly_unlocked
        .into_iter()
        .map(|(ach_title, description, icon_url)| AchievementUnlockNotice {
            game_id: updated_game.id.clone(),
            game_title: game_before.title.clone(),
            achievement_title: ach_title,
            description,
            icon_url,
            unlocked_count: updated_game.achievements_unlocked,
            total_count: updated_game.achievements_total,
        })
        .collect();

    Ok((updated_game, notices))
}

/// Flips an achievement's unlocked state and returns the refreshed game/achievement list.
pub fn toggle_achievement(
    conn: &Connection,
    achievement_id: &str,
) -> Result<(GameRecord, Vec<AchievementItem>), String> {
    let game_id: String = conn
        .query_row(
            "SELECT game_id FROM game_achievements WHERE id = ?1",
            params![achievement_id],
            |r| r.get(0),
        )
        .map_err(|e| format!("Achievement not found: {e}"))?;

    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE game_achievements
         SET unlocked = CASE WHEN unlocked = 1 THEN 0 ELSE 1 END,
             unlocked_at = CASE WHEN unlocked = 1 THEN NULL ELSE ?2 END
         WHERE id = ?1",
        params![achievement_id, now],
    )
    .map_err(|e| format!("Failed to toggle achievement: {e}"))?;

    let game = get_game_by_id(conn, &game_id)?;
    let list = list_game_achievements(conn, &game_id)?;
    Ok((game, list))
}
