//! Game process launching: builds native/emulator command lines, spawns the
//! child process, tracks the active session, and records playtime when it exits.

use std::path::Path;
use std::process::{Child, Command};
use std::sync::{Arc, Mutex};
use std::time::Instant;

use rusqlite::Connection;
use tauri::{AppHandle, Emitter, Manager};

use crate::db::{get_emulator_by_id, get_game_by_id, mark_game_started, record_game_session};
use crate::models::{EmulatorProfile, GameRecord, GameSessionEvent};
use crate::xero_achievement_bridge::XeroAchievementBridge;

/// Splits a Windows CLI argument string into discrete tokens while preserving quoted segments.
pub fn split_windows_args(raw: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    let mut chars = raw.chars().peekable();

    while let Some(ch) = chars.next() {
        match ch {
            '"' => {
                in_quotes = !in_quotes;
            }
            '\\' if in_quotes => {
                if let Some(&'"') = chars.peek() {
                    current.push('"');
                    chars.next();
                } else {
                    current.push('\\');
                }
            }
            c if c.is_whitespace() && !in_quotes => {
                if !current.is_empty() {
                    args.push(std::mem::take(&mut current));
                }
            }
            c => current.push(c),
        }
    }

    if !current.is_empty() {
        args.push(current);
    }

    args
}

fn spawn_game_process(
    game: &GameRecord,
    emulator: Option<&EmulatorProfile>,
) -> Result<Child, String> {
    let target_path = Path::new(&game.executable_path);
    if !target_path.exists() {
        return Err(format!(
            "Target file does not exist on disk: {}",
            game.executable_path
        ));
    }

    if let Some(emu) = emulator {
        let emu_exe = emu.executable_path.trim();
        if emu_exe.is_empty() {
            return Err(format!(
                "Emulator '{}' does not have an executable (.exe) configured yet. Open Settings -> Emulators to set its path.",
                emu.name
            ));
        }
        let emu_path = Path::new(emu_exe);
        if !emu_path.exists() {
            return Err(format!(
                "Emulator executable for '{}' was not found at: {}",
                emu.name, emu_exe
            ));
        }

        let template = if emu.args_template.trim().is_empty() {
            "\"{rom}\"".to_string()
        } else {
            emu.args_template.clone()
        };

        let mut args = if template.contains("{rom}") {
            let expanded = template.replace("{rom}", &game.executable_path);
            split_windows_args(&expanded)
        } else {
            let mut base = split_windows_args(&template);
            base.push(game.executable_path.clone());
            base
        };

        if !game.launch_args.trim().is_empty() {
            args.extend(split_windows_args(&game.launch_args));
        }

        let mut cmd = Command::new(emu_path);
        cmd.args(&args);

        if !game.working_dir.trim().is_empty() && Path::new(&game.working_dir).is_dir() {
            cmd.current_dir(&game.working_dir);
        } else if let Some(emu_parent) = emu_path.parent() {
            if emu_parent.is_dir() {
                cmd.current_dir(emu_parent);
            }
        }

        return cmd
            .spawn()
            .map_err(|e| format!("Failed to launch emulator '{}': {e}", emu.name));
    }

    // Native PC executable / batch / shortcut
    let ext = target_path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    let extra_args = split_windows_args(&game.launch_args);
    let work_dir = if !game.working_dir.trim().is_empty() && Path::new(&game.working_dir).is_dir() {
        Some(Path::new(&game.working_dir).to_path_buf())
    } else {
        target_path.parent().map(|p| p.to_path_buf())
    };

    let mut cmd = match ext.as_str() {
        "bat" | "cmd" => {
            let mut c = Command::new("cmd.exe");
            c.arg("/C").arg(&game.executable_path).args(&extra_args);
            c
        }
        "lnk" => {
            let mut c = Command::new("cmd.exe");
            c.args(["/C", "start", "", "/WAIT", &game.executable_path])
                .args(&extra_args);
            c
        }
        _ => {
            let mut c = Command::new(&game.executable_path);
            c.args(&extra_args);
            c
        }
    };

    if let Some(dir) = work_dir {
        if dir.is_dir() {
            cmd.current_dir(dir);
        }
    }

    cmd.spawn()
        .map_err(|e| format!("Failed to launch '{}': {e}", game.title))
}

