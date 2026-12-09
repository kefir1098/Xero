//! Floating corner unlock toast window for Xero.
//!
//! File watching, diffing, schema caching, and queuing now live in the
//! standalone `achievement-watcher` crate wired via `xero_achievement_bridge`.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use tauri::{
    AppHandle, Emitter, LogicalPosition, Manager, PhysicalPosition, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

use crate::models::AchievementUnlockNotice;

static TOAST_HIDE_TOKEN: AtomicU64 = AtomicU64::new(0);
static PENDING_TOAST: Mutex<Option<(u64, AchievementUnlockNotice)>> = Mutex::new(None);

fn get_or_build_toast_window(app: &AppHandle) -> Option<WebviewWindow> {
    if let Some(existing) = app.get_webview_window("achievement-toast") {
        return Some(existing);
    }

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
            Some(w)
        }
        Err(_) => None,
    }
}

/// Pre-builds the hidden transparent WebView2 toast window so the first live
/// achievement unlock renders immediately without cold-start WebView2 latency.
pub fn prewarm_toast_window(app: &AppHandle) {
    let _ = get_or_build_toast_window(app);
}

/// Returns the currently active toast payload if the toast window is mid-display,
/// allowing a newly mounted WebView2 toast page to pull missed cold-start events.
pub fn get_pending_achievement_toast() -> Option<AchievementUnlockNotice> {
    PENDING_TOAST
        .lock()
        .ok()
        .and_then(|guard| guard.as_ref().map(|(_, notice)| notice.clone()))
}

/// Shows (and lazily builds) a sleek, click-through, always-on-top floating XERO toast window
/// in the bottom-right corner of the primary Windows monitor, even while XERO is minimized.
pub fn show_achievement_toast(app: &AppHandle, notice: &AchievementUnlockNotice) {
    // Emit to main dashboard so library counters & Achievements Hub stay live
    let _ = app.emit("achievement-unlocked", notice.clone());

    let token = TOAST_HIDE_TOKEN.fetch_add(1, Ordering::SeqCst) + 1;
    if let Ok(mut guard) = PENDING_TOAST.lock() {
        *guard = Some((token, notice.clone()));
    }

    let Some(toast_win) = get_or_build_toast_window(app) else {
        return;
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

    let _ = toast_win.set_always_on_top(true);
    let _ = toast_win.set_ignore_cursor_events(true);
    let _ = toast_win.show();

    // Emit payload twice (immediately + short delay for newly created WebView mount)
    let _ = toast_win.emit("show-achievement-toast", notice.clone());
    let win_clone = toast_win.clone();
    let notice_clone = notice.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(450));
        let _ = win_clone.emit("show-achievement-toast", notice_clone);
    });

    let hide_win = toast_win.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(4800));
        if TOAST_HIDE_TOKEN.load(Ordering::SeqCst) == token {
            if let Ok(mut guard) = PENDING_TOAST.lock() {
                if guard.as_ref().map(|(t, _)| *t) == Some(token) {
                    *guard = None;
                }
            }
            let _ = hide_win.hide();
        }
    });
}
