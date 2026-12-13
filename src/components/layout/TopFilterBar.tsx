import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import {
  XeroCloseIcon,
  XeroConsoleIcon,
  XeroGridIcon,
  XeroMoonIcon,
  XeroPlusIcon,
  XeroSearchIcon,
  XeroShelfIcon,
  XeroSlidersIcon,
  XeroSunIcon,
  XeroSyncIcon,
  XeroWinFullscreenEnterIcon,
  XeroWinFullscreenExitIcon,
  XeroWinMaximizeIcon,
  XeroWinMinimizeIcon,
} from "@/components/ui";
import { windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { SortBy } from "@/types/models";
import { XeroMark } from "./XeroLogo";

interface TopFilterBarProps {
  /** Shared with `useInputManager` so Ctrl+F / `/` can focus the search box. */
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

/** 24-hour HH:MM for the live clock. */
function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

const SORT_OPTIONS: ReadonlyArray<readonly [SortBy, string]> = [
  ["title-asc", "Title (A–Z)"],
  ["title-desc", "Title (Z–A)"],
  ["last-played", "Recently Played"],
  ["recently-added", "Recently Added"],
  ["most-played", "Most Played"],
];

/**
 * Single-row console header: borderless XERO lockup, category tabs, decluttered
 * utility icons (Search, View, Library/Sort menu, Settings), clock, and inline
 * frameless window controls.
 */
export const TopFilterBar: React.FC<TopFilterBarProps> = ({ searchInputRef }) => {
  const games = useLibraryStore((s) => s.games);
  useLibraryStore((s) => s.categories);
  const isFullscreen = useLibraryStore((s) => s.isFullscreen);
  const setIsFullscreen = useLibraryStore((s) => s.setIsFullscreen);

  const activeTabId = useLibraryStore((s) => s.activeTabId);
  const setActiveTab = useLibraryStore((s) => s.setActiveTab);
  const getFilterTabs = useLibraryStore((s) => s.getFilterTabs);
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const sortBy = useLibraryStore((s) => s.sortBy);
  const setSortBy = useLibraryStore((s) => s.setSortBy);
  const viewMode = useLibraryStore((s) => s.viewMode);
  const toggleViewMode = useLibraryStore((s) => s.toggleViewMode);
  const lastInputDevice = useLibraryStore((s) => s.lastInputDevice);
  const isScanning = useLibraryStore((s) => s.isScanning);
  const scanFoldersCount = useLibraryStore((s) => s.scanFolders.length);
  const openAddGameModal = useLibraryStore((s) => s.openAddGameModal);
  const openSettingsModal = useLibraryStore((s) => s.openSettingsModal);
  const runLibraryScan = useLibraryStore((s) => s.runLibraryScan);
  const isDark = useLibraryStore((s) => s.isDark);
  const toggleTheme = useLibraryStore((s) => s.toggleTheme);

  const [clockText, setClockText] = useState(() => formatClockTime(new Date()));
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(formatClockTime(new Date()));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (searchQuery) setSearchExpanded(true);
  }, [searchQuery]);

  const tabs = getFilterTabs();
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    top: number;
    width: number;
    visible: boolean;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, visible: false, ready: false });

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const btn = tabRefs.current[activeTabId];
      const nav = navRef.current;
      if (!btn || !nav) {
        setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      setIndicator((prev) => ({
        left: btn.offsetLeft,
        top: btn.offsetTop + btn.offsetHeight - 1,
        width: btn.offsetWidth,
        visible: true,
        ready: prev.visible || prev.ready,
      }));
    };

    updateIndicator();
    const nav = navRef.current;
    if (!nav) return;
    const ro = new ResizeObserver(updateIndicator);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [activeTabId, tabs.length, lastInputDevice]);

  const handleScanClick = () => {
    if (scanFoldersCount === 0) {
      openSettingsModal("folders");
    } else {
      void runLibraryScan(null);
    }
  };

  const totalUnlocked = games.reduce((sum, g) => sum + (g.achievementsUnlocked || 0), 0);
  const totalPossible = games.reduce((sum, g) => sum + (g.achievementsTotal || 0), 0);
  const hideCaptionsForController = isFullscreen && lastInputDevice !== "keyboard";

  return (
    <header
      onMouseDown={(e) => {
        if (e.button === 0 && e.target === e.currentTarget) {
          void windowControls.startDragging();
        }
      }}
      className="group/header relative z-30 flex h-16 shrink-0 items-center justify-between px-7 md:px-10"
    >
      {/* Left: borderless XERO mark + wordmark & achievement counter */}
      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (activeTabId !== "all") setActiveTab("all");
            if (searchQuery) setSearchQuery("");
          }}
          title="Home (All Games)"
          className="flex shrink-0 cursor-pointer items-center justify-center rounded-[5px] p-1 transition-opacity hover:opacity-80"
        >
          <XeroMark className="h-6.5 w-6.5" />
        </button>

        <div className="leading-tight">
          <div className="text-xs font-extrabold tracking-[0.16em] uppercase text-slate-900 dark:text-white">
            XERO
          </div>
          <button
            type="button"
            onClick={() =>
              setActiveTab(activeTabId === "achievements" ? "all" : "achievements")
            }
            title="Open Achievements"
            className="mt-0.5 flex cursor-pointer items-center gap-1.5 text-[11px] font-medium tabular-nums text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-500/60 text-[8px] font-bold text-slate-600 dark:border-white/50 dark:text-white/80">
              G
            </span>
            <span>
              {totalPossible > 0
                ? `${totalUnlocked} / ${totalPossible}`
                : `${games.length} Games`}
            </span>
          </button>
        </div>
      </div>

      {/* Center: category/platform/collection tabs */}
      <nav
        ref={navRef}
        className="relative mx-4 flex min-w-0 items-center gap-6 overflow-x-auto py-2 no-scrollbar md:gap-8"
      >
        {lastInputDevice !== "keyboard" && (
          <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-500 dark:bg-white/[0.08] dark:text-slate-400">
            {lastInputDevice === "playstation" ? "L1" : "LB"}
          </span>
        )}

        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative shrink-0 cursor-pointer rounded-lg px-2 py-1.5 text-[12.5px] tracking-[0.09em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-xero-accent/45 ${
                active
                  ? "font-bold text-[#1f242e] dark:text-[#f3f5f9]"
                  : "font-medium text-[#68707e] hover:text-[#252a34] dark:text-[#8b94a6] dark:hover:text-[#e4e8f1]"
              }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}

        <span
          aria-hidden="true"
          style={{
            top: `${indicator.top}px`,
            width: `${indicator.width}px`,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            opacity: indicator.visible ? 1 : 0,
          }}
          className={`pointer-events-none absolute left-0 h-[2px] bg-xero-accent ${
            indicator.ready
              ? "transition-[transform,width,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              : ""
          }`}
        />

        {lastInputDevice !== "keyboard" && (
          <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-500 dark:bg-white/[0.08] dark:text-slate-400">
            {lastInputDevice === "playstation" ? "R1" : "RB"}
          </span>
        )}
      </nav>

      {/* Right: calm utility icons, clock numerals, and inline frameless window controls */}
      <div className="flex shrink-0 items-center gap-1">
        {/* Search (hidden in Achievements view which has its own filter box) */}
        {activeTabId !== "achievements" && (
          <div
            className={`relative flex items-center transition-all duration-200 ${
              searchExpanded ? "w-44" : "w-7"
            }`}
          >
            {searchExpanded ? (
              <>
                <XeroSearchIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onBlur={() => {
                    if (!searchQuery) setSearchExpanded(false);
                  }}
                  placeholder="Search..."
                  className="h-7 w-full rounded-[6px] border border-slate-200 bg-white pl-8 pr-6 text-xs text-slate-800 placeholder-slate-400 focus:border-xero-accent focus:outline-none dark:border-white/[0.10] dark:bg-[#14171e] dark:text-slate-100 dark:placeholder-slate-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchExpanded(false);
                  }}
                  className="absolute right-1.5 cursor-pointer text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  title="Close Search"
                >
                  <XeroCloseIcon className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <>
                <input
                  ref={searchInputRef}
                  type="text"
                  tabIndex={-1}
                  onFocus={() => setSearchExpanded(true)}
                  className="sr-only"
                  readOnly
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchExpanded(true);
                    window.setTimeout(() => searchInputRef.current?.focus(), 20);
                  }}
                  className="xero-btn-ghost flex h-7 w-7 cursor-pointer items-center justify-center text-[#555d6b] hover:text-slate-900 dark:text-[#a2aab9] dark:hover:text-white"
                  title="Search Library (/ or Ctrl+F)"
                >
                  <XeroSearchIcon className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        )}

        {/* View Toggle (Shelf / Grid) */}
        {activeTabId !== "achievements" && (
          <button
            type="button"
            onClick={toggleViewMode}
            className="xero-btn-ghost flex h-7 w-7 cursor-pointer items-center justify-center text-[#555d6b] hover:text-slate-900 dark:text-[#a2aab9] dark:hover:text-white"
            title={
              viewMode === "carousel"
                ? "Switch to Clean Grid View (V)"
                : "Switch to Cover Shelf (V)"
            }
          >
            {viewMode === "carousel" ? (
              <XeroGridIcon className="h-3.5 w-3.5" />
            ) : (
              <XeroShelfIcon className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {/* Library Actions, Sort & Quick Theme Popover */}
        {activeTabId !== "achievements" && (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`xero-btn-ghost relative flex h-7 w-7 cursor-pointer items-center justify-center text-[#555d6b] hover:text-slate-900 dark:text-[#a2aab9] dark:hover:text-white ${
                menuOpen ? "bg-slate-900/[0.06] text-slate-900 dark:bg-white/[0.08] dark:text-white" : ""
              }`}
              title="Library Actions, Sort & Theme"
              aria-expanded={menuOpen}
            >
              <XeroSlidersIcon className="h-3.5 w-3.5" />
              {isScanning && (
                <span className="absolute top-1 right-1 h-1.5 w-1.5 animate-pulse rounded-full bg-xero-accent" />
              )}
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-lg border border-slate-900/[0.10] bg-white/95 py-1.5 shadow-[0_14px_34px_rgba(15,23,42,0.16)] backdrop-blur-md dark:border-white/[0.10] dark:bg-[#151822]/95 dark:shadow-[0_18px_40px_rgba(0,0,0,0.65)]">
                <button
                  type="button"
                  onClick={() => {
                    openAddGameModal();
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-900/[0.05] hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <XeroPlusIcon className="h-3.5 w-3.5 text-xero-accent" />
                  <span>Add Game or ROM</span>
                </button>

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => {
                    handleScanClick();
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-900/[0.05] hover:text-slate-950 disabled:opacity-45 dark:text-slate-200 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <XeroSyncIcon
                    className={`h-3.5 w-3.5 ${isScanning ? "animate-spin text-xero-accent" : "text-slate-400"}`}
                  />
                  <span>{isScanning ? "Scanning Folders..." : "Scan Watched Folders"}</span>
                </button>

                <div className="my-1.5 h-px bg-slate-900/[0.07] dark:bg-white/[0.08]" />

                <div className="px-3.5 py-1 text-[10px] font-bold tracking-[0.14em] uppercase text-slate-400 dark:text-slate-500">
                  Sort By
                </div>
                {SORT_OPTIONS.map(([val, label]) => {
                  const active = sortBy === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setSortBy(val);
                        setMenuOpen(false);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between px-3.5 py-1.5 text-left text-xs transition ${
                        active
                          ? "font-bold text-slate-950 dark:text-white"
                          : "font-medium text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-950 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                      }`}
                    >
                      <span>{label}</span>
                      {active && <Check className="h-3.5 w-3.5 text-xero-accent" />}
                    </button>
                  );
                })}

                <div className="my-1.5 h-px bg-slate-900/[0.07] dark:bg-white/[0.08]" />

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-900/[0.05] hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  {isDark ? (
                    <XeroSunIcon className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <XeroMoonIcon className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>{isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Settings */}
        <button
          type="button"
          onClick={() => openSettingsModal("folders")}
          className="xero-btn-ghost relative flex h-7 w-7 cursor-pointer items-center justify-center text-[#555d6b] hover:text-slate-900 dark:text-[#a2aab9] dark:hover:text-white"
          title="Settings (Start / Options)"
        >
          <XeroConsoleIcon className="h-4.5 w-4.5" />
          {lastInputDevice !== "keyboard" && (
            <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-xero-accent" />
          )}
        </button>

        {/* Clean Clock Numerals */}
        <span className="pl-1.5 text-[13px] font-medium tabular-nums tracking-wide text-slate-500 dark:text-slate-400">
          {clockText}
        </span>

        {/* Inline Frameless Window Controls */}
        <div
          className={`items-center gap-0.5 opacity-65 transition-opacity hover:opacity-100 ${
            hideCaptionsForController ? "hidden group-hover/header:flex" : "flex"
          }`}
        >
          <div className="mx-1.5 h-3.5 w-px bg-slate-900/10 dark:bg-white/10" />

          <button
            type="button"
            tabIndex={-1}
            onClick={() => void windowControls.minimize()}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] text-slate-500 transition-colors hover:bg-slate-900/[0.07] hover:text-slate-900 focus:outline-none dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            title="Minimize"
            aria-label="Minimize"
          >
            <XeroWinMinimizeIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={() => void windowControls.toggleMaximize()}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] text-slate-500 transition-colors hover:bg-slate-900/[0.07] hover:text-slate-900 focus:outline-none dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            title="Maximize / Restore"
            aria-label="Maximize or Restore"
          >
            <XeroWinMaximizeIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={async () => {
              const next = await windowControls.toggleFullscreen();
              setIsFullscreen(next);
            }}
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] transition-colors focus:outline-none ${
              isFullscreen
                ? "bg-xero-accent/15 text-xero-accent hover:bg-xero-accent/25"
                : "text-slate-500 hover:bg-slate-900/[0.07] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            }`}
            title="Toggle Fullscreen (F11 / Alt+Enter)"
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? (
              <XeroWinFullscreenExitIcon className="h-3.5 w-3.5" />
            ) : (
              <XeroWinFullscreenEnterIcon className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={() => void windowControls.close()}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] text-slate-500 transition-colors hover:bg-rose-500/18 hover:text-rose-500 focus:outline-none dark:text-slate-400 dark:hover:bg-rose-500/22 dark:hover:text-rose-400"
            title="Close"
            aria-label="Close"
          >
            <XeroCloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
