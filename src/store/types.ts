/**
 * Types for the Zustand library store.
 *
 * The implementation is split across `store/slices/*`; this file defines the
 * full contract they are combined into (state fields + actions).
 */
import type {
  AutoCoverPolicy,
  BackgroundMode,
  Category,
  CoverflowStyle,
  EmulatorProfile,
  FilterTab,
  GameRecord,
  GameSessionEvent,
  InputDeviceType,
  ScanFolder,
  ScanReport,
  SortBy,
  ThemeMode,
  UpsertEmulatorPayload,
  UpsertGamePayload,
  UpsertScanFolderPayload,
  ViewMode,
} from "@/types/models";
import type { UiDensity } from "@/lib/uiSound";

// ---------------------------------------------------------------------------
// Transient UI models
// ---------------------------------------------------------------------------

/** A transient toast message shown by `ToastPill`. */
export interface ToastNotice {
  id: number;
  kind: "info" | "success" | "error";
  message: string;
}

/** Sections of the Library Settings modal. */
export type SettingsTab = "folders" | "emulators" | "categories" | "appearance" | "preferences";

/** State of the Add/Edit Game modal. */
export interface EditorModalState {
  open: boolean;
  mode: "add" | "edit";
  initialData: UpsertGamePayload | null;
}

/** One game waiting for the user's cover-finder permission. */
export interface CoverPromptItem {
  gameId: string;
  title: string;
  fileName: string;
}

/** Batched cover permission dialog state. */
export interface CoverPromptState {
  items: CoverPromptItem[];
  /** Why the prompt opened (used for copy and the "remember" option). */
  reason: "single-added" | "scan-added" | "missing-on-launch" | "manual";
  overwriteExisting: boolean;
}

/** User choices returned from the cover permission dialog. */
export interface ConfirmCoverPromptOptions {
  rememberChoice?: boolean;
  customQueries?: Record<string, string>;
  updateTitles?: boolean;
}

/** Progress of the live cover download pill. */
export interface CoverFetchProgress {
  active: boolean;
  current: number;
  total: number;
  currentTitle: string;
  foundCount: number;
}

// ---------------------------------------------------------------------------
// Store contract
// ---------------------------------------------------------------------------

/** Complete store contract: data, navigation, modals, and actions. */
export interface LibraryStoreState {
  // Library data
  games: GameRecord[];
  emulators: EmulatorProfile[];
  categories: Category[];
  scanFolders: ScanFolder[];
  appDataDir: string;
  isLoading: boolean;
  isScanning: boolean;

  // Navigation & Filtering
  activeTabId: string;
  tabTransitionDir: -1 | 0 | 1;
  tabTransitionSeq: number;
  searchQuery: string;
  sortBy: SortBy;
  viewMode: ViewMode;
  gridColumns: number;
  focusedIndex: number;

  // Preferences & Active Session
  themeMode: ThemeMode;
  isDark: boolean;
  accentColor: string;
  coverflowStyle: CoverflowStyle;
  backgroundMode: BackgroundMode;
  backgroundImagePath: string;
  backgroundColor: string;
  backgroundBlur: number;
  backgroundDim: number;
  uiDensity: UiDensity;
  uiSoundsEnabled: boolean;
  selectedAchievementGameId: string | null;
  minimizeOnLaunch: boolean;
  autoCoverPolicy: AutoCoverPolicy;
  bootIntroEnabled: boolean;
  bootSoundEnabled: boolean;
  goldbergSourceDir: string;
  bootCompleted: boolean;
  launchingGameId: string | null;
  activeGameId: string | null;
  lastInputDevice: InputDeviceType;
  isFullscreen: boolean;
  isDraggingExternalFile: boolean;

  // Modals & Overlays
  isDetailsOpen: boolean;
  editorModal: EditorModalState;
  settingsModal: { open: boolean; tab: SettingsTab };
  coverPrompt: CoverPromptState | null;
  coverProgress: CoverFetchProgress;
  contextMenu: { x: number; y: number; gameId: string } | null;
  toast: ToastNotice | null;

  // Computed Getters
  getFilterTabs: () => FilterTab[];
  getFilteredGames: () => GameRecord[];
  getFocusedGame: () => GameRecord | null;

