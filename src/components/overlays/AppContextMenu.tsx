import React from "react";

import {
  XeroEditIcon,
  XeroFolderIcon,
  XeroImageIcon,
  XeroInfoIcon,
  XeroStarIcon,
  XeroStartIcon,
  XeroTrashIcon,
} from "@/components/ui";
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
        left: Math.max(12, Math.min(contextMenu.x, window.innerWidth - 220)),
        top: Math.max(12, Math.min(contextMenu.y, window.innerHeight - 280)),
      }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-52 overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.14)] dark:border-white/[0.08] dark:bg-[#14171e] dark:shadow-[0_14px_36px_rgba(0,0,0,0.58)]"
    >
      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void useLibraryStore.getState().triggerLaunchWithEffect(contextGame.id);
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-xs font-bold text-xero-accent-text hover:bg-xero-accent/10 dark:text-xero-accent-text-dark dark:hover:bg-xero-accent/16"
      >
        <XeroStartIcon className="h-3.5 w-3.5" />
        <span>Launch Game</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          useLibraryStore.getState().setDetailsOpen(true);
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <XeroInfoIcon className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        <span>Quick Details</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void useLibraryStore.getState().toggleFavorite(contextGame.id);
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <XeroStarIcon
          filled={contextGame.isFavorite}
          className={`h-3.5 w-3.5 ${
            contextGame.isFavorite
              ? "text-xero-accent"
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
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <XeroImageIcon className="h-3.5 w-3.5 text-xero-accent" />
        <span>Auto-Find Cover Art</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          useLibraryStore.getState().openEditGameModal(contextGame);
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <XeroEditIcon className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        <span>Edit Metadata</span>
      </button>

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void api.openContainingFolder(contextGame.executablePath);
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.07]"
      >
        <XeroFolderIcon className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
        <span>Open Containing Folder</span>
      </button>

      <div className="my-1 h-px bg-slate-200/80 dark:bg-white/[0.08]" />

      <button
        type="button"
        onClick={() => {
          closeContextMenu();
          void useLibraryStore.getState().removeGame(contextGame.id);
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/14"
      >
        <XeroTrashIcon className="h-3.5 w-3.5" />
        <span>Remove from Library</span>
      </button>
    </div>
  );
};
