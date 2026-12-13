import React from "react";
import { Loader2 } from "lucide-react";
import { XeroStarIcon, XeroStartIcon, XeroTrophyIcon } from "@/components/ui";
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
  const openAchievementsForGame = useLibraryStore(
    (s) => s.openAchievementsForGame
  );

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
  const hasAchievementsLoaded =
    game.achievementStatus === "loaded" && game.achievementsTotal > 0;

  return (
    <div
      className={`relative z-20 mx-auto flex w-full max-w-2xl flex-col items-center px-6 text-center ${
        compact ? "py-2" : "pb-4 pt-1"
      }`}
    >
      {/* Title & metadata settle smoothly when focusing a new game */}
      <div key={game.id} className="xero-hud-swap flex w-full flex-col items-center">
        {/* Centered Bold Uppercase Title */}
        <div className="flex items-center justify-center gap-2.5">
          <h1
            className={`max-w-2xl truncate font-extrabold tracking-[0.04em] uppercase text-[#20242e] dark:text-[#f3f5f9] ${
              compact ? "text-xl" : "text-[28px] md:text-[34px] leading-tight"
            }`}
          >
            {game.title}
          </h1>
          {game.isFavorite && (
            <XeroStarIcon
              filled
              className="h-5 w-5 shrink-0 text-xero-accent"
            />
          )}
        </div>

        {/* Inline Metadata Row (omits noisy UNPLAYED text on 0-playtime entries) */}
        <div
          className={`flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold tracking-[0.12em] uppercase text-[#5c6475] dark:text-[#96a0b3] ${
            compact ? "mt-1.5" : "mt-2"
          }`}
        >
          <span className="text-[#2f3542] dark:text-[#d5dae6]">{platformLabel}</span>
          {game.playtimeSeconds > 0 ? (
            <>
              <span>·</span>
              <span>{formatPlaytime(game.playtimeSeconds)}</span>
            </>
          ) : game.releaseYear ? (
            <>
              <span>·</span>
              <span>{game.releaseYear}</span>
            </>
          ) : null}
          {game.lastPlayed && !compact && (
            <>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-semibold text-[#757e90] dark:text-[#8690a4]">
                Last {formatLastPlayed(game.lastPlayed)}
              </span>
            </>
          )}
          {hasAchievementsLoaded && (
            <>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <button
                type="button"
                onClick={() => openAchievementsForGame(game.id)}
                title="Open Achievements"
                className="inline-flex cursor-pointer items-center gap-1 tabular-nums transition-colors hover:text-xero-accent-text dark:hover:text-xero-accent-text-dark"
              >
                <XeroTrophyIcon className="h-3 w-3" />
                <span>
                  {game.achievementsUnlocked}/{game.achievementsTotal}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Primary call-to-action: chamfered hardware console Launch button. */}
      <button
        type="button"
        disabled={isStarting}
        onClick={() => void triggerLaunchWithEffect(game.id)}
        className={`xero-btn-primary inline-flex cursor-pointer items-center justify-center gap-2.5 font-extrabold tracking-[0.16em] uppercase text-xero-accent-fg disabled:opacity-80 ${
          compact
            ? "mt-2.5 h-9 px-7 text-[11px]"
            : "mt-4 h-10 px-8 text-[11.5px]"
        }`}
      >
        {isStarting ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>STARTING...</span>
          </>
        ) : (
          <>
            <XeroStartIcon className="h-3.5 w-3.5" />
            <span>LAUNCH</span>
          </>
        )}
      </button>
    </div>
  );
};
