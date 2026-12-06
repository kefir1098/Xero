# Xero

**Xero** is a standalone, offline-first Windows 10/11 desktop game and emulator dashboard inspired by the **Aurora dashboard for the Xbox 360**. It is built with **Tauri v2** (Rust + SQLite) and **React 19, TypeScript, Vite & Tailwind CSS v4**.

![Xero 3D Coverflow](screenshots/coverflow.png)

## Highlights

### Library & browsing

- **3D Cover Carousel & Clean Grid View** — Hardware-accelerated 3D Coverflow shelf with critically-damped spring scrolling, windowed DOM virtualization for 200+ game libraries, floor reflections, and a one-key toggle (`V` / `View` / `Share`) to a responsive 2D Grid View.
- **Dynamic Crossfading Backdrop** — Full-bleed 16:9 artwork backdrop with radial vignette and procedural gradient fallback themes.
- **Automatic Cover Finder** — Offline-first artwork lookup: sibling/folder art is used first, then remote providers (**Steam store, GOG, Libretro boxart, Wikipedia**). Choose a policy (`ask` / `always` / `never`), confirm batches in a permission modal, and watch live download progress. Artwork is validated (HTTPS host allowlist + image magic bytes) before it is stored.

### Input

- **Unified Controller + Keyboard + Mouse & Native Drag-and-Drop**:
  - **Xbox / PlayStation Controllers** — D-Pad & Left Stick with deadzone + repeat acceleration, `A`/`Cross` Launch, `B`/`Circle` Back, `X`/`Square` Favorite, `Y`/`Triangle` Quick Details Drawer, `LB`/`RB` Switch Category, `Start`/`Options` Library & Emulator Manager.
  - **Keyboard** — Arrow keys / `WASD`, `Enter` Launch, `I` Details, `F` Favorite, `Q`/`E` Category Tabs, `/` or `Ctrl+F` Search, `V` Toggle View, `F11` / `Alt+Enter` Fullscreen.
  - **Native File Drop** — Drop `.exe`, `.lnk`, `.bat`, or ROM/ISO files directly onto the window to open a pre-filled Add Game modal, or drop `.png`/`.jpg`/`.webp` images onto the Cover/Banner zones inside the Metadata Editor.

### Games & emulators

- **Offline SQLite + Managed Artwork Storage** — All metadata lives locally; artwork is copied into a managed assets folder.
- **Emulator Manager & Automated Folder Scanner** — Pre-seeded presets for **RetroArch, Dolphin, PCSX2, RPCS3, PPSSPP, Xenia, and Cemu** with `{rom}` CLI argument templates, plus custom emulator creation. Multi-folder recursive scanning with clean filename title parsing and automatic duplicate skipping.
- **Native Process Launching & Playtime Tracking** — Spawns games/emulators natively via Rust `std::process::Command`, suspends UI animations and optionally minimizes the dashboard while playing, and records `last_played` + `playtime_seconds` on exit.

### Achievements

