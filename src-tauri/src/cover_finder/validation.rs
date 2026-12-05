//! Security validation for remote artwork URLs and downloaded image bytes.

/// Only these hosts (and their subdomains) may serve cover art.
const ALLOWED_ARTWORK_DOMAINS: &[&str] = &[
    "steampowered.com",
    "steamcommunity.com",
    "steamstatic.com",
    "akamaihd.net",
    "gog.com",
    "gog-statics.com",
    "thumbnails.libretro.com",
    "raw.githubusercontent.com",
    "wikipedia.org",
    "wikimedia.org",
];

/// Enforces HTTPS-only and strict domain allowlisting to prevent SSRF or untrusted host redirects.
pub fn is_allowed_artwork_url(raw_url: &str) -> bool {
    let trimmed = raw_url.trim();
    let Some(rest) = trimmed.strip_prefix("https://") else {
        return false;
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    // Reject userinfo (`user:pass@host`) and non-standard ports
    if authority.contains('@') || authority.contains(':') {
        return false;
    }
    let host = authority.to_ascii_lowercase();
    if host.is_empty() || host == "localhost" {
        return false;
    }

    ALLOWED_ARTWORK_DOMAINS.iter().any(|allowed| {
        host == *allowed || host.ends_with(&format!(".{allowed}"))
    })
}

/// Validates binary magic headers so only genuine JPEG, PNG, or WebP raster images are written to disk.
pub fn sniff_safe_raster_extension(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() < 12 {
        return None;
    }
    // JPEG: FF D8 FF
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("jpg");
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("png");
    }
    // WebP: "RIFF" .... "WEBP"
    if &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("webp");
    }
    None
}

#[cfg(test)]
mod tests {
    use super::{is_allowed_artwork_url, sniff_safe_raster_extension};

    #[test]
    fn enforces_https_and_domain_allowlist() {
        assert!(is_allowed_artwork_url(
            "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145360/library_600x900.jpg"
        ));
        assert!(is_allowed_artwork_url(
            "https://upload.wikimedia.org/wikipedia/en/thumb/c/cc/Hades_cover_art.jpg/250px-Hades_cover_art.jpg"
        ));
        // Reject HTTP, localhost/SSRF, custom ports, and untrusted hosts
        assert!(!is_allowed_artwork_url("http://shared.akamai.steamstatic.com/img.jpg"));
        assert!(!is_allowed_artwork_url("https://127.0.0.1/secret.png"));
        assert!(!is_allowed_artwork_url("https://localhost/secret.png"));
        assert!(!is_allowed_artwork_url("https://evil-example.com/steamstatic.com.jpg"));
        assert!(!is_allowed_artwork_url("https://steamstatic.com:8443/img.jpg"));
    }

    #[test]
    fn validates_magic_bytes_and_rejects_svg_or_exe() {
        let jpg = [0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0];
        let png = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0];
        let webp = *b"RIFF\x00\x00\x00\x00WEBP";
        let svg = *b"<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>";
        let exe = *b"MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00";

        assert_eq!(sniff_safe_raster_extension(&jpg), Some("jpg"));
        assert_eq!(sniff_safe_raster_extension(&png), Some("png"));
        assert_eq!(sniff_safe_raster_extension(&webp), Some("webp"));
        assert_eq!(sniff_safe_raster_extension(&svg), None);
        assert_eq!(sniff_safe_raster_extension(&exe), None);
    }
}
