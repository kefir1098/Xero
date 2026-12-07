use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};

use crate::parsers::humanize_api_name;
use crate::types::{AchievementMetadata, ParsedAchievement, SchemaError};

const BROWSER_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

#[derive(Debug, Serialize, Deserialize)]
struct CachedSchemaFile {
    app_id: u32,
    language: String,
    #[serde(default)]
    source: String,
    achievements: Vec<AchievementMetadata>,
}

/// Resolves localized achievement metadata (`displayName`, `description`, `icon`,
/// `global_percent`) using the strict lookup order:
/// 0. Game-local `steam_settings/achievements.json` schema (when a game dir is supplied)
/// 1. Local JSON cache (`steam_schema_<app_id>.json` / memory cache)
/// 2. Official Steam Web API (`ISteamUserStats/GetSchemaForGame/v2`) if an API key is configured
/// 3. Public, key-less `IPlayerService/GetGameAchievements/v1` endpoint
/// 4. Legacy Steam Community achievements HTML page fallback (`https://steamcommunity.com/stats/{app_id}/achievements/`)
pub struct SchemaResolver {
    steam_api_key: Option<String>,
    cache_dir: Option<PathBuf>,
    language: String,
    memory_cache: Mutex<HashMap<u32, Vec<AchievementMetadata>>>,
    /// Serializes outbound Steam requests so concurrent lookups do not flood Steam.
    fetch_gate: Mutex<()>,
}

impl SchemaResolver {
    pub fn new(
        steam_api_key: Option<String>,
        cache_dir: Option<PathBuf>,
        language: String,
    ) -> Self {
        let normalized_key = steam_api_key
            .map(|k| k.trim().to_string())
            .filter(|k| !k.is_empty());
        let lang = if language.trim().is_empty() {
            "english".to_string()
        } else {
            language.trim().to_string()
        };

        Self {
            steam_api_key: normalized_key,
            cache_dir,
            language: lang,
            memory_cache: Mutex::new(HashMap::new()),
            fetch_gate: Mutex::new(()),
        }
    }

    /// Resolves the ordered achievement schema for `app_id`.
    ///
    /// When `force_refresh` is `false`, returns immediately from the in-memory or
    /// local JSON disk cache if present without performing any network calls.
    pub fn resolve_schema_list(
        &self,
        app_id: u32,
        force_refresh: bool,
    ) -> Result<Vec<AchievementMetadata>, SchemaError> {
        self.resolve_schema_list_with_game_dir(app_id, None, force_refresh)
    }

    /// Like [`SchemaResolver::resolve_schema_list`], but first checks for a
    /// game-local `steam_settings/achievements.json` schema.
    ///
    /// The local schema is authoritative when present: it carries the real
    /// internal API IDs, so unlocks from Goldberg JSON / INI files match 1:1.
    pub fn resolve_schema_list_with_game_dir(
        &self,
        app_id: u32,
        game_dir: Option<&Path>,
        force_refresh: bool,
    ) -> Result<Vec<AchievementMetadata>, SchemaError> {
        // Step 0: game-local schema (offline, no network, real API IDs).
        if let Some(dir) = game_dir {
            if let Some(list) = self.try_local_game_schema(app_id, dir) {
                return Ok(list);
            }
        }

        // Step 1: in-memory / disk cache.
        if !force_refresh {
            if let Ok(guard) = self.memory_cache.lock() {
                if let Some(cached) = guard.get(&app_id) {
                    return Ok(cached.clone());
                }
            }

            if let Some(disk_list) = self.read_disk_cache(app_id)? {
                if let Ok(mut guard) = self.memory_cache.lock() {
                    guard.insert(app_id, disk_list.clone());
                }
                return Ok(disk_list);
            }
        }

        // Serialize network calls to stay rate-limit friendly.
        let _net_guard = self.fetch_gate.lock();

        // Double-check cache after acquiring gate in case a sibling thread just populated it.
        if !force_refresh {
            if let Ok(guard) = self.memory_cache.lock() {
                if let Some(cached) = guard.get(&app_id) {
                    return Ok(cached.clone());
                }
            }
        }

        // Step 2: Official Steam Web API (only when an API key is configured).
        let mut api_error: Option<SchemaError> = None;
        if let Some(ref api_key) = self.steam_api_key {
            match self.fetch_steam_web_api(api_key, app_id) {
                Ok(list) if !list.is_empty() => {
                    let _ = self.write_disk_cache(app_id, "steam_web_api", &list);
                    if let Ok(mut guard) = self.memory_cache.lock() {
                        guard.insert(app_id, list.clone());
                    }
                    return Ok(list);
                }
                Ok(_) => {
                    // Empty response from Web API -> try Steam Community page fallback before concluding empty.
                }
                Err(err) => {
                    api_error = Some(err);
                }
            }
        }

        // Step 3: Public, key-less Steam `Player.GetGameAchievements` endpoint.
        // This is what the modern Steam Community achievements page itself uses;
        // unlike the old /stats/ HTML page it still returns metadata for games
        // whose community page is now a client-rendered app.
        let mut game_achievements_error: Option<SchemaError> = None;
        match self.fetch_steam_game_achievements(app_id) {
            Ok(list) if !list.is_empty() => {
                let _ = self.write_disk_cache(app_id, "steam_game_achievements", &list);
                if let Ok(mut guard) = self.memory_cache.lock() {
                    guard.insert(app_id, list.clone());
                }
                return Ok(list);
            }
            Ok(_) => {
                // Empty response -> try the legacy HTML page before concluding empty.
            }
            Err(err) => {
                game_achievements_error = Some(err);
            }
        }

        // Step 4: Legacy Steam Community achievements HTML fallback.
        // Note: `fetch_steam_community_html` returns `Ok(vec![])` only when
        // Steam explicitly reports no stats/achievements exist (e.g. Undertale);
        // genuine HTTP or parse failures return `Err(...)`.
        match self.fetch_steam_community_html(app_id) {
            Ok(list) => {
                if !list.is_empty() {
                    let _ = self.write_disk_cache(app_id, "steam_community_html", &list);
                    if let Ok(mut guard) = self.memory_cache.lock() {
                        guard.insert(app_id, list.clone());
                    }
                }
                Ok(list)
            }
            Err(html_err) => {
                if let Some(prev_err) = game_achievements_error.or(api_error) {
                    Err(SchemaError::Http(format!("{prev_err}; fallback failed: {html_err}")))
                } else {
                    Err(html_err)
                }
            }
        }
    }

