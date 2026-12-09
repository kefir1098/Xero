import React from "react";
import { XeroMark } from "@/components/layout/XeroLogo";
import { XeroFolderIcon, XeroPlusIcon } from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";

interface EmptyLibraryStateProps {
  /** True when games exist but none match the current tab/search. */
  hasTotalGames: boolean;
}

/**
 * Shown instead of the shelf when there is nothing to display.
 *
 * - Games exist but are filtered out → "No Matching Titles" + reset button
 * - Library is truly empty          → onboarding cards to add/scan/drop games
 */
export const EmptyLibraryState: React.FC<EmptyLibraryStateProps> = ({
  hasTotalGames,
}) => {
  const openAddGameModal = useLibraryStore((s) => s.openAddGameModal);
  const openSettingsModal = useLibraryStore((s) => s.openSettingsModal);
  const setActiveTab = useLibraryStore((s) => s.setActiveTab);
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery);
  const activeTabId = useLibraryStore((s) => s.activeTabId);
  const searchQuery = useLibraryStore((s) => s.searchQuery);

  // Case 1: the library has games, but search or an empty category hides them.
  if (hasTotalGames) {
    const hasSearch = searchQuery.trim().length > 0;
    const isEmulatorsTab = activeTabId === "emulators";

    let title = "No Games in This Category";
    let subtitle = "No titles are in this category yet.";
    let actionLabel = "Show All Games";
    let onAction = () => {
      setActiveTab("all");
    };

    if (hasSearch) {
      title = "No Matching Titles";
      subtitle = "No games match your search query.";
      actionLabel = "Clear Search";
      onAction = () => {
        setSearchQuery("");
      };
    } else if (isEmulatorsTab) {
      title = "No Emulator Games Yet";
      subtitle = "Add an emulator or scan a ROM folder to see titles here.";
      actionLabel = "Scan ROM Folder";
      onAction = () => {
        openSettingsModal("folders");
      };
    } else if (activeTabId === "favorites") {
      title = "No Favorite Games Yet";
    } else if (activeTabId === "recent") {
      title = "No Recently Played Games";
    }

    return (
      <div className="relative z-20 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <h2 className="text-sm font-bold tracking-[0.16em] uppercase text-slate-800 dark:text-slate-100">
          {title}
        </h2>
        <p className="mt-2 max-w-xs text-xs text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>
        <button
          type="button"
          onClick={onAction}
          className="xero-btn-secondary mt-5 cursor-pointer px-5 py-2 text-[11px] font-bold tracking-[0.12em] uppercase"
        >
          {actionLabel}
        </button>
      </div>
    );
  }

  // Case 2: first-run onboarding for a completely empty library.
  return (
    <div className="relative z-20 flex flex-1 flex-col items-center justify-center px-6 py-6 text-center">
      <XeroMark className="h-10 w-10" />
      <h1 className="mt-4 text-lg font-extrabold tracking-[0.06em] uppercase text-slate-900 dark:text-slate-100">
        Empty Shelf
      </h1>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Add a local PC game or scan a watched folder to build your library.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => openAddGameModal()}
          className="xero-btn-primary inline-flex h-10 cursor-pointer items-center gap-2 px-6 text-xs font-extrabold tracking-[0.12em] uppercase text-xero-accent-fg"
        >
          <XeroPlusIcon className="h-3.5 w-3.5" />
          <span>Add Game</span>
        </button>

        <button
          type="button"
          onClick={() => openSettingsModal("folders")}
          className="xero-btn-secondary inline-flex h-10 cursor-pointer items-center gap-2 px-5 text-xs font-bold"
        >
          <XeroFolderIcon className="h-3.5 w-3.5 text-xero-accent" />
          <span>Scan Folders</span>
        </button>
      </div>

      <p className="mt-5 text-[11px] text-slate-400 dark:text-slate-500">
        Or drop any .exe, shortcut, or ROM directly onto this window.
      </p>
    </div>
  );
};
