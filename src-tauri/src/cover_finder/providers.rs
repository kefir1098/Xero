//! Remote artwork providers (Steam, GOG, Libretro thumbnails, Wikipedia).

use serde_json::Value;

use super::http::{download_image_to_appdata, safe_get};
use super::score::score_title_candidate;
use super::DiscoveredArtwork;

/// Searches Steam's store for a matching title, then tries its library cover/banner assets.
pub(super) fn search_steam_artwork(
    agent: &ureq::Agent,
    query: &str,
    app_data_dir: &std::path::Path,
    need_banner: bool,
) -> Option<DiscoveredArtwork> {
    let url = format!(
        "https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US",
        urlencoding::encode(query)
    );

    let json: Value = safe_get(agent, &url)?.into_json().ok()?;
    let items = json.get("items")?.as_array()?;
    if items.is_empty() {
        return None;
    }

    let mut ranked: Vec<(i32, u64)> = items
        .iter()
        .filter_map(|item| {
            let id = item.get("id")?.as_u64()?;
            let name = item.get("name")?.as_str()?;
            let score = score_title_candidate(query, name);
            if score >= 25 {
                Some((score, id))
            } else {
                None
            }
        })
        .collect();

    ranked.sort_by(|a, b| b.0.cmp(&a.0));

    for (_, appid) in ranked.into_iter().take(3) {
        let cover_urls = [
            format!(
                "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900_2x.jpg"
            ),
            format!(
                "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900_2x.jpg"
            ),
            format!(
                "https://cdn.akamai.steamstatic.com/steam/apps/{appid}/library_600x900_2x.jpg"
            ),
            format!(
                "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}/library_capsule_2x.jpg"
            ),
            format!(
                "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/library_capsule_2x.jpg"
            ),
            format!(
                "https://cdn.akamai.steamstatic.com/steam/apps/{appid}/library_600x900.jpg"
            ),
            format!(
                "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900.jpg"
            ),
        ];

        let mut saved_cover = None;
        for c_url in &cover_urls {
            if let Some(path) = download_image_to_appdata(agent, c_url, app_data_dir, "covers") {
                saved_cover = Some(path);
                break;
            }
        }

        if let Some(cover_path) = saved_cover {
            let mut banner_path = String::new();
            if need_banner {
                let banner_urls = [
                    format!(
                        "https://cdn.akamai.steamstatic.com/steam/apps/{appid}/library_hero.jpg"
                    ),
                    format!(
                        "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/library_hero.jpg"
                    ),
                    format!(
                        "https://cdn.akamai.steamstatic.com/steam/apps/{appid}/header.jpg"
                    ),
                    format!(
                        "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/header.jpg"
                    ),
                ];
                for b_url in &banner_urls {
                    if let Some(b_path) =
                        download_image_to_appdata(agent, b_url, app_data_dir, "banners")
                    {
                        banner_path = b_path;
                        break;
                    }
                }
            }

            return Some(DiscoveredArtwork {
                cover_path,
                banner_path,
                source: "Steam".to_string(),
            });
        }
    }

    None
}

/// Searches the GOG catalog and downloads vertical cover / background artwork.
pub(super) fn search_gog_artwork(
    agent: &ureq::Agent,
    query: &str,
    app_data_dir: &std::path::Path,
    need_banner: bool,
) -> Option<DiscoveredArtwork> {
    let url = format!(
        "https://catalog.gog.com/v1/catalog?limit=5&query={}&productType=in:game,pack",
        urlencoding::encode(query)
    );

    let json: Value = safe_get(agent, &url)?.into_json().ok()?;
    let products = json.get("products")?.as_array()?;

    for prod in products {
        let title = prod.get("title").and_then(|v| v.as_str()).unwrap_or("");
        if score_title_candidate(query, title) < 25 {
            continue;
        }
        if let Some(cover_url) = prod.get("coverVertical").and_then(|v| v.as_str()) {
            if let Some(cover_path) =
                download_image_to_appdata(agent, cover_url, app_data_dir, "covers")
            {
                let mut banner_path = String::new();
                if need_banner {
                    if let Some(bg_url) = prod.get("background").and_then(|v| v.as_str()) {
                        if let Some(b_path) =
                            download_image_to_appdata(agent, bg_url, app_data_dir, "banners")
                        {
                            banner_path = b_path;
                        }
                    }
                }
                return Some(DiscoveredArtwork {
                    cover_path,
                    banner_path,
                    source: "GOG".to_string(),
                });
            }
        }
    }

    None
}

