import React, { useEffect, useRef, useState } from "react";
import { XeroChevronLeftIcon, XeroChevronRightIcon, XeroStarIcon } from "@/components/ui";
import { getGameTheme, getTitleMonogram, useArtworkUrl } from "@/lib/artwork";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";

interface AuroraCoverStripProps {
  games: GameRecord[];
}

const VISIBLE_RADIUS = 5;

const CoverArtSurface: React.FC<{
  game: GameRecord;
  coverUrl: string;
  onError: () => void;
}> = ({ game, coverUrl, onError }) => {
  const theme = getGameTheme(game.title, game.platform);
  const monogram = getTitleMonogram(game.title);

  if (coverUrl) {
    return (
      <img
        src={coverUrl}
        alt={game.title}
        onError={onError}
        loading="lazy"
        draggable={false}
        className="xero-hq-image h-full w-full object-cover"
      />
    );
  }

  return (
    <div
      style={{ background: theme.coverGradient }}
      className="flex h-full w-full flex-col justify-between p-3.5 text-white"
    >
      <div className="flex items-center justify-between border-b border-white/15 pb-1.5">
        <span
          className="truncate rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase"
          style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
        >
          {game.platform}
        </span>
        {game.releaseYear && (
          <span className="text-[9px] font-medium text-white/75">{game.releaseYear}</span>
        )}
      </div>
      <div className="my-auto flex items-center justify-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-md border border-white/20 bg-white/[0.08]">
          <span className="text-lg font-extrabold tracking-widest">{monogram}</span>
        </div>
      </div>
      <div className="line-clamp-2 text-xs font-bold leading-snug">{game.title}</div>
    </div>
  );
};

