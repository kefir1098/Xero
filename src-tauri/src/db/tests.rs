//! Integration-style tests for schema initialization, CRUD, and playtime tracking.

use std::env;
use std::fs;

use uuid::Uuid;

use crate::models::UpsertGamePayload;

use super::{
    delete_game, init_database, list_categories, list_emulators, list_games, record_game_session,
    toggle_favorite, upsert_game,
};

#[test]
fn initializes_sqlite_schema_presets_and_game_crud() {
    let temp_dir = env::temp_dir().join(format!("aurora_desk_test_{}", Uuid::new_v4()));
    fs::create_dir_all(&temp_dir).unwrap();

    let conn = init_database(&temp_dir).expect("Database should initialize");
    let emus = list_emulators(&conn).expect("Should list preset emulators");
    assert!(emus.len() >= 7, "Expected 7 pre-seeded emulator presets");

    let cats = list_categories(&conn).expect("Should list starter categories");
    assert_eq!(cats.len(), 3);

    let created = upsert_game(
        &conn,
        &temp_dir,
        UpsertGamePayload {
            id: None,
            title: "Halo 3".to_string(),
            platform: "Xbox 360".to_string(),
            emulator_id: Some("preset-xenia".to_string()),
            executable_path: "D:\\ROMs\\Xbox360\\Halo 3.iso".to_string(),
            working_dir: String::new(),
            launch_args: String::new(),
            description: "Finish the Fight.".to_string(),
            release_year: Some(2007),
            genre: "FPS".to_string(),
            cover_path: String::new(),
            banner_path: String::new(),
            is_favorite: false,
            category_ids: vec![cats[0].id.clone()],
        },
    )
    .expect("Should insert game");

    assert_eq!(created.title, "Halo 3");
    assert!(!created.is_favorite);
    assert_eq!(created.category_ids.len(), 1);

    let toggled = toggle_favorite(&conn, &created.id).expect("Should toggle favorite");
    assert!(toggled.is_favorite);

    let after_session =
        record_game_session(&conn, &created.id, 1800).expect("Should record playtime");
    assert_eq!(after_session.playtime_seconds, 1800);
    assert!(after_session.last_played.is_some());

    delete_game(&conn, &created.id).expect("Should delete game");
    assert!(list_games(&conn).unwrap().is_empty());

    let _ = fs::remove_dir_all(&temp_dir);
}