- **Achievements Hub** — Per-game achievement list with unlocked/locked filters, search, completion counters, and a vibrant cover hero. Load achievements from local emulator files or the Steam catalog, import from a file, and manually toggle unlocks for testing.
- **Passive Achievement Watcher** — A standalone, dependency-free Rust crate (`achievement-watcher/`) monitors local achievement files, debounces writes, captures a silent baseline, diffs locked → unlocked transitions, enriches metadata via the Steam Web API with an offline JSON cache, and emits spaced events. Xero wires it in through `xero_achievement_bridge` — the watcher itself has no Tauri, SQLite, or UI dependencies.
- **Floating Unlock Toasts** — A click-through, always-on-top corner window shows unlock popups even while the dashboard is minimized.
- **Opt-in Bring-Your-Own-Goldberg** — See [Goldberg setup](#goldberg-setup-opt-in) below.

### Console experience

- **XERO Startup Intro** — A tactile animated mark plus a synthesized two-note hardware chime on launch, with toggles for the animation and sound and a **Replay Intro** button in settings.
- **Console Settings** — Choose the watcher mode, cover policy, minimize-on-launch behavior, Goldberg source folder, and window/storage options.

## Data locations

| What | Path |
| --- | --- |
| Library database | `%APPDATA%\AuroraDesk\library.db` |
| Managed covers / banners | `%APPDATA%\AuroraDesk\assets\{covers,banners}\` |
| Goldberg save (watched) | `%APPDATA%\Goldberg SteamEmu Saves\{app_id}\achievements.json` |
| GSE save (watched) | `%APPDATA%\GSE Saves\{app_id}\achievements.json` |
| Original DLL backups | `<game folder>\steam_api(64).dll.xero_backup` |

> The on-disk app-data folder is still named `AuroraDesk` for backward compatibility.

Frontend preferences (view mode, boot intro/sound, cover policy, watcher mode, Goldberg folder) are persisted in `localStorage` under the `aurora.*` / `xero.*` keys.

## Achievement tracking

### Watcher modes

The Achievements Hub and Console Settings expose three modes, mapped onto the standalone watcher:

| UI mode | Crate mode | Behavior |
| --- | --- | --- |
| `off` | `Manual` | Idle; files are only scanned on an explicit request. |
| `running_only` *(default)* | `AutoWhilePlaying` | Watches registered targets only while a game session is active, then idles. |
| `always` | `AlwaysOn` | Continuously monitors all registered targets. |

The watcher captures a silent baseline when a file is first seen, then only emits *new* unlocks. Local parsers cover Goldberg JSON, RUNE/CODEX/SmartSteamEmu INI, CSV/TXT, and generic JSON/INI files.

### Goldberg setup (opt-in)

Xero ships **no emulator or DLL files**. If you already have your own Goldberg build locally, you can point Xero at it once:

1. Open **Settings → Console Settings → Bring Your Own Goldberg** and select the folder containing your `steam_api.dll` and/or `steam_api64.dll`.
2. In the Achievements Hub, select a PC game whose folder contains a Steam API DLL. An **AUTO-TRACKING** button appears.
3. Confirm the opt-in dialog (App ID is prefilled from local Steam detection when possible). Xero then:
   - backs up each original DLL to `<name>.xero_backup`,
   - copies the matching Goldberg DLL from your folder,
   - writes `steam_settings/steam_appid.txt` in the game root and next to each replaced DLL,
   - registers the Goldberg/GSE save files as watcher targets immediately.

**RESTORE ORIGINAL** reverses the process: copied DLLs are removed, every `.xero_backup` is renamed back, and Xero-created `steam_appid.txt` files are cleaned up.

Safety guarantees:

- Nothing is modified without explicit per-game confirmation.
- An existing `*.xero_backup` is **never** overwritten.
- UNC paths are rejected; App IDs must be ASCII digits.
- Source DLLs must be local and outside the game folder.
- Every swap is pre-flighted and rolled back on failure.

> ⚠️ **Warning:** Nicht bei Spielen mit aktivem Anti-Cheat (z. B. Easy Anti-Cheat, BattlEye, VAC) oder Online-Modi aktivieren.
>
> Do not enable this for games with active anti-cheat (e.g. Easy Anti-Cheat, BattlEye, VAC) or online modes.

## Project layout

The code is organized by feature so each part has an obvious home. Frontend imports use the `@/` alias (mapped to `src/`), and Rust modules re-export their public API so call paths stay stable.

```text
xero/
├─ src/                          Frontend (React + TypeScript)
│  ├─ App.tsx                    App shell / orchestration
│  ├─ main.tsx                   React entry point
│  ├─ components/
│  │  ├─ layout/                 Title bar, XERO logo, filter bar, backdrop, control hints
│  │  ├─ library/                3D carousel, clean grid, cover cards, empty state, HUD
│  │  ├─ details/                Quick details drawer
│  │  ├─ editor/                 Add/Edit game modal, artwork dropzones, metadata fields
│  │  ├─ settings/               Library manager modal + Watched Folders / Emulators /
│  │  │                          Collections / Console Settings tabs
│  │  ├─ achievements/           Achievements hub, list/status panels, Goldberg dialog,
│  │  │                          auto-tracking button, unlock toast overlay
│  │  ├─ overlays/               Context menu, drag overlay, session/cover-permission modals
│  │  ├─ intro/                  XERO startup intro + synthesized chime
│  │  ├─ feedback/               Toast pill
│  │  └─ ui/                     Shared primitives (Button, Modal, TextInput, Checkbox,
│  │                             Toggle, style tokens)
│  ├─ hooks/                     Input manager (controller/keyboard/mouse)
│  ├─ lib/
│  │  ├─ tauri/                  Typed IPC wrappers (runtime, api, pickers, window, events)
│  │  └─ artwork/                Palette, themes, URL formatting helpers
│  ├─ store/                     Zustand store split into slices (library, cover, ui, derived)
│  └─ types/                     Shared TypeScript models
├─ src-tauri/                    Backend (Rust)
│  ├─ src/
│  │  ├─ lib.rs                  Tauri builder, state wiring, command registration
│  │  ├─ main.rs                 Binary entry point
│  │  ├─ commands.rs             Tauri IPC command handlers
│  │  ├─ models.rs               Serde payloads shared with the frontend
│  │  ├─ db/                     SQLite layer (schema, seeds, games, emulators, …)
│  │  ├─ scanner.rs              Folder scanning + dropped-file inspection
│  │  ├─ launcher.rs             Process launching + playtime tracking
│  │  ├─ watcher.rs              Floating corner unlock-toast window
│  │  ├─ xero_achievement_bridge.rs  Adapter between Xero and the watcher crate
│  │  ├─ goldberg_setup.rs       Opt-in DLL backup / copy / restore + app-id files
│  │  ├─ achievements/           Local/Steam achievement discovery & parsers
│  │  ├─ cover_finder/           Artwork providers + validation/download helpers
│  │  └─ assets.rs               Managed artwork storage
│  └─ Cargo.toml
├─ achievement-watcher/          Standalone passive watcher crate (no Tauri/SQLite deps)
│  ├─ src/                       Loop, diffing, schema cache, queue, parsers, discovery
│  └─ README.md
└─ package.json
```

Feature components should import shared UI primitives from the `@/components/ui` barrel instead of repeating markup:

```tsx
import { Button, Modal, TextInput, Toggle } from "@/components/ui";
```

Primitives provide only the common visual base for their role; each caller appends sizing, layout, shadow, and disabled-state classes so component-specific styling stays local.

## Development & production build

Ensure Rust (`cargo` / `rustc` in `PATH`) and Node.js 20+ are available:

```powershell
# Install frontend dependencies
npm install

# Launch the native desktop app in development mode
npm run tauri dev

# Build standalone Windows .exe / .msi / NSIS installer
npm run tauri build
```

The frontend can also be built on its own:

```powershell
npx tsc --noEmit   # type-check
npm run build      # type-check + Vite production bundle
```

## Testing

The Rust backend and the standalone watcher crate each have their own test suite:

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path achievement-watcher/Cargo.toml
```

The Goldberg setup module includes unit tests for DLL detection, missing-DLL aborts, backup/copy/app-id creation, repeated-call backup protection, subfolder app-id placement, and full restore.
