//! SQLite persistence layer for Aurora Desk.
//!
//! The database lives in `%APPDATA%/AuroraDesk/library.db`. Submodules are grouped by
//! domain so each file stays focused:
//!
//! - `schema`       — AppData resolution, connection setup, migrations
//! - `seeds`        — one-time seed rows for a fresh database
//! - `games`        — game CRUD, playtime stats, artwork/title updates
//! - `emulators`    — emulator profile CRUD
//! - `categories`   — categories and game↔category links
//! - `scan_folders` — watched folder CRUD
//! - `achievements` — achievement rows, unlock syncing, unlock notices
//!
//! The public API stays flat (`crate::db::list_games`, `crate::db::init_database`, …)
//! so callers elsewhere in the crate keep using the same paths.

mod achievements;
mod categories;
mod emulators;
mod games;
mod scan_folders;
mod schema;
mod seeds;

#[cfg(test)]
mod tests;

pub use achievements::*;
pub use categories::*;
pub use emulators::*;
pub use games::*;
pub use scan_folders::*;
pub use schema::{init_database, resolve_aurora_data_dir};
