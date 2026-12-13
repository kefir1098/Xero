//! Thin Xero adapter connecting the standalone `achievement-watcher` module
//! to Xero's game launcher, SQLite database, and floating corner toast UI.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use achievement_watcher::{
    discover_achievement_files, discovered_target_id, ensure_local_achievement_file,
    target_game_id, AchievementMetadata, AchievementWatcher, DiscoveredSourceKind,
    ParsedAchievement as AwParsedAchievement, WatchTarget, WatcherConfig, WatcherEvent,
    WatcherMode,
};
use rusqlite::Connection;
use tauri::{AppHandle, Manager};

use crate::achievements::{
    detect_local_emu_config, detect_local_steam_app_id, discover_local_achievement_file,
    find_local_steam_cache_file, find_local_steam_stats_bin_files, find_steam_root_from_path,
    lookup_steam_appid_by_title, parse_achievement_file_for_import,
    read_local_steam_unlocked_titles, LoadedAchievementsBundle, ParsedAchievement,
};
use crate::assets::strip_verbatim_prefix;
use crate::cover_finder::build_http_agent;
use crate::db;
use crate::models::{
    AchievementUnlockNotice, GameAchievementsResponse, GameRecord, WatcherStatus,
};
use crate::watcher::show_achievement_toast;

/// Coordinates between Xero (`AppState`, SQLite, launcher, toast window) and the
/// isolated [`AchievementWatcher`] engine.
#[derive(Clone)]
pub struct XeroAchievementBridge {
    watcher: Arc<AchievementWatcher>,
    db: Arc<Mutex<Connection>>,
    app: AppHandle,
    /// Watcher cache dir; generated `local_achievements/` files live under it.
    schema_cache_dir: PathBuf,
    /// Tracks `(game_id, normalized api/title)` keys already popped or known at baseline
    /// so duplicate watchers (e.g. `UserGameStats_*.bin` in-game + `librarycache/*.json` on exit)
    /// never trigger duplicate corner popups.
    notified_unlocks: Arc<Mutex<HashSet<String>>>,
}