const AuroraCoverTile: React.FC<{
  game: GameRecord;
  isFocused: boolean;
  isLaunching: boolean;
}> = ({ game, isFocused, isLaunching }) => {
  const [imgError, setImgError] = useState(false);
  const loadedUrl = useArtworkUrl(game.coverPath);

  useEffect(() => {
    setImgError(false);
  }, [game.coverPath, loadedUrl]);

  const coverUrl = !imgError ? loadedUrl : "";

  return (
    <div className="relative flex w-full flex-col">
      {/* Main flat rectangular keep-case artwork tile */}
      <div
        className={`relative aspect-[2/3] w-full overflow-hidden rounded-[3px] transition-shadow duration-300 ${
          isFocused
            ? "ring-2 ring-xero-accent/90 shadow-[0_18px_48px_rgba(0,0,0,0.72),0_0_26px_color-mix(in_srgb,var(--xero-accent)_40%,transparent)]"
            : "ring-1 ring-white/25 shadow-[0_10px_28px_rgba(0,0,0,0.52)]"
        } ${isLaunching ? "animate-pulse" : ""}`}
      >
        <CoverArtSurface game={game} coverUrl={coverUrl} onError={() => setImgError(true)} />
        <div className="aurora-cover-sheen pointer-events-none absolute inset-0 opacity-30" />
        {game.isFavorite && (
          <div className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-[4px] bg-[#111318]/85 ring-1 ring-white/20">
            <XeroStarIcon filled className="h-3.5 w-3.5 text-xero-accent" />
          </div>
        )}
      </div>

      {/* Mirrored floor reflection underneath */}
      <div
        aria-hidden="true"
        className={`xero-aurora-reflection pointer-events-none mt-[2px] h-20 w-full overflow-hidden rounded-[3px] md:h-24 ${
          isFocused ? "opacity-65" : "opacity-45"
        }`}
      >
        <div className="aspect-[2/3] w-full origin-top -scale-y-100 translate-y-full">
          <CoverArtSurface game={game} coverUrl={coverUrl} onError={() => {}} />
        </div>
      </div>
    </div>
  );
};

/** Classic Aurora horizontal coverflow ribbon with floor mirror reflections and bottom HUD readout. */
export const AuroraCoverStrip: React.FC<AuroraCoverStripProps> = ({ games }) => {
  const focusedIndex = useLibraryStore((s) => s.focusedIndex);
  const setFocusedIndex = useLibraryStore((s) => s.setFocusedIndex);
  const moveFocus = useLibraryStore((s) => s.moveFocus);
  const triggerLaunchWithEffect = useLibraryStore((s) => s.triggerLaunchWithEffect);
  const launchingGameId = useLibraryStore((s) => s.launchingGameId);
  const openContextMenu = useLibraryStore((s) => s.openContextMenu);
  const closeContextMenu = useLibraryStore((s) => s.closeContextMenu);
  const activeGameId = useLibraryStore((s) => s.activeGameId);

  const clampedFocus =
    games.length === 0 ? 0 : Math.max(0, Math.min(focusedIndex, games.length - 1));

  const [animatedPos, setAnimatedPos] = useState(clampedFocus);
  const posRef = useRef(clampedFocus);
  const velRef = useRef(0);
  const targetRef = useRef(clampedFocus);
  const wheelAccumRef = useRef(0);

  useEffect(() => {
    targetRef.current = clampedFocus;
    if (activeGameId) {
      posRef.current = clampedFocus;
      velRef.current = 0;
      setAnimatedPos(clampedFocus);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const displacement = targetRef.current - posRef.current;
      const accel = displacement * 235 - velRef.current * 30;
      velRef.current += accel * dt;
      posRef.current += velRef.current * dt;

      if (Math.abs(displacement) < 0.0015 && Math.abs(velRef.current) < 0.004) {
        posRef.current = targetRef.current;
        velRef.current = 0;
        setAnimatedPos(targetRef.current);
        return;
      }
      setAnimatedPos(posRef.current);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [clampedFocus, activeGameId]);

  const handleWheel = (e: React.WheelEvent) => {
    closeContextMenu();
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    wheelAccumRef.current += dominant;
    if (Math.abs(wheelAccumRef.current) >= 48) {
      const steps = Math.trunc(wheelAccumRef.current / 48);
      wheelAccumRef.current -= steps * 48;
      moveFocus(steps);
    }
  };

  if (games.length === 0) return null;

  const centerIdx = Math.round(animatedPos);
  const startIdx = Math.max(0, centerIdx - VISIBLE_RADIUS);
  const endIdx = Math.min(games.length - 1, centerIdx + VISIBLE_RADIUS);
  const visibleItems = games
    .slice(startIdx, endIdx + 1)
    .map((game, i) => ({ game, index: startIdx + i }));
  const focusedGame = games[clampedFocus];

  return (
    <div
      onWheel={handleWheel}
      onClick={() => closeContextMenu()}
      className="group/stage relative flex w-full flex-1 flex-col items-center justify-center overflow-hidden select-none"
    >
      {games.length > 1 && clampedFocus > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            moveFocus(-1);
          }}
          className="xero-btn-secondary absolute top-1/2 left-5 z-30 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center border-white/15 bg-[#161826]/80 text-white opacity-0 transition-opacity group-hover/stage:opacity-100"
          title="Previous Game"
        >
          <XeroChevronLeftIcon className="h-4.5 w-4.5" />
        </button>
      )}
      {games.length > 1 && clampedFocus < games.length - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            moveFocus(1);
          }}
          className="xero-btn-secondary absolute top-1/2 right-5 z-30 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center border-white/15 bg-[#161826]/80 text-white opacity-0 transition-opacity group-hover/stage:opacity-100"
          title="Next Game"
        >
          <XeroChevronRightIcon className="h-4.5 w-4.5" />
        </button>
      )}

      {/* Horizontal Coverflow Ribbon + Reflections */}
      <div className="relative h-[370px] w-full [--aurora-first:204px] [--aurora-step:178px] md:h-[420px] md:[--aurora-first:232px] md:[--aurora-step:202px] 2xl:h-[470px] 2xl:[--aurora-first:264px] 2xl:[--aurora-step:228px]">
        {visibleItems.map(({ game, index }) => {
          const offset = index - animatedPos;
          const absOffset = Math.abs(offset);
          const focusBell = absOffset < 1 ? 0.5 * (1 + Math.cos(Math.PI * absOffset)) : 0;
          const isFocused = index === clampedFocus;
          const sign = offset >= 0 ? 1 : -1;
          const firstFactor = (sign * Math.min(1, absOffset)).toFixed(4);
          const stepFactor = (sign * Math.max(0, absOffset - 1)).toFixed(4);
          const scale = (1 + focusBell * 0.24).toFixed(4);
          const ty = (-focusBell * 8).toFixed(1);
          const opacity = Math.max(0, 1 - Math.max(0, absOffset - 4.1) * 0.85);
          const zIndex = Math.round(100 - absOffset * 10);

          return (
            <div
              key={game.id}
              style={{
                left: "50%",
                top: "52%",
                transform: `translate3d(calc(-50% + var(--aurora-first) * ${firstFactor} + var(--aurora-step) * ${stepFactor}), calc(-42% + ${ty}px), 0) scale(${scale})`,
                opacity,
                zIndex,
              }}
              onClick={(e) => {
                e.stopPropagation();
                closeContextMenu();
                if (isFocused) void triggerLaunchWithEffect(game.id);
                else setFocusedIndex(index);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openContextMenu(e.clientX, e.clientY, game.id);
              }}
              className="absolute w-[166px] cursor-pointer md:w-[188px] 2xl:w-[214px]"
            >
              <AuroraCoverTile
                game={game}
                isFocused={isFocused}
                isLaunching={launchingGameId === game.id}
              />
            </div>
          );
        })}
      </div>

      {/* Centered Game Title & Counter ("1 of N") */}
      <div
        key={focusedGame.id}
        className="xero-hud-swap relative z-20 -mt-2 flex max-w-2xl flex-col items-center px-6 pb-2 text-center"
      >
        <div className="flex items-center justify-center gap-2">
          <h1 className="max-w-2xl truncate text-[22px] font-medium tracking-tight text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)] md:text-[26px]">
            {focusedGame.title}
          </h1>
          {focusedGame.isFavorite && (
            <XeroStarIcon filled className="h-4.5 w-4.5 shrink-0 text-xero-accent" />
          )}
        </div>
        <div className="mt-0.5 text-xs font-medium tracking-wide text-white/65 tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]">
          {clampedFocus + 1} of {games.length}
        </div>
      </div>
    </div>
  );
};
