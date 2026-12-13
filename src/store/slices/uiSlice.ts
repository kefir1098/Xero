import type { BackgroundMode, CoverflowStyle, ThemeMode, ViewMode } from "@/types/models";
import {
  ACCENT_STORAGE_KEY,
  applyAccentToDocument,
  DEFAULT_ACCENT_COLOR,
  normalizeAccentHex,
} from "@/lib/accent";
import { applyThemeToDocument, THEME_STORAGE_KEY } from "@/lib/theme";
import {
  playUiConfirm,
  playUiTick,
  UI_DENSITY_STORAGE_KEY,
  UI_SOUNDS_STORAGE_KEY,
} from "@/lib/uiSound";
import {
  bootGuards,
  savedAccentColor,
  savedBackgroundBlur,
  savedBackgroundColor,
  savedBackgroundDim,
  savedBackgroundImagePath,
  savedBackgroundMode,
  savedBootIntro,
  savedBootSound,
  savedCoverPolicy,
  savedCoverflowStyle,
  savedGoldbergSourceDir,
  savedMinimize,
  savedThemeMode,
  savedUiDensity,
  savedUiSounds,
  savedViewMode,
} from "@/store/helpers";
import type { LibraryStoreState, SettingsTab } from "@/store/types";
import type { StoreSlice } from "@/store/slices/types";
import type { GameRecord, UpsertGamePayload } from "@/types/models";

/** Navigation, persisted preferences, modal flags and small UI setters. */
export type UiSlice = Pick<
  LibraryStoreState,
  | "activeTabId" | "tabTransitionDir" | "tabTransitionSeq" | "searchQuery" | "sortBy"
  | "viewMode" | "gridColumns" | "focusedIndex" | "themeMode" | "isDark"
  | "accentColor" | "coverflowStyle"
  | "backgroundMode" | "backgroundImagePath" | "backgroundColor" | "backgroundBlur" | "backgroundDim"
  | "uiDensity" | "uiSoundsEnabled" | "selectedAchievementGameId"
  | "minimizeOnLaunch" | "autoCoverPolicy" | "bootIntroEnabled" | "bootSoundEnabled"
  | "goldbergSourceDir" | "bootCompleted" | "launchingGameId" | "activeGameId"
  | "lastInputDevice" | "isFullscreen" | "isDraggingExternalFile" | "isDetailsOpen"
  | "editorModal" | "settingsModal" | "contextMenu" | "toast"
  | "showToast" | "clearToast" | "setActiveTab" | "cycleFilterTab" | "setSearchQuery"
  | "setSortBy" | "setViewMode" | "toggleViewMode" | "setGridColumns" | "setFocusedIndex"
  | "moveFocus" | "focusGameById" | "setMinimizeOnLaunch" | "setThemeMode" | "toggleTheme"
  | "syncResolvedTheme" | "setAccentColor" | "resetAccentColor" | "syncAccentColor"
  | "setCoverflowStyle"
  | "setBackgroundMode" | "setBackgroundImagePath" | "setBackgroundColor" | "setBackgroundBlur" | "setBackgroundDim"
  | "setUiDensity" | "setUiSoundsEnabled" | "openAchievementsForGame"
  | "setSelectedAchievementGameId" | "setAutoCoverPolicy" | "setBootIntroEnabled"
  | "setBootSoundEnabled" | "setGoldbergSourceDir" | "markBootCompleted"
  | "replayBootIntro" | "setLastInputDevice" | "setIsFullscreen"
  | "setIsDraggingExternalFile" | "setDetailsOpen" | "toggleDetailsDrawer"
  | "openAddGameModal" | "openEditGameModal" | "closeEditorModal"
  | "openSettingsModal" | "closeSettingsModal" | "openContextMenu" | "closeContextMenu"
>;