impl XeroAchievementBridge {
    /// Initializes the standalone watcher engine, subscribes to its typed events,
    /// registers existing watched paths from SQLite, and starts background monitoring.
    pub fn new(app: AppHandle, db: Arc<Mutex<Connection>>, app_data_dir: &Path) -> Self {
        let schema_cache_dir = app_data_dir.join("achievement-schema-cache");
        let config = WatcherConfig {
            mode: WatcherMode::AlwaysOn,
            debounce_ms: 0,
            poll_interval_ms: 75,
            queue_interval_ms: 3600,
            steam_api_key: std::env::var("STEAM_WEB_API_KEY")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
            schema_cache_dir: Some(schema_cache_dir.clone()),
            language: "english".to_string(),
        };

        let watcher = Arc::new(AchievementWatcher::new(config));
        let db_for_events = Arc::clone(&db);
        let app_for_events = app.clone();
        let schema_cache_dir_for_events = schema_cache_dir.clone();
        let notified_unlocks = Arc::new(Mutex::new(HashSet::new()));
        let notified_for_events = Arc::clone(&notified_unlocks);

        watcher.on_event(move |event| match event {
            WatcherEvent::AchievementUnlocked(ev) => {
                let base_game_id = target_game_id(&ev.target_id).to_string();
                let mut notice = AchievementUnlockNotice {
                    game_id: base_game_id.clone(),
                    game_title: ev.game_title.clone(),
                    achievement_title: ev.title.clone(),
                    description: ev.description.clone(),
                    icon_url: ev.icon_url.clone(),
                    unlocked_count: ev.unlocked_count as i64,
                    total_count: ev.total_count as i64,
                };

                // Sync real unlock into SQLite and always enrich notice from stored schema metadata
                // (even when `AchievementsSynced` already marked the row unlocked milliseconds earlier).
                if !ev.is_test && !base_game_id.is_empty() {
                    if let Ok(conn) = db_for_events.lock() {
                        let parsed_one = [ParsedAchievement {
                            api_name: ev.api_name.clone(),
                            title: ev.title.clone(),
                            description: ev.description.clone(),
                            icon_url: ev.icon_url.clone(),
                            unlocked: true,
                            unlocked_at: ev.unlocked_at.clone(),
                            rarity_percent: None,
                        }];
                        if let Ok((updated_game, notices)) =
                            db::sync_watched_unlocks(&conn, &base_game_id, &parsed_one)
                        {
                            if let Some(first) = notices.into_iter().next() {
                                notice = first;
                            } else {
                                notice.game_title = updated_game.title.clone();
                                notice.unlocked_count = updated_game.achievements_unlocked;
                                notice.total_count = updated_game.achievements_total;
                            }
                        }

                        if let Ok(Some(stored)) = db::find_game_achievement_metadata(
                            &conn,
                            &base_game_id,
                            &ev.api_name,
                            &ev.title,
                        ) {
                            if !stored.title.trim().is_empty() {
                                notice.achievement_title = stored.title;
                            }
                            if !stored.description.trim().is_empty() {
                                notice.description = stored.description;
                            }
                            if !stored.icon_url.trim().is_empty() {
                                notice.icon_url = stored.icon_url;
                            }
                        }
                    }

                    // Prevent duplicate corner popups when multiple files/formats observe the same unlock.
                    let dedup_keys = collect_unlock_dedup_keys(
                        &base_game_id,
                        &ev.api_name,
                        &notice.achievement_title,
                        &ev.title,
                    );
                    if !dedup_keys.is_empty() {
                        if let Ok(mut guard) = notified_for_events.lock() {
                            if dedup_keys.iter().any(|k| guard.contains(k)) {
                                return;
                            }
                            for key in dedup_keys {
                                guard.insert(key);
                            }
                        }
                    }
                }

                show_achievement_toast(&app_for_events, &notice);
            }
            WatcherEvent::AchievementsSynced(sync) => {
                // Persist parsed items silently into SQLite without emitting extra popups.
                // Also auto-promote placeholder `local_achievements/` paths once a real
                // emulator save file (e.g. CODEX `achievements.ini`) appears on disk.
                let base_game_id = target_game_id(&sync.target_id).to_string();
                if base_game_id.is_empty() {
                    return;
                }
                let mapped: Vec<ParsedAchievement> = sync
                    .achievements
                    .into_iter()
                    .map(map_parsed_achievement)
                    .collect();
                if let Ok(conn) = db_for_events.lock() {
                    if !sync.file_path.as_os_str().is_empty() {
                        let real_path = strip_verbatim_prefix(&sync.file_path);
                        if !is_under_local_achievements(&schema_cache_dir_for_events, &real_path) {
                            if let Ok(game) = db::get_game_by_id(&conn, &base_game_id) {
                                let cur = game.achievement_file_path.trim();
                                if cur.is_empty()
                                    || is_under_local_achievements(&schema_cache_dir_for_events, cur)
                                {
                                    let _ = db::set_game_achievement_file_path(
                                        &conn,
                                        &base_game_id,
                                        &real_path,
                                    );
                                }
                            }
                        }
                    }
                    if !mapped.is_empty() {
                        let _ = db::sync_watched_unlocks(&conn, &base_game_id, &mapped);
                    }
                }
            }
            WatcherEvent::WatcherError(err) => {
                eprintln!("[achievement-watcher] {}", err.message);
            }
        });

        // Pre-register any games that already point to an offline achievement file
        // (including both Goldberg/GSE save locations when Goldberg tracking is active).
        let bridge = Self {
            watcher,
            db,
            app,
            schema_cache_dir,
            notified_unlocks,
        };

        if let Ok(conn) = bridge.db.lock() {
            if let Ok(games) = db::list_games(&conn) {
                for game in &games {
                    bridge.record_game_unlocked_cache(&conn, &game.id);
                    bridge.register_game(game);
                }
            }
        }

        bridge.watcher.start();
        bridge
    }

    /// Re-seeds the in-memory unlock deduplication cache from SQLite for `game_id`.
    pub fn sync_unlocked_cache_for_game(&self, game_id: &str) {
        if let Ok(conn) = self.db.lock() {
            self.record_game_unlocked_cache(&conn, game_id);
        }
    }

    fn record_game_unlocked_cache(&self, conn: &Connection, game_id: &str) {
        let Ok(items) = db::list_game_achievements(conn, game_id) else {
            return;
        };
        let prefix = format!("{game_id}::");
        if let Ok(mut guard) = self.notified_unlocks.lock() {
            guard.retain(|k| !k.starts_with(&prefix));
            for item in items.into_iter().filter(|a| a.unlocked) {
                for key in collect_unlock_dedup_keys(game_id, &item.api_name, &item.title, "") {
                    guard.insert(key);
                }
            }
        }
    }

    /// Registers or refreshes a game's achievement watch target(s) in the standalone module.
    pub fn register_game(&self, game: &GameRecord) {
        self.register_game_with_live(game, false);
    }

