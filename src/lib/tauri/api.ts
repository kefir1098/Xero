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

/**
 * Typed one-to-one wrappers for every Rust `#[tauri::command]`.
 * Keeping the command names here makes the IPC surface easy to audit.
 */
export const api = {
  // ---- Library bootstrap & games -------------------------------------------------
  getBootstrap: async (): Promise<DashboardBootstrap> => {
    assertTauri();
    return invoke<DashboardBootstrap>("get_dashboard_bootstrap");
  },

  upsertGame: async (payload: UpsertGamePayload): Promise<GameRecord> => {
    assertTauri();
    return invoke<GameRecord>("upsert_game", { payload });
  },

  toggleFavorite: async (gameId: string): Promise<GameRecord> => {
    assertTauri();
    return invoke<GameRecord>("toggle_favorite", { gameId });
  },

  deleteGame: async (gameId: string): Promise<void> => {
    assertTauri();
    return invoke<void>("delete_game", { gameId });
  },

  // ---- Artwork storage & lookup --------------------------------------------------
  importArtwork: async (sourcePath: string, kind: "covers" | "banners"): Promise<string> => {
    assertTauri();
    return invoke<string>("import_artwork", { sourcePath, kind });
  },

  readArtworkDataUrl: async (filePath: string): Promise<string> => {
    if (!filePath || !filePath.trim() || !isTauriRuntime()) return "";
    return invoke<string>("read_artwork_data_url", { filePath: filePath.trim() });
  },

  inspectDroppedFile: async (filePath: string): Promise<DroppedFileInspection> => {
    assertTauri();
    return invoke<DroppedFileInspection>("inspect_dropped_file", { filePath });
  },

  findCoverForGame: async (
    gameId: string,
    overwriteExisting = false,
    searchQuery?: string | null,
    updateTitle = false
  ): Promise<CoverLookupResult> => {
    assertTauri();
    return invoke<CoverLookupResult>("find_cover_for_game", {
      gameId,
      overwriteExisting,
      searchQuery: searchQuery ?? null,
      updateTitle,
    });
  },

  findArtworkByTitle: async (
    title: string,
    platform: string,
    executablePath?: string | null
  ): Promise<ArtworkPreviewResult> => {
    assertTauri();
    return invoke<ArtworkPreviewResult>("find_artwork_by_title", {
      title,
      platform,
      executablePath: executablePath ?? null,
    });
  },

  // ---- Emulator profiles ---------------------------------------------------------
  upsertEmulator: async (payload: UpsertEmulatorPayload): Promise<EmulatorProfile> => {
    assertTauri();
    return invoke<EmulatorProfile>("upsert_emulator", { payload });
  },

  deleteEmulator: async (emulatorId: string): Promise<void> => {
    assertTauri();
    return invoke<void>("delete_emulator", { emulatorId });
  },

  // ---- Collections ---------------------------------------------------------------
  createCategory: async (name: string): Promise<Category> => {
    assertTauri();
    return invoke<Category>("create_category", { name });
  },

  deleteCategory: async (categoryId: string): Promise<void> => {
    assertTauri();
    return invoke<void>("delete_category", { categoryId });
  },

  setGameCategories: async (gameId: string, categoryIds: string[]): Promise<GameRecord> => {
    assertTauri();
    return invoke<GameRecord>("set_game_categories", { gameId, categoryIds });
  },

  // ---- Watched folders & scanning -------------------------------------------------
  upsertScanFolder: async (payload: UpsertScanFolderPayload): Promise<ScanFolder> => {
    assertTauri();
    return invoke<ScanFolder>("upsert_scan_folder", { payload });
  },

  deleteScanFolder: async (folderId: string): Promise<void> => {
    assertTauri();
    return invoke<void>("delete_scan_folder", { folderId });
  },

  scanLibraries: async (folderId?: string | null): Promise<ScanReport> => {
    assertTauri();
    return invoke<ScanReport>("scan_libraries", { folderId: folderId ?? null });
  },

  // ---- Launching & shell integration ---------------------------------------------
  launchGame: async (gameId: string, minimizeWindow: boolean): Promise<GameRecord> => {
    assertTauri();
    return invoke<GameRecord>("launch_game", { gameId, minimizeWindow });
  },

  openContainingFolder: async (filePath: string): Promise<void> => {
    assertTauri();
    return invoke<void>("open_containing_folder", { filePath });
  },

  // ---- Achievements ----------------------------------------------------------------
  getGameAchievements: async (gameId: string): Promise<AchievementItem[]> => {
    assertTauri();
    return invoke<AchievementItem[]>("get_game_achievements", { gameId });
  },

  loadGameAchievements: async (
    gameId: string,
    allowTitleLookup: boolean
  ): Promise<GameAchievementsResponse> => {
    assertTauri();
    return invoke<GameAchievementsResponse>("load_game_achievements", {
      gameId,
      allowTitleLookup,
    });
  },

  toggleAchievement: async (achievementId: string): Promise<GameAchievementsResponse> => {
    assertTauri();
    return invoke<GameAchievementsResponse>("toggle_achievement", {
      achievementId,
    });
  },

  importAchievementsFromFile: async (
    gameId: string,
    filePath: string
  ): Promise<GameAchievementsResponse> => {
    assertTauri();
    return invoke<GameAchievementsResponse>("import_achievements_from_file", {
      gameId,
      filePath,
    });
  },

  resetGameAchievementStatus: async (gameId: string): Promise<GameRecord> => {
    assertTauri();
    return invoke<GameRecord>("reset_game_achievement_status", { gameId });
  },

  // ---- Opt-in Goldberg setup (Bring-Your-Own-DLLs) ---------------------------------
  validateGoldbergSourceDir: async (dir: string): Promise<GoldbergSourceValidation> => {
    assertTauri();
    return invoke<GoldbergSourceValidation>("validate_goldberg_source_dir", {
      dir,
    });
  },

  inspectGameSteamApi: async (
    gameId: string,
    goldbergSourceDir?: string | null
  ): Promise<SteamApiInspection> => {
    assertTauri();
    return invoke<SteamApiInspection>("inspect_game_steam_api", {
      gameId,
      goldbergSourceDir: goldbergSourceDir ?? null,
    });
  },

  enableGoldbergSetup: async (
    gameId: string,
    appId: string,
    goldbergSourceDir: string
  ): Promise<GoldbergSetupResponse> => {
    assertTauri();
    return invoke<GoldbergSetupResponse>("enable_goldberg_setup", {
      gameId,
      appId,
      goldbergSourceDir,
    });
  },

  restoreOriginalSteamApi: async (gameId: string): Promise<GoldbergRestoreResponse> => {
    assertTauri();
    return invoke<GoldbergRestoreResponse>("restore_original_steam_api", {
      gameId,
    });
  },

  // ---- Achievement watcher ---------------------------------------------------------
  getWatcherStatus: async (): Promise<WatcherStatus> => {
    assertTauri();
    return invoke<WatcherStatus>("get_watcher_status");
  },

  setWatcherMode: async (mode: WatcherMode): Promise<WatcherStatus> => {
    assertTauri();
    return invoke<WatcherStatus>("set_watcher_mode", { mode });
  },

  testAchievementToast: async (gameTitle?: string): Promise<void> => {
    assertTauri();
    return invoke<void>("test_achievement_toast", {
      gameTitle: gameTitle ?? null,
    });
  },

  getPendingAchievementToast: async (): Promise<AchievementUnlockNotice | null> => {
    assertTauri();
    return invoke<AchievementUnlockNotice | null>("get_pending_achievement_toast");
  },
};
