import React from "react";

import { CoverCard } from "@/components/library/CoverCard";
import type { GameRecord } from "@/types/models";

interface AchievementGameListProps {
  games: GameRecord[];
  selectedGameId: string | null;
  onSelect: (gameId: string) => void;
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
}) => {
  return (
    <aside className="flex min-h-0 w-full shrink-0 flex-col lg:w-[265px] lg:border-r lg:border-slate-900/[0.06] lg:pr-5 xl:w-[285px] dark:lg:border-white/[0.07]">
      <div className="px-2 pb-2.5 text-[11px] font-bold tracking-[0.14em] uppercase text-slate-400 dark:text-slate-500">
        Library ({games.length})
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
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
              type="button"
              onClick={() => onSelect(game.id)}
              className={`group relative flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition-all duration-150 ${
                active
                  ? "bg-white/92 shadow-[0_10px_26px_rgba(15,23,42,0.08)] dark:bg-[#1c2029]/95 dark:ring-1 dark:ring-white/[0.08] dark:shadow-[0_12px_28px_rgba(0,0,0,0.42)]"
                  : "hover:bg-white/55 dark:hover:bg-white/[0.05]"
              }`}
            >
              {/* Left coral focus bar */}
              <span
                className={`h-7 w-[3px] shrink-0 rounded-full transition-opacity ${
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
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-400">
                      <span>
                        {game.achievementsUnlocked} / {game.achievementsTotal}
                      </span>
                      <span className="text-[#df4d3d] dark:text-[#ff7868]">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.10]">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#f67665] to-[#e95242]"
                      />
                    </div>
                  </div>
                ) : (
                  <span
                    className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      steam
                        ? "bg-sky-500/10 text-sky-700 dark:bg-sky-500/18 dark:text-sky-300"
                        : "bg-slate-900/[0.05] text-slate-500 dark:bg-white/[0.07] dark:text-slate-400"
                    }`}
                  >
                    {steam
                      ? "Steam • Ready"
                      : `${game.platform?.trim() || "PC"} • ${
                          game.achievementStatus === "unsupported"
                            ? "None"
                            : "Not loaded"
                        }`}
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