    fn register_game_with_live(&self, game: &GameRecord, live: bool) {
        let add_target = |target: WatchTarget| {
            if live {
                self.watcher.add_live_watch_path(target);
            } else {
                self.watcher.add_watch_path(target);
            }
        };

        if let Some(target) = target_from_game(game) {
            add_target(target);
        }

        let emu_cfg = detect_local_emu_config(&game.executable_path);
        let app_id_str = (!game.steam_app_id.trim().is_empty())
            .then(|| game.steam_app_id.trim().to_string())
            .or_else(|| emu_cfg.as_ref().map(|cfg| cfg.app_id.clone()))
            .or_else(|| detect_local_steam_app_id(&game.executable_path).map(|(id, _)| id))
            .or_else(|| crate::goldberg_setup::app_id_from_save_path(&game.achievement_file_path));

        let game_dir = Path::new(&game.executable_path).parent();
        let steam_root = find_steam_root_from_path(Path::new(&game.executable_path));

        if let Some(ref id_str) = app_id_str {
            if let Ok(app_id_num) = id_str.parse::<u32>() {
                self.register_discovered_sources(game, app_id_num, game_dir, live);

                let user_name = emu_cfg.as_ref().and_then(|cfg| cfg.user_name.as_deref());
                let mut extra_paths = expected_emu_save_paths(id_str, user_name, game_dir);

                extra_paths.extend(find_local_steam_stats_bin_files(
                    steam_root.as_deref(),
                    id_str,
                ));
                if let Some(cache_file) =
                    find_local_steam_cache_file(steam_root.as_deref(), id_str)
                {
                    extra_paths.push(cache_file);
                }

                self.register_extra_watch_paths(game, app_id_num, &extra_paths, live);
                return;
            }
        }

        // Fallback when AppID is unknown: still watch local game-dir INI files if present/created.
        if let Some(dir) = game_dir {
            let local_candidates = [
                dir.join("achievements.ini"),
                dir.join("UserAchievements.ini"),
                dir.join("steam_settings").join("achievements.ini"),
                dir.join("Stats").join("achievements.ini"),
            ];
            for path in local_candidates {
                let target = WatchTarget {
                    id: discovered_target_id(&game.id, &path),
                    game_title: game.title.clone(),
                    steam_app_id: None,
                    path,
                };
                add_target(target);
            }
        }
    }

    fn register_extra_watch_paths(
        &self,
        game: &GameRecord,
        app_id: u32,
        paths: &[PathBuf],
        live: bool,
    ) {
        let primary = game.achievement_file_path.trim();
        let primary_path = if primary.is_empty() {
            None
        } else {
            Some(Path::new(primary))
        };

        for path in paths {
            if let Some(primary_path) = primary_path {
                if same_path(path, primary_path) {
                    continue;
                }
            }
            let target = WatchTarget {
                id: discovered_target_id(&game.id, path),
                game_title: game.title.clone(),
                steam_app_id: Some(app_id),
                path: path.clone(),
            };
            if live {
                self.watcher.add_live_watch_path(target);
            } else {
                self.watcher.add_watch_path(target);
            }
        }
    }

    /// Registers the Goldberg/GSE save files as watch targets for a game.
    ///
    /// The first path uses the plain game ID so unlock events map back to the
    /// SQLite record; remaining paths get stable namespaced IDs. Paths that do
    /// not exist yet are fine — the watcher resolves them once the game writes.
    pub fn register_goldberg_sources(&self, game: &GameRecord, app_id: u32, paths: &[PathBuf]) {
        for (index, path) in paths.iter().enumerate() {
            let id = if index == 0 {
                game.id.clone()
            } else {
                discovered_target_id(&game.id, path)
            };
            self.watcher.add_watch_path(WatchTarget {
                id,
                game_title: game.title.clone(),
                steam_app_id: Some(app_id),
                path: path.clone(),
            });
        }
    }

    /// Removes the primary target (and, when known, the Goldberg/GSE/CODEX extras)
    /// for a game after its original Steam API DLL has been restored.
    pub fn unregister_goldberg_sources(&self, game_id: &str, app_id: Option<u32>) {
        self.watcher.remove_watch_path(game_id);
        if let Some(app_id) = app_id {
            let app_id_str = app_id.to_string();
            for path in crate::goldberg_setup::goldberg_save_paths(&app_id_str)
                .into_iter()
                .chain(crate::goldberg_setup::codex_save_paths(&app_id_str, None))
            {
                self.watcher
                    .remove_watch_path(&discovered_target_id(game_id, &path));
            }
        }
    }

    /// Passively discovers known local achievement files for `game` and
    /// registers each unlock file as an additional watch target.
    ///
    /// The game's configured `achievement_file_path` is skipped to avoid
    /// duplicates; extra sources get a stable namespaced target ID so several
    /// files can be watched for one game. Missing paths are ignored silently by
    /// the discovery module.
    fn register_discovered_sources(
        &self,
        game: &GameRecord,
        app_id: u32,
        game_dir: Option<&Path>,
        live: bool,
    ) {
        let discovered = discover_achievement_files(&app_id.to_string(), game_dir);
        if discovered.is_empty() {
            return;
        }

        let primary = game.achievement_file_path.trim();
        let primary_path = if primary.is_empty() {
            None
        } else {
            Some(Path::new(primary))
        };

        for source in &discovered {
            if source.kind != DiscoveredSourceKind::UnlockFile {
                continue;
            }
            if let Some(primary_path) = primary_path {
                if same_path(&source.path, primary_path) {
                    continue;
                }
            }

            let target = WatchTarget {
                id: discovered_target_id(&game.id, &source.path),
                game_title: game.title.clone(),
                steam_app_id: Some(app_id),
                path: source.path.clone(),
            };
            if live {
                self.watcher.add_live_watch_path(target);
            } else {
                self.watcher.add_watch_path(target);
            }
        }

        if !live {
            let summary = discovered
                .iter()
                .map(|source| match source.kind {
                    DiscoveredSourceKind::Schema => {
                        format!("{} (schema, {})", source.path.display(), source.label)
                    }
                    DiscoveredSourceKind::UnlockFile => {
                        format!("{} ({})", source.path.display(), source.label)
                    }
                })
                .collect::<Vec<_>>()
                .join(", ");
            eprintln!(
                "[achievement-watcher] Auto-detected sources for \"{}\": {}",
                game.title, summary
            );
        }
    }

