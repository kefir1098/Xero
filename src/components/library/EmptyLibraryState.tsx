import React from "react";
import { FolderSearch, Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui";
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

  // Case 1: the library has games, but the current filter/search hides them.
  if (hasTotalGames) {
    return (
      <div className="relative z-20 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="max-w-md rounded-3xl border border-white bg-white/85 p-8 shadow-[0_20px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-white/[0.09] dark:bg-[#181b22]/90 dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
          <h2 className="text-lg font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-100">
            No Matching Titles
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            No games match the active category tab or search query.
          </p>
          <Button
            variant="primary"
            onClick={() => {
              setActiveTab("all");
              setSearchQuery("");
            }}
            className="mt-5 px-6 py-2 shadow-[0_8px_20px_rgba(239,90,74,0.32)]"
          >
            Show All Games
          </Button>
        </div>
      </div>
    );
  }

  // Case 2: first-run onboarding for a completely empty library.
  return (
    <div className="relative z-20 flex flex-1 items-center justify-center px-6 py-6">
      <div className="w-full max-w-3xl rounded-3xl border border-white bg-white/82 p-8 shadow-[0_24px_60px_rgba(15,23,42,0.09)] backdrop-blur-2xl md:p-10 dark:border-white/[0.09] dark:bg-[#181b22]/88 dark:shadow-[0_28px_70px_rgba(0,0,0,0.52)]">
        <div className="flex flex-col items-center text-center">
          <span className="rounded-full bg-[#f06252]/12 px-3.5 py-1 text-[11px] font-bold tracking-widest uppercase text-[#e45141] dark:bg-[#f06252]/18 dark:text-[#ff7868]">
            Ready to Play
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#2b303b] md:text-3xl dark:text-[#f2f4f8]">
            Build Your Game Shelf
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Add your local Windows PC games or point Aurora Desk to your emulator ROM folders to populate your console carousel.
          </p>
        </div>

        {/* Three onboarding actions: add one, scan folders, or drag & drop. */}
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => openAddGameModal()}
            className="group flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#f06252]/50 hover:shadow-md dark:border-white/[0.08] dark:bg-[#1e222b] dark:hover:border-[#f06252]/50"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f06252]/12 text-[#e85343] dark:bg-[#f06252]/18 dark:text-[#ff7868]">
              <Plus className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-sm font-bold text-slate-800 group-hover:text-[#e04f3f] dark:text-slate-100 dark:group-hover:text-[#ff7868]">
              Add a Single Game
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Pick any .exe, .lnk, .bat, or ROM file and customize cover artwork & launch flags.
            </p>
          </button>

          <button
            type="button"
            onClick={() => openSettingsModal("folders")}
            className="group flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-sky-400/60 hover:shadow-md dark:border-white/[0.08] dark:bg-[#1e222b] dark:hover:border-sky-400/50"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:bg-sky-500/18 dark:text-sky-400">
              <FolderSearch className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-sm font-bold text-slate-800 group-hover:text-sky-600 dark:text-slate-100 dark:group-hover:text-sky-400">
              Scan Watched Folders
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Auto-discover PC games or ROM libraries for RetroArch, Dolphin, PCSX2, RPCS3, Xenia & Cemu.
            </p>
          </button>

          <div className="flex flex-col items-start rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-left dark:border-white/[0.14] dark:bg-[#151820]/75">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-200/75 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
              <Upload className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-sm font-bold text-slate-700 dark:text-slate-200">
              Drag & Drop Files
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Drop any .exe, shortcut, or ISO/ROM directly from Windows Explorer onto this window.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
