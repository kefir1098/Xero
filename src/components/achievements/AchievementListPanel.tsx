import React from "react";
import { Award, CheckCircle2, Lock, Search } from "lucide-react";

import type { AchievementItem } from "@/types/models";

type FilterMode = "all" | "unlocked" | "locked";

interface AchievementListPanelProps {
  achievements: AchievementItem[];
  unlockedCount: number;
  totalCount: number;
  filterMode: FilterMode;
  onFilterModeChange: (mode: FilterMode) => void;
  query: string;
  onQueryChange: (query: string) => void;
  onToggleItem: (achievementId: string) => void;
}

/** Filter bar + achievement rows shown when a game has loaded achievements. */
export const AchievementListPanel: React.FC<AchievementListPanelProps> = ({
  achievements,
  unlockedCount,
  totalCount,
  filterMode,
  onFilterModeChange,
  query,
  onQueryChange,
  onToggleItem,
}) => {
  const filteredAchievements = achievements.filter((a) => {
    if (filterMode === "unlocked" && !a.unlocked) return false;
    if (filterMode === "locked" && a.unlocked) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/[0.06] px-1 py-3 dark:border-white/[0.06]">
        <div className="flex items-center gap-1.5">
          {(["all", "unlocked", "locked"] as const).map((mode) => {
            const active = filterMode === mode;
            const label =
              mode === "all"
                ? `All (${achievements.length})`
                : mode === "unlocked"
                  ? `Unlocked (${unlockedCount})`
                  : `Locked (${totalCount - unlockedCount})`;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onFilterModeChange(mode)}
                className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                  active
                    ? "bg-[#eb5747] text-white"
                    : "text-slate-500 hover:bg-slate-900/[0.05] hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.07] dark:hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Filter achievements..."
            className="h-8 w-48 rounded-full border border-slate-900/[0.08] bg-white/70 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-[#f06252] focus:outline-none dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-slate-500"
          />
        </div>
      </div>

      <div className="flex-1 divide-y divide-slate-900/[0.05] overflow-y-auto pr-1 dark:divide-white/[0.05]">
        {filteredAchievements.map((ach) => {
          const isRare = ach.rarityPercent !== null && ach.rarityPercent < 10;
          return (
            <div
              key={ach.id}
              onClick={() => void onToggleItem(ach.id)}
              title="Click to toggle unlocked status"
              className="group flex cursor-pointer items-center gap-3.5 px-2 py-3 transition-colors hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]"
            >
              <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
                {ach.iconUrl ? (
                  <img
                    src={ach.iconUrl}
                    alt=""
                    loading="lazy"
                    className={`h-full w-full object-cover ${
                      ach.unlocked ? "" : "grayscale opacity-55"
                    }`}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Award
                      className={`h-5 w-5 ${
                        ach.unlocked
                          ? "text-amber-500"
                          : "text-slate-400 dark:text-slate-500"
                      }`}
                    />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div
                  className={`truncate text-xs font-bold ${
                    ach.unlocked
                      ? "text-slate-900 dark:text-slate-100"
                      : "text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {ach.title}
                </div>
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                  {ach.description}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                {ach.rarityPercent !== null && (
                  <span
                    className={`text-[11px] font-medium tabular-nums ${
                      isRare
                        ? "text-amber-600 dark:text-amber-400/90"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {ach.rarityPercent.toFixed(1)}%
                  </span>
                )}
                {ach.unlocked ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-400/65 transition-colors group-hover:text-slate-600 dark:text-slate-600 dark:group-hover:text-slate-400" />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
