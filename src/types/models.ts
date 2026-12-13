/**
 * Shared data models mirroring the Rust structs in `src-tauri/src/models.rs`.
 * Keep field names in sync with the serde structs (camelCase on the wire).
 */

/** A game/ROM row plus its runtime achievement counters. */
export interface GameRecord {
  id: string;
  title: string;
  platform: string;
  emulatorId: string | null;
  executablePath: string;
  workingDir: string;
  launchArgs: string;
  description: string;
  releaseYear: number | null;
  genre: string;
  coverPath: string;
  bannerPath: string;
  isFavorite: boolean;
  playtimeSeconds: number;
  lastPlayed: string | null;
  createdAt: string;
  categoryIds: string[];
  achievementStatus: "unloaded" | "loaded" | "unsupported" | string;
  achievementSource: string;
  achievementFilePath: string;
  steamAppId?: string;
  achievementsUnlocked: number;
  achievementsTotal: number;
}

/** Add/Edit form payload (`id` omitted when creating a new game). */
export interface UpsertGamePayload {
  id?: string | null;
  title: string;
  platform: string;
  emulatorId: string | null;
  executablePath: string;
  workingDir: string;
  launchArgs: string;
  description: string;
  releaseYear: number | null;
  genre: string;
  coverPath: string;
  bannerPath: string;
  isFavorite: boolean;
  categoryIds: string[];
}

/** Emulator launch preset (e.g. DuckStation, Ryujinx). */
export interface EmulatorProfile {
  id: string;
  name: string;
  platform: string;
  executablePath: string;
  argsTemplate: string;
  extensions: string;
  isPreset: boolean;
}

export interface UpsertEmulatorPayload {
  id?: string | null;
  name: string;
  platform: string;
  executablePath: string;
  argsTemplate: string;
  extensions: string;
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
}

/** A watched directory used by the recursive library scanner. */
export interface ScanFolder {
  id: string;
  folderPath: string;
  scanMode: "pc" | "emulator";
  emulatorId: string | null;
  extensions: string;
  recursiveDepth: number;
  lastScanned: string | null;
}

export interface UpsertScanFolderPayload {
  id?: string | null;
  folderPath: string;
  scanMode: "pc" | "emulator";
  emulatorId: string | null;
  extensions: string;
  recursiveDepth: number;
}

/** Result returned after scanning one folder or the whole library. */
export interface ScanReport {
  scannedFiles: number;
  addedCount: number;
  skippedCount: number;
  addedGames: GameRecord[];
}

/** Result of classifying a file dropped from Windows Explorer. */
export interface DroppedFileInspection {
  filePath: string;
  fileName: string;
  extension: string;
  kind: "executable" | "rom" | "image" | "unknown";
  inferredTitle: string;
  workingDir: string;
  matchedEmulatorId: string | null;
  inferredPlatform: string;
}

/** Payload that seeds the store when the app starts. */
export interface DashboardBootstrap {
  games: GameRecord[];
  emulators: EmulatorProfile[];
  categories: Category[];
  scanFolders: ScanFolder[];
  activeGameId: string | null;
  appDataDir: string;
}

/** Emitted by the Rust launcher when a game starts/ends or fails. */
export interface GameSessionEvent {
  status: "started" | "ended" | "error";
  gameId: string;
  sessionSeconds: number;
  game: GameRecord | null;
  message: string | null;
}

export interface CoverLookupResult {
  found: boolean;
  source: string;
  coverPath: string;
  bannerPath: string;
  game: GameRecord;
}

export interface ArtworkPreviewResult {
  found: boolean;
  source: string;
  coverPath: string;
  bannerPath: string;
}

/** A single achievement row for one game. */
export interface AchievementItem {
  id: string;
  gameId: string;
  apiName: string;
  title: string;
  description: string;
  iconUrl: string;
  unlocked: boolean;
  unlockedAt: string | null;
  rarityPercent: number | null;
}

export interface GameAchievementsResponse {
  game: GameRecord;
  achievements: AchievementItem[];
}

/** Payload sent to the separate achievement-toast window. */
export interface AchievementUnlockNotice {
  gameId: string;
  gameTitle: string;
  achievementTitle: string;
  description: string;
  iconUrl: string;
  unlockedCount: number;
  totalCount: number;
}

/** Achievement file-watcher behaviour. */
export type WatcherMode = "off" | "running_only" | "always";

/** Current watcher state returned by Rust. */
export interface WatcherStatus {
  mode: WatcherMode;
  active: boolean;
  watchedCount: number;
}

/** Result of validating a user-selected local Goldberg DLL directory. */
export interface GoldbergSourceValidation {
  dir: string;
  exists: boolean;
  valid: boolean;
  hasApi32: boolean;
  hasApi64: boolean;
  statusLabel: string;
}

/** One `steam_api(64).dll` found inside a game folder. */
export interface SteamApiDllInfo {
  path: string;
  fileName: string;
  backupPath: string;
  backupExists: boolean;
  sourcePath: string;
  sourceAvailable: boolean;
}

/** Read-only Goldberg/source inspection for the selected game. */
export interface SteamApiInspection {
  gameDir: string;
  dlls: SteamApiDllInfo[];
  isActive: boolean;
  sourceDir: string;
  sourceApi32: boolean;
  sourceApi64: boolean;
  appId: string;
}

/** Result of enabling the opt-in Goldberg setup. */
export interface GoldbergSetupResponse {
  game: GameRecord;
  appId: string;
  achievementFilePath: string;
  backupPaths: string[];
  copiedPaths: string[];
  watchPaths: string[];
}

/** Result of restoring the original `steam_api(64).dll` files. */
export interface GoldbergRestoreResponse {
  game: GameRecord;
  restoredPaths: string[];
  removedAppIdFile: boolean;
}

/** Whether the cover finder asks, always runs, or stays offline. */
export type AutoCoverPolicy = "ask" | "always" | "never";

/** Console appearance mode (`system` follows Windows OS theme). */
export type ThemeMode = "light" | "dark" | "system";
/** Shelf coverflow component (`xero` 3D keep-cases vs. `aurora` flat strip). */
export type CoverflowStyle = "xero" | "aurora";
/** Stage background style (`aurora` ribbons, `game_art` dynamic backdrop, `custom` image, `solid` fill, or `clean` minimal). */
export type BackgroundMode = "aurora" | "game_art" | "custom" | "solid" | "clean";

/** Last used input device, drives Xbox/PlayStation/keyboard hints. */
export type InputDeviceType = "keyboard" | "xbox" | "playstation";
/** 3D cover shelf vs. clean responsive grid. */
export type ViewMode = "carousel" | "grid";
/** Library sort order. */
export type SortBy =
  | "title-asc"
  | "title-desc"
  | "last-played"
  | "recently-added"
  | "most-played";

/** One tab in the top navigation (All, Favorites, platform, collection…). */
export interface FilterTab {
  id: string;
  label: string;
  kind:
    | "all"
    | "favorites"
    | "pc"
    | "emulators"
    | "achievements"
    | "recent"
    | "platform"
    | "category";
  value?: string;
  count: number;
}
