use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime};

use walkdir::WalkDir;

use crate::diff::BaselineDiffTracker;
use crate::parsers::ParserRegistry;
use crate::queue::NotificationQueue;
use crate::schema::SchemaResolver;
use crate::types::{
    AchievementsSyncedEvent, UnlockedAchievementEvent, WatchTarget, WatcherConfig,
    WatcherErrorEvent, WatcherEvent, WatcherMode,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct FileSignature {
    modified: Option<SystemTime>,
    len: u64,
    content_hash: Option<u64>,
}

fn signatures_equal(a: FileSignature, b: FileSignature) -> bool {
    if a.content_hash.is_some() && b.content_hash.is_some() {
        a.len == b.len && a.content_hash == b.content_hash
    } else {
        a.len == b.len && a.modified == b.modified
    }
}

fn hash_bytes_fnv1a(bytes: &[u8]) -> u64 {
    let mut hash = 0xcbf2_9ce4_8422_2325u64;
    for &byte in bytes {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

#[derive(Debug, Clone, Copy)]
struct PendingChange {
    signature: FileSignature,
    first_seen: Instant,
    last_seen: Instant,
}

#[derive(Default)]
pub(crate) struct WatcherShared {
    pub config: WatcherConfig,
    pub mode: WatcherMode,
    pub running: bool,
    pub active_game_id: Option<String>,
    pub targets: HashMap<String, WatchTarget>,
    pub listeners: Vec<(usize, Arc<dyn Fn(WatcherEvent) + Send + Sync>)>,
    pub next_listener_id: usize,
    /// Per-target path of the latest resolved achievement file (when a directory target is used).
    resolved_files: HashMap<String, PathBuf>,
    /// Last committed (parsed) file signature per target.
    committed: HashMap<String, FileSignature>,
    /// Uncommitted filesystem writes currently waiting out the debounce window.
    pending: HashMap<String, PendingChange>,
    diff: BaselineDiffTracker,
    pub manual_scan_seq: u64,
    pub flush_target_id: Option<String>,
}

impl WatcherShared {
    pub(crate) fn ensure_empty_baseline(&mut self, target_id: &str) {
        if !self.diff.is_initialized(target_id) {
            self.diff.apply_snapshot(target_id, &[]);
        }
    }
}

/// Manages the passive background polling + debouncing thread.
pub(crate) struct WatcherRuntime {
    shared: Arc<(Mutex<WatcherShared>, Condvar)>,
    parsers: Arc<ParserRegistry>,
    schema: Arc<SchemaResolver>,
    queue: Arc<Mutex<Option<Arc<NotificationQueue>>>>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl WatcherRuntime {
    pub fn new(
        config: WatcherConfig,
        parsers: ParserRegistry,
        schema: SchemaResolver,
    ) -> Self {
        let initial_mode = config.mode;
        let shared = Arc::new((
            Mutex::new(WatcherShared {
                config,
                mode: initial_mode,
                ..Default::default()
            }),
            Condvar::new(),
        ));

        Self {
            shared,
            parsers: Arc::new(parsers),
            schema: Arc::new(schema),
            queue: Arc::new(Mutex::new(None)),
            worker: Mutex::new(None),
        }
    }

    pub fn shared(&self) -> &Arc<(Mutex<WatcherShared>, Condvar)> {
        &self.shared
    }

    pub fn emit_event(&self, event: WatcherEvent) {
        emit_to_listeners(&self.shared, event);
    }

    pub fn schema(&self) -> &Arc<SchemaResolver> {
        &self.schema
    }

    pub fn start(&self) {
        let queue_interval = {
            let (lock, _) = &*self.shared;
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            if guard.running {
                return;
            }
            guard.running = true;
            Duration::from_millis(guard.config.queue_interval_ms)
        };

        let shared_for_queue = Arc::clone(&self.shared);
        let q = Arc::new(NotificationQueue::start(queue_interval, move |ev| {
            emit_to_listeners(&shared_for_queue, ev);
        }));

        if let Ok(mut q_guard) = self.queue.lock() {
            *q_guard = Some(Arc::clone(&q));
        }

        let shared_for_worker = Arc::clone(&self.shared);
        let parsers = Arc::clone(&self.parsers);
        let schema = Arc::clone(&self.schema);
        let queue_ref = Arc::clone(&self.queue);

        let handle = thread::Builder::new()
            .name("achievement-watcher-fs".to_string())
            .spawn(move || {
                run_watcher_loop(shared_for_worker, parsers, schema, queue_ref);
            })
            .ok();

        if let Ok(mut w_guard) = self.worker.lock() {
            *w_guard = handle;
        }
    }

    pub fn stop(&self) {
        {
            let (lock, cv) = &*self.shared;
            if let Ok(mut guard) = lock.lock() {
                if !guard.running {
                    return;
                }
                guard.running = false;
                cv.notify_all();
            }
        }

        if let Ok(mut w_guard) = self.worker.lock() {
            if let Some(handle) = w_guard.take() {
                let _ = handle.join();
            }
        }

        if let Ok(mut q_guard) = self.queue.lock() {
            if let Some(q) = q_guard.take() {
                q.shutdown();
            }
        }
    }

    pub fn enqueue_unlock(&self, event: UnlockedAchievementEvent) {
        if let Ok(guard) = self.queue.lock() {
            if let Some(ref q) = *guard {
                q.enqueue(event);
                return;
            }
        }
        // Fallback when called before `start()` (still notifies listeners cleanly)
        emit_to_listeners(&self.shared, WatcherEvent::AchievementUnlocked(event));
    }

    pub fn clear_target_state(&self, target_id: &str) {
        let (lock, _) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.targets.remove(target_id);
            guard.resolved_files.remove(target_id);
            guard.committed.remove(target_id);
            guard.pending.remove(target_id);
            guard.diff.clear_target(target_id);
        }
    }

    pub fn wake(&self) {
        let (_, cv) = &*self.shared;
        cv.notify_all();
    }
}

/// True when `target_id` is the game's primary ID or a namespaced extra source
/// (`<game_id>::discovered::<hash>`).
fn target_belongs_to_game(target_id: &str, game_id: &str) -> bool {
    crate::discovery::target_game_id(target_id) == game_id
}

fn emit_to_listeners(shared: &Arc<(Mutex<WatcherShared>, Condvar)>, event: WatcherEvent) {    let listeners = {
        let (lock, _) = &**shared;
        match lock.lock() {
            Ok(guard) => guard
                .listeners
                .iter()
                .map(|(_, cb)| Arc::clone(cb))
                .collect::<Vec<_>>(),
            Err(_) => return,
        }
    };

    for cb in listeners {
        cb(event.clone());
    }
}

fn run_watcher_loop(
    shared: Arc<(Mutex<WatcherShared>, Condvar)>,
    parsers: Arc<ParserRegistry>,
    schema: Arc<SchemaResolver>,
    queue_ref: Arc<Mutex<Option<Arc<NotificationQueue>>>>,
) {
    let mut seen_manual_seq: u64 = 0;
    let mut tick_counter: u64 = 0;

    loop {
        tick_counter = tick_counter.wrapping_add(1);
        let (
            running,
            active_game_id,
            targets_to_scan,
            total_targets,
            debounce,
            poll_interval,
            is_manual_trigger,
            flush_id,
        ) = {
            let (lock, cv) = &*shared;
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };

            // Sleep while paused (Manual mode without a manual scan trigger, or AutoWhilePlaying with no active game)
            while guard.running {
                let manual_pending = guard.manual_scan_seq != seen_manual_seq;
                let flush_pending = guard.flush_target_id.is_some();
                let should_poll = match guard.mode {
                    WatcherMode::AlwaysOn => true,
                    WatcherMode::AutoWhilePlaying => guard.active_game_id.is_some(),
                    WatcherMode::Manual => false,
                };

                if should_poll || manual_pending || flush_pending {
                    break;
                }

                guard = match cv.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }

            if !guard.running {
                return;
            }

            let manual_triggered = guard.manual_scan_seq != seen_manual_seq;
            if manual_triggered {
                seen_manual_seq = guard.manual_scan_seq;
            }

            let flush_id = guard.flush_target_id.take();
            let targets: Vec<WatchTarget> = match guard.mode {
                WatcherMode::AlwaysOn | WatcherMode::Manual => {
                    guard.targets.values().cloned().collect()
                }
                WatcherMode::AutoWhilePlaying => {
                    if manual_triggered {
                        guard.targets.values().cloned().collect()
                    } else if let Some(ref game_id) = guard.active_game_id {
                        guard
                            .targets
                            .values()
                            .filter(|target| target_belongs_to_game(&target.id, game_id))
                            .cloned()
                            .collect()
                    } else if let Some(ref fid) = flush_id {
                        guard
                            .targets
                            .values()
                            .filter(|target| target_belongs_to_game(&target.id, fid))
                            .cloned()
                            .collect()
                    } else {
                        Vec::new()
                    }
                }
            };

            (
                guard.running,
                guard.active_game_id.clone(),
                targets,
                guard.targets.len(),
                Duration::from_millis(guard.config.effective_debounce_ms()),
                Duration::from_millis(guard.config.effective_poll_interval_ms()),
                manual_triggered,
                flush_id,
            )
        };

        if !running {
            return;
        }

        for target in targets_to_scan {
            let force_immediate = is_manual_trigger
                || flush_id
                    .as_deref()
                    .map(|fid| target_belongs_to_game(&target.id, fid))
                    .unwrap_or(false);
            let is_active_target = active_game_id
                .as_deref()
                .map(|gid| target_belongs_to_game(&target.id, gid))
                .unwrap_or(false);
            let hash_contents =
                is_active_target || total_targets <= 24 || tick_counter % 6 == 0 || force_immediate;
            process_target(
                &shared,
                &parsers,
                &schema,
                &queue_ref,
                &target,
                debounce,
                force_immediate,
                hash_contents,
            );
        }

        // Wait one poll interval (wakes immediately on stop/mode change/manual scan)
        let (lock, cv) = &*shared;
        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if !guard.running {
            return;
        }
        let _ = cv.wait_timeout(guard, poll_interval);
    }
}

fn process_target(
    shared: &Arc<(Mutex<WatcherShared>, Condvar)>,
    parsers: &ParserRegistry,
    schema: &SchemaResolver,
    queue_ref: &Arc<Mutex<Option<Arc<NotificationQueue>>>>,
    target: &WatchTarget,
    debounce: Duration,
    force_immediate: bool,
    hash_contents: bool,
) {
    let Some(file_path) = resolve_target_file(shared, target) else {
        // Initialize an empty baseline for pre-registered save paths that do not exist yet,
        // so the very first unlock written by the game emits an event instead of being
        // swallowed as a silent baseline.
        let (lock, _) = &**shared;
        if let Ok(mut guard) = lock.lock() {
            guard.ensure_empty_baseline(&target.id);
        }
        return;
    };

    let Some((current_sig, cached_bytes)) = read_file_snapshot(&file_path, hash_contents) else {
        return;
    };

    let should_parse = {
        let (lock, _) = &**shared;
        let mut guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };

        let is_initialized = guard.diff.is_initialized(&target.id);
        let prev_committed = guard.committed.get(&target.id).copied();
        let unchanged = prev_committed
            .map(|prev| signatures_equal(prev, current_sig))
            .unwrap_or(false);

        // First baseline discovery, explicit flush/manual scan, or zero debounce: parse right away.
        if !is_initialized || force_immediate || debounce.is_zero() {
            guard.pending.remove(&target.id);
            !is_initialized || !unchanged
        } else if unchanged {
            guard.pending.remove(&target.id);
            false
        } else {
            let now = Instant::now();
            let max_wait = debounce.saturating_mul(2).max(Duration::from_millis(250));
            match guard.pending.get_mut(&target.id) {
                Some(pending) if signatures_equal(pending.signature, current_sig) => {
                    if now.duration_since(pending.last_seen) >= debounce
                        || now.duration_since(pending.first_seen) >= max_wait
                    {
                        guard.pending.remove(&target.id);
                        true
                    } else {
                        false
                    }
                }
                Some(pending) => {
                    // File is still being modified -> reset idle debounce unless capped by max_wait
                    if now.duration_since(pending.first_seen) >= max_wait {
                        guard.pending.remove(&target.id);
                        true
                    } else {
                        pending.signature = current_sig;
                        pending.last_seen = now;
                        false
                    }
                }
                None => {
                    guard.pending.insert(
                        target.id.clone(),
                        PendingChange {
                            signature: current_sig,
                            first_seen: now,
                            last_seen: now,
                        },
                    );
                    false
                }
            }
        }
    };

    if !should_parse {
        return;
    }

    let parse_res = match cached_bytes {
        Some(ref raw) => parsers.parse_bytes(&file_path, raw),
        None => parsers.parse_file(&file_path),
    };

    let parsed = match parse_res {
        Ok(items) => items,
        Err(msg) => {
            emit_to_listeners(
                shared,
                WatcherEvent::WatcherError(WatcherErrorEvent {
                    target_id: Some(target.id.clone()),
                    path: Some(file_path),
                    message: msg,
                }),
            );
            return;
        }
    };

    // Update committed signature & apply baseline diff ONLY after parsing succeeded
    let diff = {
        let (lock, _) = &**shared;
        let mut guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        guard.committed.insert(target.id.clone(), current_sig);
        guard.diff.apply_snapshot(&target.id, &parsed)
    };

    let unlocked_count = parsed.iter().filter(|a| a.unlocked).count();
    let total_count = parsed.len();

    emit_to_listeners(
        shared,
        WatcherEvent::AchievementsSynced(AchievementsSyncedEvent {
            target_id: target.id.clone(),
            game_title: target.game_title.clone(),
            file_path,
            is_baseline: diff.is_baseline,
            achievements: parsed,
            unlocked_count,
            total_count,
        }),
    );

    if !diff.is_baseline && !diff.newly_unlocked.is_empty() {
        for item in diff.newly_unlocked {
            let (title, description, icon_url) = schema.enrich_item(target.steam_app_id, &item);
            let unlocked_event = UnlockedAchievementEvent {
                target_id: target.id.clone(),
                game_title: target.game_title.clone(),
                api_name: item.api_name,
                title,
                description,
                icon_url,
                unlocked_at: item.unlocked_at,
                unlocked_count,
                total_count,
                is_test: false,
            };

            if let Ok(q_guard) = queue_ref.lock() {
                if let Some(ref q) = *q_guard {
                    q.enqueue(unlocked_event);
                    continue;
                }
            }
            emit_to_listeners(shared, WatcherEvent::AchievementUnlocked(unlocked_event));
        }
    }
}

const MAX_HASHED_FILE_BYTES: u64 = 512 * 1024;

fn read_file_snapshot(path: &Path, hash_contents: bool) -> Option<(FileSignature, Option<Vec<u8>>)> {
    let meta = fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let modified = meta.modified().ok();
    let len = meta.len();

    if hash_contents && len <= MAX_HASHED_FILE_BYTES {
        if let Ok(bytes) = fs::read(path) {
            let content_hash = Some(hash_bytes_fnv1a(&bytes));
            return Some((
                FileSignature {
                    modified,
                    len: bytes.len() as u64,
                    content_hash,
                },
                Some(bytes),
            ));
        }
    }

    Some((
        FileSignature {
            modified,
            len,
            content_hash: None,
        },
        None,
    ))
}

fn resolve_target_file(
    shared: &Arc<(Mutex<WatcherShared>, Condvar)>,
    target: &WatchTarget,
) -> Option<PathBuf> {
    if target.path.is_file() {
        return Some(target.path.clone());
    }
    if !target.path.is_dir() {
        return None;
    }

    if let Ok(guard) = shared.0.lock() {
        if let Some(cached) = guard.resolved_files.get(&target.id) {
            if cached.is_file() {
                return Some(cached.clone());
            }
        }
    }

    const PREFERRED_NAMES: &[&str] = &[
        "achievements.json",
        "achievements.ini",
        "stats.ini",
        "achieve.dat",
    ];

    let mut fallback: Option<PathBuf> = None;
    for entry in WalkDir::new(&target.path)
        .max_depth(3)
        .follow_links(false)
        .into_iter()
        .flatten()
    {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let file_name = path
            .file_name()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();

        if PREFERRED_NAMES.contains(&file_name.as_str()) {
            if let Ok(mut guard) = shared.0.lock() {
                guard
                    .resolved_files
                    .insert(target.id.clone(), path.to_path_buf());
            }
            return Some(path.to_path_buf());
        }

        if fallback.is_none()
            && matches!(
                path.extension()
                    .and_then(|s| s.to_str())
                    .map(|s| s.to_ascii_lowercase())
                    .as_deref(),
                Some("json" | "ini" | "csv")
            )
        {
            fallback = Some(path.to_path_buf());
        }
    }

    if let Some(ref found) = fallback {
        if let Ok(mut guard) = shared.0.lock() {
            guard.resolved_files.insert(target.id.clone(), found.clone());
        }
    }

    fallback
}
