import type { AutoCoverPolicy, GameRecord, SortBy, ThemeMode, ViewMode } from "@/types/models";
import { readSavedAccentColor } from "@/lib/accent";
import { readSavedThemeMode } from "@/lib/theme";
import { readSavedUiDensity, readSavedUiSounds, type UiDensity } from "@/lib/uiSound";

// ---------------------------------------------------------------------------
// Persisted preference defaults
// ---------------------------------------------------------------------------

export const savedViewMode: ViewMode =
  (typeof localStorage !== "undefined" &&
    (localStorage.getItem("aurora.viewMode") as ViewMode | null)) ||
  "carousel";

export const savedMinimize: boolean =
  typeof localStorage !== "undefined"
    ? localStorage.getItem("aurora.minimizeOnLaunch") !== "false"
    : true;

export const savedCoverPolicy: AutoCoverPolicy = (() => {
  if (typeof localStorage === "undefined") return "ask";
  const raw = localStorage.getItem("aurora.autoCoverPolicy");
  if (raw === "always" || raw === "never" || raw === "ask") return raw;
  return "ask";
})();

export const savedBootIntro: boolean =
  typeof localStorage !== "undefined"
    ? localStorage.getItem("xero.bootIntroEnabled") !== "false"
    : true;

export const savedBootSound: boolean =
  typeof localStorage !== "undefined"
    ? localStorage.getItem("xero.bootSoundEnabled") !== "false"
    : true;

/** Optional local folder containing the user's own Goldberg `steam_api(64).dll`. */
export const savedGoldbergSourceDir: string =
  typeof localStorage !== "undefined"
    ? localStorage.getItem("xero.goldbergSourceDir") ?? ""
    : "";

export const savedThemeMode: ThemeMode = readSavedThemeMode();

export const savedAccentColor: string = readSavedAccentColor();

export const savedUiDensity: UiDensity = readSavedUiDensity();

export const savedUiSounds: boolean = readSavedUiSounds();

/**
 * Shared guard so the "missing covers" prompt only fires once per app launch,
 * whether the first trigger is `markBootCompleted` or `bootstrap`.
 */
export const bootGuards = {
  promptedMissingOnBoot: false,
};

// ---------------------------------------------------------------------------
// Derived game list (filtering + sorting)
// ---------------------------------------------------------------------------

export function computeFilteredGames(
  games: GameRecord[],
  activeTabId: string,
  searchQuery: string,
  sortBy: SortBy
): GameRecord[] {
  let list = games;

  if (activeTabId === "favorites") {
    list = list.filter((g) => g.isFavorite);
  } else if (activeTabId === "pc-games") {
    list = list.filter(
      (g) => !g.emulatorId && g.platform.trim().toLowerCase() === "pc"
    );
  } else if (activeTabId === "emulators") {
    list = list.filter(
      (g) => Boolean(g.emulatorId) || g.platform.trim().toLowerCase() !== "pc"
    );
  } else if (activeTabId === "recent") {
    list = list.filter((g) => Boolean(g.lastPlayed));
  } else if (activeTabId.startsWith("platform:")) {
    const targetPlatform = activeTabId.slice("platform:".length);
    list = list.filter((g) => g.platform === targetPlatform);
  } else if (activeTabId.startsWith("category:")) {
    const catId = activeTabId.slice("category:".length);
    list = list.filter((g) => g.categoryIds.includes(catId));
  }

  const q = searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.platform.toLowerCase().includes(q) ||
        g.genre.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q)
    );
  }

  const sorted = [...list];
  const effectiveSort: SortBy =
    activeTabId === "recent" && sortBy === "title-asc" ? "last-played" : sortBy;

  sorted.sort((a, b) => {
    switch (effectiveSort) {
      case "title-desc":
        return b.title.localeCompare(a.title, undefined, { sensitivity: "base" });
      case "last-played": {
        const ta = a.lastPlayed ? Date.parse(a.lastPlayed) : 0;
        const tb = b.lastPlayed ? Date.parse(b.lastPlayed) : 0;
        if (tb !== ta) return tb - ta;
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      }
      case "recently-added": {
        const ca = Date.parse(a.createdAt) || 0;
        const cb = Date.parse(b.createdAt) || 0;
        if (cb !== ca) return cb - ca;
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      }
      case "most-played": {
        if (b.playtimeSeconds !== a.playtimeSeconds) {
          return b.playtimeSeconds - a.playtimeSeconds;
        }
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
      }
      case "title-asc":
      default:
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    }
  });

  return sorted;
}
