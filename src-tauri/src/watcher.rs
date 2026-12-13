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

const TOAST_WIDTH_LOGICAL: f64 = 400.0;
const TOAST_HEIGHT_LOGICAL: f64 = 122.0;

#[cfg(target_os = "windows")]
mod win32_overlay {
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TOPMOST: i32 = 0x0000_0008;
    const WS_EX_TRANSPARENT: i32 = 0x0000_0020;
    const WS_EX_TOOLWINDOW: i32 = 0x0000_0080;
    const WS_EX_LAYERED: i32 = 0x0008_0000;
    const WS_EX_NOACTIVATE: i32 = 0x0800_0000;

    const HWND_TOPMOST: isize = -1;
    const SW_SHOWNOACTIVATE: i32 = 4;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_SHOWWINDOW: u32 = 0x0040;
    const MONITOR_DEFAULTTONEAREST: u32 = 0x0000_0002;

    #[repr(C)]
    #[derive(Copy, Clone, Default)]
    struct RECT {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    struct MONITORINFO {
        cb_size: u32,
        rc_monitor: RECT,
        rc_work: RECT,
        dw_flags: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetWindowLongW(h_wnd: isize, n_index: i32) -> i32;
        fn SetWindowLongW(h_wnd: isize, n_index: i32, dw_new_long: i32) -> i32;
        fn ShowWindow(h_wnd: isize, n_cmd_show: i32) -> i32;
        fn SetWindowPos(
            h_wnd: isize,
            h_wnd_insert_after: isize,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
        fn GetForegroundWindow() -> isize;
        fn MonitorFromWindow(hwnd: isize, dw_flags: u32) -> isize;
        fn GetMonitorInfoW(h_monitor: isize, lpmi: *mut MONITORINFO) -> i32;
    }

    pub fn apply_overlay_exstyle(hwnd: isize) {
        if hwnd == 0 {
            return;
        }
        unsafe {
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
            let target =
                ex | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED;
            if target != ex {
                let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, target);
            }
        }
    }

    /// Returns `(monitor_left, monitor_top, work_right, work_bottom)` for the monitor
    /// currently hosting the foreground window (e.g. a running game).
    pub fn foreground_monitor_area() -> Option<(i32, i32, i32, i32)> {
        unsafe {
            let fg = GetForegroundWindow();
            if fg == 0 {
                return None;
            }
            let mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
            if mon == 0 {
                return None;
            }
            let mut info = MONITORINFO {
                cb_size: std::mem::size_of::<MONITORINFO>() as u32,
                rc_monitor: RECT::default(),
                rc_work: RECT::default(),
                dw_flags: 0,
            };
            if GetMonitorInfoW(mon, &mut info) == 0 {
                return None;
            }
            Some((
                info.rc_monitor.left,
                info.rc_monitor.top,
                info.rc_work.right,
                info.rc_work.bottom,
            ))
        }
    }

