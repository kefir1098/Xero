//! Local (offline) artwork lookup next to the game executable.

use std::path::Path;

use crate::assets::import_artwork_file;

use super::DiscoveredArtwork;

/// Looks for cover art beside the executable (`<stem>.png`, `cover.jpg`, `covers/`, `boxart/`, …).
pub(super) fn check_local_folder_artwork(
    app_data_dir: &Path,
    executable_path: &str,
) -> Option<DiscoveredArtwork> {
    let trimmed = executable_path.trim();
    if trimmed.is_empty() {
        return None;
    }
    let exe_path = Path::new(trimmed);
    let parent = exe_path.parent()?;
    let stem = exe_path.file_stem().and_then(|s| s.to_str()).unwrap_or("");

    let exts = ["png", "jpg", "jpeg", "webp"];
    let mut candidate_paths = Vec::new();

    if !stem.is_empty() {
        for ext in exts {
            candidate_paths.push(parent.join(format!("{stem}.{ext}")));
            candidate_paths.push(parent.join("covers").join(format!("{stem}.{ext}")));
            candidate_paths.push(parent.join("boxart").join(format!("{stem}.{ext}")));
            candidate_paths.push(parent.join("Named_Boxarts").join(format!("{stem}.{ext}")));
        }
    }

    for generic in ["cover", "poster", "boxart", "folder"] {
        for ext in exts {
            candidate_paths.push(parent.join(format!("{generic}.{ext}")));
        }
    }

    for candidate in candidate_paths {
        if candidate.is_file() {
            if let Ok(imported) =
                import_artwork_file(app_data_dir, &candidate.to_string_lossy(), "covers")
            {
                return Some(DiscoveredArtwork {
                    cover_path: imported,
                    banner_path: String::new(),
                    source: "Local Folder".to_string(),
                });
            }
        }
    }

    None
}
