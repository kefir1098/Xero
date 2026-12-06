//! Opt-in "Bring-Your-Own-Goldberg" setup.
//!
//! Xero never ships emulator files. When the user points Xero at a local folder
//! containing their own `steam_api.dll` / `steam_api64.dll`, this module performs
//! the requested DLL swap and writes a validated `steam_appid.txt`.
//!
//! All filesystem mutations for this feature live here. The standalone
//! `achievement-watcher` crate stays strictly passive; Xero only registers the
//! resulting save files as watch targets through `xero_achievement_bridge`.
//!
//! Safety rules:
//! - Never overwrite an existing `*.xero_backup` (the original DLL must survive).
//! - Reject UNC paths and anything that is not a local directory.
//! - Accept only ASCII-digit Steam App IDs.
//! - Search at most three directory levels and never follow symlinks.

use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

use walkdir::WalkDir;

use crate::assets::strip_verbatim_prefix;
use crate::models::{SteamApiDllInfo, SteamApiInspection};

pub const STEAM_API_DLL: &str = "steam_api.dll";
pub const STEAM_API64_DLL: &str = "steam_api64.dll";
pub const BACKUP_SUFFIX: &str = ".xero_backup";
/// Maximum directory nesting below the game root (e.g.
/// `Engine/Binaries/Win64`).
const MAX_SEARCH_DEPTH: usize = 3;
/// `WalkDir` counts the root itself, so add one level to include files inside
/// a directory at `MAX_SEARCH_DEPTH`.
const WALK_MAX_DEPTH: usize = MAX_SEARCH_DEPTH + 1;
const MAX_DLLS: usize = 8;

/// Which Steam API DLL flavour a path represents.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SteamApiKind {
    Api32,
    Api64,
}

impl SteamApiKind {
    pub fn file_name(self) -> &'static str {
        match self {
            SteamApiKind::Api32 => STEAM_API_DLL,
            SteamApiKind::Api64 => STEAM_API64_DLL,
        }
    }
}

/// A `steam_api(64).dll` found inside a game folder.
#[derive(Debug, Clone)]
pub struct FoundSteamApi {
    pub path: PathBuf,
    pub kind: SteamApiKind,
}

/// Paths produced by a successful [`enable_goldberg_setup`] call.
#[derive(Debug, Clone)]
pub struct GoldbergSetupOutcome {
    pub app_id: String,
    pub backup_paths: Vec<PathBuf>,
    pub copied_paths: Vec<PathBuf>,
    pub app_id_paths: Vec<PathBuf>,
    pub achievement_path: PathBuf,
    pub watch_paths: Vec<PathBuf>,
}

/// Paths produced by a successful [`restore_original_steam_api`] call.
#[derive(Debug, Clone)]
pub struct GoldbergRestoreOutcome {
    pub restored_paths: Vec<PathBuf>,
    pub removed_app_id_file: bool,
}

