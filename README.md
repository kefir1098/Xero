<div align="center">

# 🞅 XERO

**A standalone, offline-first Windows game & emulator dashboard inspired by console coverflow shelves.**

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=flat-square&logo=windows)](https://www.microsoft.com/windows)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![Rust](https://img.shields.io/badge/Rust-SQLite-DEA584?style=flat-square&logo=rust&logoColor=black)](https://www.rust-lang.org)

[Showcase](#-screenshots) • [Features](#-features) • [Controls](#-controls) • [Achievements](#-achievement-tracking) • [Getting Started](#-getting-started) • [Architecture](#-project-architecture)

<br />

![XERO 3D Coverflow Shelf](screenshots/coverflow.png)

</div>

---

## Screenshots

| 3D Coverflow Shelf | Alternate Shelf Capture |
| :---: | :---: |
| ![XERO 3D Coverflow Shelf](screenshots/coverflow.png) | ![XERO Coverflow View](screenshots/as.png) |

> [!TIP]
> You can drop updated captures of **Dark Mode**, **Achievements Hub**, and **Appearance Settings** into [`screenshots/`](screenshots/) and link them in the table above after launching the latest build.

---

## Features

### Library, Visuals & Customization
* **Hinged 3D Keep-Cases × Aurora Horizon Shelf** — Hardware-accelerated 3D coverflow ribbon with critically damped spring scrolling, physical keep-cases whose front cover hinges open along the spine to slide out a spinning optical disc on focus/launch, cursor glare, mirrored floor reflections directly beneath each case, and instant toggle to a clean 2D grid (`V`).
* **Accent-Tinted Aurora Backdrop & Horizon Floor** — Blends per-game extracted color washes with flowing accent-tinted SVG aurora ribbons and a glossy shelf floor plane across both Light and Dark modes.
* **Live Accent Color Picker & Theme Modes** — Supports `Light`, `Dark`, and `System` color modes plus a real-time accent customizer (8 curated console presets, native HTML color picker, hex input, and WCAG-checked contrast tokens).
* **Unified Console HUD & Tactile Feedback** — Clean top filter tabs with a gliding accent underline, centered game title + chamfered `LAUNCH` button, a full-width docked bottom console bar (`Launch`, `View`/`Back`, `Favorite`, `Details`, `Achievements`, `Settings`), configurable **Layout Density** (`Comfortable` / `Compact`), directional tab transitions (`prefers-reduced-motion` aware), and toggleable WebAudio **Navigation Sounds** + boot chime.
* **Offline-First Cover Finder** — Checks adjacent local folder artwork first, then falls back to **Steam, GOG, Libretro, and Wikipedia**. Supports configurable download policies (`ask` / `always` / `never`), batch confirmation, and strict HTTPS host allowlists + magic-byte raster validation.

### Games & Emulators
* **100% Local Storage** — All library data lives locally in SQLite (`library.db`) with managed local cover/banner asset storage. No cloud account required.
* **Emulator Profiles & Recursive Scanner** — Built-in presets for **RetroArch, Dolphin, PCSX2, RPCS3, PPSSPP, Xenia, and Cemu** (`{rom}` CLI templates), custom emulator profiles, and multi-folder recursive scanning.
* **Native Launching & Playtime Tracking** — Spawns games via Rust `std::process::Command`, freezes UI animations (and optionally minimizes) during active sessions, and stamps `last_played` + total playtime.
* **Native Drag-and-Drop** — Drop `.exe`, `.lnk`, `.bat`, or ROM/ISO files anywhere onto the window to add games, or drop `.png` / `.jpg` / `.webp` images directly onto the editor's cover/banner dropzones.

### Achievements & Live Notifications
* **Achievements Hub** — Clean 2-column per-game achievement browser with `All` / `Unlocked` / `Locked` filter tabs, sort modes (`Default`, `Unlocked First`, `Rarest First`, `Most Common`, `A–Z`), search, rarity percentages, 1-click links from the Details drawer/HUD, and manual toggle for testing.
* **Standalone Passive Watcher** — Powered by the decoupled `achievement-watcher` Rust crate (zero Tauri, SQLite, or UI dependencies). Debounces disk writes (`400 ms`), establishes silent baselines, diffs unlock transitions, resolves Steam schemas with an offline JSON cache, and queues spaced unlock notifications.
* **Pre-Warmed Floating Popups** — Always-on-top, click-through WebView2 corner notification toast that pre-warms in the background and renders live unlock popups even when minimized or running a game.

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
| **Toggle 3D / Grid** | `View` / `Share` | `V` |
| **Search** | — | `/` or `Ctrl + F` |
| **Settings & Manager** | `Start` / `Options` | Top bar gear/console icon |
| **Fullscreen** | — | `F11` or `Alt + Enter` |

---

## Achievement Tracking

### Watcher Modes
Configure background monitoring in **Settings → Console Settings**:

| UI Mode | Crate Mode | Behavior |
| :--- | :--- | :--- |
| `always` *(default)* | `AlwaysOn` | Continuously monitors all registered game save/tracker paths. |
| `running_only` | `AutoWhilePlaying` | Monitors targets only during an active game session, with a final flush on exit. |
| `off` | `Manual` | Passive idle mode; scans only when triggered explicitly. |

Auto-discovery and local parsers support **Goldberg / GSE** (`achievements.json`), **CODEX / RUNE / PLAZA / EMPRESS / OnlineFix / SmartSteamEmu** (`achievements.ini` / `steam_emu.ini` / `codex.cfg` / `rune.ini`), **Steam** (`userdata/<id>/config/librarycache/<appid>.json`), and **CSV / TXT** achievement lists.

### Bring-Your-Own-Goldberg / CODEX (Opt-In)
XERO ships **no emulator or DLL files**. If you already have your own local Goldberg or CODEX `steam_api(64).dll`, you can link it once:

1. Open **Settings → Console Settings → Achievements** and select your local folder containing `steam_api.dll` / `steam_api64.dll`.
2. Open a PC game in the **Achievements Hub** and click **Auto-Tracking**.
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

Frontend & Rust verification commands:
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
│  ├─ App.tsx                    App shell, style switching & event wiring
│  ├─ index.css                  Theme tokens, 3D cover helpers & motion keyframes
│  ├─ components/
│  │  ├─ achievements/           Hub, 2-col list, status panel, Goldberg dialog & popup toast
│  │  ├─ details/                Quick Details slide-over drawer
│  │  ├─ editor/                 Add/Edit game modal, dropzones & metadata fields
│  │  ├─ feedback/               Toast pill notifications
│  │  ├─ intro/                  XERO startup boot intro & synthesized WebAudio chime
│  │  ├─ layout/                 TitleBar, XeroLogo, TopFilterBar, BackdropLayer, ControlBarHints
│  │  ├─ library/                3D CoverCarousel3D, CleanGridView, CoverCard (w/ reflections), HUD
│  │  ├─ overlays/               Context menu, drag-drop overlay, cover prompt, active session
│  │  ├─ settings/               Settings modal, Appearance/Console/Emulators/Folders/Collections tabs
│  │  └─ ui/                     Shared UI primitives & geometric XeroIcons
│  ├─ hooks/useInputManager.ts   Unified Xbox / PlayStation / keyboard / mouse controller
│  ├─ lib/
│  │  ├─ artwork/                Theme gradients, palette extraction, asset URL cache & formatters
│  │  ├─ tauri/                  Typed IPC wrappers, dialogs, events, runtime & window helpers
│  │  ├─ accent.ts               Curated accent presets, WCAG contrast derivation & persistence
│  │  ├─ theme.ts                Light / Dark / System theme sync
│  │  └─ uiSound.ts              WebAudio navigation ticks & layout density persistence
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
│  │  ├─ launcher.rs             Game spawning, session monitoring & Explorer reveal
│  │  ├─ lib.rs                  App state setup, toast window pre-warm & IPC registration
│  │  ├─ scanner.rs              Directory scanning & dropped-file inspection
│  │  ├─ watcher.rs              Floating always-on-top unlock toast window controller
│  │  └─ xero_achievement_bridge.rs  Adapter connecting SQLite/launcher/toast to achievement-watcher
│  └─ tauri.conf.json
└─ achievement-watcher/          Standalone passive Rust crate (zero Tauri/SQLite deps)
   ├─ src/
   │  ├─ parsers/                JSON (Goldberg + Steam librarycache), INI (CODEX/SSE), CSV/TXT
   │  ├─ diff.rs                 Silent baseline & unlock transition diffing
   │  ├─ discovery.rs            Multi-root save file & schema discovery
   │  ├─ local_file.rs           Generated local tracking JSON helpers
   │  ├─ queue.rs                Spaced FIFO notification queue
   │  ├─ schema.rs               Steam Web API / GetGameAchievements / HTML fallback + JSON cache
   │  ├─ types.rs                Config, modes & event payloads
   │  ├─ watcher.rs              Debounced filesystem monitor
   │  └─ lib.rs                  Public AchievementWatcher API
   └─ README.md
```

</details>
