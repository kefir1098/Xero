//! One-time seed data inserted into a fresh database.

use rusqlite::{params, Connection};
use uuid::Uuid;

/// Inserts the built-in emulator profiles (RetroArch, Dolphin, PCSX2, …) when the
/// `emulators` table is empty.
pub(super) fn seed_default_emulators(conn: &Connection) -> Result<(), String> {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM emulators", [], |row| row.get(0))
        .map_err(|e| format!("Failed to check emulators count: {e}"))?;

    if count > 0 {
        return Ok(());
    }

    let presets = [
        (
            "preset-retroarch",
            "RetroArch",
            "Multi-System",
            "-f \"{rom}\"",
            ".zip,.sfc,.smc,.nes,.gba,.gbc,.gb,.md,.gen,.n64,.z64,.v64,.nds,.cue,.pce",
        ),
        (
            "preset-dolphin",
            "Dolphin",
            "GameCube / Wii",
            "-b -e \"{rom}\"",
            ".rvz,.gcz,.wbfs,.wad,.dol",
        ),
        (
            "preset-pcsx2",
            "PCSX2",
            "PlayStation 2",
            "-batch -fullscreen \"{rom}\"",
            ".iso,.chd,.cso,.gz",
        ),
        (
            "preset-rpcs3",
            "RPCS3",
            "PlayStation 3",
            "--no-gui \"{rom}\"",
            ".bin,.pkg",
        ),
        (
            "preset-ppsspp",
            "PPSSPP",
            "PSP",
            "--fullscreen \"{rom}\"",
            ".pbp,.cso,.iso",
        ),
        (
            "preset-xenia",
            "Xenia",
            "Xbox 360",
            "--fullscreen \"{rom}\"",
            ".xex,.xiso,.zar",
        ),
        (
            "preset-cemu",
            "Cemu",
            "Wii U",
            "-f -g \"{rom}\"",
            ".wua,.wud,.wux,.rpx",
        ),
    ];

    for (id, name, platform, args_template, extensions) in presets {
        conn.execute(
            "INSERT INTO emulators (id, name, platform, executable_path, args_template, extensions, is_preset)
             VALUES (?1, ?2, ?3, '', ?4, ?5, 1)",
            params![id, name, platform, args_template, extensions],
        )
        .map_err(|e| format!("Failed to seed emulator preset {name}: {e}"))?;
    }

    Ok(())
}

/// Inserts the starter categories (Co-op, RPGs, Backlog) when none exist.
pub(super) fn seed_starter_categories(conn: &Connection) -> Result<(), String> {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM categories", [], |row| row.get(0))
        .map_err(|e| format!("Failed to check categories count: {e}"))?;

    if count > 0 {
        return Ok(());
    }

    let starters = [("Co-op", 0), ("RPGs", 1), ("Backlog", 2)];
    for (name, order) in starters {
        conn.execute(
            "INSERT INTO categories (id, name, sort_order) VALUES (?1, ?2, ?3)",
            params![Uuid::new_v4().to_string(), name, order],
        )
        .map_err(|e| format!("Failed to seed category {name}: {e}"))?;
    }

    Ok(())
}