/// A planned DLL swap, kept around so a later failure can roll everything back.
struct DllSwapPlan {
    original: PathBuf,
    source: PathBuf,
    backup: PathBuf,
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/// Read-only inspection of a game folder and the configured Goldberg source.
///
/// Returns every `steam_api(64).dll` up to three levels deep, whether a Xero
/// backup already exists, and which source DLLs are available. Never writes.
pub fn inspect_game_steam_api(
    game_dir: &Path,
    goldberg_source_dir: Option<&Path>,
) -> Result<SteamApiInspection, String> {
    validate_local_dir(game_dir, "Game folder")?;

    let dlls = find_steam_api_dlls(game_dir)?;
    let backups = find_backups(game_dir);
    let is_active = backups.iter().any(|backup| is_steam_api_backup(backup));

    let source_dir = goldberg_source_dir
        .map(Path::to_path_buf)
        .filter(|path| !path.as_os_str().is_empty());
    let source_is_usable = source_dir
        .as_deref()
        .map(|path| !is_unc(&path.to_string_lossy()) && path.is_dir())
        .unwrap_or(false);

    let source_api32 =
        source_is_usable && source_dir.as_deref().map(|d| d.join(STEAM_API_DLL).is_file()).unwrap_or(false);
    let source_api64 =
        source_is_usable && source_dir.as_deref().map(|d| d.join(STEAM_API64_DLL).is_file()).unwrap_or(false);

    let dll_infos = dlls
        .iter()
        .map(|dll| {
            let backup = backup_path(&dll.path);
            let source = source_dir
                .as_deref()
                .map(|dir| display_path(&dir.join(dll.kind.file_name())))
                .unwrap_or_default();
            SteamApiDllInfo {
                path: display_path(&dll.path),
                file_name: dll.kind.file_name().to_string(),
                backup_path: display_path(&backup),
                backup_exists: backup.is_file(),
                source_path: source,
                source_available: match dll.kind {
                    SteamApiKind::Api32 => source_api32,
                    SteamApiKind::Api64 => source_api64,
                },
            }
        })
        .collect();

    Ok(SteamApiInspection {
        game_dir: display_path(game_dir),
        dlls: dll_infos,
        is_active,
        source_dir: source_dir
            .as_deref()
            .map(display_path)
            .unwrap_or_default(),
        source_api32,
        source_api64,
        app_id: String::new(),
    })
}

/// Backs up the original DLL(s), copies the matching Goldberg DLL(s) from the
/// user's source folder, writes `steam_settings/steam_appid.txt`, and returns
/// the Goldberg save paths that should be registered with the watcher.
///
/// Aborts without touching anything when no original DLL exists, the matching
/// source DLL is missing, or a `*.xero_backup` already exists.
pub fn enable_goldberg_setup(
    game_dir: &Path,
    app_id: &str,
    goldberg_source_dir: &Path,
) -> Result<GoldbergSetupOutcome, String> {
    let appdata = std::env::var_os("APPDATA").map(PathBuf::from);
    enable_goldberg_setup_in(game_dir, app_id, goldberg_source_dir, appdata.as_deref())
}

/// Restores every `*.xero_backup` DLL and the optional `steam_appid.txt`.
///
/// A `steam_appid.txt` is only removed when no backup of it exists — enable
/// always backs up a pre-existing file, so an un-backed-up copy was created by
/// Xero.
pub fn restore_original_steam_api(game_dir: &Path) -> Result<GoldbergRestoreOutcome, String> {
    validate_local_dir(game_dir, "Game folder")?;

    let mut dll_backups: Vec<(PathBuf, PathBuf)> = Vec::new();
    let mut app_id_backups: Vec<(PathBuf, PathBuf)> = Vec::new();

    for backup in find_backups(game_dir) {
        let Some(original) = original_from_backup(&backup) else {
            continue;
        };
        let Some(name) = original.file_name().and_then(|name| name.to_str()) else {
            continue;
        };

        if classify_dll_name(name).is_some() {
            dll_backups.push((backup, original));
        } else if name.eq_ignore_ascii_case("steam_appid.txt") {
            app_id_backups.push((backup, original));
        }
    }

    if dll_backups.is_empty() && app_id_backups.is_empty() {
        return Err("No Xero backup files were found in the game folder.".to_string());
    }

    let backed_up_app_ids: Vec<PathBuf> = app_id_backups
        .iter()
        .map(|(_, original)| original.clone())
        .collect();

    let mut restored_paths = Vec::new();
    for (backup, original) in &dll_backups {
        if original.exists() {
            fs::remove_file(original)
                .map_err(|e| format!("Failed to remove copied {}: {e}", display_path(original)))?;
        }
        fs::rename(backup, original)
            .map_err(|e| format!("Failed to restore {}: {e}", display_path(original)))?;
        restored_paths.push(original.clone());
    }

    // Put back every pre-existing steam_appid.txt Xero backed up.
    for (backup, original) in &app_id_backups {
        if original.exists() {
            let _ = fs::remove_file(original);
        }
        fs::rename(backup, original)
            .map_err(|e| format!("Failed to restore steam_appid.txt: {e}"))?;
    }

    // Remove Xero-created steam_appid.txt files next to the restored DLLs and
    // in the game root. Files that were backed up are left alone above.
    let mut candidate_dirs: Vec<PathBuf> = vec![game_dir.to_path_buf()];
    for (_, original) in &dll_backups {
        if let Some(parent) = original.parent() {
            if !candidate_dirs
                .iter()
                .any(|existing| same_path(existing, parent))
            {
                candidate_dirs.push(parent.to_path_buf());
            }
        }
    }

    let mut removed_app_id_file = false;
    for dir in &candidate_dirs {
        let app_id_file = dir.join("steam_settings").join("steam_appid.txt");
        if !app_id_file.is_file() {
            continue;
        }
        if backed_up_app_ids
            .iter()
            .any(|restored| same_path(restored, &app_id_file))
        {
            continue;
        }
        if fs::remove_file(&app_id_file).is_ok() {
            removed_app_id_file = true;
        }
    }

    Ok(GoldbergRestoreOutcome {
        restored_paths,
        removed_app_id_file,
    })
}

/// The two conventional Goldberg/GSE save files for an App ID.
pub fn goldberg_save_paths(app_id: &str) -> Vec<PathBuf> {
    std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .map(|appdata| goldberg_save_paths_in(&appdata, app_id))
        .unwrap_or_default()
}

/// Testable variant of [`goldberg_save_paths`] with an explicit `%APPDATA%` root.
pub fn goldberg_save_paths_in(appdata: &Path, app_id: &str) -> Vec<PathBuf> {
    vec![
        appdata
            .join("Goldberg SteamEmu Saves")
            .join(app_id)
            .join("achievements.json"),
        appdata.join("GSE Saves").join(app_id).join("achievements.json"),
    ]
}

/// Whether a game's stored achievement file points at a Goldberg/GSE save.
pub fn is_goldberg_save_path(path: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    lower.contains("goldberg steamemu saves") || lower.contains("gse saves")
}

/// Extracts a numeric App ID from a `...\<app_id>\achievements.json` path.
pub fn app_id_from_save_path(path: &str) -> Option<String> {
    let parent = Path::new(path.trim()).parent()?;
    let name = parent.file_name()?.to_str()?;
    if !name.is_empty() && name.chars().all(|c| c.is_ascii_digit()) {
        Some(name.to_string())
    } else {
        None
    }
}

// ---------------------------------------------------------------------------
// Enable implementation
// ---------------------------------------------------------------------------

fn enable_goldberg_setup_in(
    game_dir: &Path,
    app_id: &str,
    goldberg_source_dir: &Path,
    appdata: Option<&Path>,
) -> Result<GoldbergSetupOutcome, String> {
    let app_id = validate_app_id(app_id)?;
    validate_local_dir(game_dir, "Game folder")?;
    validate_local_dir(goldberg_source_dir, "Goldberg source folder")?;

    let game_canon = fs::canonicalize(game_dir)
        .map_err(|e| format!("Could not resolve the game folder: {e}"))?;
    let source_canon = fs::canonicalize(goldberg_source_dir)
        .map_err(|e| format!("Could not resolve the Goldberg source folder: {e}"))?;
    if source_canon == game_canon || source_canon.starts_with(&game_canon) {
        return Err(
            "The Goldberg source folder must be outside the game folder.".to_string(),
        );
    }

    let found = find_steam_api_dlls(game_dir)?;
    if found.is_empty() {
        return Err(
            "No steam_api.dll or steam_api64.dll was found in the game folder.".to_string(),
        );
    }

    // Pre-flight every swap before touching the game folder. This guarantees a
    // clean abort when a source DLL is missing or a backup already exists.
    let mut plans = Vec::new();
    for dll in &found {
        // Protect the original first: an existing backup always wins, even if
        // the configured source is currently incomplete.
        let backup = backup_path(&dll.path);
        if backup.exists() {
            return Err(format!(
                "Refusing to overwrite existing backup: {}",
                display_path(&backup)
            ));
        }

        let source = goldberg_source_dir.join(dll.kind.file_name());
        if !source.is_file() {
            return Err(format!(
                "The Goldberg source folder is missing {}.",
                dll.kind.file_name()
            ));
        }
        if same_path(&source, &dll.path) {
            return Err(
                "The Goldberg source files must not be the files being replaced.".to_string(),
            );
        }
        plans.push(DllSwapPlan {
            original: dll.path.clone(),
            source,
            backup,
        });
    }

    // `steam_settings/steam_appid.txt` goes next to every DLL (where Goldberg
    // looks, including `bin/` and `Engine/Binaries/...`) and in the game root.
    // Pre-flight backup collisions before creating or writing anything.
    let mut app_id_files: Vec<PathBuf> = Vec::new();
    for dir in std::iter::once(game_dir.to_path_buf()).chain(
        found
            .iter()
            .filter_map(|dll| dll.path.parent().map(Path::to_path_buf)),
    ) {
        let file = dir.join("steam_settings").join("steam_appid.txt");
        if app_id_files
            .iter()
            .any(|existing| same_path(existing, &file))
        {
            continue;
        }
        let backup = backup_path(&file);
        if backup.exists() {
            return Err(format!(
                "Refusing to overwrite existing backup: {}",
                display_path(&backup)
            ));
        }
        app_id_files.push(file);
    }

    // Create the folders and preserve any pre-existing app id file.
    for file in &app_id_files {
        if let Some(parent) = file.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create steam_settings folder: {e}"))?;
        }
        if file.is_file() {
            fs::copy(file, backup_path(file))
                .map_err(|e| format!("Failed to back up steam_appid.txt: {e}"))?;
        }
    }

