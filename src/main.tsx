/**
 * React entry point.
 *
 * The same bundle renders two screens depending on the window URL:
 * - default (`/`)        → the full Aurora Desk dashboard (`App`)
 * - `?overlay=toast`     → the tiny transparent achievement-toast window
 *
 * Rust's watcher opens the second URL in a separate borderless window.
 */
import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/App";
import { AchievementToastOverlay } from "@/components/achievements/AchievementToastOverlay";
import { initAccentBootSync } from "@/lib/accent";
import { initThemeBootSync } from "@/lib/theme";
import { useLibraryStore } from "@/store/useLibraryStore";
import "@/index.css";

// Synchronously apply `.dark` and accent CSS variables before first paint and keep storage in sync.
initThemeBootSync((isDark, mode) => {
  useLibraryStore.getState().syncResolvedTheme(isDark, mode);
});
initAccentBootSync((hex) => {
  useLibraryStore.getState().syncAccentColor(hex);
});

// Tauri opens the toast window with `?overlay=toast`; everything else is the app.
const params = new URLSearchParams(window.location.search);
const isToastOverlay = params.get("overlay") === "toast";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isToastOverlay ? <AchievementToastOverlay /> : <App />}
  </React.StrictMode>
);
