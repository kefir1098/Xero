//! Standalone, passive achievement watcher module.
//!
//! Zero UI or launcher dependencies: registers local file/directory watch
//! targets, debounces writes (`300–500 ms`), tracks silent baselines + diffs,
//! enriches metadata via the official Steam Web API (`GetSchemaForGame/v2`)
//! with an offline JSON cache, and emits serialized events via a spaced queue.

pub mod diff;
pub mod discovery;
pub mod local_file;
pub mod parsers;
pub mod queue;
pub mod schema;
pub mod types;
mod watcher;

use std::path::Path;
use std::sync::Arc;

use chrono::Utc;

pub use crate::parsers::{AchievementParser, ParserRegistry};
pub use crate::discovery::{
    discover_achievement_files, discovered_target_id, target_game_id, DiscoveredSource,
    DiscoveredSourceKind,
};
pub use crate::local_file::{ensure_local_achievement_file, slugify_game_name};
pub use crate::schema::SchemaResolver;
pub use crate::types::{
    AchievementMetadata, AchievementSnapshot, AchievementsSyncedEvent, ParsedAchievement,
    SchemaError, UnlockedAchievementEvent, WatchTarget, WatcherConfig, WatcherErrorEvent,
    WatcherEvent, WatcherMode, WatcherStatusSnapshot,
};

use crate::watcher::WatcherRuntime;

/// Main public entry point for the standalone achievement watcher.
pub struct AchievementWatcher {
    runtime: WatcherRuntime,
}

impl AchievementWatcher {
    /// Creates a new watcher with the built-in JSON/INI/CSV parser registry.
    pub fn new(config: WatcherConfig) -> Self {
        Self::with_parsers(config, ParserRegistry::with_defaults())
    }

    /// Creates a watcher using a customized [`ParserRegistry`].
    pub fn with_parsers(config: WatcherConfig, parsers: ParserRegistry) -> Self {
        let schema = SchemaResolver::new(
            config.steam_api_key.clone(),
            config.schema_cache_dir.clone(),
            config.language.clone(),
        );
        Self {
            runtime: WatcherRuntime::new(config, parsers, schema),
        }
    }

    /// Starts the notification queue and passive filesystem watcher thread.
    pub fn start(&self) {
        self.runtime.start();
    }

    /// Cleanly stops the watcher thread and notification queue.
    pub fn stop(&self) {
        self.runtime.stop();
    }

    /// Registers or updates a file/directory target for monitoring.
    pub fn add_watch_path(&self, target: WatchTarget) {
        let (lock, cv) = &**self.runtime.shared();
        if let Ok(mut guard) = lock.lock() {
            guard.targets.insert(target.id.clone(), target);
            cv.notify_all();
        }
    }

    /// Registers a watch target discovered while a game is already running.
    ///
    /// Pre-initializes an empty baseline if the target wasn't tracked yet so
    /// even an achievement file created mid-session with an immediate unlock
    /// fires `AchievementUnlocked` right away instead of being absorbed as a
    /// silent baseline.
    pub fn add_live_watch_path(&self, target: WatchTarget) {
        let (lock, cv) = &**self.runtime.shared();
        if let Ok(mut guard) = lock.lock() {
            guard.ensure_empty_baseline(&target.id);
            guard.targets.insert(target.id.clone(), target);
            cv.notify_all();
        }
    }

    /// Removes a watch target and clears its cached diff state.
    pub fn remove_watch_path(&self, target_id: &str) {
        self.runtime.clear_target_state(target_id);
        self.runtime.wake();
    }

    /// Switches between [`WatcherMode::AutoWhilePlaying`], [`WatcherMode::AlwaysOn`],
    /// and [`WatcherMode::Manual`].
    pub fn set_mode(&self, mode: WatcherMode) {
        let (lock, cv) = &**self.runtime.shared();
        if let Ok(mut guard) = lock.lock() {
            guard.mode = mode;
            cv.notify_all();
        }
    }

    /// Reports that a game session started, optionally registering/updating its watch target.
    pub fn notify_game_started(&self, game_id: &str, target: Option<WatchTarget>) {
        let (lock, cv) = &**self.runtime.shared();
        if let Ok(mut guard) = lock.lock() {
            if let Some(t) = target {
                guard.targets.insert(t.id.clone(), t);
            }
            guard.active_game_id = Some(game_id.to_string());
            cv.notify_all();
        }
    }

