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
        <div className="max-w-md rounded-3xl border border-white bg-white/85 p-8 shadow-[0_20px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl">
          <h2 className="text-lg font-extrabold uppercase tracking-wide text-slate-800">
            No Matching Titles
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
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
      <div className="w-full max-w-3xl rounded-3xl border border-white bg-white/82 p-8 shadow-[0_24px_60px_rgba(15,23,42,0.09)] backdrop-blur-2xl md:p-10">
        <div className="flex flex-col items-center text-center">
          <span className="rounded-full bg-[#f06252]/12 px-3.5 py-1 text-[11px] font-bold tracking-widest uppercase text-[#e45141]">
            Ready to Play
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#2b303b] md:text-3xl">
            Build Your Game Shelf
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-500">
            Add your local Windows PC games or point Aurora Desk to your emulator ROM folders to populate your console carousel.
          </p>
        </div>

        {/* Three onboarding actions: add one, scan folders, or drag & drop. */}
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => openAddGameModal()}
            className="group flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#f06252]/50 hover:shadow-md"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f06252]/12 text-[#e85343]">
              <Plus className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-sm font-bold text-slate-800 group-hover:text-[#e04f3f]">
              Add a Single Game
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Pick any .exe, .lnk, .bat, or ROM file and customize cover artwork & launch flags.
            </p>
          </button>

          <button
            type="button"
            onClick={() => openSettingsModal("folders")}
            className="group flex flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-sky-400/60 hover:shadow-md"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600">
              <FolderSearch className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-sm font-bold text-slate-800 group-hover:text-sky-600">
              Scan Watched Folders
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Auto-discover PC games or ROM libraries for RetroArch, Dolphin, PCSX2, RPCS3, Xenia & Cemu.
            </p>
          </button>

          <div className="flex flex-col items-start rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-left">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-200/75 text-slate-600">
              <Upload className="h-5 w-5" />
            </div>
            <h3 className="mt-3.5 text-sm font-bold text-slate-700">
              Drag & Drop Files
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Drop any .exe, shortcut, or ISO/ROM directly from Windows Explorer onto this window.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
