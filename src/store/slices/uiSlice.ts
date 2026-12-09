import type { ThemeMode, ViewMode } from "@/types/models";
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
  savedBootIntro,
  savedBootSound,
  savedCoverPolicy,
  savedGoldbergSourceDir,
  savedMinimize,
  savedThemeMode,
  savedUiDensity,
  savedUiSounds,
  savedViewMode,
} from "@/store/helpers";
import type { LibraryStoreState, SettingsTab } from "@/store/types";
import type { StoreSlice } from "@/store/slices/types";

/**
 * Navigation, persisted preferences, modal flags and small UI setters.
 */
export type UiSlice = Pick<
  LibraryStoreState,
  | "activeTabId"
  | "tabTransitionDir"
  | "tabTransitionSeq"
  | "searchQuery"
  | "sortBy"
  | "viewMode"
  | "gridColumns"
  | "focusedIndex"
  | "themeMode"
  | "isDark"
  | "accentColor"
  | "uiDensity"
  | "uiSoundsEnabled"
  | "selectedAchievementGameId"
  | "minimizeOnLaunch"
  | "autoCoverPolicy"
  | "bootIntroEnabled"
  | "bootSoundEnabled"
  | "goldbergSourceDir"
  | "bootCompleted"
  | "launchingGameId"
  | "activeGameId"
  | "lastInputDevice"
  | "isFullscreen"
  | "isDraggingExternalFile"
  | "isDetailsOpen"
  | "editorModal"
  | "settingsModal"
  | "contextMenu"
  | "toast"
  | "showToast"
  | "clearToast"
  | "setActiveTab"
  | "cycleFilterTab"
  | "setSearchQuery"
  | "setSortBy"
  | "setViewMode"
  | "toggleViewMode"
  | "setGridColumns"
  | "setFocusedIndex"
  | "moveFocus"
  | "focusGameById"
  | "setMinimizeOnLaunch"
  | "setThemeMode"
  | "toggleTheme"
  | "syncResolvedTheme"
  | "setAccentColor"
  | "resetAccentColor"
  | "syncAccentColor"
  | "setUiDensity"
  | "setUiSoundsEnabled"
  | "openAchievementsForGame"
  | "setSelectedAchievementGameId"
  | "setAutoCoverPolicy"
  | "setBootIntroEnabled"
  | "setBootSoundEnabled"
  | "setGoldbergSourceDir"
  | "markBootCompleted"
  | "replayBootIntro"
  | "setLastInputDevice"
  | "setIsFullscreen"
  | "setIsDraggingExternalFile"
  | "setDetailsOpen"
  | "toggleDetailsDrawer"
  | "openAddGameModal"
  | "openEditGameModal"
  | "closeEditorModal"
  | "openSettingsModal"
  | "closeSettingsModal"
  | "openContextMenu"
  | "closeContextMenu"
>;

