import React from "react";
import { useLibraryStore } from "@/store/useLibraryStore";

/**
 * Full-screen "Now Playing" cover shown while a game/emulator is running.
 *
 * The app suspends controller polling and animations in the background to keep
 * CPU/GPU usage low; this overlay tells the user why the UI is idle.
 */
export const ActiveSessionOverlay: React.FC = () => {
  const activeGameId = useLibraryStore((s) => s.activeGameId);
  const games = useLibraryStore((s) => s.games);

  if (!activeGameId) return null;
  const activeGame = games.find((g) => g.id === activeGameId);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f4f5f7]/96 px-6 text-center dark:bg-[#111318]/96">
      <div className="text-[11px] font-bold tracking-[0.2em] uppercase text-xero-accent-text dark:text-xero-accent-text-dark">
        Now Playing
      </div>
      <h2 className="mt-1.5 text-2xl font-extrabold uppercase tracking-tight text-slate-900 dark:text-white">
        {activeGame?.title ?? "Game Session Active"}
      </h2>
      <p className="mt-2 max-w-md text-xs text-slate-500 dark:text-slate-400">
        Animations and controller polling paused while playing.
      </p>
    </div>
  );
};
