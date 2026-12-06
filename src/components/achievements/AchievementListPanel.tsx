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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-3 dark:border-white/[0.07]">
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
                    ? "bg-[#eb5747] text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-white/[0.07] dark:text-slate-300 dark:hover:bg-white/[0.12]"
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
            className="h-8 w-48 rounded-full border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-[#f06252] focus:outline-none dark:border-white/[0.10] dark:bg-[#12151b] dark:text-slate-100 dark:placeholder-slate-500"
          />
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-5">
        {filteredAchievements.map((ach) => {
          const isRare = ach.rarityPercent !== null && ach.rarityPercent < 10;
          return (
            <div
              key={ach.id}
              onClick={() => void onToggleItem(ach.id)}
              title="Click to toggle unlocked status"
              className={`group flex cursor-pointer items-center gap-4 rounded-2xl border p-3.5 transition ${
                ach.unlocked
                  ? "border-emerald-200/80 bg-white shadow-2xs dark:border-emerald-500/30 dark:bg-[#1c2029]"
                  : "border-slate-200/70 bg-slate-50/60 opacity-80 hover:bg-white hover:opacity-100 dark:border-white/[0.06] dark:bg-[#171a22]/75 dark:hover:bg-[#1c2029]"
              }`}
            >
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-200/80 dark:bg-white/[0.08]">
                {ach.iconUrl ? (
                  <img
                    src={ach.iconUrl}
                    alt=""
                    loading="lazy"
                    className={`h-full w-full object-cover ${
                      ach.unlocked ? "" : "grayscale opacity-65"
                    }`}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Award
                      className={`h-6 w-6 ${
                        ach.unlocked ? "text-amber-500" : "text-slate-400 dark:text-slate-500"
                      }`}
                    />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-xs font-extrabold text-slate-900 dark:text-slate-100">
                    {ach.title}
                  </span>
                  {ach.rarityPercent !== null && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isRare
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-500/18 dark:text-amber-300"
                          : "bg-slate-100 text-slate-500 dark:bg-white/[0.08] dark:text-slate-400"
                      }`}
                    >
                      {isRare ? "Rare • " : ""}
                      {ach.rarityPercent.toFixed(1)}%
                    </span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {ach.description}
                </p>
              </div>

              <div className="shrink-0">
                {ach.unlocked ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Unlocked
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-500 group-hover:bg-slate-200/70 dark:bg-white/[0.07] dark:text-slate-400 dark:group-hover:bg-white/[0.12]">
                    <Lock className="h-3 w-3" />
                    Locked
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
