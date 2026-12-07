//! Thin Xero adapter connecting the standalone `achievement-watcher` module
//! to Xero's game launcher, SQLite database, and floating corner toast UI.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use achievement_watcher::{
    discover_achievement_files, discovered_target_id, ensure_local_achievement_file,
    target_game_id, AchievementMetadata, AchievementWatcher, DiscoveredSourceKind,
    ParsedAchievement as AwParsedAchievement, WatchTarget, WatcherConfig, WatcherEvent,
    WatcherMode,
};
use rusqlite::Connection;
use tauri::AppHandle;

use crate::achievements::{
    build_http_agent, detect_local_steam_app_id, discover_local_achievement_file,
    find_local_steam_cache_file, find_steam_root_from_path, load_achievements_from_file,
    lookup_steam_appid_by_title, read_local_steam_unlocked_titles, LoadedAchievementsBundle,
    ParsedAchievement,
};
use crate::assets::strip_verbatim_prefix;
use crate::db;
use crate::models::{
    AchievementUnlockNotice, GameAchievementsResponse, GameRecord, WatcherStatus,
};
use crate::watcher::show_achievement_toast;

/// Coordinates between Xero (`AppState`, SQLite, launcher, toast window) and the
/// isolated [`AchievementWatcher`] engine.
pub struct XeroAchievementBridge {
    watcher: Arc<AchievementWatcher>,
    db: Arc<Mutex<Connection>>,
    /// Watcher cache dir; generated `local_achievements/` files live under it.
    schema_cache_dir: PathBuf,
}

impl XeroAchievementBridge {
    /// Initializes the standalone watcher engine, subscribes to its typed events,
    /// registers existing watched paths from SQLite, and starts background monitoring.
    pub fn new(app: AppHandle, db: Arc<Mutex<Connection>>, app_data_dir: &Path) -> Self {
        let schema_cache_dir = app_data_dir.join("achievement-schema-cache");
        let config = WatcherConfig {
            mode: WatcherMode::AutoWhilePlaying,
            debounce_ms: 400,
            poll_interval_ms: 150,
            queue_interval_ms: 4500,
            steam_api_key: std::env::var("STEAM_WEB_API_KEY")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
            schema_cache_dir: Some(schema_cache_dir.clone()),
            language: "english".to_string(),
        };

        let watcher = Arc::new(AchievementWatcher::new(config));
        let db_for_events = Arc::clone(&db);
        let app_for_events = app;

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
                }