    /// Loads schema metadata indexed by lowercase `api_name` and `display_name`
    /// for quick enrichment of locally watched files.
    pub fn resolve_for_app(
        &self,
        app_id: u32,
    ) -> Result<HashMap<String, AchievementMetadata>, SchemaError> {
        let list = self.resolve_schema_list(app_id, false)?;
        Ok(index_metadata(list))
    }

    /// Enriches a parsed achievement record into `(title, description, icon_url)`
    /// using cached/resolved Steam schema metadata first, then file-provided fields,
    /// then a readable fallback derived from `api_name`.
    pub fn enrich_item(
        &self,
        steam_app_id: Option<u32>,
        item: &ParsedAchievement,
    ) -> (String, String, String) {
        let map = steam_app_id.and_then(|app_id| self.resolve_for_app(app_id).ok());
        let meta = map.as_ref().and_then(|m| {
            m.get(&item.api_name.to_ascii_lowercase()).or_else(|| {
                item.title
                    .as_deref()
                    .and_then(|t| m.get(&t.trim().to_ascii_lowercase()))
            })
        });

        let title = meta
            .map(|m| m.display_name.clone())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| item.title.clone().filter(|s| !s.trim().is_empty()))
            .unwrap_or_else(|| humanize_api_name(&item.api_name));

