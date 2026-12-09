import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  XeroCheckIcon,
  XeroSearchIcon,
  XeroSortIcon,
  XeroTrophyIcon,
} from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { AchievementItem } from "@/types/models";
import type { AchievementSort } from "./AchievementsView";

type FilterMode = "all" | "unlocked" | "locked";

interface AchievementListPanelProps {
  achievements: AchievementItem[];
  totalLoadedCount: number;
  unlockedCount: number;
  totalCount: number;
  filterMode: FilterMode;
  onFilterModeChange: (mode: FilterMode) => void;
  sortMode: AchievementSort;
  onSortModeChange: (mode: AchievementSort) => void;
  query: string;
  onQueryChange: (query: string) => void;
  gridFocused: boolean;
  focusedIndex: number;
  onFocusTile: (index: number) => void;
  onColumnsChange: (columns: number) => void;
  onToggleItem: (achievementId: string) => void;
}

/**
 * Flat filter strip + high-performance 2-column console achievement list.
 * Uses `content-visibility: auto` on rows so 600+ item libraries scroll smoothly.
 */
export const AchievementListPanel: React.FC<AchievementListPanelProps> = ({
  achievements,
  totalLoadedCount,
  unlockedCount,
  totalCount,
  filterMode,
  onFilterModeChange,
  sortMode,
  onSortModeChange,
  query,
  onQueryChange,
  gridFocused,
  focusedIndex,
  onFocusTile,
  onColumnsChange,
  onToggleItem,
}) => {
  const uiDensity = useLibraryStore((s) => s.uiDensity);
  const compact = uiDensity === "compact";
  const gridRef = useRef<HTMLDivElement | null>(null);
  const focusedTileRef = useRef<HTMLButtonElement | null>(null);
  const filterStripRef = useRef<HTMLDivElement | null>(null);
  const filterBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [filterIndicator, setFilterIndicator] = useState<{
    left: number;
    width: number;
    visible: boolean;
    ready: boolean;
  }>({ left: 0, width: 0, visible: false, ready: false });

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const btn = filterBtnRefs.current[filterMode];
      if (!btn) {
        setFilterIndicator((prev) =>
          prev.visible ? { ...prev, visible: false } : prev
        );
        return;
      }
      setFilterIndicator((prev) => ({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        visible: true,
        ready: prev.visible || prev.ready,
      }));
    };

    updateIndicator();
    const strip = filterStripRef.current;
    if (!strip) return;
    const ro = new ResizeObserver(updateIndicator);
    ro.observe(strip);
    return () => ro.disconnect();
  }, [filterMode, totalLoadedCount, unlockedCount, totalCount]);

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
  }, [onColumnsChange, filterMode, sortMode, achievements.length]);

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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/[0.07] dark:border-white/[0.07]">
        <div ref={filterStripRef} className="relative flex items-center gap-5">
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
                ref={(el) => {
                  filterBtnRefs.current[mode] = el;
                }}
                type="button"
                onClick={() => onFilterModeChange(mode)}
                className={`relative cursor-pointer py-2.5 text-xs font-bold transition-colors ${
                  active
                    ? "text-slate-900 dark:text-slate-100"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <span>{label}</span>
              </button>
            );
          })}
          <span
            aria-hidden="true"
            style={{
              width: `${filterIndicator.width}px`,
              transform: `translate3d(${filterIndicator.left}px, 0, 0)`,
              opacity: filterIndicator.visible ? 1 : 0,
            }}
            className={`pointer-events-none absolute -bottom-px left-0 h-[2px] bg-xero-accent ${
              filterIndicator.ready
                ? "transition-[transform,width,opacity] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]"
                : ""
            }`}
          />
        </div>

        <div className="flex items-center gap-2 py-1.5">
          <div className="relative flex items-center">
            <XeroSortIcon className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <select
              value={sortMode}
              onChange={(e) => onSortModeChange(e.target.value as AchievementSort)}
              aria-label="Sort achievements"
              className="h-7 cursor-pointer appearance-none rounded-[6px] border border-transparent bg-slate-900/[0.045] pl-7 pr-2.5 text-[11px] font-semibold text-slate-600 focus:border-xero-accent focus:bg-white focus:outline-none dark:bg-white/[0.04] dark:text-slate-300 dark:focus:bg-[#14171e]"
            >
              <option value="default" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Default</option>
              <option value="unlocked-first" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Unlocked First</option>
              <option value="rarest" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Rarest First</option>
              <option value="common" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Most Common</option>
              <option value="title-asc" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">A–Z</option>
            </select>
          </div>

          <div className="relative flex items-center">
            <XeroSearchIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Filter achievements..."
              className="h-7 w-40 rounded-[6px] border border-transparent bg-slate-900/[0.045] pl-7.5 pr-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-xero-accent focus:bg-white focus:outline-none dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:bg-[#14171e]"
            />
          </div>
        </div>
      </div>

      {/* Scrollable 2-column hairline achievement list */}
      <div className="min-h-0 flex-1 overflow-y-auto pt-2 pb-2 pr-1">
        {achievements.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs font-medium text-slate-400 dark:text-slate-500">
            No achievements match your filter.
          </div>
        ) : (
          <div
            key={`${filterMode}::${sortMode}`}
            ref={gridRef}
            className="xero-hud-swap grid grid-cols-1 gap-x-8 xl:grid-cols-2"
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
                    containIntrinsicSize: compact ? "auto 56px" : "auto 68px",
                  }}
                  onClick={() => {
                    onFocusTile(index);
                    void onToggleItem(ach.id);
                  }}
                  title="Click to toggle unlocked status"
                  className={`group flex cursor-pointer items-center gap-3.5 border-b border-slate-900/[0.06] px-2.5 text-left transition-colors dark:border-white/[0.06] ${
                    compact ? "py-2" : "py-3"
                  } ${
                    isTileFocused
                      ? "rounded-[6px] border-transparent bg-slate-900/[0.05] ring-1 ring-slate-900/60 dark:border-transparent dark:bg-white/[0.06] dark:ring-white/70"
                      : "hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]"
                  }`}
                >
                  {/* Left: achievement icon */}
                  <div
                    className={`relative shrink-0 overflow-hidden rounded-[6px] bg-slate-200/70 dark:bg-white/[0.06] ${
                      compact ? "h-9 w-9" : "h-11 w-11"
                    }`}
                  >
                    {ach.iconUrl ? (
                      <img
                        src={ach.iconUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className={`h-full w-full object-cover ${
                          ach.unlocked ? "" : "grayscale opacity-45"
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <XeroTrophyIcon
                          className={`h-5 w-5 ${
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
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {ach.title}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500/90 dark:text-slate-400/80">
                      {ach.description}
                    </p>
                  </div>

                  {/* Right column: rarity & unlocked check */}
                  <div className="flex shrink-0 items-center gap-2 pl-2">
                    {ach.rarityPercent !== null && (
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          isRare
                            ? "text-amber-600 dark:text-amber-400/90"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {ach.rarityPercent.toFixed(1)}%
                      </span>
                    )}

                    {ach.unlocked && (
                      <XeroCheckIcon className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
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