const emptyForm = (prefill?: Partial<UpsertGamePayload>): UpsertGamePayload => ({
  id: null,
  title: prefill?.title ?? "",
  platform: prefill?.platform ?? "PC",
  emulatorId: prefill?.emulatorId ?? null,
  executablePath: prefill?.executablePath ?? "",
  workingDir: prefill?.workingDir ?? "",
  launchArgs: prefill?.launchArgs ?? "",
  description: prefill?.description ?? "",
  releaseYear: prefill?.releaseYear ?? null,
  genre: prefill?.genre ?? "",
  coverPath: prefill?.coverPath ?? "",
  bannerPath: prefill?.bannerPath ?? "",
  isFavorite: prefill?.isFavorite ?? false,
  categoryIds: prefill?.categoryIds ?? [],
});

const gameToForm = (game: GameRecord): UpsertGamePayload => ({
  id: game.id,
  title: game.title,
  platform: game.platform,
  emulatorId: game.emulatorId,
  executablePath: game.executablePath,
  workingDir: game.workingDir,
  launchArgs: game.launchArgs,
  description: game.description,
  releaseYear: game.releaseYear,
  genre: game.genre,
  coverPath: game.coverPath,
  bannerPath: game.bannerPath,
  isFavorite: game.isFavorite,
  categoryIds: [...game.categoryIds],
});