        let description = meta
            .and_then(|m| m.description.clone())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| item.description.clone().filter(|s| !s.trim().is_empty()))
            .unwrap_or_default();

        let icon_url = meta
            .map(|m| m.icon_url.clone())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| item.icon_url.clone().filter(|s| !s.trim().is_empty()))
            .unwrap_or_default();

        (title, description, icon_url)
    }

    /// Reads `<game_dir>/steam_settings/achievements.json` if it exists.
    ///
    /// Parsed entries are mirrored into the in-memory cache so later enrichment
    /// calls reuse the local schema instead of re-fetching from Steam. Nothing is
    /// written to the shared disk cache (the local file remains authoritative).
    fn try_local_game_schema(
        &self,
        app_id: u32,
        game_dir: &Path,
    ) -> Option<Vec<AchievementMetadata>> {
        let path = game_dir.join("steam_settings").join("achievements.json");
        if !path.is_file() {
            return None;
        }

        let list = parse_local_schema_file(&path).ok()?;
        if list.is_empty() {
            return None;
        }

        if let Ok(mut guard) = self.memory_cache.lock() {
            guard.insert(app_id, list.clone());
        }
        Some(list)
    }

    fn cache_file_path(&self, app_id: u32) -> Option<PathBuf> {
        self.cache_dir
            .as_ref()
            .map(|dir| dir.join(format!("steam_schema_{app_id}.json")))
    }

    fn read_disk_cache(
        &self,
        app_id: u32,
    ) -> Result<Option<Vec<AchievementMetadata>>, SchemaError> {
        let Some(path) = self.cache_file_path(app_id) else {
            return Ok(None);
        };
        if !path.is_file() {
            return Ok(None);
        }
        let raw = fs::read_to_string(&path)
            .map_err(|e| SchemaError::Io(format!("Failed to read '{}': {e}", path.display())))?;
        let parsed: CachedSchemaFile = serde_json::from_str(&raw).map_err(|e| {
            SchemaError::Parse(format!("Corrupt schema cache '{}': {e}", path.display()))
        })?;
        Ok(Some(parsed.achievements))
    }

    fn write_disk_cache(
        &self,
        app_id: u32,
        source: &str,
        list: &[AchievementMetadata],
    ) -> Result<(), SchemaError> {
        let Some(dir) = self.cache_dir.as_ref() else {
            return Ok(());
        };
        fs::create_dir_all(dir).map_err(|e| {
            SchemaError::Io(format!(
                "Failed to create schema cache dir '{}': {e}",
                dir.display()
            ))
        })?;

        let payload = CachedSchemaFile {
            app_id,
            language: self.language.clone(),
            source: source.to_string(),
            achievements: list.to_vec(),
        };
        let path = dir.join(format!("steam_schema_{app_id}.json"));
        write_json_atomic(&path, &payload)
    }

    fn fetch_steam_web_api(
        &self,
        api_key: &str,
        app_id: u32,
    ) -> Result<Vec<AchievementMetadata>, SchemaError> {
        let url = format!(
            "https://api.steampowered.com/ISteamUserStats/GetSchemaForGame/v2/?key={}&appid={}&l={}",
            urlencoding::encode(api_key),
            app_id,
            urlencoding::encode(&self.language),
        );

        let agent = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(6))
            .timeout_read(Duration::from_secs(10))
            .user_agent(BROWSER_USER_AGENT)
            .build();

        let resp = agent
            .get(&url)
            .call()
            .map_err(|e| SchemaError::Http(format!("Web API request failed: {e}")))?;

        let status = resp.status();
        if status != 200 {
            return Err(SchemaError::Http(format!(
                "Web API returned HTTP {status} for AppID {app_id}"
            )));
        }

        let json: serde_json::Value = resp
            .into_json()
            .map_err(|e| SchemaError::Parse(format!("Invalid Web API JSON: {e}")))?;

        let Some(arr) = json
            .pointer("/game/availableGameStats/achievements")
            .and_then(|v| v.as_array())
        else {
            return Ok(Vec::new());
        };

        let list: Vec<AchievementMetadata> = arr
            .iter()
            .filter_map(|entry| {
                let api_name = entry.get("name")?.as_str()?.trim().to_string();
                if api_name.is_empty() {
                    return None;
                }
                let display_name = entry
                    .get("displayName")
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .unwrap_or_else(|| humanize_api_name(&api_name));
                let description = entry
                    .get("description")
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string);
                let icon_url = entry
                    .get("icon")
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .unwrap_or("")
                    .to_string();
                let icon_gray_url = entry
                    .get("icongray")
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .unwrap_or("")
                    .to_string();

                Some(AchievementMetadata {
                    api_name,
                    display_name,
                    description,
                    icon_url,
                    icon_gray_url,
                    global_percent: None,
                })
            })
            .collect();

        Ok(list)
    }

    /// Fetches achievement metadata from the public `Player.GetGameAchievements`
    /// endpoint (`IPlayerService/GetGameAchievements/v1`).
    ///
    /// This endpoint does not require an API key, but it only returns data when
    /// a language is supplied. Icons come back as bare filenames; they are
    /// expanded into full Steam CDN URLs.
    fn fetch_steam_game_achievements(
        &self,
        app_id: u32,
    ) -> Result<Vec<AchievementMetadata>, SchemaError> {
        let url = format!(
            "https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/?appid={}&language={}&format=json",
            app_id,
            urlencoding::encode(&self.language),
        );

        let agent = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(6))
            .timeout_read(Duration::from_secs(10))
            .user_agent(BROWSER_USER_AGENT)
            .build();

        let resp = agent
            .get(&url)
            .call()
            .map_err(|e| SchemaError::Http(format!("GetGameAchievements request failed: {e}")))?;

        let status = resp.status();
        if status != 200 {
            return Err(SchemaError::Http(format!(
                "GetGameAchievements returned HTTP {status} for AppID {app_id}"
            )));
        }

        let json: serde_json::Value = resp
            .into_json()
            .map_err(|e| SchemaError::Parse(format!("Invalid GetGameAchievements JSON: {e}")))?;

        Ok(parse_game_achievements_json(app_id, &json))
    }

    fn fetch_steam_community_html(
        &self,
        app_id: u32,
    ) -> Result<Vec<AchievementMetadata>, SchemaError> {
        let url = format!(
            "https://steamcommunity.com/stats/{app_id}/achievements/?l={}",
            urlencoding::encode(&self.language),
        );

        let agent = ureq::AgentBuilder::new()
            .redirects(8)
            .timeout_connect(Duration::from_secs(6))
            .timeout_read(Duration::from_secs(10))
            .user_agent(BROWSER_USER_AGENT)
            .build();

        let resp = agent
            .get(&url)
            .call()
            .map_err(|e| SchemaError::Http(format!("Steam Community request failed: {e}")))?;

        let status = resp.status();
        if status != 200 {
            return Err(SchemaError::Http(format!(
                "Steam Community returned HTTP {status} for AppID {app_id}"
            )));
        }

        let final_url = resp.get_url().to_ascii_lowercase();
        let body = resp
            .into_string()
            .map_err(|e| SchemaError::Http(format!("Failed to read Steam Community HTML: {e}")))?;

        // When Steam redirects a /stats/<id>/achievements/ URL to a non-stats store/app page,
        // the title genuinely has no Steam achievements page.
        if !final_url.contains("/stats/") {
            return Ok(Vec::new());
        }

        parse_steam_community_html(&body)
    }
}

