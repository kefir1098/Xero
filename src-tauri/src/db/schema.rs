//! Database bootstrap: locate AppData, open SQLite, create the schema, run
//! lightweight migrations, and seed defaults.

use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::Connection;

use super::seeds::{seed_default_emulators, seed_starter_categories};

/// Resolves (and creates) `%APPDATA%/AuroraDesk`, the root for the library database
/// and managed artwork assets.
pub fn resolve_aurora_data_dir() -> Result<PathBuf, String> {
    let base = if let Ok(appdata) = std::env::var("APPDATA") {
        PathBuf::from(appdata)
    } else if let Ok(userprofile) = std::env::var("USERPROFILE") {
        PathBuf::from(userprofile).join("AppData").join("Roaming")
    } else {
        std::env::current_dir().map_err(|e| format!("Cannot resolve AppData directory: {e}"))?
    };

    let aurora_dir = base.join("AuroraDesk");
    fs::create_dir_all(&aurora_dir)
        .map_err(|e| format!("Failed to create AuroraDesk AppData folder: {e}"))?;
    Ok(aurora_dir)
}

/// Opens (or creates) `library.db`, ensures the schema exists, runs migrations, and
/// seeds default emulators and starter categories.
pub fn init_database(app_data_dir: &Path) -> Result<Connection, String> {
    let db_path = app_data_dir.join("library.db");
    let conn = Connection::open(&db_path)
        .map_err(|e| format!("Failed to open SQLite database at {}: {e}", db_path.display()))?;

    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS emulators (
            id              TEXT PRIMARY KEY,
            name            TEXT NOT NULL,
            platform        TEXT NOT NULL,
            executable_path TEXT NOT NULL DEFAULT '',
            args_template   TEXT NOT NULL DEFAULT '\"{rom}\"',
            extensions      TEXT NOT NULL DEFAULT '',
            is_preset       INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS games (
            id               TEXT PRIMARY KEY,
            title            TEXT NOT NULL,
            platform         TEXT NOT NULL DEFAULT 'PC',
            emulator_id      TEXT REFERENCES emulators(id) ON DELETE SET NULL,
            executable_path  TEXT NOT NULL UNIQUE,
            working_dir      TEXT NOT NULL DEFAULT '',
            launch_args      TEXT NOT NULL DEFAULT '',
            description      TEXT NOT NULL DEFAULT '',
            release_year     INTEGER,
            genre            TEXT NOT NULL DEFAULT '',
            cover_path       TEXT NOT NULL DEFAULT '',
            banner_path      TEXT NOT NULL DEFAULT '',
            is_favorite      INTEGER NOT NULL DEFAULT 0,
            playtime_seconds INTEGER NOT NULL DEFAULT 0,
            last_played      TEXT,
            created_at       TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS categories (
            id         TEXT PRIMARY KEY,
            name       TEXT NOT NULL UNIQUE,
            sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS game_categories (
            game_id     TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
            category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
            PRIMARY KEY (game_id, category_id)
        );

        CREATE TABLE IF NOT EXISTS scan_folders (
            id              TEXT PRIMARY KEY,
            folder_path     TEXT NOT NULL UNIQUE,
            scan_mode       TEXT NOT NULL DEFAULT 'pc',
            emulator_id     TEXT REFERENCES emulators(id) ON DELETE CASCADE,
            extensions      TEXT NOT NULL DEFAULT '.exe,.lnk,.bat',
            recursive_depth INTEGER NOT NULL DEFAULT 2,
            last_scanned    TEXT
        );

        CREATE TABLE IF NOT EXISTS game_achievements (
            id              TEXT PRIMARY KEY,
            game_id         TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
            api_name        TEXT NOT NULL,
            title           TEXT NOT NULL,
            description     TEXT NOT NULL DEFAULT '',
            icon_url        TEXT NOT NULL DEFAULT '',
            unlocked        INTEGER NOT NULL DEFAULT 0,
            unlocked_at     TEXT,
            rarity_percent  REAL,
            UNIQUE(game_id, api_name)
        );

        CREATE INDEX IF NOT EXISTS idx_games_platform ON games(platform);
        CREATE INDEX IF NOT EXISTS idx_games_favorite ON games(is_favorite);
        CREATE INDEX IF NOT EXISTS idx_games_last_played ON games(last_played);
        CREATE INDEX IF NOT EXISTS idx_game_categories_cat ON game_categories(category_id);
        CREATE INDEX IF NOT EXISTS idx_game_achievements_game ON game_achievements(game_id);
        ",
    )
    .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))?;

    migrate_games_achievement_columns(&conn)?;
    seed_default_emulators(&conn)?;
    seed_starter_categories(&conn)?;

    Ok(conn)
}

/// Adds achievement-tracking columns introduced after the first schema version.
fn migrate_games_achievement_columns(conn: &Connection) -> Result<(), String> {
    let mut existing_cols = Vec::new();
    {
        let mut stmt = conn
            .prepare("PRAGMA table_info(games)")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| r.get::<_, String>(1))
            .map_err(|e| e.to_string())?;
        for col in rows.flatten() {
            existing_cols.push(col.to_lowercase());
        }
    }

    if !existing_cols.iter().any(|c| c == "achievement_status") {
        conn.execute(
            "ALTER TABLE games ADD COLUMN achievement_status TEXT NOT NULL DEFAULT 'unloaded'",
            [],
        )
        .map_err(|e| format!("Failed to add achievement_status column: {e}"))?;
    }

    if !existing_cols.iter().any(|c| c == "achievement_source") {
        conn.execute(
            "ALTER TABLE games ADD COLUMN achievement_source TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| format!("Failed to add achievement_source column: {e}"))?;
    }

    if !existing_cols.iter().any(|c| c == "achievement_file_path") {
        conn.execute(
            "ALTER TABLE games ADD COLUMN achievement_file_path TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| format!("Failed to add achievement_file_path column: {e}"))?;
    }

    if !existing_cols.iter().any(|c| c == "steam_app_id") {
        conn.execute(
            "ALTER TABLE games ADD COLUMN steam_app_id TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| format!("Failed to add steam_app_id column: {e}"))?;
    }

    Ok(())
}
