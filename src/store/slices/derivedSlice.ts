import type { FilterTab } from "@/types/models";
import { computeFilteredGames } from "@/store/helpers";
import type { LibraryStoreState } from "@/store/types";
import type { StoreSlice } from "@/store/slices/types";

/** Read-only selectors computed on demand from the current store snapshot. */
export type DerivedSlice = Pick<
  LibraryStoreState,
  "getFilterTabs" | "getFilteredGames" | "getFocusedGame"
>;

export const createDerivedSlice: StoreSlice<DerivedSlice> = (_set, get) => ({
  getFilterTabs: () => {
    const { games, categories, activeTabId } = get();
    const pcCount = games.filter(
      (g) => !g.emulatorId && g.platform.trim().toLowerCase() === "pc"
    ).length;
    const emuCount = games.filter(
      (g) => Boolean(g.emulatorId) || g.platform.trim().toLowerCase() !== "pc"
    ).length;

    const tabs: FilterTab[] = [
      { id: "all", label: "ALL", kind: "all", count: games.length },
      {
        id: "favorites",
        label: "FAVORITES",
        kind: "favorites",
        count: games.filter((g) => g.isFavorite).length,
      },
    ];

    if (
      (pcCount > 0 && emuCount > 0) ||
      activeTabId === "pc-games" ||
      activeTabId === "emulators"
    ) {
      tabs.push({ id: "pc-games", label: "PC GAMES", kind: "pc", count: pcCount });
      tabs.push({ id: "emulators", label: "EMULATORS", kind: "emulators", count: emuCount });
    }

    const recentCount = games.filter((g) => Boolean(g.lastPlayed)).length;
    if (recentCount > 0 || activeTabId === "recent") {
      tabs.push({
        id: "recent",
        label: "RECENT",
        kind: "recent",
        count: recentCount,
      });
    }

    const platformCounts = new Map<string, number>();
    for (const g of games) {
      const p = (g.platform || "PC").trim();
      if (p.toLowerCase() !== "pc") {
        platformCounts.set(p, (platformCounts.get(p) ?? 0) + 1);
      }
    }
    const sortedPlatforms = Array.from(platformCounts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
    if (sortedPlatforms.length >= 2 || activeTabId.startsWith("platform:")) {
      for (const [platform, count] of sortedPlatforms) {
        tabs.push({
          id: `platform:${platform}`,
          label: platform.toUpperCase(),
          kind: "platform",
          value: platform,
          count,
        });
      }
    }

    for (const cat of categories) {
      const count = games.filter((g) => g.categoryIds.includes(cat.id)).length;
      if (count > 0 || activeTabId === `category:${cat.id}`) {
        tabs.push({
          id: `category:${cat.id}`,
          label: cat.name.toUpperCase(),
          kind: "category",
          value: cat.id,
          count,
        });
      }
    }

    tabs.push({
      id: "achievements",
      label: "ACHIEVEMENTS",
      kind: "achievements",
      count: games.reduce((acc, g) => acc + (g.achievementsUnlocked || 0), 0),
    });

    return tabs;
  },

  getFilteredGames: () => {
    const { games, activeTabId, searchQuery, sortBy } = get();
    return computeFilteredGames(games, activeTabId, searchQuery, sortBy);
  },

  getFocusedGame: () => {
    const list = get().getFilteredGames();
    if (list.length === 0) return null;
    const idx = Math.max(0, Math.min(get().focusedIndex, list.length - 1));
    return list[idx] ?? null;
  },
});
