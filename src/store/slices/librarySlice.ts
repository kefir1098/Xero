import { api } from "@/lib/tauri";
import { bootGuards } from "@/store/helpers";
import type { LibraryStoreState } from "@/store/types";
import type { StoreSlice } from "@/store/slices/types";

/**
 * Library data plus every action that talks to the Rust backend: bootstrap,
 * game CRUD, launching/session tracking, emulators, collections and scanning.
 */
export type LibrarySlice = Pick<
  LibraryStoreState,
  | "games"
  | "emulators"
  | "categories"
  | "scanFolders"
  | "appDataDir"
  | "isLoading"
  | "isScanning"
  | "triggerLaunchWithEffect"
  | "bootstrap"
  | "syncGameRecord"
  | "saveGame"
  | "toggleFavorite"
  | "removeGame"
  | "launchGame"
  | "handleGameSessionEvent"
  | "saveEmulator"
  | "removeEmulator"
  | "addCategory"
  | "removeCategory"
  | "saveScanFolder"
  | "removeScanFolder"
  | "runLibraryScan"
>;

export const createLibrarySlice: StoreSlice<LibrarySlice> = (set, get) => ({
  games: [],
  emulators: [],
  categories: [],
  scanFolders: [],
  appDataDir: "",
  isLoading: true,
  isScanning: false,

  // ---- Launch transition effect --------------------------------------------------
  triggerLaunchWithEffect: async (gameId) => {
    if (get().launchingGameId || get().activeGameId) return;
    set({ launchingGameId: gameId });
    await new Promise((r) => window.setTimeout(r, 380));
    try {
      await get().launchGame(gameId);
    } finally {
      set({ launchingGameId: null });
    }
  },

  // ---- Bootstrap -----------------------------------------------------------------
  bootstrap: async () => {
    set({ isLoading: true });
    try {
      const data = await api.getBootstrap();
      set({
        games: data.games,
        emulators: data.emulators,
        categories: data.categories,
        scanFolders: data.scanFolders,
        activeGameId: data.activeGameId,
        appDataDir: data.appDataDir,
        isLoading: false,
      });

      if (!bootGuards.promptedMissingOnBoot && get().bootCompleted) {
        bootGuards.promptedMissingOnBoot = true;
        const missing = data.games.filter((g) => !g.coverPath.trim());
        if (missing.length > 0) {
          get().requestCoverLookup(missing, "missing-on-launch", false);
        }
      }
    } catch (err) {
      set({ isLoading: false });
      get().showToast(`Failed to load library: ${String(err)}`, "error");
    }
  },

  // ---- Game CRUD -----------------------------------------------------------------
  syncGameRecord: (updated) => {
    set((state) => ({
      games: state.games.map((g) => (g.id === updated.id ? updated : g)),
    }));
  },

  saveGame: async (payload) => {
    const saved = await api.upsertGame(payload);
    set((state) => {
      const exists = state.games.some((g) => g.id === saved.id);
      const games = exists
        ? state.games.map((g) => (g.id === saved.id ? saved : g))
        : [...state.games, saved];
      return {
        games,
        editorModal: { open: false, mode: "add", initialData: null },
      };
    });
    // Ensure the saved game is focused in the current view if visible
    get().focusGameById(saved.id);
    get().showToast(
      payload.id ? `Updated "${saved.title}"` : `Added "${saved.title}" to library`,
      "success"
    );

    if (!payload.id && !saved.coverPath.trim()) {
      get().requestCoverLookup([saved], "single-added", false);
    }

    return saved;
  },

  toggleFavorite: async (gameId) => {
    try {
      const updated = await api.toggleFavorite(gameId);
      set((state) => ({
        games: state.games.map((g) => (g.id === updated.id ? updated : g)),
      }));
    } catch (err) {
      get().showToast(String(err), "error");
    }
  },

  removeGame: async (gameId) => {
    const target = get().games.find((g) => g.id === gameId);
    try {
      await api.deleteGame(gameId);
      set((state) => {
        const games = state.games.filter((g) => g.id !== gameId);
        return {
          games,
          isDetailsOpen: false,
          contextMenu: null,
          focusedIndex: Math.max(0, state.focusedIndex - 1),
        };
      });
      if (target) {
        get().showToast(`Removed "${target.title}" from library`, "info");
      }
    } catch (err) {
      get().showToast(String(err), "error");
    }
  },

  // ---- Launching & session events ------------------------------------------------
  launchGame: async (gameId) => {
    try {
      const started = await api.launchGame(gameId, get().minimizeOnLaunch);
      set((state) => ({
        activeGameId: started.id,
        games: state.games.map((g) => (g.id === started.id ? started : g)),
      }));
    } catch (err) {
      get().showToast(String(err), "error");
    }
  },

  handleGameSessionEvent: (event) => {
    if (event.status === "started") {
      set((state) => ({
        activeGameId: event.gameId,
        games: event.game
          ? state.games.map((g) => (g.id === event.game!.id ? event.game! : g))
          : state.games,
      }));
    } else {
      set((state) => ({
        activeGameId: null,
        games: event.game
          ? state.games.map((g) => (g.id === event.game!.id ? event.game! : g))
          : state.games,
      }));
      if (event.game) {
        const mins = Math.max(1, Math.round(event.sessionSeconds / 60));
        get().showToast(
          `Closed "${event.game.title}" (${event.sessionSeconds < 60 ? `${event.sessionSeconds}s` : `${mins}m`} session recorded)`,
          "info"
        );
      }
    }
  },

  // ---- Emulator profiles ---------------------------------------------------------
  saveEmulator: async (payload) => {
    const saved = await api.upsertEmulator(payload);
    set((state) => {
      const exists = state.emulators.some((e) => e.id === saved.id);
      return {
        emulators: exists
          ? state.emulators.map((e) => (e.id === saved.id ? saved : e))
          : [...state.emulators, saved],
      };
    });
    get().showToast(`Saved emulator profile "${saved.name}"`, "success");
    return saved;
  },

  removeEmulator: async (emulatorId) => {
    await api.deleteEmulator(emulatorId);
    set((state) => ({
      emulators: state.emulators.filter((e) => e.id !== emulatorId),
    }));
    get().showToast("Removed emulator profile", "info");
  },

  // ---- Collections ---------------------------------------------------------------
  addCategory: async (name) => {
    const cat = await api.createCategory(name);
    set((state) => ({ categories: [...state.categories, cat] }));
    get().showToast(`Created collection "${cat.name}"`, "success");
    return cat;
  },

  removeCategory: async (categoryId) => {
    await api.deleteCategory(categoryId);
    set((state) => ({
      categories: state.categories.filter((c) => c.id !== categoryId),
      activeTabId:
        state.activeTabId === `category:${categoryId}` ? "all" : state.activeTabId,
      games: state.games.map((g) => ({
        ...g,
        categoryIds: g.categoryIds.filter((id) => id !== categoryId),
      })),
    }));
    get().showToast("Deleted collection", "info");
  },

  // ---- Watched folders & scanning -------------------------------------------------
  saveScanFolder: async (payload) => {
    const saved = await api.upsertScanFolder(payload);
    set((state) => {
      const exists = state.scanFolders.some((f) => f.id === saved.id);
      return {
        scanFolders: exists
          ? state.scanFolders.map((f) => (f.id === saved.id ? saved : f))
          : [...state.scanFolders, saved],
      };
    });
    return saved;
  },

  removeScanFolder: async (folderId) => {
    await api.deleteScanFolder(folderId);
    set((state) => ({
      scanFolders: state.scanFolders.filter((f) => f.id !== folderId),
    }));
    get().showToast("Removed watched folder", "info");
  },

  runLibraryScan: async (folderId) => {
    set({ isScanning: true });
    try {
      const report = await api.scanLibraries(folderId);
      const fresh = await api.getBootstrap();
      set({
        games: fresh.games,
        scanFolders: fresh.scanFolders,
        isScanning: false,
      });
      get().showToast(
        report.addedCount > 0
          ? `Scan complete: added ${report.addedCount} new ${
              report.addedCount === 1 ? "title" : "titles"
            } (${report.skippedCount} existing skipped)`
          : `Scan complete: no new titles found (${report.scannedFiles} files checked)`,
        "success"
      );

      const addedWithoutCover = report.addedGames.filter((g) => !g.coverPath.trim());
      if (addedWithoutCover.length > 0) {
        get().requestCoverLookup(addedWithoutCover, "scan-added", false);
      }

      return report;
    } catch (err) {
      set({ isScanning: false });
      get().showToast(`Library scan failed: ${String(err)}`, "error");
      throw err;
    }
  },
});