    let mut applied: Vec<DllSwapPlan> = Vec::new();
    for plan in plans {
        if let Err(err) = apply_dll_swap(&plan) {
            rollback_dll_swaps(&applied);
            rollback_app_id_files(&app_id_files);
            return Err(err);
        }
        applied.push(plan);
    }

    for file in &app_id_files {
        if let Err(err) = fs::write(file, format!("{app_id}\n")) {
            rollback_dll_swaps(&applied);
            rollback_app_id_files(&app_id_files);
            return Err(format!("Failed to write steam_appid.txt: {err}"));
        }
    }

    let watch_paths = appdata
        .map(|root| goldberg_save_paths_in(root, app_id))
        .unwrap_or_default();
    let achievement_path = watch_paths.first().cloned().unwrap_or_default();

    Ok(GoldbergSetupOutcome {
        app_id: app_id.to_string(),
        backup_paths: applied.iter().map(|plan| plan.backup.clone()).collect(),
        copied_paths: applied.iter().map(|plan| plan.original.clone()).collect(),
        app_id_paths: app_id_files,
        achievement_path,
        watch_paths,
    })
}

fn apply_dll_swap(plan: &DllSwapPlan) -> Result<(), String> {
    fs::rename(&plan.original, &plan.backup).map_err(|e| {
        format!(
            "Failed to back up {}: {e}",
            display_path(&plan.original)
        )
    })?;

    if let Err(err) = fs::copy(&plan.source, &plan.original) {
        let _ = fs::remove_file(&plan.original);
        let _ = fs::rename(&plan.backup, &plan.original);
        return Err(format!(
            "Failed to copy {}: {err}",
            display_path(&plan.source)
        ));
    }

    Ok(())
}

