//! Integration-style tests for schema initialization, CRUD, and playtime tracking.

use std::env;
use std::fs;

use uuid::Uuid;

use crate::achievements::{LoadedAchievementsBundle, ParsedAchievement};
use crate::models::UpsertGamePayload;

use super::{
    delete_game, find_game_achievement_metadata, init_database, list_categories, list_emulators,
    list_games, record_game_session, store_loaded_achievements, sync_watched_unlocks,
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

#[test]
fn resolves_stored_achievement_metadata_after_watched_sync() {
    let temp_dir = env::temp_dir().join(format!("aurora_desk_ach_meta_{}", Uuid::new_v4()));
    fs::create_dir_all(&temp_dir).unwrap();

    let conn = init_database(&temp_dir).expect("Database should initialize");
    let game = upsert_game(
        &conn,
        &temp_dir,
        UpsertGamePayload {
            id: None,
            title: "Elden Ring".to_string(),
            platform: "PC".to_string(),
            emulator_id: None,
            executable_path: "D:\\Games\\Elden Ring\\eldenring.exe".to_string(),
            working_dir: String::new(),
            launch_args: String::new(),
            description: String::new(),
            release_year: Some(2022),
            genre: "Action RPG".to_string(),
            cover_path: String::new(),
            banner_path: String::new(),
            is_favorite: false,
            category_ids: Vec::new(),
        },
    )
    .expect("Should create game");

    store_loaded_achievements(
        &conn,
        &game.id,
        &LoadedAchievementsBundle {
            status: "loaded".to_string(),
            source: "Steam Catalog".to_string(),
            steam_app_id: Some("1245620".to_string()),
            file_path: String::new(),
            achievements: vec![ParsedAchievement {
                api_name: "ACH_ROUNDTABLE_HOLD".to_string(),
                title: "Roundtable Hold".to_string(),
                description: "Arrived at Roundtable Hold".to_string(),
                icon_url: "https://cdn.example/roundtable.jpg".to_string(),
                unlocked: false,
                unlocked_at: None,
                rarity_percent: Some(74.8),
            }],
        },
    )
    .expect("Should store schema rows");

    // Simulate `AchievementsSynced` marking the row unlocked in SQLite first.
    let synced_unlock = ParsedAchievement {
        api_name: "ACH_ROUNDTABLE_HOLD".to_string(),
        title: "ACH_ROUNDTABLE_HOLD".to_string(),
        description: String::new(),
        icon_url: String::new(),
        unlocked: true,
        unlocked_at: None,
        rarity_percent: None,
    };
    let (_, first_notices) =
        sync_watched_unlocks(&conn, &game.id, &[synced_unlock.clone()]).expect("Sync should succeed");
    assert_eq!(first_notices.len(), 1);
    assert_eq!(first_notices[0].achievement_title, "Roundtable Hold");

    // Subsequent lookup (simulating `AchievementUnlocked` arriving right after `AchievementsSynced`)
    // must still recover the rich title, description, and icon URL using only raw `api_name`.
    let (_, second_notices) =
        sync_watched_unlocks(&conn, &game.id, &[synced_unlock]).expect("Second sync should succeed");
    assert!(second_notices.is_empty());

    let meta = find_game_achievement_metadata(&conn, &game.id, "ACH_ROUNDTABLE_HOLD", "ach_roundtable_hold")
        .expect("Lookup should succeed")
        .expect("Stored achievement metadata should be found");
    assert_eq!(meta.title, "Roundtable Hold");
    assert_eq!(meta.description, "Arrived at Roundtable Hold");
    assert_eq!(meta.icon_url, "https://cdn.example/roundtable.jpg");
    assert!(meta.unlocked);

    let _ = fs::remove_dir_all(&temp_dir);
}
