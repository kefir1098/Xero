import React, { useEffect, useRef } from "react";
import { RefreshCw } from "lucide-react";

import { CoverCard } from "@/components/library/CoverCard";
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
  const activeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeButtonRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [selectedGameId]);

  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col lg:w-[265px] lg:border-r lg:border-slate-900/[0.06] lg:pr-5 xl:w-[285px] dark:lg:border-white/[0.07]">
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
            <RefreshCw
              className={`h-3 w-3 ${
                syncingAll ? "animate-spin text-[#eb5747]" : ""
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
              className={`group box-border relative flex w-full items-center gap-3 rounded-xl border-[1.5px] p-3.5 pl-5 text-left transition-all duration-150 ${
                active
                  ? zoneActive
                    ? "border-slate-900/15 bg-white/95 shadow-[0_6px_18px_rgba(15,23,42,0.08)] dark:border-white/[0.15] dark:bg-[#1e232e] dark:shadow-[0_0_12px_rgba(255,255,255,0.05)]"
                    : "border-slate-900/[0.08] bg-white/85 shadow-[0_4px_14px_rgba(15,23,42,0.05)] dark:border-white/[0.09] dark:bg-white/[0.05] dark:shadow-none"
                  : "border-transparent hover:bg-white/55 dark:hover:bg-white/[0.04]"
              }`}
            >
              {/* Left coral focus bar aligned neatly inside card padding */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 left-2 h-7 w-[3px] -translate-y-1/2 rounded-full transition-opacity ${
                  active ? "bg-[#eb5747] opacity-100" : "opacity-0"
                }`}
              />

              <div
                className={`shrink-0 transition-all duration-150 ${
                  active ? "w-12" : "w-10 opacity-90 group-hover:opacity-100"
                }`}
              >
                <CoverCard game={game} isFocused={false} variant="flat" />
              </div>

              <div className="min-w-0 flex-1">
                <div
                  className={`truncate text-xs ${
                    active
                      ? "font-extrabold text-slate-900 dark:text-white"
                      : "font-bold text-slate-700 group-hover:text-slate-900 dark:text-slate-300 dark:group-hover:text-white"
                  }`}
                >
                  {game.title}
                </div>

                {game.achievementStatus === "loaded" &&
                game.achievementsTotal > 0 ? (
                  <div className="mt-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        {game.achievementsUnlocked} / {game.achievementsTotal}
                      </span>
                      <span
                        className={
                          pct > 0
                            ? "text-[#df4d3d] dark:text-[#ff7868]"
                            : "text-slate-400 dark:text-slate-500"
                        }
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08]">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-[#eb5747]"
                      />
                    </div>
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
