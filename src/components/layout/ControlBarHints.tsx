import React from "react";
import { useLibraryStore } from "@/store/useLibraryStore";

/** One face-button hint in the bottom controller legend. */
interface ControlHint {
  /** Letter (Xbox) or symbol (PlayStation) drawn inside the colored circle. */
  symbol: string;
  /** Tailwind background class for the colored face button. */
  circleClass: string;
  /** Action name shown next to the button. */
  label: string;
  /** Tooltip describing the keyboard equivalent. */
  shortcutTip: string;
  onClick?: () => void;
}

/**
 * Bottom-center controller legend.
 *
 * Labels/symbols switch between Xbox and PlayStation based on the last input
 * device, and each hint is clickable with the mouse. The hints sit directly on
 * the open backdrop (no card/pill wrapper); labels use a soft white text shadow
 * so they stay readable over the colorful ambient wash.
 */
export const ControlBarHints: React.FC = () => {
  const activeTabId = useLibraryStore((s) => s.activeTabId);
  const setActiveTab = useLibraryStore((s) => s.setActiveTab);
  const openSettingsModal = useLibraryStore((s) => s.openSettingsModal);
  const lastInputDevice = useLibraryStore((s) => s.lastInputDevice);
  const toggleDetailsDrawer = useLibraryStore((s) => s.toggleDetailsDrawer);
  const getFocusedGame = useLibraryStore((s) => s.getFocusedGame);
  const triggerLaunchWithEffect = useLibraryStore((s) => s.triggerLaunchWithEffect);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const isDetailsOpen = useLibraryStore((s) => s.isDetailsOpen);
  const setDetailsOpen = useLibraryStore((s) => s.setDetailsOpen);
  const searchQuery = useLibraryStore((s) => s.searchQuery);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const games = useLibraryStore((s) => s.games);
  const openAddGameModal = useLibraryStore((s) => s.openAddGameModal);

  const focused = getFocusedGame();
  const isPS = lastInputDevice === "playstation";

  // Back closes the details drawer first, clears active search, or exits empty category tabs.
  const handleBack = () => {
    if (isDetailsOpen) setDetailsOpen(false);
    else if (searchQuery) setSearchQuery("");
    else if (!focused && activeTabId !== "all") setActiveTab("all");
  };

  // Xbox A/B/X/Y vs PlayStation ✕/○/□/△ colors.
  const emptyHints: ControlHint[] = (() => {
    const backHint: ControlHint = {
      symbol: isPS ? "○" : "B",
      circleClass: "bg-[#b33d36]",
      label: "Back",
      shortcutTip:
        searchQuery.trim().length > 0
          ? "Clear Search (Esc / B)"
          : "Show All Games (Esc / B)",
      onClick: handleBack,
    };

    if (searchQuery.trim().length > 0) {
      return [
        {
          symbol: isPS ? "✕" : "A",
          circleClass: isPS ? "bg-[#3875b8]" : "bg-[#529e45]",
          label: "Clear Search",
          shortcutTip: "Clear Search (Enter / A)",
          onClick: () => setSearchQuery(""),
        },
        backHint,
      ];
    }

    if (activeTabId === "emulators") {
      return [
        {
          symbol: isPS ? "✕" : "A",
          circleClass: isPS ? "bg-[#3875b8]" : "bg-[#529e45]",
          label: "Scan ROM Folder",
          shortcutTip: "Open Watched Folders Settings (Enter / A)",
          onClick: () => openSettingsModal("folders"),
        },
        backHint,
      ];
    }

    if (games.length === 0) {
      return [
        {
          symbol: isPS ? "✕" : "A",
          circleClass: isPS ? "bg-[#3875b8]" : "bg-[#529e45]",
          label: "Add Game",
          shortcutTip: "Add a Game (Enter / A)",
          onClick: () => openAddGameModal(),
        },
        backHint,
      ];
    }

    return [
      {
        symbol: isPS ? "✕" : "A",
        circleClass: isPS ? "bg-[#3875b8]" : "bg-[#529e45]",
        label: "Show All Games",
        shortcutTip: "Show All Games (Enter / A)",
        onClick: () => setActiveTab("all"),
      },
      backHint,
    ];
  })();

  const hints: ControlHint[] =
    activeTabId === "achievements"
      ? [
          {
            symbol: isPS ? "✕" : "A",
            circleClass: isPS ? "bg-[#3875b8]" : "bg-[#529e45]",
            label: "Select",
            shortcutTip: "Select / Confirm (Enter / A)",
          },
          {
            symbol: isPS ? "○" : "B",
            circleClass: "bg-[#b33d36]",
            label: "Back",
            shortcutTip: "Return to Shelf (Esc / B)",
            onClick: () => setActiveTab("all"),
          },
          {
            symbol: isPS ? "△" : "Y",
            circleClass: isPS ? "bg-[#3c9a78]" : "bg-[#9d8c32]",
            label: "Settings",
            shortcutTip: "Console & Watcher Settings",
            onClick: () => openSettingsModal("preferences"),
          },
        ]
      : !focused
        ? emptyHints
        : [
            {
              symbol: isPS ? "✕" : "A",
              circleClass: isPS ? "bg-[#3875b8]" : "bg-[#529e45]",
              label: "Launch",
              shortcutTip: "Enter / A",
              onClick: () => void triggerLaunchWithEffect(focused.id),
            },
            {
              symbol: isPS ? "○" : "B",
              circleClass: "bg-[#b33d36]",
              label: "Back",
              shortcutTip: "Esc / B",
              onClick: handleBack,
            },
            {
              symbol: isPS ? "□" : "X",
              circleClass: isPS ? "bg-[#b04b8a]" : "bg-[#2b74a8]",
              label: "Favorite",
              shortcutTip: "F / X",
              onClick: () => void toggleFavorite(focused.id),
            },
            {
              symbol: isPS ? "△" : "Y",
              circleClass: isPS ? "bg-[#3c9a78]" : "bg-[#9d8c32]",
              label: "Details",
              shortcutTip: "I / Y",
              onClick: toggleDetailsDrawer,
            },
          ];

  return (
    <footer className="relative z-30 flex shrink-0 items-center justify-center gap-8 pb-5 pt-1 md:gap-10">
      {hints.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={item.onClick}
          title={item.shortcutTip}
          className="group flex items-center gap-2.5 text-sm font-medium text-[#3b414d] transition hover:text-black dark:text-[#c5ccd9] dark:hover:text-white"
        >
          <span
            className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-xs transition-transform group-hover:scale-105 ${item.circleClass}`}
          >
            {item.symbol}
          </span>
          <span className="xero-hint-label">{item.label}</span>
        </button>
      ))}
    </footer>
  );
};