pub fn launch_and_monitor_game(
    app: AppHandle,
    db: Arc<Mutex<Connection>>,
    active_game: Arc<Mutex<Option<String>>>,
    achievement_bridge: Arc<XeroAchievementBridge>,
    game_id: String,
    minimize_window: bool,
) -> Result<GameRecord, String> {
    {
        let active_guard = active_game
            .lock()
            .map_err(|_| "Session state lock poisoned".to_string())?;
        if active_guard.is_some() {
            return Err("A game session is already running.".to_string());
        }
    }

    let (game, emulator) = {
        let conn = db
            .lock()
            .map_err(|_| "Database lock poisoned".to_string())?;
        let game = get_game_by_id(&conn, &game_id)?;
        let emu = match game.emulator_id.as_deref() {
            Some(emu_id) if !emu_id.is_empty() => Some(get_emulator_by_id(&conn, emu_id)?),
            _ => None,
        };
        (game, emu)
    };

    let mut child = spawn_game_process(&game, emulator.as_ref())?;

    let started_record = {
        let conn = db
            .lock()
            .map_err(|_| "Database lock poisoned".to_string())?;
        mark_game_started(&conn, &game.id)?
    };

    {
        let mut active_guard = active_game
            .lock()
            .map_err(|_| "Session state lock poisoned".to_string())?;
        *active_guard = Some(game.id.clone());
    }

    achievement_bridge.on_game_started(&started_record);

    if minimize_window {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.minimize();
        }
    }

    let _ = app.emit(
        "game-session-changed",
        GameSessionEvent {
            status: "started".to_string(),
            game_id: game.id.clone(),
            session_seconds: 0,
            game: Some(started_record.clone()),
            message: None,
        },
    );

    let tracked_id = game.id.clone();
    std::thread::spawn(move || {
        let started_instant = Instant::now();
        let wait_result = child.wait();
        let elapsed_secs = started_instant.elapsed().as_secs() as i64;

        if let Ok(mut active_guard) = active_game.lock() {
            *active_guard = None;
        }

        achievement_bridge.on_game_stopped(&tracked_id);

        let updated_game = if let Ok(conn) = db.lock() {
            record_game_session(&conn, &tracked_id, elapsed_secs).ok()
        } else {
            None
        };

        if let Some(win) = app.get_webview_window("main") {
            let _ = win.unminimize();
            let _ = win.set_focus();
        }

        let status_msg = wait_result.err().map(|e| format!("Process monitor warning: {e}"));
        let _ = app.emit(
            "game-session-changed",
            GameSessionEvent {
                status: "ended".to_string(),
                game_id: tracked_id,
                session_seconds: elapsed_secs.max(1),
                game: updated_game,
                message: status_msg,
            },
        );
    });

    Ok(started_record)
}

pub fn reveal_in_explorer(file_path: &str) -> Result<(), String> {
    let target = Path::new(file_path.trim());
    if target.exists() {
        Command::new("explorer.exe")
            .arg(format!("/select,{}", target.display()))
            .spawn()
            .map_err(|e| format!("Failed to open Windows Explorer: {e}"))?;
        Ok(())
    } else if let Some(parent) = target.parent() {
        if parent.exists() {
            Command::new("explorer.exe")
                .arg(parent)
                .spawn()
                .map_err(|e| format!("Failed to open parent directory: {e}"))?;
            return Ok(());
        }
        Err(format!("Location does not exist on disk: {file_path}"))
    } else {
        Err(format!("Location does not exist on disk: {file_path}"))
    }
}

#[cfg(test)]
mod tests {
    use super::split_windows_args;

    #[test]
    fn parses_quoted_windows_paths_and_flags() {
        let parsed = split_windows_args("-batch -fullscreen \"E:\\ROMs\\PS2\\Gran Turismo 4.iso\"");
        assert_eq!(
            parsed,
            vec!["-batch", "-fullscreen", "E:\\ROMs\\PS2\\Gran Turismo 4.iso"]
        );
    }
}