export const createUiSlice: StoreSlice<UiSlice> = (set, get) => {
  const persist = <K extends keyof LibraryStoreState>(
    key: string,
    field: K,
    val: LibraryStoreState[K],
    extra?: Partial<LibraryStoreState>
  ) => {
    localStorage.setItem(key, String(val));
    set({ [field]: val, ...extra } as Partial<LibraryStoreState>);
  };

  const tabDir = (fromId: string, toId: string): -1 | 0 | 1 => {
    const tabs = get().getFilterTabs();
    const a = tabs.findIndex((t) => t.id === fromId);
    const b = tabs.findIndex((t) => t.id === toId);
    return a !== -1 && b !== -1 ? (b > a ? 1 : -1) : 0;
  };

  return {
    activeTabId: "all",
    tabTransitionDir: 0,
    tabTransitionSeq: 0,
    searchQuery: "",
    sortBy: "title-asc",
    viewMode: savedViewMode === "grid" ? "grid" : "carousel",
    gridColumns: 5,
    focusedIndex: 0,

    themeMode: savedThemeMode,
    isDark: applyThemeToDocument(savedThemeMode),
    accentColor: applyAccentToDocument(savedAccentColor),
    coverflowStyle: savedCoverflowStyle,
    backgroundMode: savedBackgroundMode,
    backgroundImagePath: savedBackgroundImagePath,
    backgroundColor: savedBackgroundColor,
    backgroundBlur: savedBackgroundBlur,
    backgroundDim: savedBackgroundDim,
    uiDensity: savedUiDensity,
    uiSoundsEnabled: savedUiSounds,
    selectedAchievementGameId: null,
    minimizeOnLaunch: savedMinimize,
    autoCoverPolicy: savedCoverPolicy,
    bootIntroEnabled: savedBootIntro,
    bootSoundEnabled: savedBootSound,
    goldbergSourceDir: savedGoldbergSourceDir,
    bootCompleted: !savedBootIntro,
    launchingGameId: null,
    activeGameId: null,
    lastInputDevice: "keyboard",
    isFullscreen: false,
    isDraggingExternalFile: false,

    isDetailsOpen: false,
    editorModal: { open: false, mode: "add", initialData: null },
    settingsModal: { open: false, tab: "folders" },
    contextMenu: null,
    toast: null,

    showToast: (message, kind = "info") => {
      const id = Date.now();
      set({ toast: { id, kind, message } });
      window.setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 3800);
    },
    clearToast: () => set({ toast: null }),

    setActiveTab: (tabId) => {
      const currentId = get().activeTabId;
      if (currentId === tabId) return;
      if (get().uiSoundsEnabled) playUiTick();
      set({
        activeTabId: tabId,
        focusedIndex: 0,
        contextMenu: null,
        tabTransitionDir: tabDir(currentId, tabId),
        tabTransitionSeq: get().tabTransitionSeq + 1,
      });
    },

    cycleFilterTab: (delta) => {
      const tabs = get().getFilterTabs();
      if (tabs.length === 0) return;
      const cur = Math.max(0, tabs.findIndex((t) => t.id === get().activeTabId));
      const next = tabs[(cur + delta + tabs.length) % tabs.length];
      if (next.id === get().activeTabId) return;
      if (get().uiSoundsEnabled) playUiTick();
      set({
        activeTabId: next.id,
        focusedIndex: 0,
        contextMenu: null,
        tabTransitionDir: delta >= 0 ? 1 : -1,
        tabTransitionSeq: get().tabTransitionSeq + 1,
      });
    },

    setSearchQuery: (searchQuery) => set({ searchQuery, focusedIndex: 0 }),
    setSortBy: (sortBy) => set({ sortBy, focusedIndex: 0 }),
    setViewMode: (viewMode) =>
      persist("aurora.viewMode", "viewMode", viewMode, { contextMenu: null, tabTransitionDir: 0 }),
    toggleViewMode: () => {
      const next: ViewMode = get().viewMode === "carousel" ? "grid" : "carousel";
      persist("aurora.viewMode", "viewMode", next, { contextMenu: null, tabTransitionDir: 0 });
    },
    setGridColumns: (gridColumns) => set({ gridColumns: Math.max(2, gridColumns) }),

    setFocusedIndex: (index) => {
      const list = get().getFilteredGames();
      set({ focusedIndex: list.length ? Math.max(0, Math.min(index, list.length - 1)) : 0 });
    },
    moveFocus: (delta) => {
      const list = get().getFilteredGames();
      if (!list.length) return;
      const next = Math.max(0, Math.min(get().focusedIndex + delta, list.length - 1));
      if (next !== get().focusedIndex) {
        if (get().uiSoundsEnabled) playUiTick();
        set({ focusedIndex: next, contextMenu: null });
      }
    },
    focusGameById: (gameId) => {
      const idx = get().getFilteredGames().findIndex((g) => g.id === gameId);
      if (idx !== -1) set({ focusedIndex: idx });
    },

    setThemeMode: (mode: ThemeMode) =>
      persist(THEME_STORAGE_KEY, "themeMode", mode, { isDark: applyThemeToDocument(mode) }),
    toggleTheme: () => get().setThemeMode(get().isDark ? "light" : "dark"),
    syncResolvedTheme: (isDark, mode) => set((s) => ({ isDark, themeMode: mode ?? s.themeMode })),

    setAccentColor: (hex) => {
      const normalized = normalizeAccentHex(hex);
      if (!normalized) return;
      localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
      applyAccentToDocument(normalized);
      set({ accentColor: normalized });
    },
    resetAccentColor: () => get().setAccentColor(DEFAULT_ACCENT_COLOR),
    syncAccentColor: (hex) => set({ accentColor: normalizeAccentHex(hex) ?? DEFAULT_ACCENT_COLOR }),
    setCoverflowStyle: (style: CoverflowStyle) =>
      persist("xero.coverflowStyle", "coverflowStyle", style),
    setBackgroundMode: (mode: BackgroundMode) =>
      persist("xero.backgroundMode", "backgroundMode", mode),
    setBackgroundImagePath: (path: string) => {
      const trimmed = path.trim();
      persist("xero.backgroundImagePath", "backgroundImagePath", trimmed, trimmed ? { backgroundMode: "custom" } : undefined);
      if (trimmed) localStorage.setItem("xero.backgroundMode", "custom");
    },
    setBackgroundColor: (hex: string) => {
      const normalized = normalizeAccentHex(hex);
      if (normalized) persist("xero.backgroundColor", "backgroundColor", normalized);
    },
    setBackgroundBlur: (px: number) =>
      persist("xero.backgroundBlur", "backgroundBlur", Math.max(0, Math.min(40, Math.round(px)))),
    setBackgroundDim: (pct: number) =>
      persist("xero.backgroundDim", "backgroundDim", Math.max(0, Math.min(85, Math.round(pct)))),

    setUiDensity: (density) => persist(UI_DENSITY_STORAGE_KEY, "uiDensity", density),
    setUiSoundsEnabled: (enabled) => {
      persist(UI_SOUNDS_STORAGE_KEY, "uiSoundsEnabled", enabled);
      if (enabled) playUiConfirm();
    },

    openAchievementsForGame: (gameId) => {
      const cur = get().activeTabId;
      if (get().uiSoundsEnabled) playUiConfirm();
      set({
        activeTabId: "achievements",
        selectedAchievementGameId: gameId,
        isDetailsOpen: false,
        contextMenu: null,
        tabTransitionDir: cur === "achievements" ? get().tabTransitionDir : tabDir(cur, "achievements"),
        tabTransitionSeq: cur !== "achievements" ? get().tabTransitionSeq + 1 : get().tabTransitionSeq,
      });
    },

    setSelectedAchievementGameId: (selectedAchievementGameId) => set({ selectedAchievementGameId }),
    setMinimizeOnLaunch: (val) => persist("aurora.minimizeOnLaunch", "minimizeOnLaunch", val),
    setAutoCoverPolicy: (policy) => persist("aurora.autoCoverPolicy", "autoCoverPolicy", policy),
    setBootIntroEnabled: (val) => persist("xero.bootIntroEnabled", "bootIntroEnabled", val),
    setBootSoundEnabled: (val) => persist("xero.bootSoundEnabled", "bootSoundEnabled", val),
    setGoldbergSourceDir: (val) => persist("xero.goldbergSourceDir", "goldbergSourceDir", val.trim()),

    markBootCompleted: () => {
      set({ bootCompleted: true });
      if (!bootGuards.promptedMissingOnBoot) {
        bootGuards.promptedMissingOnBoot = true;
        const missing = get().games.filter((g) => !g.coverPath.trim());
        if (missing.length > 0) get().requestCoverLookup(missing, "missing-on-launch", false);
      }
    },
    replayBootIntro: () =>
      set({ settingsModal: { open: false, tab: "preferences" }, bootCompleted: false }),

    setLastInputDevice: (device) => {
      if (get().lastInputDevice !== device) set({ lastInputDevice: device });
    },
    setIsFullscreen: (isFullscreen) => set({ isFullscreen }),
    setIsDraggingExternalFile: (isDraggingExternalFile) => set({ isDraggingExternalFile }),
    setDetailsOpen: (isDetailsOpen) => set({ isDetailsOpen, contextMenu: null }),
    toggleDetailsDrawer: () => {
      if (!get().getFocusedGame()) return;
      set((s) => ({ isDetailsOpen: !s.isDetailsOpen, contextMenu: null }));
    },

    openAddGameModal: (prefill) =>
      set({ contextMenu: null, editorModal: { open: true, mode: "add", initialData: emptyForm(prefill) } }),
    openEditGameModal: (game) =>
      set({ contextMenu: null, editorModal: { open: true, mode: "edit", initialData: gameToForm(game) } }),
    closeEditorModal: () => set({ editorModal: { open: false, mode: "add", initialData: null } }),
    openSettingsModal: (tab: SettingsTab = "folders") =>
      set({ contextMenu: null, settingsModal: { open: true, tab } }),
    closeSettingsModal: () =>
      set((s) => ({ settingsModal: { ...s.settingsModal, open: false } })),
    openContextMenu: (x, y, gameId) => {
      get().focusGameById(gameId);
      set({ contextMenu: { x, y, gameId } });
    },
    closeContextMenu: () => set({ contextMenu: null }),
  };
};
