//! Hardened HTTP helpers for achievement lookups: no automatic redirects, and
//! every hop must pass the artwork host allowlist.

use std::time::Duration;

use crate::cover_finder::is_allowed_artwork_url;

const USER_AGENT: &str = "AuroraDesk/1.0 (Windows Desktop Game Dashboard)";

/// Builds a `ureq` agent with native Windows TLS, manual redirects, sensible
/// timeouts, and the Aurora Desk user agent.
pub(super) fn build_http_agent() -> Result<ureq::Agent, String> {
    let tls = native_tls::TlsConnector::new()
        .map_err(|e| format!("Failed to initialize native Windows TLS: {e}"))?;
    Ok(ureq::AgentBuilder::new()
        .tls_connector(std::sync::Arc::new(tls))
        .redirects(0)
        .timeout_connect(Duration::from_secs(6))
        .timeout_read(Duration::from_secs(10))
        .user_agent(USER_AGENT)
        .build())
}

/// GETs a URL while validating each redirect hop against the host allowlist.
pub(super) fn safe_get_text(agent: &ureq::Agent, initial_url: &str) -> Option<String> {
    let mut current_url = initial_url.to_string();
    for _ in 0..=3 {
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
                let after = current_url.strip_prefix("https://")?;
                let host = after.split('/').next()?;
                format!("https://{host}{loc}")
            } else {
                return None;
            };
            current_url = next_url;
            continue;
        }
        if status == 200 {
            return resp.into_string().ok();
        }
        return None;
    }
    None
}