    /// Reports that a game session stopped and requests one final flush scan before idling.
    pub fn notify_game_stopped(&self, game_id: &str) {
        let (lock, cv) = &**self.runtime.shared();
        if let Ok(mut guard) = lock.lock() {
            if guard.active_game_id.as_deref() == Some(game_id) {
                guard.active_game_id = None;
                guard.flush_target_id = Some(game_id.to_string());
                cv.notify_all();
            }
        }
    }

    /// Triggers an immediate pass across all registered targets (useful in [`WatcherMode::Manual`]).
    pub fn trigger_manual_scan(&self) {
        let (lock, cv) = &**self.runtime.shared();
        if let Ok(mut guard) = lock.lock() {
            guard.manual_scan_seq = guard.manual_scan_seq.wrapping_add(1);
            cv.notify_all();
        }
    }

    /// Sends a realistic sample unlock event through the real notification queue.
    pub fn trigger_test_unlock(&self, game_title: Option<&str>) {
        let event = UnlockedAchievementEvent {
            target_id: String::new(),
            game_title: game_title.unwrap_or("Achievement Watcher").to_string(),
            api_name: "ACH_WATCHER_TEST".to_string(),
            title: "Achievement Watcher Active".to_string(),
            description: "Live achievement monitoring and queue delivery verified.".to_string(),
            icon_url: String::new(),
            unlocked_at: Some(Utc::now().to_rfc3339()),
            unlocked_count: 1,
            total_count: 1,
            is_test: true,
        };
        self.runtime.enqueue_unlock(event);
    }

    /// Subscribes an event callback (`achievement:unlocked`, `achievements:synced`, `watcher:error`)
    /// and returns its listener ID for optional removal.
    pub fn on_event<F>(&self, callback: F) -> usize
    where
        F: Fn(WatcherEvent) + Send + Sync + 'static,
    {
        let (lock, _) = &**self.runtime.shared();
        let mut guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return 0,
        };
        let id = guard.next_listener_id;
        guard.next_listener_id += 1;
        guard.listeners.push((id, Arc::new(callback)));
        id
    }

    /// Unregisters an event listener previously added via [`AchievementWatcher::on_event`].
    pub fn remove_listener(&self, listener_id: usize) {
        let (lock, _) = &**self.runtime.shared();
        if let Ok(mut guard) = lock.lock() {
            guard.listeners.retain(|(id, _)| *id != listener_id);
        }
    }

    /// Emits an error event programmatically (mainly useful for custom integrations/tests).
    pub fn report_error(&self, message: impl Into<String>) {
        self.runtime.emit_event(WatcherEvent::WatcherError(
            crate::types::WatcherErrorEvent {
                target_id: None,
                path: None,
                message: message.into(),
            },
        ));
    }

    /// Resolves Steam achievement metadata for `app_id` (cache -> Steam Web API ->
    /// public Steam Community page fallback). Emits `WatcherError` if network/parse fails.
    pub fn resolve_steam_schema(
        &self,
        app_id: u32,
        force_refresh: bool,
    ) -> Result<Vec<AchievementMetadata>, SchemaError> {
        self.resolve_steam_schema_with_game_dir(app_id, None, force_refresh)
    }

    /// Resolves Steam achievement metadata, first preferring a game-local
    /// `steam_settings/achievements.json` schema when `game_dir` is supplied.
    pub fn resolve_steam_schema_with_game_dir(
        &self,
        app_id: u32,
        game_dir: Option<&Path>,
        force_refresh: bool,
    ) -> Result<Vec<AchievementMetadata>, SchemaError> {
        match self
            .runtime
            .schema()
            .resolve_schema_list_with_game_dir(app_id, game_dir, force_refresh)
        {
            Ok(list) => Ok(list),
            Err(err) => {
                self.report_error(format!("AppID {app_id}: {err}"));
                Err(err)
            }
        }
    }

    /// Returns current watcher mode, running state, active flag, and watched target count.
    pub fn status(&self) -> WatcherStatusSnapshot {
        let (lock, _) = &**self.runtime.shared();
        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => {
                return WatcherStatusSnapshot {
                    mode: WatcherMode::AutoWhilePlaying,
                    running: false,
                    active: false,
                    active_game_id: None,
                    watched_count: 0,
                };
            }
        };

        let active = guard.running
            && match guard.mode {
                WatcherMode::AlwaysOn => true,
                WatcherMode::AutoWhilePlaying => guard.active_game_id.is_some(),
                WatcherMode::Manual => false,
            };

        WatcherStatusSnapshot {
            mode: guard.mode,
            running: guard.running,
            active,
            active_game_id: guard.active_game_id.clone(),
            watched_count: guard.targets.len(),
        }
    }
}

