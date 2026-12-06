import React from "react";
import {
  Edit3,
  FolderOpen,
  Info,
  Play,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";

import { api } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";

/** Right-click context menu shown for a focused game cover. */
export const AppContextMenu: React.FC = () => {
  const contextMenu = useLibraryStore((s) => s.contextMenu);
  const closeContextMenu = useLibraryStore((s) => s.closeContextMenu);
  const games = useLibraryStore((s) => s.games);

  const contextGame = contextMenu
    ? games.find((g) => g.id === contextMenu.gameId) ?? null
    : null;

  if (!contextMenu || !contextGame) return null;

  return (
    <div
      style={{
        left: Math.min(contextMenu.x, window.innerWidth - 220),
        top: Math.min(contextMenu.y, window.innerHeight - 230),
      }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-52 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-[0_18px_40px_rgba(15,23,42,0.16)] backdrop-blur-xl dark:border-white/[0.10] dark:bg-[#191d25]/96 dark:shadow-[0_22px_50px_rgba(0,0,0,0.62)]"
    >
      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void useLibraryStore.getState().triggerLaunchWithEffect(contextGame.id);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#df4d3d] hover:bg-[#f06252]/10 dark:text-[#ff7868] dark:hover:bg-[#f06252]/16"
      >
        <Play className="h-3.5 w-3.5 fill-current" />
        <span>Launch Game</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          useLibraryStore.getState().setDetailsOpen(true);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <Info className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        <span>Quick Details</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void useLibraryStore.getState().toggleFavorite(contextGame.id);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <Star
          className={`h-3.5 w-3.5 ${
            contextGame.isFavorite
              ? "fill-amber-400 text-amber-400"
              : "text-slate-400 dark:text-slate-500"
          }`}
        />
        <span>{contextGame.isFavorite ? "Unfavorite" : "Add to Favorites"}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          useLibraryStore
            .getState()
            .requestCoverLookup([contextGame], "manual", true);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <Sparkles className="h-3.5 w-3.5 text-[#eb5747]" />
        <span>Auto-Find Cover Art</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          useLibraryStore.getState().openEditGameModal(contextGame);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <Edit3 className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        <span>Edit Metadata</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void api.openContainingFolder(contextGame.executablePath);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <FolderOpen className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        <span>Open Containing Folder</span>
      </button>

      <div className="my-1 h-px bg-slate-200/80 dark:bg-white/[0.08]" />

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void useLibraryStore.getState().removeGame(contextGame.id);
        }}
        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/14"
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>Remove from Library</span>
      </button>
    </div>
  );
};
