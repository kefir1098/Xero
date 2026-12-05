import React from "react";
import { Disc } from "lucide-react";

import { CoverCard } from "@/components/library/CoverCard";
import type { GameRecord } from "@/types/models";

interface AchievementGameListProps {
  games: GameRecord[];
  selectedGameId: string | null;
  onSelect: (gameId: string) => void;
}

/** Left sidebar of the achievements hub: every library game with progress. */
export const AchievementGameList: React.FC<AchievementGameListProps> = ({
  games,
  selectedGameId,
  onSelect,
}) => {
  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-white bg-white/78 shadow-[0_14px_38px_rgba(15,23,42,0.06)] backdrop-blur-xl lg:col-span-4">
      <div className="border-b border-slate-200/70 px-5 py-3 text-[11px] font-bold tracking-wider uppercase text-slate-400">
        Your Library ({games.length})
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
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
              className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition ${
                active
                  ? "bg-white shadow-[0_8px_24px_rgba(15,23,42,0.08)] ring-1 ring-[#f06252]/40"
                  : "hover:bg-white/60"
              }`}
            >
              <div className="w-11 shrink-0">
                <CoverCard game={game} isFocused={false} variant="flat" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-extrabold text-slate-900">
                  {game.title}
                </div>

                {game.achievementStatus === "loaded" &&
                game.achievementsTotal > 0 ? (
                  <div className="mt-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                      <span>
                        {game.achievementsUnlocked} / {game.achievementsTotal}
                      </span>
                      <span className="text-[#df4d3d]">{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#f67665] to-[#e95242]"
                      />
                    </div>
                  </div>
                ) : game.achievementStatus === "unsupported" ? (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    <Disc className="h-3 w-3" />
                    {game.achievementSource}
                  </span>
                ) : steam ? (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                    Steam • Ready to Load
                  </span>
                ) : (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {game.achievementSource}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
