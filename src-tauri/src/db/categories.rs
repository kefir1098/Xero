//! Categories and the game↔category join table.

use rusqlite::{params, Connection};
use uuid::Uuid;

use crate::models::Category;

/// Lists categories ordered by their manual sort order, then name.
pub fn list_categories(conn: &Connection) -> Result<Vec<Category>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, sort_order FROM categories ORDER BY sort_order ASC, name COLLATE NOCASE ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                sort_order: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

/// Creates a category at the end of the current sort order.
pub fn create_category(conn: &Connection, name: &str) -> Result<Category, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Category name cannot be empty.".to_string());
    }
    let next_order: i32 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM categories",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO categories (id, name, sort_order) VALUES (?1, ?2, ?3)",
        params![id, trimmed, next_order],
    )
    .map_err(|e| format!("Could not create category '{trimmed}': {e}"))?;

    Ok(Category {
        id,
        name: trimmed.to_string(),
        sort_order: next_order,
    })
}

/// Deletes a category (cascading to its game links).
pub fn delete_category(conn: &Connection, category_id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM categories WHERE id = ?1", params![category_id])
        .map_err(|e| format!("Failed to delete category: {e}"))?;
    Ok(())
}

/// Replaces the full set of categories assigned to a game.
pub fn set_game_categories(
    conn: &Connection,
    game_id: &str,
    category_ids: &[String],
) -> Result<(), String> {
    conn.execute(
        "DELETE FROM game_categories WHERE game_id = ?1",
        params![game_id],
    )
    .map_err(|e| format!("Failed to clear game categories: {e}"))?;

    for cat_id in category_ids {
        let trimmed = cat_id.trim();
        if !trimmed.is_empty() {
            let _ = conn.execute(
                "INSERT OR IGNORE INTO game_categories (game_id, category_id) VALUES (?1, ?2)",
                params![game_id, trimmed],
            );
        }
    }
    Ok(())
}