  // UI Setters
  showToast: (message: string, kind?: ToastNotice["kind"]) => void;
  clearToast: () => void;
  setActiveTab: (tabId: string) => void;
  cycleFilterTab: (delta: number) => void;
  setSearchQuery: (query: string) => void;
  setSortBy: (sort: SortBy) => void;
  setViewMode: (mode: ViewMode) => void;
  toggleViewMode: () => void;
  setGridColumns: (cols: number) => void;
  setFocusedIndex: (index: number) => void;
  moveFocus: (delta: number) => void;
  focusGameById: (gameId: string) => void;
  setMinimizeOnLaunch: (val: boolean) => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  syncResolvedTheme: (isDark: boolean, mode?: ThemeMode) => void;
  setAccentColor: (hex: string) => void;
  resetAccentColor: () => void;
  syncAccentColor: (hex: string) => void;
  setCoverflowStyle: (style: CoverflowStyle) => void;
  setBackgroundMode: (mode: BackgroundMode) => void;
  setBackgroundImagePath: (path: string) => void;
  setBackgroundColor: (hex: string) => void;
  setBackgroundBlur: (px: number) => void;
  setBackgroundDim: (pct: number) => void;
  setUiDensity: (density: UiDensity) => void;
  setUiSoundsEnabled: (enabled: boolean) => void;
  openAchievementsForGame: (gameId: string) => void;
  setSelectedAchievementGameId: (gameId: string | null) => void;
  setAutoCoverPolicy: (policy: AutoCoverPolicy) => void;
  setBootIntroEnabled: (val: boolean) => void;
  setBootSoundEnabled: (val: boolean) => void;
  setGoldbergSourceDir: (val: string) => void;
  markBootCompleted: () => void;
  replayBootIntro: () => void;
  triggerLaunchWithEffect: (gameId: string) => Promise<void>;
  setLastInputDevice: (device: InputDeviceType) => void;
  setIsFullscreen: (val: boolean) => void;
  setIsDraggingExternalFile: (val: boolean) => void;

  // Cover Auto-Finder Prompt & Execution
  requestCoverLookup: (
    targetGames: GameRecord[],
    reason: CoverPromptState["reason"],
    overwriteExisting?: boolean
  ) => void;
  confirmCoverPrompt: (options?: ConfirmCoverPromptOptions) => Promise<void>;
  declineCoverPrompt: (rememberChoice?: boolean) => void;
  fetchCoversForGameIds: (
    gameIds: string[],
    overwriteExisting?: boolean,
    customQueries?: Record<string, string>,
    updateTitles?: boolean
  ) => Promise<void>;

  // Drawer & Modal Controls
  setDetailsOpen: (open: boolean) => void;
  toggleDetailsDrawer: () => void;
  openAddGameModal: (prefill?: Partial<UpsertGamePayload>) => void;
  openEditGameModal: (game: GameRecord) => void;
  closeEditorModal: () => void;
  openSettingsModal: (tab?: SettingsTab) => void;
  closeSettingsModal: () => void;
  openContextMenu: (x: number, y: number, gameId: string) => void;
  closeContextMenu: () => void;

  // Backend IPC Actions
  bootstrap: () => Promise<void>;
  syncGameRecord: (updated: GameRecord) => void;
  saveGame: (payload: UpsertGamePayload) => Promise<GameRecord>;
  toggleFavorite: (gameId: string) => Promise<void>;
  removeGame: (gameId: string) => Promise<void>;
  launchGame: (gameId: string) => Promise<void>;
  handleGameSessionEvent: (event: GameSessionEvent) => void;

  saveEmulator: (payload: UpsertEmulatorPayload) => Promise<EmulatorProfile>;
  removeEmulator: (emulatorId: string) => Promise<void>;

  addCategory: (name: string) => Promise<Category>;
  removeCategory: (categoryId: string) => Promise<void>;

  saveScanFolder: (payload: UpsertScanFolderPayload) => Promise<ScanFolder>;
  removeScanFolder: (folderId: string) => Promise<void>;
  runLibraryScan: (folderId?: string | null) => Promise<ScanReport>;
}
