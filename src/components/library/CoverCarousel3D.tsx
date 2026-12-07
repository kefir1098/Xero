import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";
import { CoverCard } from "@/components/library/CoverCard";

interface CoverCarousel3DProps {
  /** Already filtered/sorted games to place on the shelf. */
  games: GameRecord[];
}

/** Only render this many cards either side of the focused one. */
const VISIBLE_RADIUS = 4;

/**
 * 3D "shelf" carousel.
 *
 * Cards are absolutely positioned in 3D space around the focused game. A small
 * spring integrator animates `animatedPos` toward the store's `focusedIndex`,
 * which produces the smooth slide when navigating with keys/gamepad/wheel.
 */
export const CoverCarousel3D: React.FC<CoverCarousel3DProps> = ({ games }) => {
  const focusedIndex = useLibraryStore((s) => s.focusedIndex);
  const setFocusedIndex = useLibraryStore((s) => s.setFocusedIndex);
  const moveFocus = useLibraryStore((s) => s.moveFocus);
  const triggerLaunchWithEffect = useLibraryStore((s) => s.triggerLaunchWithEffect);
  const launchingGameId = useLibraryStore((s) => s.launchingGameId);
  const openContextMenu = useLibraryStore((s) => s.openContextMenu);
  const closeContextMenu = useLibraryStore((s) => s.closeContextMenu);
  const activeGameId = useLibraryStore((s) => s.activeGameId);

  // Keep the index inside the list even if the store value is stale.
  const clampedFocus =
    games.length === 0 ? 0 : Math.max(0, Math.min(focusedIndex, games.length - 1));

  // `animatedPos` is the fractional position used to lay out the shelf;
  // it lags `focusedIndex` for the spring animation.
  const [animatedPos, setAnimatedPos] = useState<number>(clampedFocus);
  // Cursor-driven tilt for the focused case.
  const [hoverOrbit, setHoverOrbit] = useState<{ rx: number; ry: number } | null>(
    null
  );
  // Spring state (kept in refs so the animation loop doesn't re-render each frame).
  const posRef = useRef<number>(clampedFocus);
  const velRef = useRef<number>(0);
  const targetRef = useRef<number>(clampedFocus);
  // Accumulates trackpad deltas until they cross one "step".
  const wheelAccumRef = useRef<number>(0);
  // Thin library scrubber track + whether the pointer is currently dragging it.
  const scrubRef = useRef<HTMLDivElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  // Critically-damped-ish spring: accelerate toward the target, apply damping,
  // and stop once movement is negligible.
  useEffect(() => {
    setHoverOrbit(null);
    targetRef.current = clampedFocus;
    // While a game is running, skip animation work entirely.
    if (activeGameId) {
      posRef.current = clampedFocus;
      velRef.current = 0;
      setAnimatedPos(clampedFocus);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      // Clamp dt so a slow frame can't blow up the integration.
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const target = targetRef.current;
      const displacement = target - posRef.current;

      const stiffness = 235;
      const damping = 30;
      const accel = displacement * stiffness - velRef.current * damping;

      velRef.current += accel * dt;
      posRef.current += velRef.current * dt;

      // Close enough: snap to the target and stop the loop.
      if (Math.abs(displacement) < 0.0015 && Math.abs(velRef.current) < 0.004) {
        posRef.current = target;
        velRef.current = 0;
        setAnimatedPos(target);
        return;
      }

      setAnimatedPos(posRef.current);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [clampedFocus, activeGameId]);

  // Mouse wheel / trackpad scroll moves focus one step per ~48px.
  const handleWheel = (e: React.WheelEvent) => {
    closeContextMenu();
    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    wheelAccumRef.current += dominant;
    const threshold = 48;
    if (Math.abs(wheelAccumRef.current) >= threshold) {
      const steps = Math.trunc(wheelAccumRef.current / threshold);
      wheelAccumRef.current -= steps * threshold;
      moveFocus(steps);
    }
  };

  // ---- Scrubber -----------------------------------------------------------
  // Maps a pointer X position over the track directly to a game index.
  const scrubToClientX = (clientX: number) => {
    const track = scrubRef.current;
    if (!track || games.length < 2) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;

    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const index = Math.round(ratio * (games.length - 1));
    if (index !== clampedFocus) setFocusedIndex(index);
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (games.length < 2) return;
    e.preventDefault();
    e.stopPropagation();
    setIsScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubToClientX(e.clientX);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    scrubToClientX(e.clientX);
  };

  const endScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    setIsScrubbing(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  if (games.length === 0) return null;

  // Cull to the cards near the center to keep the DOM small.
  const centerIdx = Math.round(animatedPos);
  const startIdx = Math.max(0, centerIdx - VISIBLE_RADIUS);
  const endIdx = Math.min(games.length - 1, centerIdx + VISIBLE_RADIUS);

  const visibleItems: { game: GameRecord; index: number }[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    visibleItems.push({ game: games[i], index: i });
  }

  // Scrubber fill/thumb position: 0% at the first game, 100% at the last.
  const scrubPct = games.length > 1 ? (clampedFocus / (games.length - 1)) * 100 : 0;

  return (
    <div
      onWheel={handleWheel}
      onClick={() => closeContextMenu()}
      className="group/stage aurora-stage-3d relative flex w-full flex-col items-center justify-center overflow-hidden select-none"
    >
      {/* Hover-revealed previous/next chevrons. */}
      {games.length > 1 && clampedFocus > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            moveFocus(-1);
          }}
          className="absolute top-1/2 left-6 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-white/85 text-slate-600 opacity-0 shadow-[0_8px_24px_rgba(15,23,42,0.10)] backdrop-blur-md transition-all group-hover/stage:opacity-100 hover:scale-105 hover:bg-white hover:text-slate-900 dark:border-white/[0.10] dark:bg-[#1c2029]/90 dark:text-slate-300 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] dark:hover:bg-[#252a36] dark:hover:text-white"
          title="Previous Game"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      {games.length > 1 && clampedFocus < games.length - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            moveFocus(1);
          }}
          className="absolute top-1/2 right-6 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-white/85 text-slate-600 opacity-0 shadow-[0_8px_24px_rgba(15,23,42,0.10)] backdrop-blur-md transition-all group-hover/stage:opacity-100 hover:scale-105 hover:bg-white hover:text-slate-900 dark:border-white/[0.10] dark:bg-[#1c2029]/90 dark:text-slate-300 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] dark:hover:bg-[#252a36] dark:hover:text-white"
          title="Next Game"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {/* 3D stage: each card is positioned/sized by its distance from center. */}
      <div className="aurora-preserve-3d relative h-[360px] w-full [--spread-first:285px] [--spread-step:216px] md:h-[400px] md:[--spread-first:314px] md:[--spread-step:238px] 2xl:h-[455px] 2xl:[--spread-first:364px] 2xl:[--spread-step:274px]">
        {visibleItems.map(({ game, index }) => {
          const offset = index - animatedPos;
          const absOffset = Math.abs(offset);

          // Smooth cosine focus bell curve (1 at center, 0 at ±1 and beyond)
          const focusBell =
            absOffset < 1 ? 0.5 * (1 + Math.cos(Math.PI * absOffset)) : 0;

          const isFocused = index === clampedFocus;
          const showDisc = isFocused && absOffset < 0.42;
          const isLaunching = launchingGameId === game.id;

          // Horizontal spread scales responsively with card width (`--spread-*`)
          // so 2xl/fullscreen cases keep the same disc breathing room as windowed.
          const spreadSign = offset >= 0 ? 1 : -1;
          const pull = Math.min(1, absOffset);
          const firstFactor = (spreadSign * pull).toFixed(4);
          const stepFactor = (spreadSign * Math.max(0, absOffset - 1)).toFixed(4);

          const ty = -focusBell * 6;
          // Focused card sits centered at Z = 0, scale = 1.0, and +14° showcase angle so the 3D spine & disc read cleanly.
          const tz = -(1 - focusBell) * 64 - Math.max(0, absOffset - 1) * 26;

          // True mirrored rotation: left-side cases are the same showcase angle
          // with the opposite sign, so their inner (right) spine faces the camera
          // exactly like the right-side cases' inner (left) spine does.
          // Use the logical side (not the fractional offset) so the spring's
          // tiny overshoot can't flip the centered card back and forth.
          const isLeftOfCenter = index < clampedFocus;
          const sideSign = isLeftOfCenter ? -1 : 1;
          const ry = sideSign * (14 + Math.min(1, absOffset) * 8);
          const rx = focusBell * 1.5;

          // Focused card is full size; neighbors shrink to 85%.
          const baseScale = 0.85 + focusBell * 0.15;
          const scale = isLaunching ? baseScale * 1.04 : baseScale;
          const opacity = Math.max(0, 1 - Math.max(0, absOffset - 3.15) * 0.8);
          const zIndex = Math.round(100 - absOffset * 15);

          const orbitTransform =
            isFocused && hoverOrbit
              ? `rotateX(${hoverOrbit.rx.toFixed(2)}deg) rotateY(${hoverOrbit.ry.toFixed(2)}deg)`
              : "rotateX(0deg) rotateY(0deg)";

          return (
            <div
              key={game.id}
              style={{
                left: "50%",
                top: "50%",
                transform: `translate3d(calc(-50% + var(--spread-first) * ${firstFactor} + var(--spread-step) * ${stepFactor}), calc(-50% + ${ty.toFixed(
                  1
                )}px), ${tz.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(
                  2
                )}deg) scale(${scale.toFixed(3)})`,
                opacity,
                zIndex,
              }}
              onMouseMove={(e) => {
                // Cursor over the focused card adds a subtle 3D tilt.
                if (!isFocused) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = (e.clientX - rect.left) / rect.width - 0.5;
                const ny = (e.clientY - rect.top) / rect.height - 0.5;
                setHoverOrbit({
                  ry: nx * 10,
                  rx: -ny * 8,
                });
              }}
              onMouseLeave={() => {
                if (isFocused) setHoverOrbit(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                closeContextMenu();
                // Click focuses a side card; clicking the center card launches.
                if (isFocused) {
                  void triggerLaunchWithEffect(game.id);
                } else {
                  setFocusedIndex(index);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openContextMenu(e.clientX, e.clientY, game.id);
              }}
              className="xero-crisp-3d aurora-preserve-3d absolute w-[216px] cursor-pointer md:w-[238px] 2xl:w-[272px]"
            >
              <div
                style={{
                  transform: orbitTransform,
                  transition: hoverOrbit
                    ? "transform 90ms ease-out"
                    : "transform 340ms cubic-bezier(0.16, 1, 0.3, 1)",
                }}
                className="aurora-preserve-3d w-full"
              >
                <CoverCard
                  game={game}
                  isFocused={isFocused}
                  variant="case3d"
                  showDisc={showDisc}
                  isSpinningFast={isLaunching}
                  mirrored={isLeftOfCenter}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Counter + thin scrubber: click or drag to move across the whole list. */}
      {games.length > 1 && (
        <div className="relative z-20 mt-1 flex w-[260px] max-w-[70%] flex-col items-center gap-1.5 md:w-[320px]">
          {/* 1-based position out of the total (e.g. 4 / 7) with high-contrast pill backing. */}
          <div className="inline-flex items-center rounded-full bg-white/88 px-2.5 py-0.5 text-[12px] tracking-[0.12em] tabular-nums shadow-[0_1px_3px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.09] backdrop-blur-xs dark:bg-[#1c2029]/90 dark:shadow-[0_2px_6px_rgba(0,0,0,0.4)] dark:ring-white/[0.10]">
            <span className="font-extrabold text-[#171c26] dark:text-[#f3f5f9]">{clampedFocus + 1}</span>
            <span className="mx-1.5 font-semibold text-[#687285] dark:text-[#7c8698]">/</span>
            <span className="font-bold text-[#333b4a] dark:text-[#bcc4d4]">{games.length}</span>
          </div>

          <div
            ref={scrubRef}
            role="slider"
            aria-label="Browse library"
            aria-valuemin={1}
            aria-valuemax={games.length}
            aria-valuenow={clampedFocus + 1}
            tabIndex={0}
            onPointerDown={handleScrubPointerDown}
            onPointerMove={handleScrubPointerMove}
            onPointerUp={endScrub}
            onPointerCancel={endScrub}
            className="group/scrub relative flex h-4 w-full cursor-pointer touch-none items-center"
          >
            {/* Slim track with coral fill up to the focused game. */}
            <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-slate-900/[0.14] dark:bg-white/[0.14]">
              <div
                className="h-full rounded-full bg-[#eb5747] transition-[width] duration-150"
                style={{ width: `${scrubPct}%` }}
              />
            </div>
            {/* Thumb appears on hover / while dragging. */}
            <div
              className={`pointer-events-none absolute top-1/2 z-10 h-2.5 w-2.5 rounded-full bg-[#eb5747] shadow-[0_0_0_3px_rgba(255,255,255,0.7)] transition-opacity duration-150 dark:shadow-[0_0_0_3px_rgba(24,27,34,0.85)] ${
                isScrubbing ? "opacity-100" : "opacity-0 group-hover/scrub:opacity-100"
              }`}
              style={{ left: `${scrubPct}%`, transform: "translate(-50%, -50%)" }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