fn rollback_dll_swaps(applied: &[DllSwapPlan]) {
    for plan in applied.iter().rev() {
        let _ = fs::remove_file(&plan.original);
        let _ = fs::rename(&plan.backup, &plan.original);
    }
}

fn rollback_app_id_files(files: &[PathBuf]) {
    for file in files.iter().rev() {
        let _ = fs::remove_file(file);
        let backup = backup_path(file);
        if backup.exists() {
            let _ = fs::rename(&backup, file);
        }
    }
}

// ---------------------------------------------------------------------------
// Path helpers
// ---------------------------------------------------------------------------

fn validate_app_id(app_id: &str) -> Result<&str, String> {
    let trimmed = app_id.trim();
    if trimmed.is_empty() || !trimmed.chars().all(|c| c.is_ascii_digit()) {
        return Err("Steam App ID must contain ASCII digits only.".to_string());
    }
    trimmed
        .parse::<u32>()
        .map_err(|_| "Steam App ID is out of range.".to_string())?;
    Ok(trimmed)
}

fn validate_local_dir(path: &Path, label: &str) -> Result<(), String> {
    let raw = path.to_string_lossy();
    if raw.trim().is_empty() {
        return Err(format!("{label} is empty."));
    }
    if is_unc(&raw) {
        return Err(format!(
            "{label} must be a local path (UNC paths are not allowed)."
        ));
    }
    if !path.is_dir() {
        return Err(format!(
            "{label} does not exist or is not a folder: {}",
            path.display()
        ));
    }
    Ok(())
}

