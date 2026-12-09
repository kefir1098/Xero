import React from "react";
import { useLibraryStore } from "@/store/useLibraryStore";

type ButtonSlot = "confirm" | "back" | "favorite" | "details";

/** One face-button hint in the bottom controller legend. */
interface ControlHint {
  slot: ButtonSlot;
  label: string;
  shortcutTip: string;
  onClick?: () => void;
}

const SLOT_COLORS: Record<ButtonSlot, { ps: string; xbox: string }> = {
  confirm: {
    ps: "border-[#5d93d1]/50 text-[#3e78ba] dark:border-[#6da5e3]/45 dark:text-[#7db3ee]",
    xbox: "border-[#5ca94d]/50 text-[#458f38] dark:border-[#6dbb5e]/45 dark:text-[#7ec96f]",
  },
  back: {
    ps: "border-[#d85a53]/55 text-[#c54740] dark:border-[#eb6a62]/50 dark:text-[#f27c75]",
    xbox: "border-[#d85a53]/55 text-[#c54740] dark:border-[#eb6a62]/50 dark:text-[#f27c75]",
  },
  favorite: {
    ps: "border-[#c463a0]/50 text-[#ad4c89] dark:border-[#d675b2]/45 dark:text-[#e386c0]",
    xbox: "border-[#4b8ec2]/50 text-[#3677aa] dark:border-[#5da2d6]/45 dark:text-[#72b5e8]",
  },
  details: {
    ps: "border-[#4ba885]/50 text-[#348f6d] dark:border-[#5cb895]/45 dark:text-[#6ec9a7]",
    xbox: "border-[#b59e41]/55 text-[#917d28] dark:border-[#cdb656]/45 dark:text-[#dcc66a]",
  },
};

const XBOX_LETTERS: Record<ButtonSlot, string> = {
  confirm: "A",
  back: "B",
  favorite: "X",
  details: "Y",
};

const ControllerButtonCap: React.FC<{ slot: ButtonSlot; isPS: boolean }> = ({
  slot,
  isPS,
}) => {
  const tone = isPS ? SLOT_COLORS[slot].ps : SLOT_COLORS[slot].xbox;

  return (
    <span
      className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border bg-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1px_0_rgba(15,23,42,0.10)] transition-transform group-active:translate-y-[0.5px] dark:bg-[#171b23] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_0_rgba(0,0,0,0.65)] ${tone}`}
      aria-hidden="true"
    >
      {isPS ? (
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="butt"
          strokeLinejoin="miter"
          className="h-3 w-3"
        >
          {slot === "confirm" && <path d="M4.2 4.2L11.8 11.8M11.8 4.2L4.2 11.8" />}
          {slot === "back" && <circle cx="8" cy="8" r="4.1" />}
          {slot === "favorite" && <rect x="4.3" y="4.3" width="7.4" height="7.4" />}
          {slot === "details" && <polygon points="8,3.6 12.6,11.6 3.4,11.6" />}
        </svg>
      ) : (
        <span className="text-[10.5px] leading-none font-extrabold tracking-tight">
          {XBOX_LETTERS[slot]}
        </span>
      )}
    </span>
  );
};

/**
 * Bottom-center controller legend.
 *
 * Uses matte hardware keycap rings with precision PlayStation SVGs or Xbox
 * glyphs; each hint is clickable with the mouse.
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

  const emptyHints: ControlHint[] = (() => {
    const backHint: ControlHint = {
      slot: "back",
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
          slot: "confirm",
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
          slot: "confirm",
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
          slot: "confirm",
          label: "Add Game",
          shortcutTip: "Add a Game (Enter / A)",
          onClick: () => openAddGameModal(),
        },
        backHint,
      ];
    }

    return [
      {
        slot: "confirm",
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
            slot: "confirm",
            label: "Select",
            shortcutTip: "Select / Confirm (Enter / A)",
          },
          {
            slot: "back",
            label: "Back",
            shortcutTip: "Return to Shelf (Esc / B)",
            onClick: () => setActiveTab("all"),
          },
          {
            slot: "details",
            label: "Settings",
            shortcutTip: "Console & Watcher Settings",
            onClick: () => openSettingsModal("preferences"),
          },
        ]
      : !focused
        ? emptyHints
        : [
            {
              slot: "confirm",
              label: "Launch",
              shortcutTip: "Enter / A",
              onClick: () => void triggerLaunchWithEffect(focused.id),
            },
            {
              slot: "back",
              label: "Back",
              shortcutTip: "Esc / B",
              onClick: handleBack,
            },
            {
              slot: "favorite",
              label: "Favorite",
              shortcutTip: "F / X",
              onClick: () => void toggleFavorite(focused.id),
            },
            {
              slot: "details",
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
          className="group flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#3b414d] transition-colors hover:text-black dark:text-[#c5ccd9] dark:hover:text-white"
        >
          <ControllerButtonCap slot={item.slot} isPS={isPS} />
          <span className="xero-hint-label">{item.label}</span>
        </button>
      ))}
    </footer>
  );
};
