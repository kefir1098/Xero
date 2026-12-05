import React from "react";
import { Gamepad2 } from "lucide-react";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#f6f7f9]/88 backdrop-blur-md">
      <div className="flex max-w-md flex-col items-center rounded-3xl border border-white bg-white/95 px-8 py-7 text-center shadow-[0_24px_60px_rgba(15,23,42,0.14)]">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f06252]/12 text-[#eb5747]">
          <Gamepad2 className="h-6 w-6" />
        </div>
        <div className="mt-3 text-[11px] font-bold tracking-[0.2em] uppercase text-[#e45141]">
          Now Playing
        </div>
        <h2 className="mt-1 text-xl font-extrabold uppercase tracking-tight text-slate-900">
          {activeGame?.title ?? "Game Session Active"}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Aurora Desk animations and controller polling are suspended to keep CPU & GPU usage near zero. Playtime will be recorded automatically when you exit the game.
        </p>
      </div>
    </div>
  );
};