/// Parses a game-local `steam_settings/achievements.json` schema file.
///
/// Expected shape is a JSON array (an `{ "achievements": [...] }` wrapper is
/// also tolerated):
/// ```json
/// [
///   {
///     "name": "ACH_TANK",
///     "displayName": "Tank",
///     "description": "…",
///     "icon": "images/ach_tank.jpg",
///     "icongray": "images/ach_tank_gray.jpg"
///   }
/// ]
/// ```
pub fn parse_local_schema_file(path: &Path) -> Result<Vec<AchievementMetadata>, SchemaError> {
    let raw = fs::read_to_string(path).map_err(|e| {
        SchemaError::Io(format!(
            "Failed to read local schema '{}': {e}",
            path.display()
        ))
    })?;
    let json: serde_json::Value = serde_json::from_str(&raw).map_err(|e| {
        SchemaError::Parse(format!(
            "Invalid local schema JSON '{}': {e}",
            path.display()
        ))
    })?;
    Ok(parse_local_schema_json(&json))
}

/// Parses the in-memory JSON value of a local Steam schema.
///
/// `name` supplies the real internal API ID. `displayName` accepts either a
/// plain string or a language object (`{"english": "Tank", ...}`), falling back
/// to `english` and then to the first available language.
pub fn parse_local_schema_json(json: &serde_json::Value) -> Vec<AchievementMetadata> {
    let Some(arr) = json
        .as_array()
        .or_else(|| json.get("achievements").and_then(|v| v.as_array()))
    else {
        return Vec::new();
    };

    arr.iter()
        .filter_map(|entry| {
            let obj = entry.as_object()?;
            let api_name = obj
                .get("name")
                .or_else(|| obj.get("api_name"))
                .or_else(|| obj.get("apiName"))
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())?
                .to_string();

            let display_name = obj
                .get("displayName")
                .or_else(|| obj.get("display_name"))
                .and_then(localized_string)
                .unwrap_or_else(|| humanize_api_name(&api_name));

            let description = obj
                .get("description")
                .or_else(|| obj.get("desc"))
                .and_then(localized_string);

            let icon_url = obj
                .get("icon")
                .or_else(|| obj.get("icon_url"))
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("")
                .to_string();

            let icon_gray_url = obj
                .get("icongray")
                .or_else(|| obj.get("icon_gray"))
                .or_else(|| obj.get("iconGray"))
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("")
                .to_string();

            Some(AchievementMetadata {
                api_name,
                display_name,
                description,
                icon_url,
                icon_gray_url,
                global_percent: None,
            })
        })
        .collect()
}

