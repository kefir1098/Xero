import React, { useEffect, useRef } from "react";

import { CoverCard } from "@/components/library/CoverCard";
import { XeroSyncIcon } from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";

interface AchievementGameListProps {
  games: GameRecord[];
  selectedGameId: string | null;
  onSelect: (gameId: string) => void;
  zoneActive?: boolean;
  totalUnlockedAll?: number;
  totalPossibleAll?: number;
  unloadedCount: number;
  syncingAll: boolean;
  syncProgress: { current: number; total: number } | null;
  disabled?: boolean;
  onSyncAll: () => void;
}

/**
 * Left floating game list in the Achievements view.
 * Rows float directly on the backdrop without an enclosing card; the selected
 * title elevates slightly with a left coral indicator and larger cover.
 */
export const AchievementGameList: React.FC<AchievementGameListProps> = ({
  games,
  selectedGameId,
  onSelect,
  zoneActive = false,
  totalUnlockedAll = 0,
  totalPossibleAll = 0,
  unloadedCount,
  syncingAll,
  syncProgress,
  disabled = false,
  onSyncAll,
}) => {
  const uiDensity = useLibraryStore((s) => s.uiDensity);
  const compact = uiDensity === "compact";
  const activeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeButtonRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [selectedGameId]);

  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col lg:w-[240px] lg:border-r lg:border-slate-900/[0.06] lg:pr-4 xl:w-[256px] dark:lg:border-white/[0.07]">
      <div className="flex items-center justify-between gap-2 px-2 pb-2.5">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] uppercase text-slate-400 dark:text-slate-500">
          <span>Library ({games.length})</span>
          {totalPossibleAll > 0 && (
            <span className="truncate font-semibold tabular-nums text-slate-400/80 dark:text-slate-500">
              · {totalUnlockedAll}/{totalPossibleAll}
            </span>
          )}
        </div>

        {(unloadedCount > 0 || syncingAll) && (
          <button
            type="button"
            disabled={syncingAll || disabled}
            onClick={onSyncAll}
            title="Load achievements for all Not loaded PC games"
            className="inline-flex h-5 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-[10px] font-bold tracking-[0.08em] uppercase text-slate-500 transition hover:bg-slate-900/[0.05] hover:text-slate-800 disabled:pointer-events-none disabled:opacity-60 dark:text-slate-400 dark:hover:bg-white/[0.07] dark:hover:text-slate-200"
          >
            <XeroSyncIcon
              className={`h-3 w-3 ${
                syncingAll ? "animate-spin text-xero-accent" : ""
              }`}
            />
            <span className="tabular-nums">
              {syncingAll && syncProgress
                ? `${syncProgress.current}/${syncProgress.total}`
                : "Sync All"}
            </span>
          </button>
        )}
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto p-1">
        {games.map((game) => {
          const active = game.id === selectedGameId;
          const steam = game.achievementSource.toLowerCase().includes("steam");
          const pct =
            game.achievementsTotal > 0
              ? Math.round(
                  (game.achievementsUnlocked / game.achievementsTotal) * 100
                )
              : 0;

          return (
            <button
              key={game.id}
              ref={active ? activeButtonRef : undefined}
              type="button"
              onClick={() => onSelect(game.id)}
              className={`group box-border relative flex w-full cursor-pointer items-center gap-3 rounded-[6px] pr-3 pl-4 text-left transition-colors duration-150 ${
                compact ? "py-1.5" : "py-2.5"
              } ${
                active
                  ? zoneActive
                    ? "bg-slate-900/[0.07] dark:bg-white/[0.07]"
                    : "bg-slate-900/[0.045] dark:bg-white/[0.045]"
                  : "hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]"
              }`}
            >
              {/* Left accent indicator */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 left-1.5 h-6 w-[2px] -translate-y-1/2 rounded-[1px] transition-opacity ${
                  active ? "bg-xero-accent opacity-100" : "opacity-0"
                }`}
              />

              <div
                className={`w-9 shrink-0 transition-opacity duration-150 ${
                  active ? "opacity-100" : "opacity-85 group-hover:opacity-100"
                }`}
              >
                <CoverCard game={game} isFocused={false} variant="flat" />
              </div>

              <div className="min-w-0 flex-1">
                <div
                  className={`truncate text-xs ${
                    active
                      ? "font-extrabold text-slate-900 dark:text-white"
                      : "font-semibold text-slate-700 group-hover:text-slate-900 dark:text-slate-300 dark:group-hover:text-white"
                  }`}
                >
                  {game.title}
                </div>

                {game.achievementStatus === "loaded" &&
                game.achievementsTotal > 0 ? (
                  <div className="mt-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                      <span>
                        {game.achievementsUnlocked} / {game.achievementsTotal}
                      </span>
                      {pct > 0 && (
                        <span className="font-bold text-xero-accent-text dark:text-xero-accent-text-dark">
                          {pct}%
                        </span>
                      )}
                    </div>
                    {pct > 0 && (
                      <div className="h-[2px] w-full overflow-hidden rounded-[2px] bg-slate-200/80 dark:bg-white/[0.08]">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full rounded-[2px] bg-xero-accent"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {steam
                      ? "Steam Ready"
                      : game.achievementStatus === "unsupported"
                        ? "None"
                        : "Not loaded"}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
