# Achievement Watcher (`achievement-watcher`)

Standalone, passive Rust module for monitoring local achievement files, resolving Steam schema metadata with an offline cache, diffing unlock state against a silent baseline, and emitting spaced `achievement:unlocked` events.

This crate has **zero dependencies** on Xero/Aurora Desk, Tauri, or SQLite and can be maintained or tested independently via:

```sh
cargo test --manifest-path achievement-watcher/Cargo.toml
```

---

## Architecture & Module Map

```text
achievement-watcher/
├── Cargo.toml
├── README.md
└── src/
    ├── lib.rs            # Public API: AchievementWatcher (start, stop, add_watch_path, set_mode, on_event, ...)
    ├── types.rs          # Config, WatchTarget, WatcherMode, ParsedAchievement, WatcherEvent
    ├── watcher.rs        # Passive filesystem monitor with 300–500 ms stability debouncing
    ├── diff.rs           # Silent baseline capture + locked -> unlocked transition diffing
    ├── schema.rs         # Steam Web API (ISteamUserStats/GetSchemaForGame/v2) + local JSON offline cache
    ├── queue.rs          # Thread-safe FIFO notification queue with configurable spacing
    └── parsers/
        ├── mod.rs        # AchievementParser trait & ParserRegistry
        ├── json.rs       # Array, wrapped array, and key-map JSON formats
        ├── ini.rs        # Section-based and flat key-value INI formats
        └── delimited.rs  # CSV / TXT formats
```

---

## Operating Modes

- **`WatcherMode::AutoWhilePlaying`** *(Default)*: Polls watched targets only while an active game is reported via `notify_game_started(game_id, target)`. Runs one final flush pass on `notify_game_stopped(game_id)` and idles again.
- **`WatcherMode::AlwaysOn`**: Continuously monitors all registered targets while `start()` is active.
- **`WatcherMode::Manual`**: Passive idle mode; files are only scanned when `trigger_manual_scan()` is called.

---

## Configuration (`WatcherConfig`)

| Field | Default | Description |
| --- | --- | --- |
| `mode` | `AutoWhilePlaying` | Operating mode |
| `debounce_ms` | `400` | Wait window (`100..=5000` ms) after a file stops changing before parsing |
| `poll_interval_ms` | `150` | Filesystem metadata polling interval |
| `queue_interval_ms` | `4500` | Delay between consecutive `achievement:unlocked` events |
| `steam_api_key` | `None` | Optional Steam Web API key for `GetSchemaForGame/v2` |
| `schema_cache_dir` | `None` | Optional directory where fetched Steam schemas are cached as `steam_schema_<app_id>.json` |
| `language` | `"english"` | Localization language passed to `GetSchemaForGame/v2` |

---

## Typed Events (`WatcherEvent`)

1. **`achievement:unlocked`** (`UnlockedAchievementEvent`): Emitted sequentially through `NotificationQueue` whenever a tracked achievement transitions from `locked` to `unlocked` (or via `trigger_test_unlock()` with `is_test: true`).
2. **`achievements:synced`** (`AchievementsSyncedEvent`): Emitted after parsing a target file (`is_baseline: true` on the silent initial capture).
3. **`watcher:error`** (`WatcherErrorEvent`): Emitted when reading or decoding a watched file fails without crashing the watcher loop.

---

## Quick Usage

```rust
use achievement_watcher::{AchievementWatcher, WatchTarget, WatcherConfig, WatcherEvent, WatcherMode};

let watcher = AchievementWatcher::new(WatcherConfig {
    mode: WatcherMode::AutoWhilePlaying,
    debounce_ms: 400,
    ..Default::default()
});

watcher.on_event(|event| match event {
    WatcherEvent::AchievementUnlocked(ev) => println!("Unlocked: {} ({})", ev.title, ev.game_title),
    WatcherEvent::AchievementsSynced(sync) => println!("Synced {} items (baseline={})", sync.total_count, sync.is_baseline),
    WatcherEvent::WatcherError(err) => eprintln!("Watcher error: {}", err.message),
});

watcher.start();
watcher.notify_game_started("elden-ring", Some(WatchTarget {
    id: "elden-ring".into(),
    game_title: "ELDEN RING".into(),
    steam_app_id: Some(1245620),
    path: "/path/to/achievements.json".into(),
}));

// Verify popup/listener pipeline:
watcher.trigger_test_unlock(Some("ELDEN RING"));
```

---

## Adding a Custom Parser

1. Implement [`AchievementParser`](src/parsers/mod.rs) in a new file under `src/parsers/`:
   - `name(&self) -> &'static str`
   - `supports(&self, path: &Path, content: &str) -> bool`
   - `parse(&self, content: &str) -> Result<Vec<ParsedAchievement>, String>`
2. Register your parser via `ParserRegistry::with_defaults()` + `registry.register(Box::new(MyParser))` and pass it to `AchievementWatcher::with_parsers(config, registry)` (or add it in `ParserRegistry::with_defaults()`).