/// Accepts both `"Tank"` and `{"english": "Tank", "german": "Panzer"}`.
fn localized_string(value: &serde_json::Value) -> Option<String> {
    match value {
        serde_json::Value::String(text) => {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        serde_json::Value::Object(map) => {
            for preferred in ["english", "en", "en-us", "en_us"] {
                if let Some(candidate) = map
                    .iter()
                    .find(|(key, _)| key.eq_ignore_ascii_case(preferred))
                    .map(|(_, value)| value)
                {
                    if let Some(text) = localized_string(candidate) {
                        return Some(text);
                    }
                }
            }
            map.values().find_map(localized_string)
        }
        _ => None,
    }
}

/// Parses the JSON response of `IPlayerService/GetGameAchievements/v1`.
///
/// Response shape:
/// `{ "response": { "achievements": [ { "internal_name", "localized_name",
/// "localized_desc", "icon", "icon_gray", "player_percent_unlocked", ... } ] } }`
///
/// `player_percent_unlocked` is a string in the current API ("6.8"), but older
/// responses used a number, so both are accepted. Icons are bare filenames and
/// are expanded into Steam CDN URLs.
pub fn parse_game_achievements_json(app_id: u32, json: &serde_json::Value) -> Vec<AchievementMetadata> {
    let Some(arr) = json
        .pointer("/response/achievements")
        .and_then(|v| v.as_array())
    else {
        return Vec::new();
    };

    arr.iter()
        .filter_map(|entry| {
            let api_name = entry
                .get("internal_name")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToString::to_string)?;

            let display_name = entry
                .get("localized_name")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToString::to_string)
                .unwrap_or_else(|| humanize_api_name(&api_name));

            let description = entry
                .get("localized_desc")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToString::to_string);

            let icon_url = entry
                .get("icon")
                .and_then(|v| v.as_str())
                .map(|name| steam_app_asset_url(app_id, name))
                .unwrap_or_default();

            let icon_gray_url = entry
                .get("icon_gray")
                .and_then(|v| v.as_str())
                .map(|name| steam_app_asset_url(app_id, name))
                .unwrap_or_default();

            let global_percent = entry.get("player_percent_unlocked").and_then(|v| {
                v.as_str()
                    .and_then(parse_percent)
                    .or_else(|| v.as_f64().map(|f| f as f32))
            });

            Some(AchievementMetadata {
                api_name,
                display_name,
                description,
                icon_url,
                icon_gray_url,
                global_percent,
            })
        })
        .collect()
}

/// Expands a bare Steam app asset filename into a full CDN URL. Absolute URLs
/// (some schema sources already include them) are passed through unchanged.
fn steam_app_asset_url(app_id: u32, name: &str) -> String {
    let name = name.trim();
    if name.is_empty() {
        return String::new();
    }
    if name.starts_with("http://") || name.starts_with("https://") {
        return name.to_string();
    }
    format!(
        "https://shared.fastly.steamstatic.com/community_assets/images/apps/{app_id}/{name}"
    )
}

