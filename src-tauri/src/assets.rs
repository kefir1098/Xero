//! Managed artwork storage under `%APPDATA%/AuroraDesk/assets/`:
//! path normalization, copying user-selected images in, and safely reading them
//! back as data URLs for the WebView.

use std::fs;
use std::path::{Path, PathBuf};
use base64::Engine;
use uuid::Uuid;

use crate::cover_finder::sniff_safe_raster_extension;

const ALLOWED_IMAGE_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp", "bmp", "gif", "avif"];

pub fn strip_verbatim_prefix(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        stripped.to_string()
    } else {
        raw
    }
}

pub fn ensure_assets_dirs(app_data_root: &Path) -> Result<PathBuf, String> {
    let assets_dir = app_data_root.join("assets");
    fs::create_dir_all(assets_dir.join("covers"))
        .map_err(|e| format!("Failed to create covers directory: {e}"))?;
    fs::create_dir_all(assets_dir.join("banners"))
        .map_err(|e| format!("Failed to create banners directory: {e}"))?;
    Ok(assets_dir)
}

/// Copies an image file into `%APPDATA%/AuroraDesk/assets/{covers|banners}/`
/// if it is not already stored inside the managed assets folder.
pub fn import_artwork_file(
    app_data_root: &Path,
    source_path: &str,
    kind: &str,
) -> Result<String, String> {
    let trimmed = source_path.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }

    let assets_root = ensure_assets_dirs(app_data_root)?;
    let src = PathBuf::from(trimmed);
    if !src.exists() || !src.is_file() {
        return Err(format!("Artwork file does not exist: {trimmed}"));
    }

    // Canonicalize before prefix comparison so `..` segments cannot spoof the managed directory
    if let (Ok(canon_assets), Ok(canon_src)) = (assets_root.canonicalize(), src.canonicalize()) {
        let norm_assets = strip_verbatim_prefix(&canon_assets).to_lowercase();
        let norm_src = strip_verbatim_prefix(&canon_src).to_lowercase();
        if norm_src.starts_with(&norm_assets) {
            return Ok(strip_verbatim_prefix(&canon_src));
        }
    }

    let ext = src
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    if !ALLOWED_IMAGE_EXTS.contains(&ext.as_str()) {
        return Err(format!(
            "Unsupported image extension '.{ext}'. Supported: png, jpg, jpeg, webp, bmp."
        ));
    }

    let subfolder = match kind {
        "banner" | "banners" => "banners",
        _ => "covers",
    };

    let filename = format!("{}.{}", Uuid::new_v4(), ext);
    let destination = assets_root.join(subfolder).join(filename);

    fs::copy(&src, &destination)
        .map_err(|e| format!("Failed to copy artwork into AppData assets: {e}"))?;

    Ok(strip_verbatim_prefix(&destination))
}

/// Safely reads an image strictly confined inside `%APPDATA%/AuroraDesk/assets/`
/// and returns a `data:image/...;base64,...` URL for 100% reliable WebView2 rendering.
pub fn read_managed_artwork_data_url(
    app_data_root: &Path,
    file_path: &str,
) -> Result<String, String> {
    let trimmed = file_path.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }

    let assets_root = ensure_assets_dirs(app_data_root)?;
    let canon_assets = assets_root
        .canonicalize()
        .map_err(|e| format!("Cannot resolve assets directory: {e}"))?;
    let canon_target = Path::new(trimmed)
        .canonicalize()
        .map_err(|e| format!("Artwork file not found: {e}"))?;

    let norm_assets = strip_verbatim_prefix(&canon_assets).to_lowercase();
    let norm_target = strip_verbatim_prefix(&canon_target).to_lowercase();
    if !norm_target.starts_with(&norm_assets) {
        return Err("Refused to read file outside managed AuroraDesk assets directory.".to_string());
    }

    let bytes = fs::read(&canon_target)
        .map_err(|e| format!("Failed to read artwork bytes: {e}"))?;

    let mime = match sniff_safe_raster_extension(&bytes) {
        Some("png") => "image/png",
        Some("webp") => "image/webp",
        Some("jpg") => "image/jpeg",
        _ => match canon_target
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_lowercase())
            .as_deref()
        {
            Some("bmp") => "image/bmp",
            Some("gif") => "image/gif",
            Some("avif") => "image/avif",
            _ => return Err("Unsupported or invalid image header.".to_string()),
        },
    };

    let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(format!("data:{mime};base64,{encoded}"))
}