/// Maps a platform label to Libretro thumbnail system folder names.
fn map_platform_to_libretro_systems(platform: &str) -> Vec<&'static str> {
    let p = platform.to_lowercase();
    if p.contains("playstation 2") || p == "ps2" {
        vec!["Sony - PlayStation 2"]
    } else if p.contains("playstation 3") || p == "ps3" {
        vec!["Sony - PlayStation 3"]
    } else if p.contains("psp") || p.contains("portable") {
        vec!["Sony - PlayStation Portable"]
    } else if p.contains("playstation") || p == "ps1" || p == "psx" {
        vec!["Sony - PlayStation"]
    } else if p.contains("gamecube") && p.contains("wii") {
        vec!["Nintendo - GameCube", "Nintendo - Wii"]
    } else if p.contains("wii u") {
        vec!["Nintendo - Wii U"]
    } else if p.contains("gamecube") {
        vec!["Nintendo - GameCube"]
    } else if p.contains("wii") {
        vec!["Nintendo - Wii"]
    } else if p.contains("xbox 360") {
        vec!["Microsoft - Xbox 360"]
    } else if p.contains("n64") || p.contains("nintendo 64") {
        vec!["Nintendo - Nintendo 64"]
    } else if p.contains("gba") || p.contains("advance") {
        vec!["Nintendo - Game Boy Advance"]
    } else if p.contains("snes") || p.contains("super nintendo") {
        vec!["Nintendo - Super Nintendo Entertainment System"]
    } else if p == "nes" || p.contains("entertainment system") {
        vec!["Nintendo - Nintendo Entertainment System"]
    } else if p.contains("nds") || p.contains("nintendo ds") {
        vec!["Nintendo - Nintendo DS"]
    } else {
        vec![]
    }
}

/// Searches Libretro's thumbnail server for console box art.
pub(super) fn search_libretro_boxart(
    agent: &ureq::Agent,
    query: &str,
    platform: &str,
    app_data_dir: &std::path::Path,
) -> Option<DiscoveredArtwork> {
    let systems = map_platform_to_libretro_systems(platform);
    if systems.is_empty() {
        return None;
    }

    // Libretro sanitizes `&*/:`?<>|\` to `_`
    let sanitized: String = query
        .chars()
        .map(|c| match c {
            '&' | '*' | '/' | ':' | '`' | '<' | '>' | '?' | '\\' | '|' => '_',
            _ => c,
        })
        .collect();

    let variants = [
        format!("{sanitized} (USA).png"),
        format!("{sanitized} (Europe).png"),
        format!("{sanitized} (USA, Europe).png"),
        format!("{sanitized} (World).png"),
        format!("{sanitized}.png"),
    ];

    for sys in systems {
        let enc_sys = urlencoding::encode(sys);
        for candidate in &variants {
            let enc_file = urlencoding::encode(candidate);
            let url = format!("https://thumbnails.libretro.com/{enc_sys}/Named_Boxarts/{enc_file}");
            if let Some(cover_path) =
                download_image_to_appdata(agent, &url, app_data_dir, "covers")
            {
                return Some(DiscoveredArtwork {
                    cover_path,
                    banner_path: String::new(),
                    source: "Libretro".to_string(),
                });
            }
        }
    }

    None
}

/// Searches Wikipedia page images for a game cover.
pub(super) fn search_wikipedia_boxart(
    agent: &ureq::Agent,
    query: &str,
    platform: &str,
    app_data_dir: &std::path::Path,
) -> Option<DiscoveredArtwork> {
    let search_phrase = if platform.trim().is_empty() || platform.eq_ignore_ascii_case("pc") {
        format!("{query} video game")
    } else {
        format!("{query} {platform} video game")
    };

    let url = format!(
        "https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch={}&gsrlimit=5&prop=pageimages&piprop=original|thumbnail&pithumbsize=1200",
        urlencoding::encode(&search_phrase)
    );

    let json: Value = safe_get(agent, &url)?.into_json().ok()?;
    let pages = json.get("query")?.get("pages")?.as_object()?;

    let mut candidates: Vec<(i64, String, String)> = Vec::new();
    for (_id, page) in pages {
        let index = page.get("index").and_then(|v| v.as_i64()).unwrap_or(99);
        let page_title = page.get("title").and_then(|v| v.as_str()).unwrap_or("");
        if score_title_candidate(query, page_title) < 20 {
            continue;
        }

        let thumb = page
            .get("thumbnail")
            .and_then(|t| t.get("source"))
            .and_then(|s| s.as_str());
        let orig = page
            .get("original")
            .and_then(|o| o.get("source"))
            .and_then(|s| s.as_str());

        if let Some(img_url) = orig.or(thumb) {
            let lower = img_url.to_lowercase();
            // Skip pure vector wordmarks when looking for box art
            if lower.ends_with(".svg") || lower.contains(".svg.") {
                continue;
            }
            candidates.push((index, page_title.to_string(), img_url.to_string()));
        }
    }

    candidates.sort_by_key(|c| c.0);

    for (_idx, _title, img_url) in candidates {
        if let Some(cover_path) =
            download_image_to_appdata(agent, &img_url, app_data_dir, "covers")
        {
            return Some(DiscoveredArtwork {
                cover_path,
                banner_path: String::new(),
                source: "Wikipedia".to_string(),
            });
        }
    }

    None
}