fn is_no_achievements_steam_message(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    [
        "no stats are available",
        "no stats available",
        "stats are not available",
        "does not have any achievements",
        "doesn't have any achievements",
        "no achievements",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

/// Parses Steam Community's `/stats/{app_id}/achievements/` HTML page using CSS selectors.
///
/// - `.achieveRow`: individual achievement container
/// - `.achieveTxt h3`: achievement title
/// - `.achieveTxt h5`: optional description (`None` when hidden/empty)
/// - `.achieveImgHolder img[src]`: unlocked achievement icon URL
/// - `.achievePercent`: global unlock percentage (`Option<f32>`)
pub fn parse_steam_community_html(html: &str) -> Result<Vec<AchievementMetadata>, SchemaError> {
    let document = Html::parse_document(html);

    let row_sel = Selector::parse(".achieveRow")
        .map_err(|e| SchemaError::Parse(format!("Invalid selector .achieveRow: {e:?}")))?;
    let title_sel = Selector::parse(".achieveTxt h3")
        .map_err(|e| SchemaError::Parse(format!("Invalid selector h3: {e:?}")))?;
    let desc_sel = Selector::parse(".achieveTxt h5")
        .map_err(|e| SchemaError::Parse(format!("Invalid selector h5: {e:?}")))?;
    let img_sel = Selector::parse(".achieveImgHolder img")
        .map_err(|e| SchemaError::Parse(format!("Invalid selector img: {e:?}")))?;
    let pct_sel = Selector::parse(".achievePercent")
        .map_err(|e| SchemaError::Parse(format!("Invalid selector .achievePercent: {e:?}")))?;
    let error_sel = Selector::parse("#message, .error_ctn")
        .map_err(|e| SchemaError::Parse(format!("Invalid error selector: {e:?}")))?;

    let mut out = Vec::new();

    for (idx, row) in document.select(&row_sel).enumerate() {
        let display_name = row
            .select(&title_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .unwrap_or_default()
            .trim()
            .to_string();

        if display_name.is_empty() {
            continue;
        }

        let description = row
            .select(&desc_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let icon_url = row
            .select(&img_sel)
            .next()
            .and_then(|el| el.value().attr("src"))
            .map(|s| s.trim().to_string())
            .unwrap_or_default();

        let global_percent = row
            .select(&pct_sel)
            .next()
            .map(|el| el.text().collect::<String>())
            .and_then(|raw| parse_percent(&raw));

        out.push(AchievementMetadata {
            api_name: make_deterministic_id(idx, &display_name),
            display_name,
            description,
            icon_url,
            icon_gray_url: String::new(),
            global_percent,
        });
    }

    if out.is_empty() {
        // Distinguish an explicit Steam error page from a game that genuinely has 0 achievements.
        for err_node in document.select(&error_sel) {
            let txt = err_node.text().collect::<String>().trim().to_string();
            if txt.is_empty() {
                continue;
            }
            if is_no_achievements_steam_message(&txt) {
                return Ok(Vec::new());
            }
            return Err(SchemaError::Parse(format!(
                "Steam returned error page instead of achievements: {txt}"
            )));
        }
    }

    Ok(out)
}

fn parse_percent(raw: &str) -> Option<f32> {
    let cleaned = raw.trim().trim_end_matches('%').trim().replace(',', ".");
    cleaned.parse::<f32>().ok()
}

fn make_deterministic_id(idx: usize, title: &str) -> String {
    let mut slug = String::with_capacity(title.len());
    let mut prev_sep = false;
    for ch in title.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            prev_sep = false;
        } else if !prev_sep && !slug.is_empty() {
            slug.push('_');
            prev_sep = true;
        }
    }
    let slug = slug.trim_matches('_');
    if slug.is_empty() {
        format!("steam_{idx:03}")
    } else {
        format!("steam_{idx:03}_{slug}")
    }
}

fn index_metadata(list: Vec<AchievementMetadata>) -> HashMap<String, AchievementMetadata> {
    let mut map = HashMap::with_capacity(list.len() * 2);
    for item in list {
        map.insert(item.api_name.to_ascii_lowercase(), item.clone());
        map.entry(item.display_name.to_ascii_lowercase())
            .or_insert(item);
    }
    map
}

fn write_json_atomic<T: Serialize>(path: &Path, value: &T) -> Result<(), SchemaError> {
    let serialized = serde_json::to_string_pretty(value)
        .map_err(|e| SchemaError::Io(format!("Failed to serialize schema cache: {e}")))?;
    fs::write(path, serialized).map_err(|e| {
        SchemaError::Io(format!(
            "Failed to write schema cache '{}': {e}",
            path.display()
        ))
    })
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::{
        parse_game_achievements_json, parse_local_schema_json, parse_steam_community_html,
        SchemaResolver,
    };
    use crate::types::{AchievementMetadata, ParsedAchievement, SchemaError};

    #[test]
    fn resolver_prefers_local_game_schema_over_network() {
        let tmp_dir = std::env::temp_dir().join(format!(
            "aw_local_schema_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let settings = tmp_dir.join("steam_settings");
        fs::create_dir_all(&settings).unwrap();
        fs::write(
            settings.join("achievements.json"),
            r#"[{"name":"ACH_LOCAL","displayName":"Local Only"}]"#,
        )
        .unwrap();

        let resolver = SchemaResolver::new(None, None, "english".to_string());
        let list = resolver
            .resolve_schema_list_with_game_dir(424242, Some(&tmp_dir), false)
            .expect("local schema should resolve without network");

        assert_eq!(list.len(), 1);
        assert_eq!(list[0].api_name, "ACH_LOCAL");
        assert_eq!(list[0].display_name, "Local Only");

        let _ = fs::remove_dir_all(&tmp_dir);
    }

    #[test]
    fn parses_local_schema_with_string_and_language_object_names() {
        let json: serde_json::Value = serde_json::from_str(
            r#"[
              {
                "name": "ACH_TANK",
                "displayName": "Tank",
                "description": "Kill 10 enemies in a row without taking any damage",
                "icon": "images/ach_tank.jpg",
                "icongray": "images/ach_tank_gray.jpg"
              },
              {
                "name": "ACH_GHOST",
                "displayName": {"english": "Ghost", "german": "Geist"},
                "description": {"english": "Finish undetected"}
              }
            ]"#,
        )
        .unwrap();

        let list = parse_local_schema_json(&json);
        assert_eq!(list.len(), 2);

        assert_eq!(list[0].api_name, "ACH_TANK");
        assert_eq!(list[0].display_name, "Tank");
        assert_eq!(
            list[0].description.as_deref(),
            Some("Kill 10 enemies in a row without taking any damage")
        );
        assert_eq!(list[0].icon_url, "images/ach_tank.jpg");
        assert_eq!(list[0].icon_gray_url, "images/ach_tank_gray.jpg");

        assert_eq!(list[1].api_name, "ACH_GHOST");
        assert_eq!(list[1].display_name, "Ghost");
        assert_eq!(list[1].description.as_deref(), Some("Finish undetected"));
        assert_eq!(list[1].icon_url, "");
    }

    #[test]
    fn local_schema_accepts_wrapped_achievements_array_and_skips_unnamed_entries() {
        let json: serde_json::Value = serde_json::from_str(
            r#"{"achievements":[
              {"name":"ACH_OK","displayName":"OK"},
              {"displayName":"Missing ID"}
            ]}"#,
        )
        .unwrap();

        let list = parse_local_schema_json(&json);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].api_name, "ACH_OK");
    }

    #[test]
    fn parses_get_game_achievements_json_and_builds_icon_urls() {
        let json: serde_json::Value = serde_json::from_str(
            r#"{
              "response": {
                "achievements": [
                  {
                    "internal_name": "2033_air_bender",
                    "localized_name": "Air Bender",
                    "localized_desc": "Kill 50 humans with pneumatic weapons.",
                    "icon": "9ab9949c908b669ecdec318dd9303f2d8c3f2314.jpg",
                    "icon_gray": "955747179aab607d0be0e276cd824f46b2034263.jpg",
                    "hidden": false,
                    "player_percent_unlocked": "6.8",
                    "internal_key": 256
                  },
                  {
                    "internal_name": "boss_01",
                    "localized_name": "",
                    "localized_desc": "",
                    "icon": "https://example.invalid/absolute.jpg",
                    "icon_gray": "",
                    "player_percent_unlocked": 12.5
                  }
                ]
              }
            }"#,
        )
        .unwrap();

        let list = parse_game_achievements_json(286690, &json);
        assert_eq!(list.len(), 2);

        assert_eq!(list[0].api_name, "2033_air_bender");
        assert_eq!(list[0].display_name, "Air Bender");
        assert_eq!(
            list[0].description.as_deref(),
            Some("Kill 50 humans with pneumatic weapons.")
        );
        assert_eq!(
            list[0].icon_url,
            "https://shared.fastly.steamstatic.com/community_assets/images/apps/286690/9ab9949c908b669ecdec318dd9303f2d8c3f2314.jpg"
        );
        assert_eq!(list[0].global_percent, Some(6.8));

        // Missing localized name falls back to a humanized API name; absolute
        // icon URLs are preserved and numeric percentages still parse.
        assert_eq!(list[1].display_name, "Boss 01");
        assert_eq!(list[1].description, None);
        assert_eq!(list[1].icon_url, "https://example.invalid/absolute.jpg");
        assert_eq!(list[1].icon_gray_url, "");
        assert_eq!(list[1].global_percent, Some(12.5));
    }

    #[test]
    fn parse_get_game_achievements_json_handles_missing_response() {
        let json: serde_json::Value = serde_json::from_str(r#"{"response":{}}"#).unwrap();
        assert!(parse_game_achievements_json(1, &json).is_empty());
    }

    #[test]
    fn parses_steam_community_html_with_hidden_and_percent_rows() {
        let html = r#"
        <!doctype html>
        <html>
          <body>
            <div id="mainContents">
              <div class="achieveRow">
                <div class="achieveImgHolder">
                  <img src="https://shared.fastly.steamstatic.com/steamcommunity/public/images/apps/286690/airbender.jpg" />
                </div>
                <div class="achieveTxtHolder">
                  <div class="achievePercent">42.8%</div>
                  <div class="achieveTxt">
                    <h3 class="ellipsis">Air Bender</h3>
                    <h5>Kill 50 humans with pneumatic weapons</h5>
                  </div>
                </div>
              </div>
              <div class="achieveRow">
                <div class="achieveImgHolder">
                  <img src="https://shared.fastly.steamstatic.com/steamcommunity/public/images/apps/286690/enlightened.jpg" />
                </div>
                <div class="achieveTxtHolder">
                  <div class="achievePercent">14.3%</div>
                  <div class="achieveTxt">
                    <h3 class="ellipsis">Enlightened</h3>
                    <h5></h5>
                  </div>
                </div>
              </div>
            </div>
          </body>
        </html>
        "#;

        let parsed = parse_steam_community_html(html).expect("valid html should parse");
        assert_eq!(parsed.len(), 2);

        assert_eq!(parsed[0].api_name, "steam_000_air_bender");
        assert_eq!(parsed[0].display_name, "Air Bender");
        assert_eq!(
            parsed[0].description.as_deref(),
            Some("Kill 50 humans with pneumatic weapons")
        );
        assert_eq!(
            parsed[0].icon_url,
            "https://shared.fastly.steamstatic.com/steamcommunity/public/images/apps/286690/airbender.jpg"
        );
        assert_eq!(parsed[0].global_percent, Some(42.8));

        assert_eq!(parsed[1].api_name, "steam_001_enlightened");
        assert_eq!(parsed[1].display_name, "Enlightened");
        assert_eq!(parsed[1].description, None);
        assert_eq!(parsed[1].global_percent, Some(14.3));
    }

    #[test]
    fn returns_parse_error_for_steam_error_page_instead_of_empty_list() {
        let error_html = r#"
        <html><body>
          <div id="message">
            <h1>Sorry!</h1>
            <p class="sectionText">An error was encountered while processing your request.</p>
          </div>
        </body></html>
        "#;

        let res = parse_steam_community_html(error_html);
        assert!(matches!(res, Err(SchemaError::Parse(_))));
    }

    #[test]
    fn treats_steam_no_stats_available_message_as_empty_achievements() {
        let html = r#"
        <html><body>
          <div id="message">
            <h1>Notice</h1>
            <p class="sectionText">No stats are available for this game.</p>
          </div>
        </body></html>
        "#;

        let list = parse_steam_community_html(html)
            .expect("Steam 'No stats are available' should return an empty list instead of an error");
        assert!(list.is_empty());
    }

    #[test]
    fn reads_and_enriches_from_local_offline_cache_without_network() {
        let tmp_dir = std::env::temp_dir().join(format!(
            "aw_schema_test_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&tmp_dir).unwrap();

        let resolver = SchemaResolver::new(None, Some(tmp_dir.clone()), "english".to_string());
        let list = vec![AchievementMetadata {
            api_name: "BOSS_01".to_string(),
            display_name: "Margit the Fell".to_string(),
            description: Some("Defeated Margit, the Fell Omen.".to_string()),
            icon_url: "https://example.invalid/icon.jpg".to_string(),
            icon_gray_url: String::new(),
            global_percent: Some(61.5),
        }];
        resolver
            .write_disk_cache(1245620, "test", &list)
            .unwrap();

        // New instance (empty memory cache, no API key) reads directly from disk cache
        let cold_resolver =
            SchemaResolver::new(None, Some(tmp_dir.clone()), "english".to_string());
        let raw_item = ParsedAchievement {
            api_name: "BOSS_01".to_string(),
            title: None,
            description: None,
            icon_url: None,
            unlocked: true,
            unlocked_at: None,
        };

        let (title, desc, icon) = cold_resolver.enrich_item(Some(1245620), &raw_item);
        assert_eq!(title, "Margit the Fell");
        assert_eq!(desc, "Defeated Margit, the Fell Omen.");
        assert_eq!(icon, "https://example.invalid/icon.jpg");

        let _ = fs::remove_dir_all(&tmp_dir);
    }

    #[test]
    #[ignore = "Requires live internet access to api.steampowered.com"]
    fn live_fetches_metro_2033_redux_286690_achievements() {
        let tmp_dir = std::env::temp_dir().join(format!(
            "aw_live_286690_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&tmp_dir).unwrap();

        let resolver = SchemaResolver::new(None, Some(tmp_dir.clone()), "english".to_string());
        let items = resolver
            .resolve_schema_list(286690, false)
            .expect("Metro 2033 Redux schema should resolve without API key");

        println!("Resolved {} achievements for AppID 286690", items.len());
        assert_eq!(items.len(), 49, "Expected 49 achievements for Metro 2033 Redux");
        assert!(!items[0].display_name.is_empty());
        assert!(!items[0].icon_url.is_empty());

        // Second call must hit local JSON cache file
        let cache_file = tmp_dir.join("steam_schema_286690.json");
        assert!(cache_file.is_file());
        let cached = resolver
            .resolve_schema_list(286690, false)
            .expect("Cached lookup should succeed");
        assert_eq!(cached.len(), 49);

        let _ = fs::remove_dir_all(&tmp_dir);
    }

    #[test]
    #[ignore = "Requires live internet access to api.steampowered.com"]
    fn live_fetches_elden_ring_1245620_achievements() {
        let tmp_dir = std::env::temp_dir().join(format!(
            "aw_live_1245620_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&tmp_dir).unwrap();

        let resolver = SchemaResolver::new(None, Some(tmp_dir.clone()), "english".to_string());
        let items = resolver
            .resolve_schema_list(1245620, false)
            .expect("Elden Ring schema should resolve without API key");

        println!("Resolved {} achievements for AppID 1245620", items.len());
        assert_eq!(items.len(), 42, "Expected 42 achievements for Elden Ring");
        assert!(!items[0].display_name.is_empty());
        assert!(!items[0].icon_url.is_empty());
        assert!(items.iter().any(|a| a.api_name == "ACH00"));

        let cache_file = tmp_dir.join("steam_schema_1245620.json");
        assert!(cache_file.is_file());

        let _ = fs::remove_dir_all(&tmp_dir);
    }
}