    pub fn present_topmost_noactivate(hwnd: isize, x: i32, y: i32, w: i32, h: i32) {
        if hwnd == 0 {
            return;
        }
        apply_overlay_exstyle(hwnd);
        unsafe {
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                x,
                y,
                w,
                h,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }

    pub fn reassert_topmost(hwnd: isize) {
        if hwnd == 0 {
            return;
        }
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }
}

fn get_or_build_toast_window(app: &AppHandle) -> Option<WebviewWindow> {
    if let Some(existing) = app.get_webview_window("achievement-toast") {
        return Some(existing);
    }

    let builder = WebviewWindowBuilder::new(
        app,
        "achievement-toast",
        WebviewUrl::App("index.html?overlay=toast".into()),
    )
    .title("XERO Achievement")
    .inner_size(TOAST_WIDTH_LOGICAL, TOAST_HEIGHT_LOGICAL)
    .resizable(false)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focused(false)
    .visible(false);

    #[cfg(target_os = "windows")]
    let builder = builder.additional_browser_args(
        "--disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-features=CalculateNativeWinOcclusion --autoplay-policy=no-user-gesture-required",
    );

    match builder.build() {
        Ok(w) => {
            let _ = w.set_ignore_cursor_events(true);
            #[cfg(target_os = "windows")]
            if let Ok(hwnd) = w.hwnd() {
                win32_overlay::apply_overlay_exstyle(hwnd.0 as isize);
            }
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
/// in the bottom-right corner of the active game monitor, even while games run fullscreen or XERO is minimized.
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

    #[cfg(target_os = "windows")]
    let mut target_rect: Option<(i32, i32, i32, i32)> = None;

    #[cfg(target_os = "windows")]
    if let Some((mon_left, mon_top, work_right, work_bottom)) = win32_overlay::foreground_monitor_area() {
        let scale = toast_win
            .available_monitors()
            .ok()
            .and_then(|list| {
                list.into_iter()
                    .find(|m| m.position().x == mon_left && m.position().y == mon_top)
                    .map(|m| m.scale_factor())
            })
            .or_else(|| toast_win.scale_factor().ok())
            .unwrap_or(1.0);
        let win_w = (TOAST_WIDTH_LOGICAL * scale) as i32;
        let win_h = (TOAST_HEIGHT_LOGICAL * scale) as i32;
        let margin_x = (24.0 * scale) as i32;
        let margin_y = (48.0 * scale) as i32;
        let x = work_right - win_w - margin_x;
        let y = work_bottom - win_h - margin_y;
        target_rect = Some((x, y, win_w, win_h));
    }

    // Fallback to Tauri primary monitor if foreground monitor query did not resolve
    #[cfg(target_os = "windows")]
    let fallback_needed = target_rect.is_none();
    #[cfg(not(target_os = "windows"))]
    let fallback_needed = true;

    if fallback_needed {
        if let Ok(Some(monitor)) = toast_win.primary_monitor() {
            let mon_size = monitor.size();
            let mon_pos = monitor.position();
            let scale = monitor.scale_factor();
            let win_w = (TOAST_WIDTH_LOGICAL * scale) as i32;
            let win_h = (TOAST_HEIGHT_LOGICAL * scale) as i32;
            let margin_x = (24.0 * scale) as i32;
            let margin_y = (48.0 * scale) as i32;
            let x = mon_pos.x + (mon_size.width as i32) - win_w - margin_x;
            let y = mon_pos.y + (mon_size.height as i32) - win_h - margin_y;
            #[cfg(target_os = "windows")]
            {
                target_rect = Some((x, y, win_w, win_h));
            }
            #[cfg(not(target_os = "windows"))]
            {
                let _ = toast_win.set_position(PhysicalPosition::new(x, y));
            }
        } else {
            let _ = toast_win.set_position(LogicalPosition::new(40.0, 40.0));
        }
    }

    let _ = toast_win.set_always_on_top(true);
    let _ = toast_win.set_ignore_cursor_events(true);

    #[cfg(target_os = "windows")]
    if let (Some((x, y, w, h)), Ok(hwnd)) = (target_rect, toast_win.hwnd()) {
        let _ = toast_win.set_position(PhysicalPosition::new(x, y));
        win32_overlay::present_topmost_noactivate(hwnd.0 as isize, x, y, w, h);
    } else {
        let _ = toast_win.show();
    }
    #[cfg(not(target_os = "windows"))]
    let _ = toast_win.show();

    // Emit payload twice (immediately + short delay for newly created WebView mount)
    // and re-assert Win32 HWND_TOPMOST over borderless/fullscreen game windows.
    let _ = toast_win.emit("show-achievement-toast", notice.clone());
    let win_clone = toast_win.clone();
    let notice_clone = notice.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(120));
        #[cfg(target_os = "windows")]
        if TOAST_HIDE_TOKEN.load(Ordering::SeqCst) == token {
            if let Ok(hwnd) = win_clone.hwnd() {
                win32_overlay::reassert_topmost(hwnd.0 as isize);
            }
        }
        std::thread::sleep(Duration::from_millis(330));
        #[cfg(target_os = "windows")]
        if TOAST_HIDE_TOKEN.load(Ordering::SeqCst) == token {
            if let Ok(hwnd) = win_clone.hwnd() {
                win32_overlay::reassert_topmost(hwnd.0 as isize);
            }
        }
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
