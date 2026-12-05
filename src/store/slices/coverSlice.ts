import { api } from "@/lib/tauri";
import type { LibraryStoreState } from "@/store/types";
import type { StoreSlice } from "@/store/slices/types";

/**
 * Automatic cover lookup: policy handling, confirmation prompt, and the
 * sequential fetch queue with progress reporting.
 */
export type CoverSlice = Pick<
  LibraryStoreState,
  | "coverPrompt"
  | "coverProgress"
  | "requestCoverLookup"
  | "confirmCoverPrompt"
  | "declineCoverPrompt"
  | "fetchCoversForGameIds"
>;

export const createCoverSlice: StoreSlice<CoverSlice> = (set, get) => ({
  coverPrompt: null,
  coverProgress: {
    active: false,
    current: 0,
    total: 0,
    currentTitle: "",
    foundCount: 0,
  },

  requestCoverLookup: (targetGames, reason, overwriteExisting = false) => {
    if (targetGames.length === 0) return;
    const policy = get().autoCoverPolicy;

    // Manual requests always ask confirmation first (even if policy is "never"),
    // whereas automatic triggers obey "never" / "always" / "ask".
    if (reason !== "manual") {
      if (policy === "never") return;
      if (policy === "always") {
        void get().fetchCoversForGameIds(
          targetGames.map((g) => g.id),
          overwriteExisting
        );
        return;
      }
    }

    set({
      coverPrompt: {
        items: targetGames.map((g) => {
          const parts = g.executablePath.split(/[\\/]/);
          return {
            gameId: g.id,
            title: g.title,
            fileName: parts[parts.length - 1] || g.executablePath,
          };
        }),
        reason,
        overwriteExisting,
      },
    });
  },

  confirmCoverPrompt: async (options) => {
    const prompt = get().coverPrompt;
    if (!prompt) return;
    if (options?.rememberChoice && prompt.reason !== "manual") {
      get().setAutoCoverPolicy("always");
    }
    set({ coverPrompt: null });
    await get().fetchCoversForGameIds(
      prompt.items.map((it) => it.gameId),
      prompt.overwriteExisting,
      options?.customQueries,
      options?.updateTitles ?? false
    );
  },

  declineCoverPrompt: (rememberChoice = false) => {
    const prompt = get().coverPrompt;
    if (prompt && rememberChoice && prompt.reason !== "manual") {
      get().setAutoCoverPolicy("never");
    }
    set({ coverPrompt: null });
  },

  fetchCoversForGameIds: async (
    gameIds,
    overwriteExisting = false,
    customQueries,
    updateTitles = false
  ) => {
    if (gameIds.length === 0 || get().coverProgress.active) return;

    set({
      coverProgress: {
        active: true,
        current: 0,
        total: gameIds.length,
        currentTitle: "",
        foundCount: 0,
      },
    });

    let foundCount = 0;
    for (let i = 0; i < gameIds.length; i++) {
      const id = gameIds[i];
      const target = get().games.find((g) => g.id === id);
      const customQuery = customQueries?.[id]?.trim() || "";
      const displayLabel = customQuery || target?.title || "Game";

      set({
        coverProgress: {
          active: true,
          current: i + 1,
          total: gameIds.length,
          currentTitle: displayLabel,
          foundCount,
        },
      });

      try {
        const shouldRename =
          Boolean(updateTitles) &&
          Boolean(customQuery) &&
          customQuery !== (target?.title ?? "");

        const res = await api.findCoverForGame(
          id,
          overwriteExisting,
          customQuery || null,
          shouldRename
        );

        // Always sync returned game record (in case title was updated even if cover wasn't found)
        set((state) => ({
          games: state.games.map((g) => (g.id === res.game.id ? res.game : g)),
        }));

        if (res.found) {
          foundCount += 1;
          set((state) => ({
            coverProgress: {
              ...state.coverProgress,
              foundCount,
            },
          }));
        }
      } catch {
        // Continue remaining games even if an individual lookup fails
      }
    }

    set({
      coverProgress: {
        active: false,
        current: 0,
        total: 0,
        currentTitle: "",
        foundCount: 0,
      },
    });

    if (gameIds.length === 1) {
      get().showToast(
        foundCount > 0
          ? "Downloaded and saved game cover art"
          : "No matching cover found online — you can drop a custom image anytime",
        foundCount > 0 ? "success" : "info"
      );
    } else {
      get().showToast(
        foundCount > 0
          ? `Found covers for ${foundCount} of ${gameIds.length} games`
          : `Could not find covers automatically (${gameIds.length} checked)`,
        foundCount > 0 ? "success" : "info"
      );
    }
  },
});