/// Rejects `\\server\share` and `\\?\UNC\...` while allowing verbatim local
/// paths such as `\\?\C:\Games`.
fn is_unc(raw: &str) -> bool {
    if raw.starts_with(r"\\?\UNC\") || raw.starts_with("//?/UNC/") {
        return true;
    }
    let without_verbatim = raw.strip_prefix(r"\\?\").unwrap_or(raw);
    without_verbatim.starts_with(r"\\") || without_verbatim.starts_with("//")
}

fn backup_path(path: &Path) -> PathBuf {
    let mut raw: OsString = path.as_os_str().to_os_string();
    raw.push(BACKUP_SUFFIX);
    PathBuf::from(raw)
}

fn original_from_backup(backup: &Path) -> Option<PathBuf> {
    let name = backup.file_name()?.to_string_lossy();
    if name.len() <= BACKUP_SUFFIX.len() {
        return None;
    }
    let original = &name[..name.len() - BACKUP_SUFFIX.len()];
    Some(backup.with_file_name(original))
}

fn is_steam_api_backup(backup: &Path) -> bool {
    original_from_backup(backup)
        .and_then(|original| {
            original
                .file_name()
                .and_then(|name| name.to_str())
                .map(str::to_owned)
        })
        .and_then(|name| classify_dll_name(&name))
        .is_some()
}

fn classify_dll_name(name: &str) -> Option<SteamApiKind> {
    if name.eq_ignore_ascii_case(STEAM_API64_DLL) {
        Some(SteamApiKind::Api64)
    } else if name.eq_ignore_ascii_case(STEAM_API_DLL) {
        Some(SteamApiKind::Api32)
    } else {
        None
    }
}

fn display_path(path: &Path) -> String {
    strip_verbatim_prefix(path)
}

fn same_path(a: &Path, b: &Path) -> bool {
    a.to_string_lossy()
        .eq_ignore_ascii_case(&b.to_string_lossy())
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

/// Finds `steam_api.dll` / `steam_api64.dll` up to three levels deep without
/// following symlinks. Results are de-duplicated by path and capped.
fn find_steam_api_dlls(game_dir: &Path) -> Result<Vec<FoundSteamApi>, String> {
    let mut found = Vec::new();

    for entry in WalkDir::new(game_dir)
        .max_depth(WALK_MAX_DEPTH)
        .follow_links(false)
        .into_iter()
        .filter_map(Result::ok)
    {
        if found.len() >= MAX_DLLS {
            break;
        }
        if !entry.file_type().is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if let Some(kind) = classify_dll_name(&name) {
            found.push(FoundSteamApi {
                path: entry.into_path(),
                kind,
            });
        }
    }

    found.sort_by(|a, b| {
        a.path
            .to_string_lossy()
            .to_ascii_lowercase()
            .cmp(&b.path.to_string_lossy().to_ascii_lowercase())
    });
    Ok(found)
}

/// Collects every `*.xero_backup` file up to three levels deep.
fn find_backups(game_dir: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();

    for entry in WalkDir::new(game_dir)
        .max_depth(WALK_MAX_DEPTH)
        .follow_links(false)
        .into_iter()
        .filter_map(Result::ok)
    {
        if !entry.file_type().is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
        if name.ends_with(BACKUP_SUFFIX) {
            found.push(entry.into_path());
        }
    }

    found.sort_by(|a, b| {
        a.to_string_lossy()
            .to_ascii_lowercase()
            .cmp(&b.to_string_lossy().to_ascii_lowercase())
    });
    found
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::{
        app_id_from_save_path, enable_goldberg_setup_in, goldberg_save_paths_in,
        inspect_game_steam_api, is_goldberg_save_path, restore_original_steam_api,
    };

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "xero_goldberg_{label}_{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn write(path: &Path, contents: &str) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        fs::write(path, contents).unwrap();
    }

    fn read(path: &Path) -> String {
        fs::read_to_string(path).unwrap()
    }

    #[test]
    fn detects_dll_and_aborts_without_one() {
        let root = temp_dir("detect");
        let game = root.join("game");
        let source = root.join("source");
        fs::create_dir_all(game.join("bin")).unwrap();
        fs::create_dir_all(&source).unwrap();

        write(&game.join("bin").join("steam_api64.dll"), "ORIGINAL");
        write(&source.join("steam_api64.dll"), "GOLDBERG");

        let inspection = inspect_game_steam_api(&game, Some(&source)).unwrap();
        assert_eq!(inspection.dlls.len(), 1);
        assert_eq!(inspection.dlls[0].file_name, "steam_api64.dll");
        assert!(inspection.dlls[0].source_available);
        assert!(!inspection.is_active);
        assert!(inspection.source_api64);
        assert!(!inspection.source_api32);

        // A disc-only game with no DLL must abort before writing anything.
        let empty = root.join("empty");
        fs::create_dir_all(&empty).unwrap();
        let inspection = inspect_game_steam_api(&empty, Some(&source)).unwrap();
        assert!(inspection.dlls.is_empty());

        let err = enable_goldberg_setup_in(&empty, "480", &source, Some(&root)).unwrap_err();
        assert!(err.contains("No steam_api"));
        assert!(!empty.join("steam_settings").exists());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn enable_backs_up_copies_and_writes_app_id() {
        let root = temp_dir("enable");
        let game = root.join("game");
        let source = root.join("source");
        let appdata = root.join("appdata");
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(&source).unwrap();

        let original_path = game.join("steam_api64.dll");
        write(&original_path, "ORIGINAL");
        write(&source.join("steam_api64.dll"), "GOLDBERG");

        let outcome =
            enable_goldberg_setup_in(&game, "480", &source, Some(&appdata)).unwrap();

        assert_eq!(read(&original_path), "GOLDBERG");
        let backup = game.join("steam_api64.dll.xero_backup");
        assert_eq!(read(&backup), "ORIGINAL");
        assert_eq!(
            read(&game.join("steam_settings").join("steam_appid.txt")),
            "480\n"
        );
        assert_eq!(outcome.app_id, "480");
        assert_eq!(outcome.backup_paths, vec![backup.clone()]);
        assert_eq!(outcome.copied_paths, vec![original_path.clone()]);
        assert_eq!(
            outcome.watch_paths,
            goldberg_save_paths_in(&appdata, "480")
        );
        assert!(outcome
            .achievement_path
            .ends_with(Path::new("480").join("achievements.json")));

        assert_eq!(
            outcome.app_id_paths,
            vec![game.join("steam_settings").join("steam_appid.txt")]
        );

        let inspection = inspect_game_steam_api(&game, Some(&source)).unwrap();
        assert!(inspection.is_active);
        assert!(inspection.dlls[0].backup_exists);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn writes_app_id_next_to_a_dll_in_a_subfolder() {
        let root = temp_dir("subdir");
        let game = root.join("game");
        let source = root.join("source");
        let appdata = root.join("appdata");
        let dll = game
            .join("Engine")
            .join("Binaries")
            .join("Win64")
            .join("steam_api64.dll");
        fs::create_dir_all(dll.parent().unwrap()).unwrap();
        fs::create_dir_all(&source).unwrap();
        write(&dll, "ORIGINAL");
        write(&source.join("steam_api64.dll"), "GOLDBERG");

        let outcome = enable_goldberg_setup_in(&game, "480", &source, Some(&appdata)).unwrap();
        let next_to_dll = dll
            .parent()
            .unwrap()
            .join("steam_settings")
            .join("steam_appid.txt");
        let root_app_id = game.join("steam_settings").join("steam_appid.txt");
        assert_eq!(read(&next_to_dll), "480\n");
        assert_eq!(read(&root_app_id), "480\n");
        assert!(outcome.app_id_paths.contains(&next_to_dll));

        restore_original_steam_api(&game).unwrap();
        assert_eq!(read(&dll), "ORIGINAL");
        assert!(!next_to_dll.exists());
        assert!(!root_app_id.exists());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn repeated_enable_never_overwrites_an_existing_backup() {
        let root = temp_dir("double");
        let game = root.join("game");
        let source = root.join("source");
        let appdata = root.join("appdata");
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(&source).unwrap();

        let original_path = game.join("steam_api64.dll");
        write(&original_path, "ORIGINAL");
        write(&source.join("steam_api64.dll"), "GOLDBERG");

        enable_goldberg_setup_in(&game, "480", &source, Some(&appdata)).unwrap();
        let backup = game.join("steam_api64.dll.xero_backup");
        assert_eq!(read(&backup), "ORIGINAL");

        let err = enable_goldberg_setup_in(&game, "481", &source, Some(&appdata)).unwrap_err();
        assert!(err.contains("Refusing to overwrite"));
        assert_eq!(read(&backup), "ORIGINAL");
        assert_eq!(read(&original_path), "GOLDBERG");

        // A pre-existing backup is respected even before the first call.
        let root2 = temp_dir("preexisting");
        let game2 = root2.join("game");
        fs::create_dir_all(&game2).unwrap();
        write(&game2.join("steam_api.dll"), "ORIGINAL");
        write(&game2.join("steam_api.dll.xero_backup"), "KEEP-ME");
        let err = enable_goldberg_setup_in(&game2, "480", &source, Some(&appdata)).unwrap_err();
        assert!(err.contains("Refusing to overwrite"));
        assert_eq!(read(&game2.join("steam_api.dll.xero_backup")), "KEEP-ME");
        assert_eq!(read(&game2.join("steam_api.dll")), "ORIGINAL");

        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&root2);
    }

    #[test]
    fn restore_returns_the_original_state() {
        let root = temp_dir("restore");
        let game = root.join("game");
        let source = root.join("source");
        let appdata = root.join("appdata");
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(&source).unwrap();

        let original_path = game.join("steam_api64.dll");
        write(&original_path, "ORIGINAL");
        write(&source.join("steam_api64.dll"), "GOLDBERG");
        write(
            &game.join("steam_settings").join("steam_appid.txt"),
            "old-id\n",
        );

        enable_goldberg_setup_in(&game, "480", &source, Some(&appdata)).unwrap();
        assert_eq!(
            read(&game.join("steam_settings").join("steam_appid.txt")),
            "480\n"
        );

        let outcome = restore_original_steam_api(&game).unwrap();
        assert_eq!(read(&original_path), "ORIGINAL");
        assert!(!game.join("steam_api64.dll.xero_backup").exists());
        // The pre-existing app id file was backed up and restored.
        assert_eq!(
            read(&game.join("steam_settings").join("steam_appid.txt")),
            "old-id\n"
        );
        assert!(!outcome.removed_app_id_file);
        assert_eq!(outcome.restored_paths, vec![original_path.clone()]);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn restore_removes_a_xero_created_app_id_file() {
        let root = temp_dir("restore_appid");
        let game = root.join("game");
        let source = root.join("source");
        let appdata = root.join("appdata");
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(&source).unwrap();

        write(&game.join("steam_api.dll"), "ORIGINAL");
        write(&source.join("steam_api.dll"), "GOLDBERG");

        enable_goldberg_setup_in(&game, "1234", &source, Some(&appdata)).unwrap();
        let app_id_file = game.join("steam_settings").join("steam_appid.txt");
        assert!(app_id_file.is_file());

        let outcome = restore_original_steam_api(&game).unwrap();
        assert!(outcome.removed_app_id_file);
        assert!(!app_id_file.exists());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rejects_unc_paths_and_non_digit_app_ids() {
        let root = temp_dir("validate");
        let game = root.join("game");
        let source = root.join("source");
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(&source).unwrap();
        write(&game.join("steam_api64.dll"), "ORIGINAL");
        write(&source.join("steam_api64.dll"), "GOLDBERG");

        let err = enable_goldberg_setup_in(&game, "48a", &source, Some(&root)).unwrap_err();
        assert!(err.contains("digits"));

        let err = enable_goldberg_setup_in(&game, "", &source, Some(&root)).unwrap_err();
        assert!(err.contains("digits"));

        let unc = PathBuf::from(r"\\server\share\game");
        let err = enable_goldberg_setup_in(&unc, "480", &source, Some(&root)).unwrap_err();
        assert!(err.contains("local path"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn save_path_helpers_are_stable() {
        let appdata = PathBuf::from(r"C:\Users\demo\AppData\Roaming");
        let paths = goldberg_save_paths_in(&appdata, "286690");
        assert_eq!(paths.len(), 2);
        assert!(is_goldberg_save_path(&paths[0].to_string_lossy()));
        assert!(is_goldberg_save_path(&paths[1].to_string_lossy()));
        assert_eq!(
            app_id_from_save_path(&paths[0].to_string_lossy()).as_deref(),
            Some("286690")
        );
        assert!(!is_goldberg_save_path(r"C:\Saves\286690\achievements.json"));
    }
}
