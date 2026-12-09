import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  XeroClockIcon,
  XeroCloseIcon,
  XeroConsoleIcon,
  XeroGridIcon,
  XeroMoonIcon,
  XeroPlusIcon,
  XeroSearchIcon,
  XeroShelfIcon,
  XeroSortIcon,
  XeroSunIcon,
  XeroSyncIcon,
} from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { SortBy } from "@/types/models";
import { XeroLogo } from "./XeroLogo";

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

/**
 * Top console header: XERO logo, category tabs, search, sort, view toggle,
 * add/scan shortcuts, settings, and the live clock.
 */
export const TopFilterBar: React.FC<TopFilterBarProps> = ({ searchInputRef }) => {
  useLibraryStore((s) => s.games);
  useLibraryStore((s) => s.categories);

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

  // Refresh the clock every 15s; it only displays hours and minutes.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(formatClockTime(new Date()));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Keep the search input expanded while it contains text.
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

  // With no watched folders, send the user to settings instead of scanning.
  const handleScanClick = () => {
    if (scanFoldersCount === 0) {
      openSettingsModal("folders");
    } else {
      void runLibraryScan(null);
    }
  };

  return (
    <header className="relative z-30 flex h-[72px] shrink-0 items-center justify-between px-8 pt-3 md:px-12">
      {/* Left: geometric X emblem + XERO wordmark (click returns Home to All Games). */}
      <button
        type="button"
        onClick={() => {
          if (activeTabId !== "all") setActiveTab("all");
          if (searchQuery) setSearchQuery("");
        }}
        title="Home (All Games)"
        className="flex shrink-0 cursor-pointer items-center rounded-[6px] py-1 pr-1 transition-opacity hover:opacity-85"
      >
        <XeroLogo />
      </button>

      {/* Center: category/platform/collection tabs (L1/R1 hints included). */}
      <nav
        ref={navRef}
        className="relative mx-4 flex min-w-0 items-center gap-6 overflow-x-auto py-2 no-scrollbar md:gap-9"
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
              className={`relative shrink-0 cursor-pointer rounded-lg px-2 py-1.5 text-[13px] tracking-[0.09em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-xero-accent/45 ${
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

      {/* Right: crisp utility controls, theme, settings, and live clock. */}
      <div className="flex shrink-0 items-center gap-2">
        {activeTabId !== "achievements" && (
          <>
            <div className="flex items-center gap-1">
              {/* Expandable Instant Search */}
              <div
                className={`relative flex items-center transition-all duration-200 ${
                  searchExpanded ? "w-40 md:w-48" : "w-7"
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
                      className="absolute right-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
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
                      className="xero-btn-ghost flex h-7 w-7 items-center justify-center text-[#555d6b] hover:text-slate-900 dark:text-[#a2aab9] dark:hover:text-white"
                      title="Search Library (/ or Ctrl+F)"
                    >
                      <XeroSearchIcon className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>

              {/* Sort Dropdown */}
              <div className="relative hidden xl:flex items-center">
                <XeroSortIcon className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[#656e7e] dark:text-[#8b94a6]" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  aria-label="Sort library"
                  className="xero-btn-ghost h-7 cursor-pointer appearance-none pl-6.5 pr-2.5 text-[11px] font-semibold text-[#555d6b] hover:text-slate-900 focus:outline-none dark:text-[#a2aab9] dark:hover:text-white"
                >
                  <option value="title-asc" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">A–Z</option>
                  <option value="title-desc" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Z–A</option>
                  <option value="last-played" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Recent</option>
                  <option value="recently-added" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Added</option>
                  <option value="most-played" className="bg-white text-slate-800 dark:bg-[#181c24] dark:text-slate-100">Playtime</option>
                </select>
              </div>

              {/* Toggle Shelf / Grid View */}
              <button
                type="button"
                onClick={toggleViewMode}
                className="xero-btn-ghost flex h-7 w-7 items-center justify-center text-[#555d6b] hover:text-slate-900 dark:text-[#a2aab9] dark:hover:text-white"
                title={
                  viewMode === "carousel"
                    ? "Switch to Clean Grid View (V)"
                    : "Switch to 3D Cover Shelf (V)"
                }
              >
                {viewMode === "carousel" ? (
                  <XeroGridIcon className="h-3.5 w-3.5" />
                ) : (
                  <XeroShelfIcon className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Add Game Button */}
              <button
                type="button"
                onClick={() => openAddGameModal()}
                className="xero-btn-ghost flex h-7 w-7 items-center justify-center text-[#555d6b] hover:text-xero-accent-text dark:text-[#a2aab9] dark:hover:text-xero-accent-text-dark"
                title="Add Game or ROM"
              >
                <XeroPlusIcon className="h-4 w-4" />
              </button>

              {/* Quick Scan Button */}
              <button
                type="button"
                onClick={handleScanClick}
                disabled={isScanning}
                className="xero-btn-ghost flex h-7 w-7 items-center justify-center text-[#555d6b] hover:text-slate-900 disabled:opacity-40 dark:text-[#a2aab9] dark:hover:text-white"
                title="Scan Watched Folders"
              >
                <XeroSyncIcon
                  className={`h-3.5 w-3.5 ${
                    isScanning ? "animate-spin text-xero-accent" : ""
                  }`}
                />
              </button>
            </div>

            <div className="mx-1 h-4 w-px bg-slate-900/10 dark:bg-white/10" />
          </>
        )}

        {/* Quick Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="xero-btn-ghost flex h-8 w-8 items-center justify-center text-[#484f5d] hover:text-slate-900 dark:text-[#b2bac9] dark:hover:text-white"
          title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          {isDark ? (
            <XeroSunIcon className="h-[18px] w-[18px]" />
          ) : (
            <XeroMoonIcon className="h-[18px] w-[18px]" />
          )}
        </button>

        {/* Gamepad / Console Settings Icon */}
        <button
          type="button"
          onClick={() => openSettingsModal("folders")}
          className="xero-btn-ghost relative flex h-8 w-8 items-center justify-center text-[#484f5d] hover:text-slate-900 dark:text-[#b2bac9] dark:hover:text-white"
          title="Library, Folder Scanner & Emulator Manager (Start / Options)"
        >
          <XeroConsoleIcon className="h-5 w-5" />
          {lastInputDevice !== "keyboard" && (
            <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-xero-accent" />
          )}
        </button>

        {/* Live 24h Clock */}
        <div className="flex items-center gap-1.5 text-[#484f5d] dark:text-[#b2bac9]">
          <XeroClockIcon className="h-4 w-4" />
          <span className="text-[14px] font-medium tabular-nums tracking-wide">
            {clockText}
          </span>
        </div>
      </div>
    </header>
  );
};