                show_achievement_toast(&app_for_events, &notice);
            }
            WatcherEvent::AchievementsSynced(sync) => {
                // Persist parsed items silently into SQLite without emitting extra popups.
                let base_game_id = target_game_id(&sync.target_id).to_string();
                if base_game_id.is_empty() || sync.achievements.is_empty() {
                    return;
                }
                let mapped: Vec<ParsedAchievement> = sync
                    .achievements
                    .into_iter()
                    .map(map_parsed_achievement)
                    .collect();
                if let Ok(conn) = db_for_events.lock() {
                    let _ = db::sync_watched_unlocks(&conn, &base_game_id, &mapped);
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
            schema_cache_dir,
        };

        if let Ok(conn) = bridge.db.lock() {
            if let Ok(games) = db::list_games(&conn) {
                for game in &games {
                    bridge.register_game(game);
                }
            }
        }

        bridge.watcher.start();
        bridge
    }

    /// Registers or refreshes a game's achievement watch target(s) in the standalone module.
    pub fn register_game(&self, game: &GameRecord) {
        if crate::goldberg_setup::is_goldberg_save_path(&game.achievement_file_path) {
            if let Some(app_id) = crate::goldberg_setup::app_id_from_save_path(
                &game.achievement_file_path,
            )
            .and_then(|id| id.parse::<u32>().ok())
            {
                let save_paths =
                    crate::goldberg_setup::goldberg_save_paths(&app_id.to_string());
                if !save_paths.is_empty() {
                    self.register_goldberg_sources(game, app_id, &save_paths);
                    return;
                }
            }
        }

        if let Some(target) = target_from_game(game) {
            self.watcher.add_watch_path(target);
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

    /// Removes the primary target (and, when known, the Goldberg/GSE extras)
    /// for a game after its original Steam API DLL has been restored.
    pub fn unregister_goldberg_sources(&self, game_id: &str, app_id: Option<u32>) {
        self.watcher.remove_watch_path(game_id);
        if let Some(app_id) = app_id {
            for path in crate::goldberg_setup::goldberg_save_paths(&app_id.to_string()) {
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
    fn register_discovered_sources(&self, game: &GameRecord, app_id: u32, game_dir: Option<&Path>) {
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

            self.watcher.add_watch_path(WatchTarget {
                id: discovered_target_id(&game.id, &source.path),
                game_title: game.title.clone(),
                steam_app_id: Some(app_id),
                path: source.path.clone(),
            });
        }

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

    /// Forwards a game launch from Xero's launcher to the watcher, auto-discovering
    /// a sibling local achievement file first if none has been linked yet.
    pub fn on_game_started(&self, game: &GameRecord) {
        let mut effective = game.clone();
        if effective.achievement_file_path.trim().is_empty() {
            if let Some(discovered) = discover_local_achievement_file(&effective.executable_path) {
                let path_str = discovered.to_string_lossy().to_string();
                if let Ok(conn) = self.db.lock() {
                    if let Ok(updated) =
                        db::set_game_achievement_file_path(&conn, &effective.id, &path_str)
                    {
                        effective = updated;
                    }
                }
            }
        }

        let target = target_from_game(&effective);
        self.watcher.notify_game_started(&effective.id, target);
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

    /// Loads achievements for `game_id`:
    /// 1. Adjacent/configured local achievement files
    /// 2. Steam achievements resolved via `achievement-watcher::SchemaResolver`
    ///    (local JSON cache -> optional Web API -> Steam Community HTML fallback)
    ///
    /// Preserves `"No Steam Achievements"` strictly for games where Steam actually
    /// reports an empty list — HTTP/parse failures surface as errors instead.
    pub fn load_game_achievements(
        &self,
        game_id: &str,
        allow_title_lookup: bool,
    ) -> Result<GameAchievementsResponse, String> {
        let target_game = {
            let conn = self
                .db
                .lock()
                .map_err(|_| "Database lock poisoned".to_string())?;
            db::get_game_by_id(&conn, game_id)?
        };

        let game_dir = Path::new(&target_game.executable_path).parent();
        let detected_app_id = detect_local_steam_app_id(&target_game.executable_path)
            .and_then(|(id, _)| id.parse::<u32>().ok());
        if let Some(app_id) = detected_app_id {
            self.register_discovered_sources(&target_game, app_id, game_dir);
        }

        let store_bundle = |bundle: &LoadedAchievementsBundle| -> Result<GameAchievementsResponse, String> {
            let conn = self
                .db
                .lock()
                .map_err(|_| "Database lock poisoned".to_string())?;
            let (game, achievements) = db::store_loaded_achievements(&conn, game_id, bundle)?;
            self.register_game(&game);
            Ok(GameAchievementsResponse { game, achievements })
        };

        // 1. Existing or adjacent local achievement file
        let local_file = if !target_game.achievement_file_path.trim().is_empty()
            && Path::new(target_game.achievement_file_path.trim()).is_file()
        {
            Some(PathBuf::from(target_game.achievement_file_path.trim()))
        } else {
            discover_local_achievement_file(&target_game.executable_path)
        };

        if let Some(ref found_file) = local_file {
            if let Ok(bundle) = load_achievements_from_file(&found_file.to_string_lossy()) {
                return store_bundle(&bundle);
            }
        }

        // 2. Non-PC / Emulator ROMs without a local file
        if target_game.emulator_id.is_some()
            || (!target_game.platform.trim().is_empty()
                && !target_game.platform.eq_ignore_ascii_case("pc"))
        {
            return store_bundle(&LoadedAchievementsBundle {
                status: "unsupported".to_string(),
                source: format!("{} (Console / ROM)", target_game.platform),
                steam_app_id: None,
                file_path: String::new(),
                achievements: Vec::new(),
            });
        }

        // 3. Determine Steam AppID locally or via title lookup
        let local_steam = detect_local_steam_app_id(&target_game.executable_path);
        let (appid, steam_root, source_label) = match local_steam {
            Some((id, root)) => (id, root, "Steam (Installed)".to_string()),
            None => {
                if !allow_title_lookup {
                    return store_bundle(&LoadedAchievementsBundle {
                        status: "unsupported".to_string(),
                        source: "PC Disc / Standalone EXE".to_string(),
                        steam_app_id: None,
                        file_path: String::new(),
                        achievements: Vec::new(),
                    });
                }
                let agent = build_http_agent()?;
                match lookup_steam_appid_by_title(&agent, &target_game.title) {
                    Some(id) => (
                        id,
                        find_steam_root_from_path(Path::new(&target_game.executable_path)),
                        "Steam Catalog".to_string(),
                    ),
                    None => {
                        return store_bundle(&LoadedAchievementsBundle {
                            status: "unsupported".to_string(),
                            source: "PC Disc / Standalone EXE".to_string(),
                            steam_app_id: None,
                            file_path: String::new(),
                            achievements: Vec::new(),
                        });
                    }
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
            self.register_discovered_sources(&target_game, appid_num, game_dir);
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
            return store_bundle(&LoadedAchievementsBundle {
                status: "unsupported".to_string(),
                source: "No Steam Achievements".to_string(),
                steam_app_id: Some(appid),
                file_path: steam_cache_path,
                achievements: Vec::new(),
            });
        }

        // Preserve an active Goldberg/GSE watch path if already configured on the game;
        // otherwise auto-create a human-editable tracking file next to the watcher cache.
        let existing_trimmed = target_game.achievement_file_path.trim();
        let tracking_path = if crate::goldberg_setup::is_goldberg_save_path(existing_trimmed) {
            existing_trimmed.to_string()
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

        let locally_unlocked = read_local_steam_unlocked_titles(steam_root.as_deref(), &appid);
        let achievements: Vec<ParsedAchievement> = schema_items
            .into_iter()
            .map(|meta| map_schema_item(meta, &locally_unlocked))
            .collect();

        store_bundle(&LoadedAchievementsBundle {
            status: "loaded".to_string(),
            source: source_label,
            steam_app_id: Some(appid),
            file_path: tracking_path,
            achievements,
        })
    }
}

fn map_schema_item(
    meta: AchievementMetadata,
    locally_unlocked: &std::collections::HashSet<String>,
) -> ParsedAchievement {
    let unlocked = locally_unlocked.contains(&meta.display_name.to_lowercase())
        || locally_unlocked.contains(&meta.api_name.to_lowercase());
    ParsedAchievement {
        api_name: meta.api_name,
        title: meta.display_name,
        description: meta.description.unwrap_or_default(),
        icon_url: meta.icon_url,
        unlocked,
        unlocked_at: None,
        rarity_percent: meta.global_percent.map(|p| p as f64),
    }
}

fn same_path(a: &Path, b: &Path) -> bool {
    a.to_string_lossy()
        .eq_ignore_ascii_case(&b.to_string_lossy())
}

fn target_from_game(game: &GameRecord) -> Option<WatchTarget> {
    let raw_path = game.achievement_file_path.trim();
    if raw_path.is_empty() {
        return None;
    }

    let steam_app_id = detect_local_steam_app_id(&game.executable_path)
        .and_then(|(app_id, _)| app_id.parse::<u32>().ok())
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
