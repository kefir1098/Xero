//! Watched scan folder CRUD.

use std::path::Path;

use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::assets::strip_verbatim_prefix;
use crate::models::{ScanFolder, UpsertScanFolderPayload};

use super::emulators::get_emulator_by_id;

/// Lists watched scan folders ordered by path.
pub fn list_scan_folders(conn: &Connection) -> Result<Vec<ScanFolder>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, folder_path, scan_mode, emulator_id, extensions, recursive_depth, last_scanned
             FROM scan_folders
             ORDER BY folder_path COLLATE NOCASE ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(ScanFolder {
                id: row.get(0)?,
                folder_path: row.get(1)?,
                scan_mode: row.get(2)?,
                emulator_id: row.get(3)?,
                extensions: row.get(4)?,
                recursive_depth: row.get(5)?,
                last_scanned: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Creates or updates a watched folder, validating the path and filling defaults
/// (extensions derived from the emulator profile when omitted).
pub fn upsert_scan_folder(
    conn: &Connection,
    payload: UpsertScanFolderPayload,
) -> Result<ScanFolder, String> {
    let raw_folder = payload.folder_path.trim();
    if raw_folder.is_empty() {
        return Err("Watched folder path cannot be empty.".to_string());
    }
    let folder_path = strip_verbatim_prefix(Path::new(raw_folder));
    if !Path::new(&folder_path).is_dir() {
        return Err(format!("Directory does not exist: {folder_path}"));
    }

    let scan_mode = if payload.scan_mode == "emulator" {
        "emulator".to_string()
    } else {
        "pc".to_string()
    };

    let emulator_id = if scan_mode == "emulator" {
        payload
            .emulator_id
            .as_ref()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    } else {
        None
    };

    if scan_mode == "emulator" && emulator_id.is_none() {
        return Err("Please select an Emulator Profile for an emulator watched folder.".to_string());
    }

    let normalized_exts = payload
        .extensions
        .split(',')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .map(|s| if s.starts_with('.') { s } else { format!(".{s}") })
        .collect::<Vec<_>>()
        .join(",");

    let extensions = if normalized_exts.is_empty() {
        if scan_mode == "pc" {
            ".exe,.lnk,.bat".to_string()
        } else if let Some(ref emu_id) = emulator_id {
            get_emulator_by_id(conn, emu_id)
                .map(|e| e.extensions)
                .unwrap_or_else(|_| ".iso,.chd".to_string())
        } else {
            ".iso,.chd".to_string()
        }
    } else {
        normalized_exts
    };

    let depth = payload.recursive_depth.clamp(0, 8);

    let id = match payload.id.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) {
        Some(existing_id) => {
            conn.execute(
                "UPDATE scan_folders
                 SET folder_path = ?2, scan_mode = ?3, emulator_id = ?4, extensions = ?5, recursive_depth = ?6
                 WHERE id = ?1",
                params![existing_id, folder_path, scan_mode, emulator_id, extensions, depth],
            )
            .map_err(|e| format!("Failed to update watched folder: {e}"))?;
            existing_id.to_string()
        }
        None => {
            let new_id = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO scan_folders (id, folder_path, scan_mode, emulator_id, extensions, recursive_depth, last_scanned)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)",
                params![new_id, folder_path, scan_mode, emulator_id, extensions, depth],
            )
            .map_err(|e| format!("Failed to register watched folder: {e}"))?;
            new_id
        }
    };

    conn.query_row(
        "SELECT id, folder_path, scan_mode, emulator_id, extensions, recursive_depth, last_scanned
         FROM scan_folders WHERE id = ?1",
        params![id],
        |row| {
            Ok(ScanFolder {
                id: row.get(0)?,
                folder_path: row.get(1)?,
                scan_mode: row.get(2)?,
                emulator_id: row.get(3)?,
                extensions: row.get(4)?,
                recursive_depth: row.get(5)?,
                last_scanned: row.get(6)?,
            })
        },
    )
    .map_err(|e| e.to_string())
}

/// Removes a watched folder by ID.
pub fn delete_scan_folder(conn: &Connection, folder_id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM scan_folders WHERE id = ?1", params![folder_id])
        .map_err(|e| format!("Failed to remove watched folder: {e}"))?;
    Ok(())
}
