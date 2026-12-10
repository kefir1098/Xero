import { api } from "@/lib/tauri";
import { bootGuards } from "@/store/helpers";
import type { LibraryStoreState } from "@/store/types";
import type { StoreSlice } from "@/store/slices/types";

/** Library data plus every action that talks to the Rust backend. */
export type LibrarySlice = Pick<
  LibraryStoreState,
  | "games" | "emulators" | "categories" | "scanFolders" | "appDataDir"
  | "isLoading" | "isScanning" | "triggerLaunchWithEffect" | "bootstrap"
  | "syncGameRecord" | "saveGame" | "toggleFavorite" | "removeGame" | "launchGame"
  | "handleGameSessionEvent" | "saveEmulator" | "removeEmulator" | "addCategory"
  | "removeCategory" | "saveScanFolder" | "removeScanFolder" | "runLibraryScan"
>;

const upsertById = <T extends { id: string }>(items: T[], item: T): T[] =>
  items.some((x) => x.id === item.id)
    ? items.map((x) => (x.id === item.id ? item : x))
    : [...items, item];

export const createLibrarySlice: StoreSlice<LibrarySlice> = (set, get) => ({
  games: [],
  emulators: [],
  categories: [],
  scanFolders: [],
  appDataDir: "",
  isLoading: true,
  isScanning: false,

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
        if (missing.length > 0) get().requestCoverLookup(missing, "missing-on-launch", false);
      }
    } catch (err) {
      set({ isLoading: false });
      get().showToast(`Failed to load library: ${String(err)}`, "error");
    }
  },

  syncGameRecord: (updated) =>
    set((s) => ({ games: s.games.map((g) => (g.id === updated.id ? updated : g)) })),

  saveGame: async (payload) => {
    const saved = await api.upsertGame(payload);
    set((s) => ({
      games: upsertById(s.games, saved),
      editorModal: { open: false, mode: "add", initialData: null },
    }));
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
      get().syncGameRecord(updated);
    } catch (err) {
      get().showToast(String(err), "error");
    }
  },

  removeGame: async (gameId) => {
    const target = get().games.find((g) => g.id === gameId);
    try {
      await api.deleteGame(gameId);
      set((s) => ({
        games: s.games.filter((g) => g.id !== gameId),
        isDetailsOpen: false,
        contextMenu: null,
        focusedIndex: Math.max(0, s.focusedIndex - 1),
      }));
      if (target) get().showToast(`Removed "${target.title}" from library`, "info");
    } catch (err) {
      get().showToast(String(err), "error");
    }
  },

  launchGame: async (gameId) => {
    try {
      const started = await api.launchGame(gameId, get().minimizeOnLaunch);
      set((s) => ({ activeGameId: started.id, games: upsertById(s.games, started) }));
    } catch (err) {
      get().showToast(String(err), "error");
    }
  },

  handleGameSessionEvent: (event) => {
    const started = event.status === "started";
    set((s) => ({
      activeGameId: started ? event.gameId : null,
      games: event.game ? upsertById(s.games, event.game) : s.games,
    }));
    if (!started && event.game) {
      const mins = Math.max(1, Math.round(event.sessionSeconds / 60));
      const dur = event.sessionSeconds < 60 ? `${event.sessionSeconds}s` : `${mins}m`;
      get().showToast(`Closed "${event.game.title}" (${dur} session recorded)`, "info");
    }
  },

  saveEmulator: async (payload) => {
    const saved = await api.upsertEmulator(payload);
    set((s) => ({ emulators: upsertById(s.emulators, saved) }));
    get().showToast(`Saved emulator profile "${saved.name}"`, "success");
    return saved;
  },

  removeEmulator: async (emulatorId) => {
    await api.deleteEmulator(emulatorId);
    set((s) => ({ emulators: s.emulators.filter((e) => e.id !== emulatorId) }));
    get().showToast("Removed emulator profile", "info");
  },

  addCategory: async (name) => {
    const cat = await api.createCategory(name);
    set((s) => ({ categories: [...s.categories, cat] }));
    get().showToast(`Created collection "${cat.name}"`, "success");
    return cat;
  },

  removeCategory: async (categoryId) => {
    await api.deleteCategory(categoryId);
    set((s) => ({
      categories: s.categories.filter((c) => c.id !== categoryId),
      activeTabId: s.activeTabId === `category:${categoryId}` ? "all" : s.activeTabId,
      games: s.games.map((g) => ({
        ...g,
        categoryIds: g.categoryIds.filter((id) => id !== categoryId),
      })),
    }));
    get().showToast("Deleted collection", "info");
  },

  saveScanFolder: async (payload) => {
    const saved = await api.upsertScanFolder(payload);
    set((s) => ({ scanFolders: upsertById(s.scanFolders, saved) }));
    return saved;
  },

  removeScanFolder: async (folderId) => {
    await api.deleteScanFolder(folderId);
    set((s) => ({ scanFolders: s.scanFolders.filter((f) => f.id !== folderId) }));
    get().showToast("Removed watched folder", "info");
  },

  runLibraryScan: async (folderId) => {
    set({ isScanning: true });
    try {
      const report = await api.scanLibraries(folderId);
      const fresh = await api.getBootstrap();
      set({ games: fresh.games, scanFolders: fresh.scanFolders, isScanning: false });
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
