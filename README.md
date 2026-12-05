# Aurora Desk

**Aurora Desk** is a standalone, 100% offline-first Windows 10/11 desktop game and emulator dashboard inspired by the Xbox 360 Aurora Dashboard, built with **Tauri v2** (Rust + SQLite) and **React, TypeScript, Vite & Tailwind CSS**.

![Aurora Desk 3D Coverflow](screenshots/coverflow.png)

## Features

- **3D Cover Carousel & Clean Grid View**: Hardware-accelerated 3D Coverflow shelf with critically-damped spring scrolling, windowed DOM virtualization for 200+ game libraries, floor reflections, and one-key toggle (`V` / `View` / `Share`) to a responsive 2D Grid View.
- **Dynamic Crossfading Backdrop**: Full-bleed 16:9 artwork backdrop with radial vignette and procedural Aurora fallback themes.
- **Unified Controller + Keyboard + Mouse & Native Drag-and-Drop**:
  - **Xbox / PlayStation Controllers**: D-Pad & Left Stick with deadzone + repeat acceleration, `A`/`Cross` Launch, `B`/`Circle` Back, `X`/`Square` Favorite, `Y`/`Triangle` Quick Details Drawer, `LB`/`RB` Switch Category, `Start`/`Options` Library & Emulator Manager.
  - **Keyboard**: Arrow keys / `WASD`, `Enter` Launch, `I` Details, `F` Favorite, `Q`/`E` Category Tabs, `/` or `Ctrl+F` Search, `V` Toggle View, `F11` / `Alt+Enter` Fullscreen.
  - **Native File Drop**: Drop `.exe`, `.lnk`, `.bat`, or ROM/ISO files directly onto the window to open a pre-filled Add Game modal, or drop `.png`/`.jpg`/`.webp` images onto the Cover/Banner zones inside the Metadata Editor.
- **Offline SQLite + Managed Artwork Storage**:
  - Database: `%APPDATA%\AuroraDesk\library.db`
  - Managed Cover & Banner Assets: `%APPDATA%\AuroraDesk\assets\{covers,banners}\`
- **Emulator Manager & Automated Folder Scanner**:
  - Pre-seeded presets for **RetroArch, Dolphin, PCSX2, RPCS3, PPSSPP, Xenia, and Cemu** with `{rom}` CLI argument templates, plus custom emulator creation.
  - Multi-folder recursive scanner with clean filename title parsing and automatic duplicate skipping.
- **Native Process Launching & Playtime Tracking**:
  - Spawns games/emulators natively via Rust `std::process::Command`, suspends UI animations and optionally minimizes the dashboard while playing, and records `last_played` + `playtime_seconds` on exit.

## Project layout

The code is organized by feature so each part has an obvious home. Frontend imports use the `@/` alias (mapped to `src/`), and Rust modules re-export their public API so call paths stay stable.

```text
aurora-desk/
├─ src/                     Frontend (React + TypeScript)
│  ├─ App.tsx               App shell / orchestration
│  ├─ main.tsx              React entry point
│  ├─ components/
│  │  ├─ layout/            Title bar, filter bar, backdrop, control hints
│  │  ├─ library/           Carousel, grid, cover cards, empty state, HUD
│  │  ├─ details/           Quick details drawer
│  │  ├─ editor/            Add/Edit game modal + artwork/metadata pieces
│  │  ├─ settings/          Library manager modal + tab components
│  │  ├─ achievements/      Achievements hub + toast overlay
│  │  ├─ overlays/          Context menu, drag overlay, session/permission modals
│  │  ├─ intro/             Boot intro animation
│  │  ├─ feedback/          Toast pill
│  │  └─ ui/               Shared primitives (Button, Modal, TextInput, Checkbox, Toggle, style tokens)
│  ├─ hooks/                Input manager (controller/keyboard/mouse)
│  ├─ lib/
│  │  ├─ tauri/             Typed IPC wrappers (runtime, api, pickers, window, events)
│  │  └─ artwork/           Palette, themes, URL and formatting helpers
│  ├─ store/                Zustand store split into slices (library, cover, ui, derived)
│  └─ types/                Shared TypeScript models
├─ src-tauri/               Backend (Rust)
│  ├─ src/
│  │  ├─ lib.rs             Tauri builder, state wiring, command registration
│  │  ├─ main.rs            Binary entry point
│  │  ├─ commands.rs        Tauri IPC command handlers
│  │  ├─ models.rs          Serde payloads shared with the frontend
│  │  ├─ db/                SQLite layer (schema, seeds, games, emulators, …)
│  │  ├─ scanner.rs         Folder scanning + dropped-file inspection
│  │  ├─ launcher.rs        Process launching + playtime tracking
│  │  ├─ watcher.rs         Achievement file watcher + toast window
│  │  ├─ achievements/      Achievement discovery/parsers (Steam, local files)
│  │  ├─ cover_finder/      Cover-art providers + validation/download helpers
│  │  └─ assets.rs          Managed artwork storage
│  └─ Cargo.toml
└─ package.json
```

Feature components should import shared UI primitives from the `@/components/ui` barrel instead of repeating markup:

```tsx
import { Button, Modal, TextInput, Toggle } from "@/components/ui";
```

Primitives provide only the common visual base for their role; each caller appends sizing, layout, shadow, and disabled-state classes so component-specific styling stays local.

## Development & Production Build

Ensure Rust (`cargo` / `rustc` in `PATH`) and Node.js 20+ are available:

```powershell
# Launch native desktop app in development mode
npm run tauri dev

# Build standalone Windows .exe / .msi / NSIS installer
npm run tauri build
```
