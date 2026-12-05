//! Emulator profile CRUD.

use std::path::Path;

use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::assets::strip_verbatim_prefix;
use crate::models::{EmulatorProfile, UpsertEmulatorPayload};

/// Lists emulator profiles, presets first, then alphabetically.
pub fn list_emulators(conn: &Connection) -> Result<Vec<EmulatorProfile>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, platform, executable_path, args_template, extensions, is_preset
             FROM emulators
             ORDER BY is_preset DESC, name COLLATE NOCASE ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let preset: i32 = row.get(6)?;
            Ok(EmulatorProfile {
                id: row.get(0)?,
                name: row.get(1)?,
                platform: row.get(2)?,
                executable_path: row.get(3)?,
                args_template: row.get(4)?,
                extensions: row.get(5)?,
                is_preset: preset != 0,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Loads a single emulator profile by ID.
pub fn get_emulator_by_id(conn: &Connection, id: &str) -> Result<EmulatorProfile, String> {
    conn.query_row(
        "SELECT id, name, platform, executable_path, args_template, extensions, is_preset
         FROM emulators WHERE id = ?1",
        params![id],
        |row| {
            let preset: i32 = row.get(6)?;
            Ok(EmulatorProfile {
                id: row.get(0)?,
                name: row.get(1)?,
                platform: row.get(2)?,
                executable_path: row.get(3)?,
                args_template: row.get(4)?,
                extensions: row.get(5)?,
                is_preset: preset != 0,
            })
        },
    )
    .map_err(|e| format!("Emulator profile not found ({id}): {e}"))
}

/// Creates or updates an emulator profile, normalizing its extension list.
pub fn upsert_emulator(
    conn: &Connection,
    payload: UpsertEmulatorPayload,
) -> Result<EmulatorProfile, String> {
    let name = payload.name.trim();
    if name.is_empty() {
        return Err("Emulator name cannot be empty.".to_string());
    }
    let platform = if payload.platform.trim().is_empty() {
        "Emulator".to_string()
    } else {
        payload.platform.trim().to_string()
    };
    let exe_path = if payload.executable_path.trim().is_empty() {
        String::new()
    } else {
        strip_verbatim_prefix(Path::new(payload.executable_path.trim()))
    };
    let args_template = if payload.args_template.trim().is_empty() {
        "\"{rom}\"".to_string()
    } else {
        payload.args_template.trim().to_string()
    };

    let normalized_exts = payload
        .extensions
        .split(',')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .map(|s| if s.starts_with('.') { s } else { format!(".{s}") })
        .collect::<Vec<_>>()
        .join(",");

    let id = match payload.id.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) {
        Some(existing_id) => {
            conn.execute(
                "UPDATE emulators
                 SET name = ?2, platform = ?3, executable_path = ?4, args_template = ?5, extensions = ?6
                 WHERE id = ?1",
                params![existing_id, name, platform, exe_path, args_template, normalized_exts],
            )
            .map_err(|e| format!("Failed to update emulator profile: {e}"))?;
            existing_id.to_string()
        }
        None => {
            let new_id = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO emulators (id, name, platform, executable_path, args_template, extensions, is_preset)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)",
                params![new_id, name, platform, exe_path, args_template, normalized_exts],
            )
            .map_err(|e| format!("Failed to create emulator profile: {e}"))?;
            new_id
        }
    };

    get_emulator_by_id(conn, &id)
}

/// Deletes an emulator profile by ID.
pub fn delete_emulator(conn: &Connection, emulator_id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM emulators WHERE id = ?1", params![emulator_id])
        .map_err(|e| format!("Failed to delete emulator profile: {e}"))?;
    Ok(())
}
