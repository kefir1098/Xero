import { invoke } from "@tauri-apps/api/core";

import type {
  AchievementItem,
  AchievementUnlockNotice,
  ArtworkPreviewResult,
  Category,
  CoverLookupResult,
  DashboardBootstrap,
  DroppedFileInspection,
  EmulatorProfile,
  GameAchievementsResponse,
  GameRecord,
  GoldbergRestoreResponse,
  GoldbergSetupResponse,
  GoldbergSourceValidation,
  ScanFolder,
  ScanReport,
  SteamApiInspection,
  UpsertEmulatorPayload,
  UpsertGamePayload,
  UpsertScanFolderPayload,
  WatcherMode,
  WatcherStatus,
} from "@/types/models";
import { assertTauri, isTauriRuntime } from "@/lib/tauri/runtime";

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  assertTauri();
  return invoke<T>(cmd, args);
}

/** Typed one-to-one wrappers for every Rust `#[tauri::command]`. */
export const api = {
  getBootstrap: () => call<DashboardBootstrap>("get_dashboard_bootstrap"),
  upsertGame: (payload: UpsertGamePayload) => call<GameRecord>("upsert_game", { payload }),
  toggleFavorite: (gameId: string) => call<GameRecord>("toggle_favorite", { gameId }),
  deleteGame: (gameId: string) => call<void>("delete_game", { gameId }),

  importArtwork: (sourcePath: string, kind: "covers" | "banners") =>
    call<string>("import_artwork", { sourcePath, kind }),
  readArtworkDataUrl: async (filePath: string) =>
    filePath?.trim() && isTauriRuntime()
      ? invoke<string>("read_artwork_data_url", { filePath: filePath.trim() })
      : "",
  inspectDroppedFile: (filePath: string) =>
    call<DroppedFileInspection>("inspect_dropped_file", { filePath }),
  findCoverForGame: (
    gameId: string,
    overwriteExisting = false,
    searchQuery?: string | null,
    updateTitle = false
  ) =>
    call<CoverLookupResult>("find_cover_for_game", {
      gameId,
      overwriteExisting,
      searchQuery: searchQuery ?? null,
      updateTitle,
    }),
  findArtworkByTitle: (title: string, platform: string, executablePath?: string | null) =>
    call<ArtworkPreviewResult>("find_artwork_by_title", {
      title,
      platform,
      executablePath: executablePath ?? null,
    }),

  upsertEmulator: (payload: UpsertEmulatorPayload) =>
    call<EmulatorProfile>("upsert_emulator", { payload }),
  deleteEmulator: (emulatorId: string) => call<void>("delete_emulator", { emulatorId }),

  createCategory: (name: string) => call<Category>("create_category", { name }),
  deleteCategory: (categoryId: string) => call<void>("delete_category", { categoryId }),
  setGameCategories: (gameId: string, categoryIds: string[]) =>
    call<GameRecord>("set_game_categories", { gameId, categoryIds }),

  upsertScanFolder: (payload: UpsertScanFolderPayload) =>
    call<ScanFolder>("upsert_scan_folder", { payload }),
  deleteScanFolder: (folderId: string) => call<void>("delete_scan_folder", { folderId }),
  scanLibraries: (folderId?: string | null) =>
    call<ScanReport>("scan_libraries", { folderId: folderId ?? null }),

  launchGame: (gameId: string, minimizeWindow: boolean) =>
    call<GameRecord>("launch_game", { gameId, minimizeWindow }),
  openContainingFolder: (filePath: string) => call<void>("open_containing_folder", { filePath }),

  getGameAchievements: (gameId: string) => call<AchievementItem[]>("get_game_achievements", { gameId }),
  loadGameAchievements: (gameId: string, allowTitleLookup: boolean) =>
    call<GameAchievementsResponse>("load_game_achievements", { gameId, allowTitleLookup }),
  toggleAchievement: (achievementId: string) =>
    call<GameAchievementsResponse>("toggle_achievement", { achievementId }),
  importAchievementsFromFile: (gameId: string, filePath: string) =>
    call<GameAchievementsResponse>("import_achievements_from_file", { gameId, filePath }),
  resetGameAchievementStatus: (gameId: string) =>
    call<GameRecord>("reset_game_achievement_status", { gameId }),

  validateGoldbergSourceDir: (dir: string) =>
    call<GoldbergSourceValidation>("validate_goldberg_source_dir", { dir }),
  inspectGameSteamApi: (gameId: string, goldbergSourceDir?: string | null) =>
    call<SteamApiInspection>("inspect_game_steam_api", {
      gameId,
      goldbergSourceDir: goldbergSourceDir ?? null,
    }),
  enableGoldbergSetup: (gameId: string, appId: string, goldbergSourceDir: string) =>
    call<GoldbergSetupResponse>("enable_goldberg_setup", { gameId, appId, goldbergSourceDir }),
  restoreOriginalSteamApi: (gameId: string) =>
    call<GoldbergRestoreResponse>("restore_original_steam_api", { gameId }),

  getWatcherStatus: () => call<WatcherStatus>("get_watcher_status"),
  setWatcherMode: (mode: WatcherMode) => call<WatcherStatus>("set_watcher_mode", { mode }),
  testAchievementToast: (gameTitle?: string) =>
    call<void>("test_achievement_toast", { gameTitle: gameTitle ?? null }),
  getPendingAchievementToast: () =>
    call<AchievementUnlockNotice | null>("get_pending_achievement_toast"),
};
