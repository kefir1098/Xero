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

  const focused = getFocusedGame();
  const isPS = lastInputDevice === "playstation";

  // Back closes the details drawer first, then clears the search field.
  const handleBack = () => {
    if (isDetailsOpen) setDetailsOpen(false);
    else if (searchQuery) setSearchQuery("");
  };

  // Xbox A/B/X/Y vs PlayStation ✕/○/□/△ colors.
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
      : [
          {
            symbol: isPS ? "✕" : "A",
            circleClass: isPS ? "bg-[#3875b8]" : "bg-[#529e45]",
            label: "Launch",
            shortcutTip: "Enter / A",
            onClick: () => focused && void triggerLaunchWithEffect(focused.id),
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
            onClick: () => focused && void toggleFavorite(focused.id),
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
          className="group flex items-center gap-2.5 text-sm font-medium text-[#3b414d] transition hover:text-black"
        >
          <span
            className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-xs transition-transform group-hover:scale-105 ${item.circleClass}`}
          >
            {item.symbol}
          </span>
          <span
            style={{
              textShadow:
                "0 1px 2px rgba(255,255,255,0.9), 0 0 10px rgba(255,255,255,0.55)",
            }}
          >
            {item.label}
          </span>
        </button>
      ))}
    </footer>
  );
};
