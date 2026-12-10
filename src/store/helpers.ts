import type { AutoCoverPolicy, DashboardStyle, GameRecord, SortBy, ThemeMode, ViewMode } from "@/types/models";
import { readSavedAccentColor } from "@/lib/accent";
import { readSavedThemeMode } from "@/lib/theme";
import { readSavedUiDensity, readSavedUiSounds, type UiDensity } from "@/lib/uiSound";

export const DASHBOARD_STYLE_STORAGE_KEY = "xero.dashboardStyle";

const hasStorage = typeof localStorage !== "undefined";
const readStr = (key: string, fallback = "") =>
  hasStorage ? localStorage.getItem(key) ?? fallback : fallback;
const readBool = (key: string, defaultVal = true) =>
  hasStorage ? localStorage.getItem(key) !== String(!defaultVal) : defaultVal;

export const savedViewMode: ViewMode = (readStr("aurora.viewMode") as ViewMode) || "carousel";
export const savedDashboardStyle: DashboardStyle =
  readStr(DASHBOARD_STYLE_STORAGE_KEY) === "aurora" ? "aurora" : "xero";
export const savedMinimize: boolean = readBool("aurora.minimizeOnLaunch", true);
export const savedCoverPolicy: AutoCoverPolicy = (() => {
  const raw = readStr("aurora.autoCoverPolicy");
  return raw === "always" || raw === "never" || raw === "ask" ? raw : "ask";
})();
export const savedBootIntro: boolean = readBool("xero.bootIntroEnabled", true);
export const savedBootSound: boolean = readBool("xero.bootSoundEnabled", true);
export const savedGoldbergSourceDir: string = readStr("xero.goldbergSourceDir");
export const savedThemeMode: ThemeMode = readSavedThemeMode();
export const savedAccentColor: string = readSavedAccentColor();
export const savedUiDensity: UiDensity = readSavedUiDensity();
export const savedUiSounds: boolean = readSavedUiSounds();

export const bootGuards = { promptedMissingOnBoot: false };

const byTitle = (a: GameRecord, b: GameRecord) =>
  a.title.localeCompare(b.title, undefined, { sensitivity: "base" });

export function computeFilteredGames(
  games: GameRecord[],
  activeTabId: string,
  searchQuery: string,
  sortBy: SortBy
): GameRecord[] {
  const isPc = (g: GameRecord) => !g.emulatorId && g.platform.trim().toLowerCase() === "pc";
  let list = games;

  if (activeTabId === "favorites") list = list.filter((g) => g.isFavorite);
  else if (activeTabId === "pc-games") list = list.filter(isPc);
  else if (activeTabId === "emulators") list = list.filter((g) => !isPc(g));
  else if (activeTabId === "recent") list = list.filter((g) => Boolean(g.lastPlayed));
  else if (activeTabId.startsWith("platform:")) {
    const target = activeTabId.slice("platform:".length);
    list = list.filter((g) => g.platform === target);
  } else if (activeTabId.startsWith("category:")) {
    const catId = activeTabId.slice("category:".length);
    list = list.filter((g) => g.categoryIds.includes(catId));
  }

  const q = searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter((g) =>
      [g.title, g.platform, g.genre, g.description].some((f) => f.toLowerCase().includes(q))
    );
  }

  const effectiveSort: SortBy =
    activeTabId === "recent" && sortBy === "title-asc" ? "last-played" : sortBy;

  return [...list].sort((a, b) => {
    switch (effectiveSort) {
      case "title-desc":
        return byTitle(b, a);
      case "last-played":
        return (b.lastPlayed ? Date.parse(b.lastPlayed) : 0) - (a.lastPlayed ? Date.parse(a.lastPlayed) : 0) || byTitle(a, b);
      case "recently-added":
        return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) || byTitle(a, b);
      case "most-played":
        return b.playtimeSeconds - a.playtimeSeconds || byTitle(a, b);
      default:
        return byTitle(a, b);
    }
  });
}
