import React from "react";
import { Loader2, Play, Star } from "lucide-react";
import { formatLastPlayed, formatPlaytime } from "@/lib/artwork";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";

interface FocusedGameHudProps {
  /** Game currently centered/selected in the carousel or grid. */
  game: GameRecord | null;
  /** Smaller variant used by the grid view. */
  compact?: boolean;
}

/**
 * Title, metadata badges, and big Launch button for the focused game.
 * Sits above the 3D shelf in carousel mode.
 */
export const FocusedGameHud: React.FC<FocusedGameHudProps> = ({
  game,
  compact = false,
}) => {
  const emulators = useLibraryStore((s) => s.emulators);
  const triggerLaunchWithEffect = useLibraryStore((s) => s.triggerLaunchWithEffect);
  const launchingGameId = useLibraryStore((s) => s.launchingGameId);

  if (!game) return null;

  const emulator = game.emulatorId
    ? emulators.find((e) => e.id === game.emulatorId) ?? null
    : null;

  // Show the emulator name next to the platform when one is assigned.
  const platformLabel = emulator
    ? `${game.platform} • ${emulator.name}`
    : game.platform;

  // Disables/spins the Launch button while this game is starting.
  const isStarting = launchingGameId === game.id;

  return (
    <div
      className={`relative z-20 mx-auto flex w-full max-w-2xl flex-col items-center px-6 text-center ${
        compact ? "py-2" : "pb-4 pt-1"
      }`}
    >
      {/* Centered Bold Uppercase Title */}
      <div className="flex items-center justify-center gap-2.5">
        <h1
          className={`max-w-2xl truncate font-extrabold tracking-[0.04em] uppercase text-[#262b36] drop-shadow-[0_1px_0_rgba(255,255,255,0.8)] dark:text-[#f3f5f9] dark:drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] ${
            compact ? "text-xl" : "text-[28px] md:text-[34px] leading-tight"
          }`}
        >
          {game.title}
        </h1>
        {game.isFavorite && (
          <Star className="h-5 w-5 shrink-0 fill-amber-400 text-amber-400 drop-shadow-xs" />
        )}
      </div>

      {/* Crisp Metadata Badge Row ('PC • 14 HRS PLAYED') */}
      {/* Extra top margin keeps the title anchored under the scrubber while
          pushing the badges + LAUNCH further down. */}
      <div
        className={`flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold tracking-[0.12em] uppercase text-[#666f80] dark:text-[#96a0b3] ${
          compact ? "mt-1.5" : "mt-5"
        }`}
      >
        <span className="rounded-md bg-white/75 px-2 py-0.5 text-[#3c4352] shadow-2xs ring-1 ring-black/[0.06] dark:bg-white/[0.08] dark:text-[#e2e6f0] dark:ring-white/[0.10]">
          {platformLabel}
        </span>
        <span>•</span>
        <span>{formatPlaytime(game.playtimeSeconds)}</span>
        {game.lastPlayed && !compact && (
          <>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="font-semibold text-[#7b8496] dark:text-[#8690a4]">
              Last {formatLastPlayed(game.lastPlayed)}
            </span>
          </>
        )}
      </div>

      {/* Primary call-to-action: launch (or show a spinner while starting). */}
      <button
        type="button"
        disabled={isStarting}
        onClick={() => void triggerLaunchWithEffect(game.id)}
        className={`group inline-flex items-center justify-center gap-2 rounded-full bg-[#ee5a4a] font-extrabold tracking-[0.15em] uppercase text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),inset_0_-2px_0_rgba(0,0,0,0.12),0_1px_2px_rgba(15,23,42,0.18),0_4px_10px_-2px_rgba(15,23,42,0.20)] transition-all hover:-translate-y-0.5 hover:bg-[#e65141] active:translate-y-0 active:scale-[0.99] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-1px_0_rgba(0,0,0,0.10),0_1px_1px_rgba(15,23,42,0.16)] disabled:opacity-90 ${
          compact
            ? "mt-2.5 h-9 px-8 text-[11px]"
            : "mt-4 h-11 px-11 text-[12px]"
        }`}
      >
        {isStarting ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>STARTING...</span>
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5 fill-white transition-transform group-hover:scale-110" />
            <span>LAUNCH</span>
          </>
        )}
      </button>
    </div>
  );
};