    /// Forwards a game launch from Xero's launcher to the watcher, auto-discovering
    /// a real local emulator achievement file first, pre-warming the toast overlay
    /// off the main thread, seeding unlock deduplication, and lazily loading schemas.
    pub fn on_game_started(&self, game: &GameRecord) {
        if self.app.get_webview_window("achievement-toast").is_none() {
            let app_clone = self.app.clone();
            std::thread::spawn(move || {
                crate::watcher::prewarm_toast_window(&app_clone);
            });
        }

        let mut effective = game.clone();
        if effective.achievement_file_path.trim().is_empty()
            || self.is_generated_local_tracking_path(&effective.achievement_file_path)
        {
            if let Some(discovered) = discover_local_achievement_file(&effective.executable_path) {
                let path_str = strip_verbatim_prefix(&discovered);
                if let Ok(conn) = self.db.lock() {
                    if let Ok(updated) =
                        db::set_game_achievement_file_path(&conn, &effective.id, &path_str)
                    {
                        effective = updated;
                    }
                }
            }
        }

        self.sync_unlocked_cache_for_game(&effective.id);
        self.register_game(&effective);
        let target = target_from_game(&effective);
        self.watcher.notify_game_started(&effective.id, target);

        if effective.achievement_status == "unloaded" {
            let bridge_clone = self.clone();
            let game_id = effective.id.clone();
            std::thread::spawn(move || {
                let _ = bridge_clone.load_game_achievements(&game_id, true);
                bridge_clone.refresh_active_game_sources(&game_id);
            });
        }
    }

    /// Re-discovers achievement save files while a game is running so newly created
    /// emulator `.ini`/`.json` files or Steam `.bin` caches are immediately monitored
    /// with an empty baseline (`add_live_watch_path`).
    pub fn refresh_active_game_sources(&self, game_id: &str) {
        let Ok(mut game) = self.with_db(|conn| db::get_game_by_id(conn, game_id)) else {
            return;
        };
        if game.achievement_file_path.trim().is_empty()
            || self.is_generated_local_tracking_path(&game.achievement_file_path)
        {
            if let Some(discovered) = discover_local_achievement_file(&game.executable_path) {
                let path_str = strip_verbatim_prefix(&discovered);
                if let Ok(conn) = self.db.lock() {
                    if let Ok(updated) =
                        db::set_game_achievement_file_path(&conn, &game.id, &path_str)
                    {
                        game = updated;
                    }
                }
            }
        }
        self.register_game_with_live(&game, true);
    }

    /// Forwards game session termination to the watcher.
    pub fn on_game_stopped(&self, game_id: &str) {
        self.watcher.notify_game_stopped(game_id);
    }

    /// Maps Xero UI mode values (`"always"` / `"running_only"` / `"off"`) to `WatcherMode`.
    pub fn set_mode_str(&self, mode: &str) -> WatcherStatus {
        let mapped = match mode {
            "always" => WatcherMode::AlwaysOn,
            "off" => WatcherMode::Manual,
            _ => WatcherMode::AutoWhilePlaying,
        };
        self.watcher.set_mode(mapped);
        self.status()
    }

    /// Converts the standalone module status snapshot into Xero's IPC `WatcherStatus`.
    pub fn status(&self) -> WatcherStatus {
        let snap = self.watcher.status();
        let mode_str = match snap.mode {
            WatcherMode::AlwaysOn => "always",
            WatcherMode::Manual => "off",
            WatcherMode::AutoWhilePlaying => "running_only",
        };
        WatcherStatus {
            mode: mode_str.to_string(),
            active: snap.active,
            watched_count: snap.watched_count,
        }
    }

    /// Routes Xero's "Test Popup" action through the standalone module's queue.
    pub fn trigger_test_unlock(&self, game_title: Option<String>) {
        self.watcher.trigger_test_unlock(game_title.as_deref());
    }

    fn with_db<T>(&self, f: impl FnOnce(&Connection) -> Result<T, String>) -> Result<T, String> {
        let conn = self.db.lock().map_err(|_| "Database lock poisoned".to_string())?;
        f(&conn)
    }

    fn is_generated_local_tracking_path(&self, path: &str) -> bool {
        is_under_local_achievements(&self.schema_cache_dir, path)
    }

