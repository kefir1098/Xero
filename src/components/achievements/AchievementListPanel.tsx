import React, { useEffect, useRef } from "react";
import { Award, CheckCircle2, Lock, Search } from "lucide-react";

import type { AchievementItem } from "@/types/models";

type FilterMode = "all" | "unlocked" | "locked";

interface AchievementListPanelProps {
  achievements: AchievementItem[];
  totalLoadedCount: number;
  unlockedCount: number;
  totalCount: number;
  filterMode: FilterMode;
  onFilterModeChange: (mode: FilterMode) => void;
  query: string;
  onQueryChange: (query: string) => void;
  gridFocused: boolean;
  focusedIndex: number;
  onFocusTile: (index: number) => void;
  onColumnsChange: (columns: number) => void;
  onToggleItem: (achievementId: string) => void;
}

/**
 * Flat filter strip + high-performance 3-column console achievement tile grid.
 * Uses `content-visibility: auto` on tiles so 600+ item libraries scroll smoothly.
 */
export const AchievementListPanel: React.FC<AchievementListPanelProps> = ({
  achievements,
  totalLoadedCount,
  unlockedCount,
  totalCount,
  filterMode,
  onFilterModeChange,
  query,
  onQueryChange,
  gridFocused,
  focusedIndex,
  onFocusTile,
  onColumnsChange,
  onToggleItem,
}) => {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const focusedTileRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;

    const updateColumns = () => {
      const template = window.getComputedStyle(el).getPropertyValue("grid-template-columns");
      if (template && template !== "none") {
        const count = template.trim().split(/\s+/).filter(Boolean).length;
        if (count > 0) onColumnsChange(count);
      }
    };

    updateColumns();
    const ro = new ResizeObserver(updateColumns);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onColumnsChange]);

  useEffect(() => {
    if (!gridFocused) return;
    focusedTileRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [gridFocused, focusedIndex]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Compact, flat filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/[0.06] py-3 dark:border-white/[0.06]">
        <div className="flex items-center gap-1.5">
          {(["all", "unlocked", "locked"] as const).map((mode) => {
            const active = filterMode === mode;
            const label =
              mode === "all"
                ? `All (${totalLoadedCount})`
                : mode === "unlocked"
                  ? `Unlocked (${unlockedCount})`
                  : `Locked (${Math.max(0, totalCount - unlockedCount)})`;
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

      {/* Scrollable 3-column achievement tile grid */}
      <div className="min-h-0 flex-1 overflow-y-auto pt-4 pb-2 pr-1">
        {achievements.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs font-medium text-slate-400 dark:text-slate-500">
            No achievements match your filter.
          </div>
        ) : (
          <div
            ref={gridRef}
            className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3"
          >
            {achievements.map((ach, index) => {
              const isRare = ach.rarityPercent !== null && ach.rarityPercent < 10;
              const isTileFocused = gridFocused && index === focusedIndex;

              return (
                <button
                  key={ach.id}
                  ref={isTileFocused ? focusedTileRef : undefined}
                  type="button"
                  style={{
                    contentVisibility: "auto",
                    containIntrinsicSize: "auto 88px",
                  }}
                  onClick={() => {
                    onFocusTile(index);
                    void onToggleItem(ach.id);
                  }}
                  title="Click to toggle unlocked status"
                  className={`group flex cursor-pointer items-center gap-3.5 rounded-xl border p-3 text-left transition-colors ${
                    isTileFocused
                      ? "border-transparent bg-white ring-2 ring-slate-900 dark:border-transparent dark:bg-[#1e232e] dark:ring-white"
                      : ach.unlocked
                        ? "border-slate-900/[0.08] bg-white/90 hover:border-slate-900/[0.16] hover:bg-white dark:border-white/[0.09] dark:bg-[#191d26] dark:hover:border-white/[0.16] dark:hover:bg-[#1d222d]"
                        : "border-slate-900/[0.06] bg-white/65 hover:border-slate-900/[0.14] hover:bg-white/90 dark:border-white/[0.06] dark:bg-[#151820]/90 dark:hover:border-white/[0.14] dark:hover:bg-[#191d26]"
                  }`}
                >
                  {/* Left: 56x56 achievement icon */}
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
                    {ach.iconUrl ? (
                      <img
                        src={ach.iconUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className={`h-full w-full object-cover ${
                          ach.unlocked ? "" : "grayscale opacity-50"
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Award
                          className={`h-6 w-6 ${
                            ach.unlocked
                              ? "text-amber-500"
                              : "text-slate-400 dark:text-slate-500"
                          }`}
                        />
                      </div>
                    )}
                  </div>

                  {/* Center: title & 2-line description */}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`line-clamp-1 text-xs font-bold ${
                        ach.unlocked
                          ? "text-slate-900 dark:text-slate-100"
                          : "text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {ach.title}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {ach.description}
                    </p>
                  </div>

                  {/* Right column: rarity (top) & status icon (bottom) */}
                  <div className="flex shrink-0 flex-col items-end justify-between self-stretch py-0.5 pl-1">
                    {ach.rarityPercent !== null ? (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          isRare
                            ? "text-amber-600 dark:text-amber-400/90"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {ach.rarityPercent.toFixed(1)}%
                      </span>
                    ) : (
                      <span />
                    )}

                    {ach.unlocked ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-slate-400/70 transition-colors group-hover:text-slate-600 dark:text-slate-600 dark:group-hover:text-slate-400" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
