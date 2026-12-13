<div align="center">

# 🞅 XERO

**A standalone, offline-first Windows game & emulator dashboard inspired by console coverflow shelves.**

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=flat-square&logo=windows)](https://www.microsoft.com/windows)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![Rust](https://img.shields.io/badge/Rust-SQLite-DEA584?style=flat-square&logo=rust&logoColor=black)](https://www.rust-lang.org)

[Screenshots](#screenshots) • [Features](#features) • [Controls](#controls) • [Achievement Tracking](#achievement-tracking) • [Getting Started](#getting-started) • [Project Architecture](#project-architecture)

<br />

![XERO 3D Cases Coverflow Shelf](screenshots/coverflow-3d.png)

</div>

---

## Screenshots

| 3D Cases Coverflow (Dark) | Aurora Strip & Game Art Backdrop |
| :---: | :---: |
| ![3D Cases Coverflow](screenshots/coverflow-3d.png) | ![Aurora Strip with Game Art Backdrop](screenshots/aurora-strip.png) |

| Light Mode | Clean Grid View |
| :---: | :---: |
| ![XERO Light Mode](screenshots/light-mode.png) | ![Clean Grid View](screenshots/grid-view.png) |

| Achievements Hub | Quick Details Drawer |
| :---: | :---: |
| ![Achievements Hub](screenshots/achievements.png) | ![Quick Details Drawer](screenshots/details-drawer.png) |

<p align="center">
  <img src="screenshots/settings-appearance.png" alt="Appearance & Background Customization Settings" width="85%" />
  <br />
  <sub><b>Appearance & Background Customization</b> — Theme mode, live accent color picker, stage backdrop presets, and coverflow style switcher</sub>
</p>

---

## Features

### Library, Visuals & Customization
* **Dual Coverflow Shelves + Clean Grid** — Switch anytime in Settings between **3D Cases** (physical keep-cases whose front cover hinges open to slide out a spinning optical disc on focus/launch, cursor glare, and floor reflections) and the flat **Aurora Strip** with mirrored floor reflections, or toggle instant **Clean Grid View** (`V`) with a compact quick-launch footer bar.
* **Customizable Stage Backdrops** — Choose between **Aurora** (flowing accent-tinted ribbons over extracted cover washes), **Game Art** (blends each game's banner or auto-blurred portrait cover with a contrast vignette), **Image** (custom wallpaper with blur/dim sliders), **Solid** (preset swatches or hex/color picker), and **Minimal**.
* **Themes & Live Accent Color Picker** — `Light`, `Dark`, and `System` color modes paired with 8 console accent presets, a native color picker, custom hex input, and contrast-checked foreground/text tokens.
* **Clean, Decluttered Console UI** — Smart top navigation tabs (`PC Games` / `Emulators` / per-platform tabs appear automatically only when relevant), a 4-tab Settings modal (`Library`, `Emulators`, `Appearance`, `General`), progressive disclosure for technical paths and advanced scanner/editor fields, directional tab transitions, and optional WebAudio boot intro & navigation ticks.
* **Offline-First Cover Finder** — Checks local folder artwork first, then falls back to **Steam, GOG, Libretro, and Wikipedia**. Supports configurable download policies (`ask` / `always` / `never`), editable per-title batch search prompts, and strict HTTPS allowlists + raster validation.

### Games & Emulators
* **100% Local SQLite Storage** — All games, collections, emulator profiles, achievements, and imported cover/banner assets live locally on disk with no cloud account required.
* **Emulator Profiles & Recursive Scanner** — Built-in presets for **RetroArch, Dolphin, PCSX2, RPCS3, PPSSPP, Xenia, and Cemu** (`{rom}` CLI templates), custom emulator profiles, collections, and multi-folder recursive scanning.
* **Native Launching & Process Tracking** — Launches PC executables and emulator ROMs natively, tracks wrapper/child processes inside the game folder on Windows (`Toolhelp32`), freezes UI animations (and optionally minimizes) while playing, and records `last_played` + total playtime.
* **Native Drag-and-Drop** — Drop `.exe`, `.lnk`, `.bat`, or ROM/ISO files directly onto the window to import games, or drop `.png` / `.jpg` / `.webp` artwork onto the editor's cover/banner dropzones.

### Achievements & Instant In-Game Popups
* **Achievements Hub** — Two-column per-game achievement browser with `All` / `Unlocked` / `Locked` filters, sort modes (`Default`, `Unlocked First`, `Rarest First`, `Most Common`, `A–Z`), instant search, rarity percentages, keyboard/gamepad focus navigation, and 1-click jump from the shelf HUD or Quick Details drawer.
* **Instant In-Game Detection** — Powered by the decoupled `achievement-watcher` Rust crate (`0 ms` debounce + `75 ms` active-game polling, FNV-1a content hashing for in-place/open-handle writes, UTF-16LE/BE `.ini` decoding, and a pure-Rust Steam binary VDF parser for `UserGameStats_<userid>_<appid>.bin`), with live mid-game source discovery and cross-target deduplication.
* **Non-Activating Always-On-Top Popups** — Pre-warmed WebView2 corner notification window using `WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE` + `SW_SHOWNOACTIVATE` targeted to the active game's monitor so unlock popups appear over fullscreen/borderless games without stealing focus.

---

## Controls

XERO automatically switches button hints between **Xbox**, **PlayStation**, and **Keyboard/Mouse**.

| Action | Xbox / PlayStation | Keyboard |
| :--- | :--- | :--- |
| **Navigate** | D-Pad / Left Stick | Arrow Keys / `WASD` / `Home` / `End` |
| **Launch Game** | `A` / `Cross` | `Enter` |
| **Back / Close** | `B` / `Circle` | `Esc` |
| **Toggle Favorite** | `X` / `Square` | `F` |
| **Quick Details** | `Y` / `Triangle` | `I` |
| **Switch Filter Tab** | `LB` / `RB` (`L1` / `R1`) | `Q` / `E`, `[` / `]`, `PgUp` / `PgDn` |
| **Toggle Coverflow / Grid** | `View` / `Share` | `V` |
| **Search** | — | `/` or `Ctrl + F` |
| **Settings** | `Start` / `Options` | Top bar controller icon |
| **Fullscreen** | — | `F11` or `Alt + Enter` |

---

## Achievement Tracking

### Watcher Modes
Configure monitoring in **Settings → General → Achievements**:

| UI Mode | Crate Mode | Behavior |
| :--- | :--- | :--- |
| `always` *(default)* | `AlwaysOn` | Continuously monitors all registered game save and tracker paths. |
| `running_only` | `AutoWhilePlaying` | Monitors targets only while a game session is active, with a final flush on exit. |
| `off` | `Manual` | Passive idle mode; scans only when triggered manually. |

Auto-discovery and local parsers support **Goldberg / GSE** (`achievements.json`), **CODEX / RUNE / PLAZA / EMPRESS / OnlineFix / SmartSteamEmu** (`achievements.ini` / `steam_emu.ini` / `codex.cfg` / `rune.ini`), **Steam** (`userdata/<id>/config/librarycache/<appid>.json` + `appcache/stats/UserGameStats_<userid>_<appid>.bin`), and **CSV / TXT** achievement lists.

### Bring-Your-Own-Goldberg / CODEX (Opt-In)
XERO ships **no emulator or DLL files**. If you already have your own local Goldberg or CODEX `steam_api(64).dll`, you can link it once:

1. Open **Settings → General → Achievements** and select your local folder containing `steam_api.dll` / `steam_api64.dll`.
2. Open a PC game in the **Achievements** tab and click **Auto-Tracking**.
3. Confirm the opt-in dialog. XERO will:
   * Back up each original DLL to `<name>.xero_backup` *(existing backups are never overwritten)*,
   * Copy the matching DLL from your local folder,
   * Configure `steam_settings/steam_appid.txt` (Goldberg) or `steam_emu.ini` (CODEX),
   * Register the emulator's save file paths with `achievement-watcher`.

Click **Restore Original** at any time to remove copied files, restore `.xero_backup` DLLs, and clean up XERO-managed config files.

> [!WARNING]
> **Do not enable this for games with active anti-cheat** (e.g., Easy Anti-Cheat, BattlEye, VAC) or online multiplayer modes.

---

## Getting Started

### Prerequisites
* **Windows 10 / 11**
* **Rust** (`cargo` / `rustc` in `PATH`)
* **Node.js 20+**

### Development & Build
```powershell
# Install frontend dependencies
npm install

# Run the native desktop app in development mode
npm run tauri dev

# Build standalone Windows installer / binary
npm run tauri build
```

Verification commands:
```powershell
npx tsc --noEmit                                        # TypeScript type-check
npm run build                                           # Type-check + Vite bundle
cargo test --manifest-path achievement-watcher/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

---

## Data Locations

| Data | Location |
| :--- | :--- |
| Library database | `%APPDATA%\AuroraDesk\library.db` |
| Managed covers & banners | `%APPDATA%\AuroraDesk\assets\{covers,banners}\` |
| Steam schema cache | `%APPDATA%\AuroraDesk\achievement-schema-cache\` |
| Goldberg / GSE saves *(watched)* | `%APPDATA%\Goldberg SteamEmu Saves\{app_id}\achievements.json`, `%APPDATA%\GSE Saves\{app_id}\achievements.json` |
| CODEX / RUNE saves *(watched)* | `%PUBLIC%\Documents\Steam\CODEX\{app_id}\achievements.ini`, `%APPDATA%\Steam\CODEX\{app_id}\achievements.ini`, `%PROGRAMDATA%\Steam\CODEX\{app_id}\achievements.ini` |
| Steam binary stats *(watched)* | `<SteamRoot>\appcache\stats\UserGameStats_{user_id}_{app_id}.bin` |
| Original DLL backups | `<game folder>\steam_api(64).dll.xero_backup` |

> [!NOTE]
> The `%APPDATA%\AuroraDesk` folder name and `aurora.*` / `xero.*` `localStorage` preference keys are preserved for backward compatibility.

---

## Project Architecture

XERO is split into a **React 19 + TypeScript + Tailwind CSS v4** frontend (`src/`), a **Tauri v2 Rust** backend (`src-tauri/`), and a decoupled **passive watcher crate** (`achievement-watcher/`).

<details>
<summary><strong>View full directory layout</strong></summary>

```text
xero/
├─ screenshots/                  README showcase images
├─ src/                          Frontend (React 19 + TypeScript + Tailwind CSS v4)
│  ├─ App.tsx                    App shell, stage routing & Tauri event wiring
│  ├─ index.css                  Theme tokens, 3D cover helpers & motion keyframes
│  ├─ components/
│  │  ├─ achievements/           Hub, 2-col list, status panel, Goldberg dialog & popup toast
│  │  ├─ details/                Quick Details slide-over drawer
│  │  ├─ editor/                 Add/Edit game modal, dropzones & metadata fields
│  │  ├─ feedback/               Toast pill notifications
│  │  ├─ intro/                  XERO startup boot intro & synthesized WebAudio chime
│  │  ├─ layout/                 TitleBar, XeroLogo, TopFilterBar, BackdropLayer, ControlBarHints
│  │  ├─ library/                CoverCarousel3D, AuroraCoverStrip, CleanGridView, CoverCard, HUD
│  │  ├─ overlays/               Context menu, drag-drop overlay, cover prompt, active session
│  │  ├─ settings/               4-tab Settings modal (Library, Emulators, Appearance, General)
│  │  └─ ui/                     Shared UI primitives & geometric XeroIcons
│  ├─ hooks/useInputManager.ts   Unified Xbox / PlayStation / keyboard / mouse controller
│  ├─ lib/
│  │  ├─ artwork/                Theme gradients, palette extraction, asset URL cache & formatters
│  │  ├─ tauri/                  Typed IPC wrappers, dialogs, events, runtime & window helpers
│  │  ├─ accent.ts               Curated accent presets, WCAG contrast derivation & persistence
│  │  ├─ theme.ts                Light / Dark / System theme sync
│  │  └─ uiSound.ts              WebAudio navigation ticks & sound toggle persistence
│  ├─ store/                     Zustand store & slices (library, cover, ui, derived)
│  └─ types/models.ts            Shared TypeScript models
├─ src-tauri/                    Tauri v2 Backend (Rust + SQLite)
│  ├─ src/
│  │  ├─ achievements/           Steam AppID / emu config detection & file import delegation
│  │  ├─ cover_finder/           Offline/Steam/GOG/Libretro/Wikipedia artwork search & validation
│  │  ├─ db/                     SQLite schema, migrations, seeds, games, emulators & achievements
│  │  ├─ assets.rs               Managed artwork storage helpers
│  │  ├─ commands.rs             Tauri IPC command handlers
│  │  ├─ goldberg_setup.rs       Opt-in DLL backup / swap / restore & CODEX/Goldberg config
│  │  ├─ launcher.rs             Game spawning, Toolhelp32 child tracking & Explorer reveal
│  │  ├─ lib.rs                  App state setup, toast window pre-warm & IPC registration
│  │  ├─ scanner.rs              Directory scanning & dropped-file inspection
│  │  ├─ watcher.rs              Floating always-on-top non-activating unlock toast window controller
│  │  └─ xero_achievement_bridge.rs  Adapter connecting SQLite/launcher/toast to achievement-watcher
│  └─ tauri.conf.json
└─ achievement-watcher/          Standalone passive Rust crate (zero Tauri/SQLite deps)
   ├─ src/
   │  ├─ parsers/                JSON (Goldberg + Steam), INI (UTF-16/UTF-8), Steam binary VDF, CSV/TXT
   │  ├─ diff.rs                 Silent baseline & unlock transition diffing
   │  ├─ discovery.rs            Multi-root save file & schema discovery
   │  ├─ local_file.rs           Generated local tracking JSON helpers
   │  ├─ queue.rs                Spaced FIFO notification queue
   │  ├─ schema.rs               Steam Web API / GetGameAchievements / HTML fallback + JSON cache
   │  ├─ types.rs                Config, modes & event payloads
   │  ├─ watcher.rs              Immediate / debounced filesystem monitor & FNV-1a hashing
   │  └─ lib.rs                  Public AchievementWatcher API
   └─ README.md
```

</details>