    fn store_bundle_for_game(
        &self,
        game_id: &str,
        bundle: &LoadedAchievementsBundle,
    ) -> Result<GameAchievementsResponse, String> {
        let (game, achievements) = self.with_db(|conn| {
            let res = db::store_loaded_achievements(conn, game_id, bundle)?;
            self.record_game_unlocked_cache(conn, game_id);
            Ok(res)
        })?;
        self.register_game(&game);
        Ok(GameAchievementsResponse { game, achievements })
    }

    fn store_unsupported(
        &self,
        game_id: &str,
        source: String,
        steam_app_id: Option<String>,
        file_path: String,
    ) -> Result<GameAchievementsResponse, String> {
        self.store_bundle_for_game(
            game_id,
            &LoadedAchievementsBundle {
                status: "unsupported".to_string(),
                source,
                steam_app_id,
                file_path,
                achievements: Vec::new(),
            },
        )
    }

    fn resolve_and_store_tracker_with_schema(
        &self,
        game: &GameRecord,
        appid: &str,
        source: String,
        file_path: String,
        tracker_items: &[ParsedAchievement],
        register_sources: bool,
    ) -> Result<Option<GameAchievementsResponse>, String> {
        let Ok(appid_num) = appid.trim().parse::<u32>() else {
            return Ok(None);
        };
        let game_dir = Path::new(&game.executable_path).parent();
        if register_sources {
            self.register_discovered_sources(game, appid_num, game_dir, false);
        }
        let Ok(schema_items) =
            self.watcher.resolve_steam_schema_with_game_dir(appid_num, game_dir, false)
        else {
            return Ok(None);
        };
        if schema_items.is_empty() {
            return Ok(None);
        }
        let steam_root = find_steam_root_from_path(Path::new(&game.executable_path));
        let locally_unlocked = read_local_steam_unlocked_titles(steam_root.as_deref(), appid);
        let achievements = merge_unlocks_into_schema(schema_items, &locally_unlocked, tracker_items);
        self.store_bundle_for_game(
            &game.id,
            &LoadedAchievementsBundle {
                status: "loaded".to_string(),
                source,
                steam_app_id: Some(appid.to_string()),
                file_path,
                achievements,
            },
        )
        .map(Some)
    }

    pub fn import_achievements_from_file(
        &self,
        game_id: &str,
        file_path: &str,
    ) -> Result<GameAchievementsResponse, String> {
        let parsed = parse_achievement_file_for_import(file_path)?;

        let (target_game, existing_items) = self.with_db(|conn| {
            Ok((
                db::get_game_by_id(conn, game_id)?,
                db::list_game_achievements(conn, game_id)?,
            ))
        })?;

        if parsed.is_unlock_tracker && !existing_items.is_empty() {
            let (updated_game, achievements) = self.with_db(|conn| {
                if !parsed.achievements.is_empty() {
                    let _ = db::sync_watched_unlocks(conn, game_id, &parsed.achievements)?;
                }
                let game = db::set_game_achievement_file_path(conn, game_id, &parsed.clean_path)?;
                let achievements = db::list_game_achievements(conn, game_id)?;
                self.record_game_unlocked_cache(conn, game_id);
                Ok((game, achievements))
            })?;
            self.register_game(&updated_game);
            return Ok(GameAchievementsResponse { game: updated_game, achievements });
        }

        let source = format!("Local File ({})", parsed.file_name);
        if parsed.is_unlock_tracker {
            let is_pc = target_game.emulator_id.is_none()
                && (target_game.platform.trim().is_empty()
                    || target_game.platform.eq_ignore_ascii_case("pc"));

            let resolved_appid = crate::goldberg_setup::app_id_from_save_path(&parsed.clean_path)
                .or_else(|| detect_local_steam_app_id(&target_game.executable_path).map(|(id, _)| id))
                .or_else(|| {
                    is_pc
                        .then(|| build_http_agent().ok())
                        .flatten()
                        .and_then(|agent| lookup_steam_appid_by_title(&agent, &target_game.title))
                });

            if let Some(ref appid) = resolved_appid {
                if let Some(resp) = self.resolve_and_store_tracker_with_schema(
                    &target_game,
                    appid,
                    source.clone(),
                    parsed.clean_path.clone(),
                    &parsed.achievements,
                    true,
                )? {
                    return Ok(resp);
                }
            }

            if !parsed.achievements.is_empty() {
                return self.store_bundle_for_game(
                    game_id,
                    &LoadedAchievementsBundle {
                        status: "loaded".to_string(),
                        source,
                        steam_app_id: resolved_appid,
                        file_path: parsed.clean_path,
                        achievements: parsed.achievements,
                    },
                );
            }

            let updated_game = self.with_db(|conn| {
                db::set_game_achievement_file_path(conn, game_id, &parsed.clean_path)
            })?;
            self.register_game(&updated_game);
            return Ok(GameAchievementsResponse { game: updated_game, achievements: Vec::new() });
        }

        self.store_bundle_for_game(
            game_id,
            &LoadedAchievementsBundle {
                status: "loaded".to_string(),
                source,
                steam_app_id: None,
                file_path: parsed.clean_path,
                achievements: parsed.achievements,
            },
        )
    }

