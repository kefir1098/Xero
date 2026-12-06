import type { ThemeMode } from "@/types/models";

export const THEME_STORAGE_KEY = "xero.themeMode";

/** Reads persisted theme preference, defaulting to `"light"`. */
export function readSavedThemeMode(): ThemeMode {
  if (typeof localStorage === "undefined") return "light";
  const raw = localStorage.getItem(THEME_STORAGE_KEY);
  if (raw === "light" || raw === "dark" || raw === "system") return raw;
  return "light";
}

/** Resolves `"system"` against OS `prefers-color-scheme: dark`. */
export function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  return false;
}

/** Applies `.dark` and `color-scheme` to `<html>` immediately and returns whether dark is active. */
export function applyThemeToDocument(mode: ThemeMode): boolean {
  const isDark = resolveIsDark(mode);
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  }
  return isDark;
}

/**
 * Runs synchronously before first React paint so neither the main window nor
 * the separate `?overlay=toast` window ever flashes white in Dark Mode.
 */
export function initThemeBootSync(onResolvedChange?: (isDark: boolean, mode: ThemeMode) => void): () => void {
  const applyCurrent = () => {
    const mode = readSavedThemeMode();
    const isDark = applyThemeToDocument(mode);
    onResolvedChange?.(isDark, mode);
  };

  applyCurrent();

  if (typeof window === "undefined") return () => {};

  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;

  const onMediaChange = () => {
    if (readSavedThemeMode() === "system") {
      applyCurrent();
    }
  };

  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY || e.key === null) {
      applyCurrent();
    }
  };

  media?.addEventListener("change", onMediaChange);
  window.addEventListener("storage", onStorage);

  return () => {
    media?.removeEventListener("change", onMediaChange);
    window.removeEventListener("storage", onStorage);
  };
}
