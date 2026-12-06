<div align="center">

# Ø XERO

**A standalone, offline-first Windows game & emulator dashboard inspired by Aurora for Xbox 360.**

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=flat-square&logo=windows)](https://github.com)
[![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://v2.tauri.app)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![Rust](https://img.shields.io/badge/Rust-SQLite-DEA584?style=flat-square&logo=rust&logoColor=black)](https://www.rust-lang.org)

[Features](#-features) • [Controls](#-controls) • [Achievements](#-achievement-tracking) • [Getting Started](#-getting-started) • [Architecture](#-project-architecture)

<br />

![Xero 3D Coverflow](screenshots/coverflow.png)

</div>

---

## ✨ Features

### Library & Visuals
* **3D Coverflow & 2D Grid View** — Hardware-accelerated 3D shelf with spring scrolling, floor reflections, and DOM virtualization for 200+ games. Toggle instantly to a clean 2D grid with `V`.
* **Dynamic Backdrops** — Full-bleed crossfading 16:9 artwork with radial vignettes and procedural gradient fallbacks.
* **Offline-First Cover Finder** — Uses local folder artwork first, then falls back to **Steam, GOG, Libretro, and Wikipedia**. Supports configurable download policies (`ask` / `always` / `never`), batch confirmation, and strict HTTPS + magic-byte validation.
* **Console Feel** — Animated XERO boot intro with a synthesized two-note hardware chime (both toggleable in settings).

### Games & Emulators
* **100% Local Storage** — All metadata lives in a local SQLite database with managed artwork storage. No cloud accounts required.
* **Emulator Manager & Folder Scanner** — Pre-configured presets for **RetroArch, Dolphin, PCSX2, RPCS3, PPSSPP, Xenia, and Cemu** (`{rom}` CLI templates) plus custom emulators and recursive multi-folder scanning.
* **Native Launching & Playtime** — Launches games directly via Rust `std::process::Command`, suspends UI animations (and optionally minimizes) while playing, and tracks `last_played` and total playtime.
* **Native Drag-and-Drop** — Drop `.exe`, `.lnk`, `.bat`, or ROM/ISO files onto the window to add games, or drop `.png`/`.jpg`/`.webp` images onto cover/banner zones in the editor.

### Achievements
* **Achievements Hub** — Per-game achievement browser with unlocked/locked filters, search, rarity stats, and manual toggle support for testing.
* **Standalone Passive Watcher** — Powered by an independent Rust crate (`achievement-watcher/`) with zero Tauri, SQLite, or UI dependencies. Debounces file writes, captures a silent baseline, diffs unlocks, and caches Steam metadata offline.
* **Floating Unlock Toasts** — Click-through, always-on-top corner popups that appear even while Xero is minimized.

---

## 🎮 Controls

Xero supports seamless switching between **Xbox / PlayStation controllers**, **keyboard**, and **mouse**.

| Action | Xbox / PlayStation | Keyboard |
| :--- | :--- | :--- |
| **Navigate** | D-Pad / Left Stick | Arrow Keys / `WASD` |
| **Launch Game** | `A` / `Cross` | `Enter` |
| **Back / Close** | `B` / `Circle` | `Esc` |
| **Toggle Favorite** | `X` / `Square` | `F` |
| **Quick Details** | `Y` / `Triangle` | `I` |
| **Switch Category** | `LB` / `RB` | `Q` / `E` |
| **Toggle 3D / Grid** | `View` / `Share` | `V` |
| **Search** | — | `/` or `Ctrl + F` |
| **Settings & Manager** | `Start` / `Options` | — |
| **Fullscreen** | — | `F11` or `Alt + Enter` |

---

## 🏆 Achievement Tracking

### Watcher Modes
Configure how the background watcher runs in **Console Settings** or the **Achievements Hub**:

| UI Mode | Crate Mode | Behavior |
| :--- | :--- | :--- |
| `off` | `Manual` | Idle; scans files only on explicit request. |
| `running_only` *(default)* | `AutoWhilePlaying` | Watches registered targets only during an active game session. |
| `always` | `AlwaysOn` | Continuously monitors all registered targets. |

Local parsers support **Goldberg JSON**, **RUNE / CODEX / SmartSteamEmu INI**, **CSV/TXT**, and generic JSON/INI files.

### Bring-Your-Own-Goldberg (Opt-In)
Xero ships **no emulator or DLL files**. If you already have your own local Goldberg build, you can link it once:

1. Go to **Settings → Console Settings → Bring Your Own Goldberg** and select the folder containing your `steam_api.dll` / `steam_api64.dll`.
2. Select a PC game containing a Steam API DLL in the Achievements Hub and click **AUTO-TRACKING**.
3. Confirm the opt-in dialog. Xero will automatically:
   * Back up each original DLL to `<name>.xero_backup` *(existing backups are never overwritten)*,
   * Copy the matching Goldberg DLL from your local folder,
   * Write `steam_settings/steam_appid.txt`,
   * Register the Goldberg/GSE save paths as active watcher targets.

Click **RESTORE ORIGINAL** at any time to remove copied DLLs, restore all `.xero_backup` files, and clean up Xero-created `steam_appid.txt` files.

> [!WARNING]
> **Do not enable this for games with active anti-cheat** (e.g., Easy Anti-Cheat, BattlEye, VAC) or online multiplayer modes.

---

## 🚀 Getting Started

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

# Build standalone Windows installer (.exe / .msi / NSIS)
npm run tauri build
```

Frontend-only checks:
```powershell
npx tsc --noEmit   # TypeScript type-check
npm run build      # Type-check + Vite production bundle
```

### Running Tests
The Rust backend and the standalone watcher crate each have their own test suite:
```powershell
cargo test --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path achievement-watcher/Cargo.toml
```

---

## 📂 Data Locations

| Data | Location |
| :--- | :--- |
| Library database | `%APPDATA%\AuroraDesk\library.db` |
| Managed covers & banners | `%APPDATA%\AuroraDesk\assets\{covers,banners}\` |
| Goldberg saves *(watched)* | `%APPDATA%\Goldberg SteamEmu Saves\{app_id}\achievements.json` |
| GSE saves *(watched)* | `%APPDATA%\GSE Saves\{app_id}\achievements.json` |
| Original DLL backups | `<game folder>\steam_api(64).dll.xero_backup` |

> [!NOTE]
> The app-data directory remains named `AuroraDesk` for backward compatibility. UI preferences are stored in `localStorage` under `aurora.*` / `xero.*` keys.

---

## 🧱 Project Architecture

Xero is split into three clean layers: a **React 19 + TypeScript** frontend (`src/`), a **Tauri v2 Rust** backend (`src-tauri/`), and a completely decoupled **passive watcher crate** (`achievement-watcher/`).

<details>
<summary><strong>View full directory layout</strong></summary>

```text
xero/
├─ src/                          Frontend (React + TypeScript)
│  ├─ App.tsx                    App shell & orchestration
│  ├─ components/
│  │  ├─ achievements/           Hub, list/status panels, Goldberg dialog, unlock toasts
│  │  ├─ details/                Quick details drawer
│  │  ├─ editor/                 Add/Edit game modal, artwork dropzones
│  │  ├─ feedback/               Toast pill
│  │  ├─ intro/                  XERO startup intro & synthesized chime
│  │  ├─ layout/                 Title bar, logo, filter bar, backdrop, control hints
│  │  ├─ library/                3D carousel, 2D grid, cover cards, HUD
│  │  ├─ overlays/               Context menu, drag overlay, modals
│  │  ├─ settings/               Library manager & Console Settings tabs
│  │  └─ ui/                     Shared UI primitives (@/components/ui)
│  ├─ hooks/                     Unified controller/keyboard/mouse input manager
│  ├─ lib/                       Typed Tauri IPC wrappers & artwork helpers
│  ├─ store/                     Zustand slices (library, cover, ui, derived)
│  └─ types/                     Shared TypeScript models
├─ src-tauri/                    Backend (Rust)
│  ├─ src/
│  │  ├─ achievements/           Local/Steam achievement discovery & parsers
│  │  ├─ cover_finder/           Artwork providers & validation/download helpers
│  │  ├─ db/                     SQLite layer (schema, seeds, games, emulators)
│  │  ├─ assets.rs               Managed artwork storage
│  │  ├─ commands.rs             Tauri IPC command handlers
│  │  ├─ goldberg_setup.rs       Opt-in DLL backup / copy / restore
│  │  ├─ launcher.rs             Process launching & playtime tracking
│  │  ├─ scanner.rs              Folder scanning & dropped-file inspection
│  │  ├─ watcher.rs              Floating corner unlock-toast window
│  │  └─ xero_achievement_bridge.rs  Adapter between Xero and achievement-watcher
│  └─ Cargo.toml
├─ achievement-watcher/          Standalone passive watcher crate (zero Tauri/SQLite deps)
│  ├─ src/                       Loop, diffing, schema cache, queue, parsers, discovery
│  └─ README.md
└─ package.json
```

</details>