import React, { useEffect, useState } from "react";
import {
  ArrowUpDown,
  Clock,
  FolderSync,
  GalleryHorizontalEnd,
  Gamepad2,
  LayoutGrid,
  Plus,
  Search,
  X,
} from "lucide-react";
import { windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { SortBy } from "@/types/models";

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

  // With no watched folders, send the user to settings instead of scanning.
  const handleScanClick = () => {
    if (scanFoldersCount === 0) {
      openSettingsModal("folders");
    } else {
      void runLibraryScan(null);
    }
  };

  return (
    <header className="relative z-30 flex h-24 shrink-0 items-center justify-between px-8 pt-6 md:px-12">
      {/* Left: coral X emblem + XERO wordmark (also a window drag region). */}
      <div
        onMouseDown={(e) => {
          if (e.button === 0) void windowControls.startDragging();
        }}
        className="flex shrink-0 items-center gap-3.5 cursor-default"
      >
        <svg
          viewBox="0 0 40 40"
          className="h-10 w-10 shrink-0 drop-shadow-[0_6px_14px_rgba(240,98,82,0.32)]"
          fill="none"
        >
          {/* Rounded oval body of the XERO mark. */}
          <ellipse
            cx="20"
            cy="20"
            rx="8.2"
            ry="13.2"
            stroke="url(#xeroMarkGradTop)"
            strokeWidth="4.2"
          />
          {/* Diagonal slash crossing the oval (gives the X / zero symbol). */}
          <path
            d="M10.4 34L29.6 6"
            stroke="url(#xeroMarkGradTop)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient
              id="xeroMarkGradTop"
              x1="10"
              y1="6"
              x2="30"
              y2="34"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#f67c68" />
              <stop offset="1" stopColor="#e54b3b" />
            </linearGradient>
          </defs>
        </svg>

        <span className="text-[24px] font-bold tracking-[0.18em] uppercase text-[#1b2430]">
          XERO
        </span>
      </div>

      {/* Center: category/platform/collection tabs (L1/R1 hints included). */}
      <nav className="mx-4 flex min-w-0 items-center gap-6 overflow-x-auto py-2 no-scrollbar md:gap-9">
        {lastInputDevice !== "keyboard" && (
          <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-500">
            {lastInputDevice === "playstation" ? "L1" : "LB"}
          </span>
        )}

        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative shrink-0 py-1.5 text-[13px] tracking-[0.09em] uppercase transition-colors ${
                active
                  ? "font-bold text-[#1f242e]"
                  : "font-medium text-[#68707e] hover:text-[#252a34]"
              }`}
            >
              <span>{tab.label}</span>
              {active && (
                <span className="absolute inset-x-0 -bottom-0.5 mx-auto h-[2.5px] w-full rounded-full bg-[#f06252] shadow-[0_2px_8px_rgba(240,98,82,0.45)]" />
              )}
            </button>
          );
        })}

        {lastInputDevice !== "keyboard" && (
          <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-500">
            {lastInputDevice === "playstation" ? "R1" : "RB"}
          </span>
        )}
      </nav>

      {/* Right: frosted quick-tools capsule, settings, and live clock. */}
      <div className="flex shrink-0 items-center gap-3">
        <div className="flex items-center gap-1 rounded-full border border-white/90 bg-white/68 px-2 py-1 shadow-[0_6px_20px_rgba(15,23,42,0.05)] backdrop-blur-md">
          {/* Expandable Instant Search */}
          <div
            className={`relative flex items-center transition-all duration-200 ${
              searchExpanded ? "w-40 md:w-48" : "w-7"
            }`}
          >
            {searchExpanded ? (
              <>
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onBlur={() => {
                    if (!searchQuery) setSearchExpanded(false);
                  }}
                  placeholder="Search..."
                  className="h-7 w-full rounded-full bg-slate-100/80 pl-8 pr-6 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchExpanded(false);
                  }}
                  className="absolute right-1.5 text-slate-400 hover:text-slate-700"
                  title="Close Search"
                >
                  <X className="h-3.5 w-3.5" />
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
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#555d6b] transition hover:bg-black/[0.05] hover:text-slate-900"
                  title="Search Library (/ or Ctrl+F)"
                >
                  <Search className="h-3.5 w-3.5 stroke-[1.9]" />
                </button>
              </>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="relative hidden xl:flex items-center">
            <ArrowUpDown className="pointer-events-none absolute left-2 h-3 w-3 text-[#656e7e]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              aria-label="Sort library"
              className="h-7 cursor-pointer appearance-none rounded-full bg-transparent pl-6 pr-2.5 text-[11px] font-semibold text-[#555d6b] transition hover:bg-black/[0.05] hover:text-slate-900 focus:outline-none"
            >
              <option value="title-asc">A–Z</option>
              <option value="title-desc">Z–A</option>
              <option value="last-played">Recent</option>
              <option value="recently-added">Added</option>
              <option value="most-played">Playtime</option>
            </select>
          </div>

          {/* Toggle Shelf / Grid View */}
          <button
            type="button"
            onClick={toggleViewMode}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#555d6b] transition hover:bg-black/[0.05] hover:text-slate-900"
            title={
              viewMode === "carousel"
                ? "Switch to Clean Grid View (V)"
                : "Switch to 3D Cover Shelf (V)"
            }
          >
            {viewMode === "carousel" ? (
              <LayoutGrid className="h-3.5 w-3.5 stroke-[1.9]" />
            ) : (
              <GalleryHorizontalEnd className="h-3.5 w-3.5 stroke-[1.9]" />
            )}
          </button>

          {/* Add Game Button */}
          <button
            type="button"
            onClick={() => openAddGameModal()}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#555d6b] transition hover:bg-[#f06252]/12 hover:text-[#eb5747]"
            title="Add Game or ROM"
          >
            <Plus className="h-4 w-4 stroke-[2.1]" />
          </button>

          {/* Quick Scan Button */}
          <button
            type="button"
            onClick={handleScanClick}
            disabled={isScanning}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#555d6b] transition hover:bg-black/[0.05] hover:text-slate-900 disabled:opacity-40"
            title="Scan Watched Folders"
          >
            <FolderSync
              className={`h-3.5 w-3.5 stroke-[1.9] ${
                isScanning ? "animate-spin text-[#eb5747]" : ""
              }`}
            />
          </button>
        </div>

        {/* Gamepad / Console Settings Icon */}
        <button
          type="button"
          onClick={() => openSettingsModal("folders")}
          className="relative flex h-8 w-8 items-center justify-center rounded-full text-[#484f5d] transition hover:bg-black/[0.05] hover:text-slate-900"
          title="Library, Folder Scanner & Emulator Manager (Start / Options)"
        >
          <Gamepad2 className="h-5 w-5 stroke-[1.75]" />
          {lastInputDevice !== "keyboard" && (
            <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#f06252]" />
          )}
        </button>

        {/* Live 24h Clock */}
        <div className="flex items-center gap-1.5 text-[#484f5d]">
          <Clock className="h-4 w-4 stroke-[1.75]" />
          <span className="text-[14px] font-medium tabular-nums tracking-wide">
            {clockText}
          </span>
        </div>
      </div>
    </header>
  );
};
