//! Background achievement watcher and the floating unlock toast.
//!
//! The watcher polls achievement files every couple of seconds, diffs unlock
//! state against SQLite, and emits `achievement-unlocked` events to the main
//! window plus a click-through `achievement-toast` window.

use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use rusqlite::Connection;
use tauri::{
    AppHandle, Emitter, LogicalPosition, Manager, PhysicalPosition, WebviewUrl,
    WebviewWindowBuilder,
};

use crate::achievements::{discover_local_achievement_file, parse_watched_file_unlocks};
use crate::db;
use crate::models::{AchievementUnlockNotice, GameRecord, WatcherStatus};

static TOAST_HIDE_TOKEN: AtomicU64 = AtomicU64::new(0);

/// Shows (and lazily builds) a sleek, click-through, always-on-top floating XERO toast window
/// in the bottom-right corner of the primary Windows monitor, even while XERO is minimized.
pub fn show_achievement_toast(app: &AppHandle, notice: &AchievementUnlockNotice) {
    // Emit to main dashboard so library counters & Achievements Hub stay live
    let _ = app.emit("achievement-unlocked", notice.clone());

    let toast_win = match app.get_webview_window("achievement-toast") {
        Some(existing) => existing,
        None => {
            let built = WebviewWindowBuilder::new(
                app,
                "achievement-toast",
                WebviewUrl::App("index.html?overlay=toast".into()),
            )
            .title("XERO Achievement")
            .inner_size(390.0, 116.0)
            .resizable(false)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(false)
            .visible(false)
            .build();

            match built {
                Ok(w) => {
                    let _ = w.set_ignore_cursor_events(true);
                    w
                }
                Err(_) => return,
            }
        }
    };

    // Position in bottom-right of primary monitor with comfortable margin
    if let Ok(Some(monitor)) = toast_win.primary_monitor() {
        let mon_size = monitor.size();
        let mon_pos = monitor.position();
        let scale = monitor.scale_factor();
        let win_w = (390.0 * scale) as i32;
        let win_h = (116.0 * scale) as i32;
        let margin_x = (24.0 * scale) as i32;
        let margin_y = (64.0 * scale) as i32;
        let x = mon_pos.x + (mon_size.width as i32) - win_w - margin_x;
        let y = mon_pos.y + (mon_size.height as i32) - win_h - margin_y;
        let _ = toast_win.set_position(PhysicalPosition::new(x, y));
    } else {
        let _ = toast_win.set_position(LogicalPosition::new(40.0, 40.0));
    }

    let _ = toast_win.set_ignore_cursor_events(true);
    let _ = toast_win.show();

    // Emit payload twice (immediately + short delay for newly created WebView mount)
    let _ = toast_win.emit("show-achievement-toast", notice.clone());
    let win_clone = toast_win.clone();
    let notice_clone = notice.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(260));
        let _ = win_clone.emit("show-achievement-toast", notice_clone);
    });

    let token = TOAST_HIDE_TOKEN.fetch_add(1, Ordering::SeqCst) + 1;
    let hide_win = toast_win.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(4800));
        if TOAST_HIDE_TOKEN.load(Ordering::SeqCst) == token {
            let _ = hide_win.hide();
        }
    });
}

pub fn compute_watcher_status(
    db: &Arc<Mutex<Connection>>,
    active_game_id: &Arc<Mutex<Option<String>>>,
    watcher_mode: &Arc<Mutex<String>>,
) -> WatcherStatus {
    let mode = watcher_mode
        .lock()
        .map(|g| g.clone())
        .unwrap_or_else(|_| "running_only".to_string());

    let running_id = active_game_id.lock().ok().and_then(|g| g.clone());

    let watched_count = if let Ok(conn) = db.lock() {
        db::list_games(&conn)
            .map(|games| {
                games
                    .iter()
                    .filter(|g| !g.achievement_file_path.trim().is_empty())
                    .count()
            })
            .unwrap_or(0)
    } else {
        0
    };

    let active = match mode.as_str() {
        "always" => true,
        "running_only" => running_id.is_some(),
        _ => false,
    };

    WatcherStatus {
        mode,
        active,
        watched_count,
    }
}

pub fn spawn_achievement_watcher(
    app: AppHandle,
    db: Arc<Mutex<Connection>>,
    active_game_id: Arc<Mutex<Option<String>>>,
    watcher_mode: Arc<Mutex<String>>,
) {
    std::thread::spawn(move || {
        let mut last_mtimes: HashMap<String, SystemTime> = HashMap::new();

        loop {
            std::thread::sleep(Duration::from_secs(2));

            let mode = watcher_mode
                .lock()
                .map(|g| g.clone())
                .unwrap_or_else(|_| "running_only".to_string());

            if mode == "off" {
                continue;
            }

            let running_id = active_game_id.lock().ok().and_then(|g| g.clone());
            if mode == "running_only" && running_id.is_none() {
                continue;
            }

            let candidates: Vec<GameRecord> = {
                let Ok(conn) = db.lock() else {
                    continue;
                };
                if mode == "running_only" {
                    match running_id.as_deref().and_then(|id| db::get_game_by_id(&conn, id).ok()) {
                        Some(g) => vec![g],
                        None => Vec::new(),
                    }
                } else {
                    db::list_games(&conn)
                        .unwrap_or_default()
                        .into_iter()
                        .filter(|g| {
                            !g.achievement_file_path.trim().is_empty()
                                || Some(g.id.as_str()) == running_id.as_deref()
                        })
                        .collect()
                }
            };

            for mut game in candidates {
                // Auto-discover offline achievement file if the game just launched and doesn't have one mapped yet
                if game.achievement_file_path.trim().is_empty() {
                    if let Some(discovered) = discover_local_achievement_file(&game.executable_path)
                    {
                        let path_str = discovered.to_string_lossy().to_string();
                        if let Ok(conn) = db.lock() {
                            if let Ok(updated) =
                                db::set_game_achievement_file_path(&conn, &game.id, &path_str)
                            {
                                game = updated;
                            }
                        }
                    }
                }

                let watch_path = game.achievement_file_path.trim();
                if watch_path.is_empty() {
                    continue;
                }

                let Ok(meta) = fs::metadata(Path::new(watch_path)) else {
                    continue;
                };
                let Ok(modified) = meta.modified() else {
                    continue;
                };

                let prev_mtime = last_mtimes.get(&game.id).copied();
                if prev_mtime == Some(modified) {
                    continue;
                }
                last_mtimes.insert(game.id.clone(), modified);

                // Avoid re-popping already-known achievements on initial watcher startup
                // unless the game already had its achievements loaded and file changed since last check
                let Ok(parsed) = parse_watched_file_unlocks(watch_path) else {
                    continue;
                };
                if parsed.is_empty() {
                    continue;
                }

                let notices = {
                    let Ok(conn) = db.lock() else {
                        continue;
                    };
                    match db::sync_watched_unlocks(&conn, &game.id, &parsed) {
                        Ok((_updated, n)) => n,
                        Err(_) => Vec::new(),
                    }
                };

                // Only trigger corner popups on live changes after baseline, or when game is actively running
                if prev_mtime.is_some() || Some(game.id.as_str()) == running_id.as_deref() {
                    for notice in notices.into_iter().take(3) {
                        show_achievement_toast(&app, &notice);
                        std::thread::sleep(Duration::from_millis(650));
                    }
                }
            }
        }
    });
}