impl Drop for AchievementWatcher {
    fn drop(&mut self) {
        self.stop();
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    use super::{AchievementWatcher, WatchTarget, WatcherConfig, WatcherEvent, WatcherMode};

    #[test]
    fn debounced_file_change_triggers_unlock_after_silent_baseline() {
        let dir = std::env::temp_dir().join(format!(
            "aw_integration_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("achievements.json");

        // Initial file already has ACH_BASE unlocked -> must establish silent baseline
        fs::write(
            &file,
            r#"[
                {"name":"ACH_BASE","displayName":"Starting Out","earned":true},
                {"name":"ACH_NEW","displayName":"Boss Defeated","description":"Win the fight","earned":false}
            ]"#,
        )
        .unwrap();

        let watcher = AchievementWatcher::new(WatcherConfig {
            mode: WatcherMode::AlwaysOn,
            debounce_ms: 300,
            poll_interval_ms: 80,
            queue_interval_ms: 20,
            ..Default::default()
        });

        let unlocked_titles: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
        let sync_baselines: Arc<Mutex<Vec<bool>>> = Arc::new(Mutex::new(Vec::new()));

        let titles_ref = Arc::clone(&unlocked_titles);
        let syncs_ref = Arc::clone(&sync_baselines);
        watcher.on_event(move |ev| match ev {
            WatcherEvent::AchievementUnlocked(u) => {
                titles_ref.lock().unwrap().push(u.title);
            }
            WatcherEvent::AchievementsSynced(s) => {
                syncs_ref.lock().unwrap().push(s.is_baseline);
            }
            WatcherEvent::WatcherError(_) => {}
        });

        watcher.add_watch_path(WatchTarget {
            id: "game-42".to_string(),
            game_title: "Demo Game".to_string(),
            steam_app_id: None,
            path: file.clone(),
        });
        watcher.start();

        // Wait briefly for silent baseline scan
        std::thread::sleep(Duration::from_millis(220));
        assert!(
            unlocked_titles.lock().unwrap().is_empty(),
            "baseline scan must not emit unlock events"
        );
        assert_eq!(*sync_baselines.lock().unwrap(), vec![true]);

        // Simulate the game writing an achievement unlock
        std::thread::sleep(Duration::from_millis(25));
        fs::write(
            &file,
            r#"[
                {"name":"ACH_BASE","displayName":"Starting Out","earned":true},
                {"name":"ACH_NEW","displayName":"Boss Defeated","description":"Win the fight","earned":true}
            ]"#,
        )
        .unwrap();

        // Wait past the 300ms debounce + poll tick
        std::thread::sleep(Duration::from_millis(560));
        watcher.stop();

        let captured = unlocked_titles.lock().unwrap().clone();
        assert_eq!(captured, vec!["Boss Defeated".to_string()]);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn creating_codex_ini_after_start_emits_first_unlock() {
        let dir = std::env::temp_dir().join(format!(
            "aw_codex_create_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("achievements.ini");

        let watcher = AchievementWatcher::new(WatcherConfig {
            mode: WatcherMode::AlwaysOn,
            debounce_ms: 200,
            poll_interval_ms: 60,
            queue_interval_ms: 20,
            ..Default::default()
        });

        let unlocked_apis: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
        let apis_ref = Arc::clone(&unlocked_apis);
        watcher.on_event(move |ev| {
            if let WatcherEvent::AchievementUnlocked(u) = ev {
                apis_ref.lock().unwrap().push(u.api_name);
            }
        });

        // Target does not exist on disk yet when watching starts.
        watcher.add_watch_path(WatchTarget {
            id: "game-codex".to_string(),
            game_title: "CODEX Game".to_string(),
            steam_app_id: None,
            path: file.clone(),
        });
        watcher.start();

        // Allow initial poll to record empty baseline for missing file.
        std::thread::sleep(Duration::from_millis(160));
        assert!(unlocked_apis.lock().unwrap().is_empty());

        // Game unlocks first achievement and creates achievements.ini.
        fs::write(&file, "[SteamAchievements]\r\nCount=1\r\n00000=ACH_FIRST\r\n").unwrap();

        std::thread::sleep(Duration::from_millis(450));
        watcher.stop();

        let captured = unlocked_apis.lock().unwrap().clone();
        assert_eq!(captured, vec!["ACH_FIRST".to_string()]);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn zero_debounce_detects_in_place_same_len_edit_immediately() {
        let dir = std::env::temp_dir().join(format!(
            "aw_inplace_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("achievements.ini");

        let locked_ini = "[ACH_ONE]\r\nAchieved=0\r\n[ACH_TWO]\r\nAchieved=0\r\n";
        let unlocked_ini = "[ACH_ONE]\r\nAchieved=1\r\n[ACH_TWO]\r\nAchieved=0\r\n";
        assert_eq!(locked_ini.len(), unlocked_ini.len());
        fs::write(&file, locked_ini).unwrap();

        let watcher = AchievementWatcher::new(WatcherConfig {
            mode: WatcherMode::AlwaysOn,
            debounce_ms: 0,
            poll_interval_ms: 30,
            queue_interval_ms: 10,
            ..Default::default()
        });

        let unlocked_apis: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
        let apis_ref = Arc::clone(&unlocked_apis);
        watcher.on_event(move |ev| {
            if let WatcherEvent::AchievementUnlocked(u) = ev {
                apis_ref.lock().unwrap().push(u.api_name);
            }
        });

        watcher.add_watch_path(WatchTarget {
            id: "inplace-1".to_string(),
            game_title: "Inplace Game".to_string(),
            steam_app_id: None,
            path: file.clone(),
        });
        watcher.start();

        std::thread::sleep(Duration::from_millis(80));
        assert!(unlocked_apis.lock().unwrap().is_empty());

        fs::write(&file, unlocked_ini).unwrap();
        std::thread::sleep(Duration::from_millis(140));
        watcher.stop();

        assert_eq!(*unlocked_apis.lock().unwrap(), vec!["ACH_ONE".to_string()]);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn continuous_writes_do_not_starve_debounce() {
        let dir = std::env::temp_dir().join(format!(
            "aw_nostarve_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("achievements.json");

        fs::write(&file, r#"[{"name":"ACH_A","earned":false,"counter":0}]"#).unwrap();

        let watcher = AchievementWatcher::new(WatcherConfig {
            mode: WatcherMode::AlwaysOn,
            debounce_ms: 140,
            poll_interval_ms: 30,
            queue_interval_ms: 10,
            ..Default::default()
        });

        let unlocked_apis: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
        let apis_ref = Arc::clone(&unlocked_apis);
        watcher.on_event(move |ev| {
            if let WatcherEvent::AchievementUnlocked(u) = ev {
                apis_ref.lock().unwrap().push(u.api_name);
            }
        });

        watcher.add_watch_path(WatchTarget {
            id: "starve-1".to_string(),
            game_title: "Busy Writer".to_string(),
            steam_app_id: None,
            path: file.clone(),
        });
        watcher.start();
        std::thread::sleep(Duration::from_millis(80));

        // Continuously write changing timestamps every 60ms (~360ms > max_wait 280ms)
        for i in 1..=6 {
            let content = format!(r#"[{{"name":"ACH_A","earned":true,"counter":{i}}}]"#);
            fs::write(&file, content).unwrap();
            std::thread::sleep(Duration::from_millis(60));
        }

        std::thread::sleep(Duration::from_millis(80));
        watcher.stop();

        assert_eq!(*unlocked_apis.lock().unwrap(), vec!["ACH_A".to_string()]);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn live_watch_path_emits_first_unlock_when_file_created_mid_game() {
        let dir = std::env::temp_dir().join(format!(
            "aw_live_create_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("achievements.ini");

        let watcher = AchievementWatcher::new(WatcherConfig {
            mode: WatcherMode::AlwaysOn,
            debounce_ms: 0,
            poll_interval_ms: 30,
            queue_interval_ms: 10,
            ..Default::default()
        });

        let unlocked_apis: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
        let apis_ref = Arc::clone(&unlocked_apis);
        watcher.on_event(move |ev| {
            if let WatcherEvent::AchievementUnlocked(u) = ev {
                apis_ref.lock().unwrap().push(u.api_name);
            }
        });

        watcher.start();

        // Game writes its very first unlock and file did not exist when watcher started
        fs::write(&file, "[SteamAchievements]\r\nCount=1\r\n00000=ACH_MIDGAME\r\n").unwrap();
        watcher.add_live_watch_path(WatchTarget {
            id: "mid-1".to_string(),
            game_title: "Midgame".to_string(),
            steam_app_id: None,
            path: file.clone(),
        });

        std::thread::sleep(Duration::from_millis(140));
        watcher.stop();

        assert_eq!(*unlocked_apis.lock().unwrap(), vec!["ACH_MIDGAME".to_string()]);
        let _ = fs::remove_dir_all(&dir);
    }
}