    pub fn load_game_achievements(
        &self,
        game_id: &str,
        allow_title_lookup: bool,
    ) -> Result<GameAchievementsResponse, String> {
        let target_game = self.with_db(|conn| db::get_game_by_id(conn, game_id))?;

        let game_dir = Path::new(&target_game.executable_path).parent();
        let detected_app_id = detect_local_steam_app_id(&target_game.executable_path)
            .and_then(|(id, _)| id.parse::<u32>().ok());
        if let Some(app_id) = detected_app_id {
            self.register_discovered_sources(&target_game, app_id, game_dir, false);
        }

        let existing_trimmed = target_game.achievement_file_path.trim();
        let existing_non_generated = (!existing_trimmed.is_empty()
            && !self.is_generated_local_tracking_path(existing_trimmed))
        .then(|| existing_trimmed.to_string());

        let local_file = existing_non_generated
            .as_ref()
            .map(PathBuf::from)
            .filter(|p| p.is_file())
            .or_else(|| discover_local_achievement_file(&target_game.executable_path));

        let mut linked_tracker: Option<(String, String, Vec<ParsedAchievement>)> = None;
        if let Some(ref found_file) = local_file {
            if let Ok(parsed) = parse_achievement_file_for_import(&found_file.to_string_lossy()) {
                if !parsed.is_unlock_tracker {
                    return self.store_bundle_for_game(
                        game_id,
                        &LoadedAchievementsBundle {
                            status: "loaded".to_string(),
                            source: format!("Local File ({})", parsed.file_name),
                            steam_app_id: None,
                            file_path: parsed.clean_path,
                            achievements: parsed.achievements,
                        },
                    );
                }
                linked_tracker = Some((parsed.clean_path, parsed.file_name, parsed.achievements));
            }
        }

        let preserved_path = existing_non_generated
            .clone()
            .or_else(|| linked_tracker.as_ref().map(|(p, _, _)| p.clone()));

        let fallback_tracker_or_unsupported =
            |tracker: Option<(String, String, Vec<ParsedAchievement>)>, unsupported_source: String| {
                if let Some((path, fname, items)) = tracker {
                    if !items.is_empty() {
                        return self.store_bundle_for_game(
                            game_id,
                            &LoadedAchievementsBundle {
                                status: "loaded".to_string(),
                                source: format!("Local File ({fname})"),
                                steam_app_id: None,
                                file_path: path,
                                achievements: items,
                            },
                        );
                    }
                }
                self.store_unsupported(
                    game_id,
                    unsupported_source,
                    None,
                    preserved_path.clone().unwrap_or_default(),
                )
            };

        if target_game.emulator_id.is_some()
            || (!target_game.platform.trim().is_empty()
                && !target_game.platform.eq_ignore_ascii_case("pc"))
        {
            return fallback_tracker_or_unsupported(
                linked_tracker,
                format!("{} (Console / ROM)", target_game.platform),
            );
        }

        let exe_steam_root = || find_steam_root_from_path(Path::new(&target_game.executable_path));
        let (appid, steam_root, source_label) =
            if let Some((id, root)) = detect_local_steam_app_id(&target_game.executable_path) {
                (id, root, "Steam (Installed)".to_string())
            } else if let Some(id) = preserved_path
                .as_deref()
                .and_then(crate::goldberg_setup::app_id_from_save_path)
            {
                (id, exe_steam_root(), "Steam Catalog".to_string())
            } else if !allow_title_lookup {
                return fallback_tracker_or_unsupported(
                    linked_tracker,
                    "PC Disc / Standalone EXE".to_string(),
                );
            } else {
                let agent = build_http_agent()?;
                match lookup_steam_appid_by_title(&agent, &target_game.title) {
                    Some(id) => (id, exe_steam_root(), "Steam Catalog".to_string()),
                    None => {
                        return fallback_tracker_or_unsupported(
                            linked_tracker,
                            "PC Disc / Standalone EXE".to_string(),
                        );
                    }
                }
            };

        let appid_num = appid
            .trim()
            .parse::<u32>()
            .map_err(|_| format!("Invalid Steam AppID '{appid}'"))?;

        // Title-lookup path: the AppID was not known via the executable, so the
        // initial discovery pass was skipped. Run it now that we know the ID.
        if detected_app_id != Some(appid_num) {
            self.register_discovered_sources(&target_game, appid_num, game_dir, false);
        }

        // 4. Resolve schema via standalone watcher, preferring a game-local
        //    steam_settings/achievements.json schema before any network source.
        let schema_items = self
            .watcher
            .resolve_steam_schema_with_game_dir(appid_num, game_dir, false)
            .map_err(|err| format!("Could not load Steam achievements (AppID {appid}): {err}"))?;

        let steam_cache_path = find_local_steam_cache_file(steam_root.as_deref(), &appid)
            .map(|p| strip_verbatim_prefix(&p))
            .unwrap_or_default();

        if schema_items.is_empty() {
            return self.store_bundle_for_game(
                game_id,
                &LoadedAchievementsBundle {
                    status: "unsupported".to_string(),
                    source: "No Steam Achievements".to_string(),
                    steam_app_id: Some(appid),
                    file_path: preserved_path.unwrap_or(steam_cache_path),
                    achievements: Vec::new(),
                },
            );
        }

        // Preserve any real user-linked or auto-discovered tracker path (Goldberg/GSE,
        // CODEX/RUNE/OnlineFix/EMPRESS achievements.ini, etc.) instead of replacing it
        // with a dummy `local_achievements/` file.
        let tracking_path = if let Some(existing_real) = preserved_path {
            existing_real
        } else if let Some(discovered_unlock) = discover_achievement_files(&appid, game_dir)
            .into_iter()
            .find(|src| src.kind == DiscoveredSourceKind::UnlockFile)
        {
            strip_verbatim_prefix(&discovered_unlock.path)
        } else {
            match ensure_local_achievement_file(
                &self.schema_cache_dir,
                &target_game.title,
                &schema_items,
            ) {
                Ok(path) => {
                    let display = strip_verbatim_prefix(&path);
                    eprintln!(
                        "[achievement-watcher] Local achievement file for \"{}\": {}",
                        target_game.title, display
                    );
                    display
                }
                Err(err) => {
                    eprintln!(
                        "[achievement-watcher] Could not create local achievement file for \"{}\": {err}",
                        target_game.title
                    );
                    steam_cache_path
                }
            }
        };

        let tracker_items = if let Some((_, _, items)) = linked_tracker {
            items
        } else if !self.is_generated_local_tracking_path(&tracking_path)
            && Path::new(&tracking_path).is_file()
        {
            parse_achievement_file_for_import(&tracking_path)
                .map(|p| p.achievements)
                .unwrap_or_default()
        } else {
            Vec::new()
        };

        let locally_unlocked = read_local_steam_unlocked_titles(steam_root.as_deref(), &appid);
        let achievements =
            merge_unlocks_into_schema(schema_items, &locally_unlocked, &tracker_items);

        self.store_bundle_for_game(
            game_id,
            &LoadedAchievementsBundle {
                status: "loaded".to_string(),
                source: source_label,
                steam_app_id: Some(appid),
                file_path: tracking_path,
                achievements,
            },
        )
    }
}

