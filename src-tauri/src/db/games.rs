//! Game records: listing, creation/update, artwork and title edits, deletion,
//! and playtime/session tracking.

use std::collections::HashMap;
use std::path::Path;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

use crate::achievements::detect_local_steam_app_id;
use crate::assets::{import_artwork_file, strip_verbatim_prefix};
use crate::models::{GameRecord, UpsertGamePayload};

use super::categories::set_game_categories;

/// Guesses a human-friendly origin label ("Steam (Installed)", "PC Disc / Standalone", …)
/// when a game row has no explicit achievement source stored.
fn infer_origin_label(exe_path: &str, platform: &str, emulator_id: Option<&str>) -> String {
    if emulator_id.is_some() || (!platform.trim().is_empty() && !platform.eq_ignore_ascii_case("pc"))
    {
        format!("{platform} (Console / ROM)")
    } else if exe_path.to_lowercase().contains("steamapps")
        || detect_local_steam_app_id(exe_path).is_some()
    {
        "Steam (Installed)".to_string()
    } else {
        "PC Disc / Standalone".to_string()
    }
}

/// Returns every game ordered alphabetically, including category IDs and achievement counts.
pub fn list_games(conn: &Connection) -> Result<Vec<GameRecord>, String> {
    let mut cat_map: HashMap<String, Vec<String>> = HashMap::new();
    {
        let mut cat_stmt = conn
            .prepare("SELECT game_id, category_id FROM game_categories")
            .map_err(|e| format!("Failed to prepare game_categories query: {e}"))?;
        let rows = cat_stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|e| format!("Failed to query game_categories: {e}"))?;

        for row in rows {
            let (game_id, cat_id) = row.map_err(|e| e.to_string())?;
            cat_map.entry(game_id).or_default().push(cat_id);
        }
    }

    let mut ach_counts: HashMap<String, (i64, i64)> = HashMap::new();
    {
        let mut ach_stmt = conn
            .prepare(
                "SELECT game_id,
                        COALESCE(SUM(CASE WHEN unlocked = 1 THEN 1 ELSE 0 END), 0),
                        COUNT(*)
                 FROM game_achievements
                 GROUP BY game_id",
            )
            .map_err(|e| e.to_string())?;
        let rows = ach_stmt
            .query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?))
            })
            .map_err(|e| e.to_string())?;
        for row in rows {
            let (gid, unl, tot) = row.map_err(|e| e.to_string())?;
            ach_counts.insert(gid, (unl, tot));
        }
    }

    let mut stmt = conn
        .prepare(
            "SELECT id, title, platform, emulator_id, executable_path, working_dir, launch_args,
                    description, release_year, genre, cover_path, banner_path, is_favorite,
                    playtime_seconds, last_played, created_at, achievement_status, achievement_source,
                    achievement_file_path, steam_app_id
             FROM games
             ORDER BY title COLLATE NOCASE ASC",
        )
        .map_err(|e| format!("Failed to prepare games query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            let id: String = row.get(0)?;
            let platform: String = row.get(2)?;
            let emulator_id: Option<String> = row.get(3)?;
            let executable_path: String = row.get(4)?;
            let is_fav: i32 = row.get(12)?;
            let raw_status: String = row.get(16)?;
            let raw_source: String = row.get(17)?;
            let achievement_file_path: String = row.get(18)?;
            let steam_app_id: String = row.get(19)?;
            let (unlocked, total) = ach_counts.get(&id).copied().unwrap_or((0, 0));
            let source = if raw_source.trim().is_empty() {
                infer_origin_label(&executable_path, &platform, emulator_id.as_deref())
            } else {
                raw_source
            };

            Ok(GameRecord {
                category_ids: cat_map.remove(&id).unwrap_or_default(),
                id,
                title: row.get(1)?,
                platform,
                emulator_id,
                executable_path,
                working_dir: row.get(5)?,
                launch_args: row.get(6)?,
                description: row.get(7)?,
                release_year: row.get(8)?,
                genre: row.get(9)?,
                cover_path: row.get(10)?,
                banner_path: row.get(11)?,
                is_favorite: is_fav != 0,
                playtime_seconds: row.get(13)?,
                last_played: row.get(14)?,
                created_at: row.get(15)?,
                achievement_status: raw_status,
                achievement_source: source,
                achievement_file_path,
                steam_app_id,
                achievements_unlocked: unlocked,
                achievements_total: total,
            })
        })
        .map_err(|e| format!("Failed to read games: {e}"))?;

    let mut out = Vec::new();
    for item in rows {
        out.push(item.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

/// Loads a single game by ID, including its categories and achievement counts.
pub fn get_game_by_id(conn: &Connection, game_id: &str) -> Result<GameRecord, String> {
    let mut cat_stmt = conn
        .prepare("SELECT category_id FROM game_categories WHERE game_id = ?1")
        .map_err(|e| e.to_string())?;
    let category_ids = cat_stmt
        .query_map(params![game_id], |r| r.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let (unlocked, total): (i64, i64) = conn
        .query_row(
            "SELECT COALESCE(SUM(CASE WHEN unlocked = 1 THEN 1 ELSE 0 END), 0), COUNT(*)
             FROM game_achievements WHERE game_id = ?1",
            params![game_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or((0, 0));

    conn.query_row(
        "SELECT id, title, platform, emulator_id, executable_path, working_dir, launch_args,
                description, release_year, genre, cover_path, banner_path, is_favorite,
                playtime_seconds, last_played, created_at, achievement_status, achievement_source,
                achievement_file_path, steam_app_id
         FROM games WHERE id = ?1",
        params![game_id],
        |row| {
            let platform: String = row.get(2)?;
            let emulator_id: Option<String> = row.get(3)?;
            let executable_path: String = row.get(4)?;
            let is_fav: i32 = row.get(12)?;
            let raw_status: String = row.get(16)?;
            let raw_source: String = row.get(17)?;
            let achievement_file_path: String = row.get(18)?;
            let steam_app_id: String = row.get(19)?;
            let source = if raw_source.trim().is_empty() {
                infer_origin_label(&executable_path, &platform, emulator_id.as_deref())
            } else {
                raw_source
            };

            Ok(GameRecord {
                id: row.get(0)?,
                title: row.get(1)?,
                platform,
                emulator_id,
                executable_path,
                working_dir: row.get(5)?,
                launch_args: row.get(6)?,
                description: row.get(7)?,
                release_year: row.get(8)?,
                genre: row.get(9)?,
                cover_path: row.get(10)?,
                banner_path: row.get(11)?,
                is_favorite: is_fav != 0,
                playtime_seconds: row.get(13)?,
                last_played: row.get(14)?,
                created_at: row.get(15)?,
                category_ids,
                achievement_status: raw_status,
                achievement_source: source,
                achievement_file_path,
                steam_app_id,
                achievements_unlocked: unlocked,
                achievements_total: total,
            })
        },
    )
    .map_err(|e| format!("Game not found ({game_id}): {e}"))
}

/// Creates a game or updates an existing one, importing artwork and applying categories.
pub fn upsert_game(
    conn: &Connection,
    app_data_dir: &Path,
    payload: UpsertGamePayload,
) -> Result<GameRecord, String> {
    let title = payload.title.trim().to_string();
    if title.is_empty() {
        return Err("Game title cannot be empty.".to_string());
    }

    let raw_exe = payload.executable_path.trim();
    if raw_exe.is_empty() {
        return Err("Executable or ROM path cannot be empty.".to_string());
    }
    let exe_path = strip_verbatim_prefix(Path::new(raw_exe));

    let working_dir = if payload.working_dir.trim().is_empty() {
        Path::new(&exe_path)
            .parent()
            .map(strip_verbatim_prefix)
            .unwrap_or_default()
    } else {
        strip_verbatim_prefix(Path::new(payload.working_dir.trim()))
    };

    let cover_path = if payload.cover_path.trim().is_empty() {
        String::new()
    } else {
        import_artwork_file(app_data_dir, &payload.cover_path, "covers")?
    };

    let banner_path = if payload.banner_path.trim().is_empty() {
        String::new()
    } else {
        import_artwork_file(app_data_dir, &payload.banner_path, "banners")?
    };

    let platform = if payload.platform.trim().is_empty() {
        "PC".to_string()
    } else {
        payload.platform.trim().to_string()
    };

    let emulator_id = payload
        .emulator_id
        .as_ref()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let now = Utc::now().to_rfc3339();
    let id = match payload.id.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) {
        Some(existing_id) => {
            conn.execute(
                "UPDATE games
                 SET title = ?2,
                     platform = ?3,
                     emulator_id = ?4,
                     executable_path = ?5,
                     working_dir = ?6,
                     launch_args = ?7,
                     description = ?8,
                     release_year = ?9,
                     genre = ?10,
                     cover_path = ?11,
                     banner_path = ?12,
                     is_favorite = ?13
                 WHERE id = ?1",
                params![
                    existing_id,
                    title,
                    platform,
                    emulator_id,
                    exe_path,
                    working_dir,
                    payload.launch_args.trim(),
                    payload.description.trim(),
                    payload.release_year,
                    payload.genre.trim(),
                    cover_path,
                    banner_path,
                    if payload.is_favorite { 1 } else { 0 }
                ],
            )
            .map_err(|e| format!("Failed to update game: {e}"))?;
            existing_id.to_string()
        }
        None => {
            // Check if executable_path already exists (case-insensitive on Windows)
            let existing: Option<String> = conn
                .query_row(
                    "SELECT id FROM games WHERE lower(executable_path) = lower(?1)",
                    params![exe_path],
                    |r| r.get(0),
                )
                .optional()
                .map_err(|e| e.to_string())?;

            if let Some(existing_id) = existing {
                return Err(format!(
                    "A library entry with this file path already exists (ID: {existing_id})."
                ));
            }

            let new_id = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO games (
                    id, title, platform, emulator_id, executable_path, working_dir,
                    launch_args, description, release_year, genre, cover_path, banner_path,
                    is_favorite, playtime_seconds, last_played, created_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, 0, NULL, ?14)",
                params![
                    new_id,
                    title,
                    platform,
                    emulator_id,
                    exe_path,
                    working_dir,
                    payload.launch_args.trim(),
                    payload.description.trim(),
                    payload.release_year,
                    payload.genre.trim(),
                    cover_path,
                    banner_path,
                    if payload.is_favorite { 1 } else { 0 },
                    now
                ],
            )
            .map_err(|e| format!("Failed to add game: {e}"))?;
            new_id
        }
    };

    set_game_categories(conn, &id, &payload.category_ids)?;
    get_game_by_id(conn, &id)
}

/// Flips the favorite flag for a game and returns the refreshed record.
pub fn toggle_favorite(conn: &Connection, game_id: &str) -> Result<GameRecord, String> {
    conn.execute(
        "UPDATE games SET is_favorite = CASE WHEN is_favorite = 1 THEN 0 ELSE 1 END WHERE id = ?1",
        params![game_id],
    )
    .map_err(|e| format!("Failed to toggle favorite: {e}"))?;
    get_game_by_id(conn, game_id)
}

/// Updates cover (and optionally banner) artwork paths for a game.
pub fn update_game_artwork(
    conn: &Connection,
    game_id: &str,
    cover_path: &str,
    banner_path: Option<&str>,
) -> Result<GameRecord, String> {
    if let Some(banner) = banner_path.filter(|b| !b.trim().is_empty()) {
        conn.execute(
            "UPDATE games SET cover_path = ?2, banner_path = ?3 WHERE id = ?1",
            params![game_id, cover_path, banner],
        )
        .map_err(|e| format!("Failed to update game cover and banner: {e}"))?;
    } else {
        conn.execute(
            "UPDATE games SET cover_path = ?2 WHERE id = ?1",
            params![game_id, cover_path],
        )
        .map_err(|e| format!("Failed to update game cover: {e}"))?;
    }
    get_game_by_id(conn, game_id)
}

/// Renames a game when the supplied title is non-empty.
pub fn update_game_title(
    conn: &Connection,
    game_id: &str,
    new_title: &str,
) -> Result<GameRecord, String> {
    let trimmed = new_title.trim();
    if !trimmed.is_empty() {
        conn.execute(
            "UPDATE games SET title = ?2 WHERE id = ?1",
            params![game_id, trimmed],
        )
        .map_err(|e| format!("Failed to update game title: {e}"))?;
    }
    get_game_by_id(conn, game_id)
}

/// Deletes a game (cascading to its categories and achievements).
pub fn delete_game(conn: &Connection, game_id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM games WHERE id = ?1", params![game_id])
        .map_err(|e| format!("Failed to delete game: {e}"))?;
    Ok(())
}

/// Adds elapsed seconds to a game's playtime and stamps `last_played`.
pub fn record_game_session(
    conn: &Connection,
    game_id: &str,
    elapsed_seconds: i64,
) -> Result<GameRecord, String> {
    let now = Utc::now().to_rfc3339();
    let delta = elapsed_seconds.max(1);
    conn.execute(
        "UPDATE games
         SET playtime_seconds = playtime_seconds + ?2,
             last_played = ?3
         WHERE id = ?1",
        params![game_id, delta, now],
    )
    .map_err(|e| format!("Failed to update playtime stats: {e}"))?;
    get_game_by_id(conn, game_id)
}

/// Stamps `last_played` when a game is launched.
pub fn mark_game_started(conn: &Connection, game_id: &str) -> Result<GameRecord, String> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE games SET last_played = ?2 WHERE id = ?1",
        params![game_id, now],
    )
    .map_err(|e| format!("Failed to mark game started: {e}"))?;
    get_game_by_id(conn, game_id)
}