export const createUiSlice: StoreSlice<UiSlice> = (set, get) => ({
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

  // ---- Toasts -----------------------------------------------------------------
  showToast: (message, kind = "info") => {
    const id = Date.now();
    set({ toast: { id, kind, message } });
    window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3800);
  },

  clearToast: () => set({ toast: null }),

  // ---- Navigation & filtering --------------------------------------------------
  setActiveTab: (tabId) => {
    const currentId = get().activeTabId;
    if (currentId === tabId) return;
    const tabs = get().getFilterTabs();
    const oldIdx = tabs.findIndex((t) => t.id === currentId);
    const newIdx = tabs.findIndex((t) => t.id === tabId);
    const dir: -1 | 0 | 1 =
      oldIdx !== -1 && newIdx !== -1 ? (newIdx > oldIdx ? 1 : -1) : 0;
    if (get().uiSoundsEnabled) {
      playUiTick();
    }
    set({
      activeTabId: tabId,
      focusedIndex: 0,
      contextMenu: null,
      tabTransitionDir: dir,
      tabTransitionSeq: get().tabTransitionSeq + 1,
    });
  },

  cycleFilterTab: (delta) => {
    const tabs = get().getFilterTabs();
    if (tabs.length === 0) return;
    const currentIdx = tabs.findIndex((t) => t.id === get().activeTabId);
    const base = currentIdx === -1 ? 0 : currentIdx;
    const nextIdx = (base + delta + tabs.length) % tabs.length;
    if (tabs[nextIdx].id === get().activeTabId) return;
    if (get().uiSoundsEnabled) {
      playUiTick();
    }
    set({
      activeTabId: tabs[nextIdx].id,
      focusedIndex: 0,
      contextMenu: null,
      tabTransitionDir: delta >= 0 ? 1 : -1,
      tabTransitionSeq: get().tabTransitionSeq + 1,
    });
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query, focusedIndex: 0 });
  },

  setSortBy: (sortBy) => {
    set({ sortBy, focusedIndex: 0 });
  },

  setViewMode: (viewMode) => {
    localStorage.setItem("aurora.viewMode", viewMode);
    set({ viewMode, contextMenu: null, tabTransitionDir: 0 });
  },

  toggleViewMode: () => {
    const next: ViewMode = get().viewMode === "carousel" ? "grid" : "carousel";
    localStorage.setItem("aurora.viewMode", next);
    set({ viewMode: next, contextMenu: null, tabTransitionDir: 0 });
  },

  setGridColumns: (gridColumns) => set({ gridColumns: Math.max(2, gridColumns) }),

  setFocusedIndex: (index) => {
    const list = get().getFilteredGames();
    if (list.length === 0) {
      set({ focusedIndex: 0 });
      return;
    }
    const clamped = Math.max(0, Math.min(index, list.length - 1));
    set({ focusedIndex: clamped });
  },

  moveFocus: (delta) => {
    const list = get().getFilteredGames();
    if (list.length === 0) return;
    const next = Math.max(0, Math.min(get().focusedIndex + delta, list.length - 1));
    if (next !== get().focusedIndex) {
      if (get().uiSoundsEnabled) {
        playUiTick();
      }
      set({ focusedIndex: next, contextMenu: null });
    }
  },

  focusGameById: (gameId) => {
    const list = get().getFilteredGames();
    const idx = list.findIndex((g) => g.id === gameId);
    if (idx !== -1) {
      set({ focusedIndex: idx });
    }
  },

  // ---- Persisted preferences ----------------------------------------------------
  setThemeMode: (mode: ThemeMode) => {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
    const isDark = applyThemeToDocument(mode);
    set({ themeMode: mode, isDark });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().isDark ? "light" : "dark";
    localStorage.setItem(THEME_STORAGE_KEY, next);
    const isDark = applyThemeToDocument(next);
    set({ themeMode: next, isDark });
  },

  syncResolvedTheme: (isDark: boolean, mode?: ThemeMode) => {
    set((s) => ({
      isDark,
      themeMode: mode ?? s.themeMode,
    }));
  },

  setAccentColor: (hex: string) => {
    const normalized = normalizeAccentHex(hex);
    if (!normalized) return;
    localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
    applyAccentToDocument(normalized);
    set({ accentColor: normalized });
  },

  resetAccentColor: () => {
    get().setAccentColor(DEFAULT_ACCENT_COLOR);
  },

  syncAccentColor: (hex: string) => {
    const normalized = normalizeAccentHex(hex) ?? DEFAULT_ACCENT_COLOR;
    set({ accentColor: normalized });
  },

  setUiDensity: (density) => {
    localStorage.setItem(UI_DENSITY_STORAGE_KEY, density);
    set({ uiDensity: density });
  },

  setUiSoundsEnabled: (enabled) => {
    localStorage.setItem(UI_SOUNDS_STORAGE_KEY, String(enabled));
    set({ uiSoundsEnabled: enabled });
    if (enabled) {
      playUiConfirm();
    }
  },

  openAchievementsForGame: (gameId) => {
    const currentId = get().activeTabId;
    const tabs = get().getFilterTabs();
    const oldIdx = tabs.findIndex((t) => t.id === currentId);
    const newIdx = tabs.findIndex((t) => t.id === "achievements");
    const dir: -1 | 0 | 1 =
      currentId === "achievements"
        ? get().tabTransitionDir
        : oldIdx !== -1 && newIdx !== -1
          ? newIdx > oldIdx
            ? 1
            : -1
          : 0;
    if (get().uiSoundsEnabled) {
      playUiConfirm();
    }
    set({
      activeTabId: "achievements",
      selectedAchievementGameId: gameId,
      isDetailsOpen: false,
      contextMenu: null,
      tabTransitionDir: dir,
      tabTransitionSeq:
        currentId !== "achievements"
          ? get().tabTransitionSeq + 1
          : get().tabTransitionSeq,
    });
  },

  setSelectedAchievementGameId: (gameId) => {
    set({ selectedAchievementGameId: gameId });
  },

  setMinimizeOnLaunch: (val) => {
    localStorage.setItem("aurora.minimizeOnLaunch", String(val));
    set({ minimizeOnLaunch: val });
  },

  setAutoCoverPolicy: (policy) => {
    localStorage.setItem("aurora.autoCoverPolicy", policy);
    set({ autoCoverPolicy: policy });
  },

  setBootIntroEnabled: (val) => {
    localStorage.setItem("xero.bootIntroEnabled", String(val));
    set({ bootIntroEnabled: val });
  },

  setBootSoundEnabled: (val) => {
    localStorage.setItem("xero.bootSoundEnabled", String(val));
    set({ bootSoundEnabled: val });
  },

  setGoldbergSourceDir: (val) => {
    const trimmed = val.trim();
    localStorage.setItem("xero.goldbergSourceDir", trimmed);
    set({ goldbergSourceDir: trimmed });
  },

  markBootCompleted: () => {
    set({ bootCompleted: true });
    if (!bootGuards.promptedMissingOnBoot) {
      bootGuards.promptedMissingOnBoot = true;
      const missing = get().games.filter((g) => !g.coverPath.trim());
      if (missing.length > 0) {
        get().requestCoverLookup(missing, "missing-on-launch", false);
      }
    }
  },

  replayBootIntro: () => {
    set({
      settingsModal: { open: false, tab: "preferences" },
      bootCompleted: false,
    });
  },

  // ---- Input / window state ------------------------------------------------------
  setLastInputDevice: (device) => {
    if (get().lastInputDevice !== device) {
      set({ lastInputDevice: device });
    }
  },

  setIsFullscreen: (isFullscreen) => set({ isFullscreen }),
  setIsDraggingExternalFile: (isDraggingExternalFile) => set({ isDraggingExternalFile }),

  // ---- Details drawer & modals ----------------------------------------------------
  setDetailsOpen: (isDetailsOpen) => set({ isDetailsOpen, contextMenu: null }),
  toggleDetailsDrawer: () => {
    if (!get().getFocusedGame()) return;
    set((s) => ({ isDetailsOpen: !s.isDetailsOpen, contextMenu: null }));
  },

  openAddGameModal: (prefill) => {
    set({
      contextMenu: null,
      editorModal: {
        open: true,
        mode: "add",
        initialData: {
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
        },
      },
    });
  },

  openEditGameModal: (game) => {
    set({
      contextMenu: null,
      editorModal: {
        open: true,
        mode: "edit",
        initialData: {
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
        },
      },
    });
  },

  closeEditorModal: () => {
    set({ editorModal: { open: false, mode: "add", initialData: null } });
  },

  openSettingsModal: (tab: SettingsTab = "folders") => {
    set({ contextMenu: null, settingsModal: { open: true, tab } });
  },

  closeSettingsModal: () => {
    set((s) => ({ settingsModal: { ...s.settingsModal, open: false } }));
  },

  // ---- Context menu ---------------------------------------------------------------
  openContextMenu: (x, y, gameId) => {
    get().focusGameById(gameId);
    set({ contextMenu: { x, y, gameId } });
  },

  closeContextMenu: () => set({ contextMenu: null }),
});