fn normalize_key(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .collect()
}

fn merge_unlocks_into_schema(
    schema_items: Vec<AchievementMetadata>,
    locally_unlocked: &HashSet<String>,
    tracker_items: &[ParsedAchievement],
) -> Vec<ParsedAchievement> {
    let mut tracker_unlocked: HashMap<String, Option<String>> = HashMap::new();
    for item in tracker_items {
        if !item.unlocked {
            continue;
        }
        for key in [
            item.api_name.trim().to_ascii_lowercase(),
            item.title.trim().to_ascii_lowercase(),
            normalize_key(&item.api_name),
            normalize_key(&item.title),
        ] {
            if !key.is_empty() {
                tracker_unlocked
                    .entry(key)
                    .or_insert_with(|| item.unlocked_at.clone());
            }
        }
    }

    schema_items
        .into_iter()
        .map(|meta| {
            let api_lower = meta.api_name.trim().to_ascii_lowercase();
            let title_lower = meta.display_name.trim().to_ascii_lowercase();
            let api_norm = normalize_key(&meta.api_name);
            let title_norm = normalize_key(&meta.display_name);

            let tracker_match = tracker_unlocked
                .get(&api_lower)
                .or_else(|| tracker_unlocked.get(&title_lower))
                .or_else(|| (!api_norm.is_empty()).then(|| tracker_unlocked.get(&api_norm)).flatten())
                .or_else(|| {
                    (!title_norm.is_empty())
                        .then(|| tracker_unlocked.get(&title_norm))
                        .flatten()
                });

            let unlocked = tracker_match.is_some()
                || locally_unlocked.contains(&title_lower)
                || locally_unlocked.contains(&api_lower);
            let unlocked_at = tracker_match.and_then(|ts| ts.clone());

            ParsedAchievement {
                api_name: meta.api_name,
                title: meta.display_name,
                description: meta.description.unwrap_or_default(),
                icon_url: meta.icon_url,
                unlocked,
                unlocked_at,
                rarity_percent: meta.global_percent.map(|p| p as f64),
            }
        })
        .collect()
}

fn is_under_local_achievements(schema_cache_dir: &Path, path: &str) -> bool {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return false;
    }
    let generated_root = strip_verbatim_prefix(&schema_cache_dir.join("local_achievements"))
        .replace('/', "\\")
        .to_ascii_lowercase();
    let root_trimmed = generated_root.trim_end_matches('\\');
    let candidate = strip_verbatim_prefix(Path::new(trimmed))
        .replace('/', "\\")
        .to_ascii_lowercase();
    let prefix = format!("{root_trimmed}\\");
    candidate == root_trimmed || candidate.starts_with(&prefix)
}

