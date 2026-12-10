//! Hardened HTTP helpers: no automatic redirects, host allowlist on every hop,
//! strict size caps, and magic-byte validation before writing images.

use std::fs;
use std::io::Read;
use std::path::Path;
use std::time::Duration;

use uuid::Uuid;

use crate::assets::{ensure_assets_dirs, strip_verbatim_prefix};

use super::validation::{is_allowed_artwork_url, sniff_safe_raster_extension};

const USER_AGENT: &str = "AuroraDesk/1.0 (Windows Desktop Game Dashboard)";
const MAX_IMAGE_BYTES: usize = 10 * 1024 * 1024; // 10 MB strict cap
const MAX_REDIRECTS: usize = 3;

/// Builds a `ureq` agent with native Windows TLS and manual redirect handling.
pub(crate) fn build_http_agent() -> Result<ureq::Agent, String> {
    let tls = native_tls::TlsConnector::new()
        .map_err(|e| format!("Failed to initialize native Windows TLS: {e}"))?;
    Ok(ureq::AgentBuilder::new()
        .tls_connector(std::sync::Arc::new(tls))
        .redirects(0) // Handle redirects manually so every hop passes domain allowlist validation
        .timeout_connect(Duration::from_secs(6))
        .timeout_read(Duration::from_secs(10))
        .user_agent(USER_AGENT)
        .build())
}

/// GETs a URL while validating each redirect hop against the host allowlist.
pub(super) fn safe_get(agent: &ureq::Agent, initial_url: &str) -> Option<ureq::Response> {
    let mut current_url = initial_url.to_string();
    for _ in 0..=MAX_REDIRECTS {
        if !is_allowed_artwork_url(&current_url) {
            return None;
        }
        let resp = agent.get(&current_url).call().ok()?;
        let status = resp.status();
        if (300..400).contains(&status) {
            let loc = resp.header("Location")?;
            let next_url = if loc.starts_with("https://") {
                loc.to_string()
            } else if loc.starts_with('/') {
                let after_scheme = current_url.strip_prefix("https://")?;
                let host = after_scheme.split('/').next()?;
                format!("https://{host}{loc}")
            } else {
                return None;
            };
            current_url = next_url;
            continue;
        }
        return if status == 200 { Some(resp) } else { None };
    }
    None
}

/// GETs a URL while validating each redirect hop, reading the response body as text.
pub(crate) fn safe_get_text(agent: &ureq::Agent, initial_url: &str) -> Option<String> {
    safe_get(agent, initial_url)?.into_string().ok()
}

/// Downloads an image into managed assets, rejecting tracking pixels and non-raster payloads.
pub(super) fn download_image_to_appdata(
    agent: &ureq::Agent,
    url: &str,
    app_data_dir: &Path,
    subfolder: &str,
) -> Option<String> {
    let resp = safe_get(agent, url)?;

    let mut bytes = Vec::new();
    resp.into_reader()
        .take((MAX_IMAGE_BYTES + 1) as u64)
        .read_to_end(&mut bytes)
        .ok()?;

    // Reject tiny tracking pixels (< 2 KB) and payloads exceeding MAX_IMAGE_BYTES
    if bytes.len() < 2048 || bytes.len() > MAX_IMAGE_BYTES {
        return None;
    }

    // Verify genuine JPEG / PNG / WebP magic bytes (blocks HTML, SVG, scripts, executables)
    let ext = sniff_safe_raster_extension(&bytes)?;

    let assets_root = ensure_assets_dirs(app_data_dir).ok()?;
    let safe_folder = if subfolder == "banners" {
        "banners"
    } else {
        "covers"
    };
    let dest = assets_root
        .join(safe_folder)
        .join(format!("{}.{}", Uuid::new_v4(), ext));

    fs::write(&dest, &bytes).ok()?;
    Some(strip_verbatim_prefix(&dest))
}