fn same_path(a: &Path, b: &Path) -> bool {
    a.to_string_lossy()
        .eq_ignore_ascii_case(&b.to_string_lossy())
}

fn collect_unlock_dedup_keys(
    game_id: &str,
    api_name: &str,
    title: &str,
    fallback_title: &str,
) -> Vec<String> {
    let mut keys = Vec::new();
    let api_norm = normalize_key(api_name);
    if !api_norm.is_empty() {
        keys.push(format!("{game_id}::api::{api_norm}"));
    }
    for t in [title, fallback_title] {
        let t_norm = normalize_key(t);
        if !t_norm.is_empty() {
            let k = format!("{game_id}::title::{t_norm}");
            if !keys.contains(&k) {
                keys.push(k);
            }
        }
    }
    keys
}

fn expected_emu_save_paths(
    app_id: &str,
    user_name: Option<&str>,
    game_dir: Option<&Path>,
) -> Vec<PathBuf> {
    let mut paths = crate::goldberg_setup::goldberg_save_paths(app_id);
    paths.extend(crate::goldberg_setup::codex_save_paths(app_id, user_name));

    let public = std::env::var_os("PUBLIC").map(PathBuf::from);
    let appdata = std::env::var_os("APPDATA").map(PathBuf::from);
    let programdata = std::env::var_os("PROGRAMDATA").map(PathBuf::from);
    let userprofile = std::env::var_os("USERPROFILE").map(PathBuf::from);
    let localappdata = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);

    if let Some(ref public_dir) = public {
        let online_fix = public_dir.join("Documents").join("OnlineFix").join(app_id);
        paths.push(online_fix.join("Stats").join("Achievements.ini"));
        paths.push(online_fix.join("Achievements.ini"));
    }

    if let Some(ref appdata_dir) = appdata {
        paths.push(
            appdata_dir
                .join("EMPRESS")
                .join(app_id)
                .join("remote")
                .join(app_id)
                .join("achievements.ini"),
        );
        paths.push(appdata_dir.join("EMPRESS").join(app_id).join("achievements.ini"));
        paths.push(
            appdata_dir
                .join("SmartSteamEmu")
                .join(app_id)
                .join("achievements.ini"),
        );
    }

    let steam_roots: Vec<PathBuf> = [
        public.map(|p| p.join("Documents").join("Steam")),
        appdata.map(|p| p.join("Steam")),
        programdata.map(|p| p.join("Steam")),
        userprofile.map(|p| p.join("Documents").join("Steam")),
        localappdata.map(|p| p.join("Steam")),
    ]
    .into_iter()
    .flatten()
    .collect();

    for root in steam_roots {
        for sub in ["RUNE", "TENOKE", "FLT", "SmartSteamEmu", "OnlineFix", "EMPRESS", "ALI213"] {
            let app_dir = root.join(sub).join(app_id);
            paths.push(app_dir.join("achievements.ini"));
            paths.push(app_dir.join("remote").join("achievements.ini"));
            paths.push(app_dir.join("stats").join("achievements.ini"));
        }
    }

    if let Some(dir) = game_dir {
        paths.push(dir.join("achievements.ini"));
        paths.push(dir.join("UserAchievements.ini"));
        paths.push(dir.join("steam_settings").join("achievements.ini"));
        paths.push(dir.join("Stats").join("achievements.ini"));
    }

    paths
}

fn target_from_game(game: &GameRecord) -> Option<WatchTarget> {
    let raw_path = game.achievement_file_path.trim();
    if raw_path.is_empty() {
        return None;
    }

    let steam_app_id = (!game.steam_app_id.trim().is_empty())
        .then(|| game.steam_app_id.trim().parse::<u32>().ok())
        .flatten()
        .or_else(|| {
            detect_local_steam_app_id(&game.executable_path)
                .and_then(|(app_id, _)| app_id.parse::<u32>().ok())
        })
        .or_else(|| {
            crate::goldberg_setup::app_id_from_save_path(raw_path)
                .and_then(|id| id.parse::<u32>().ok())
        });

    Some(WatchTarget {
        id: game.id.clone(),
        game_title: game.title.clone(),
        steam_app_id,
        path: PathBuf::from(raw_path),
    })
}

fn map_parsed_achievement(item: AwParsedAchievement) -> ParsedAchievement {
    let title = item.title.unwrap_or_else(|| item.api_name.clone());
    ParsedAchievement {
        api_name: item.api_name,
        title,
        description: item.description.unwrap_or_default(),
        icon_url: item.icon_url.unwrap_or_default(),
        unlocked: item.unlocked,
        unlocked_at: item.unlocked_at,
        rarity_percent: None,
    }
}
