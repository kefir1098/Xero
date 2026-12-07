import React, { useEffect, useId, useState } from "react";
import { Star } from "lucide-react";
import { getGameTheme, getTitleMonogram, useArtworkUrl } from "@/lib/artwork";
import type { GameRecord } from "@/types/models";

interface CoverCardProps {
  game: GameRecord;
  /** Larger/brighter styling when this is the selected game. */
  isFocused: boolean;
  /** `flat` = simple artwork tile; `case3d` = extruded keep-case + disc. */
  variant?: "flat" | "case3d";
  /** Slide the disc out of the case (hover/focus). */
  showDisc?: boolean;
  /** Omit the protruding optical disc entirely (e.g. in dense Grid layouts). */
  hideDisc?: boolean;
  /** Spin the disc very fast while the game is launching. */
  isSpinningFast?: boolean;
  /**
   * Mirror the case's 3D geometry horizontally (spine on the right edge) for
   * left-side carousel cards, so both sides of the shelf look identical.
   * The front artwork is NOT mirrored.
   */
  mirrored?: boolean;
}

/** Thickness of the simulated plastic game case in CSS pixels. */
const CASE_DEPTH_PX = 16;
const HALF_DEPTH_PX = CASE_DEPTH_PX / 2;

/**
 * Game cover artwork.
 *
 * Used in three places:
 * - `flat`    → details drawer, achievements list, small thumbnails
 * - `case3d`  → carousel/grid, with spine, case caps, glare, and optional disc
 *
 * If the cover image is missing or fails to load, a generated gradient tile
 * with the title monogram is shown instead.
 */
export const CoverCard: React.FC<CoverCardProps> = ({
  game,
  isFocused,
  variant = "flat",
  showDisc = false,
  hideDisc = false,
  isSpinningFast = false,
  mirrored = false,
}) => {
  const [imgError, setImgError] = useState(false);
  // Cursor-relative glare position (percentages) for the glossy case finish.
  const [glare, setGlare] = useState<{ gx: number; gy: number } | null>(null);
  const loadedUrl = useArtworkUrl(game.coverPath);
  // Unique SVG ids so multiple discs don't share masks/gradients.
  const svgUid = useId().replace(/:/g, "");

  // Retry the artwork whenever the path changes (e.g. after auto-find).
  useEffect(() => {
    setImgError(false);
  }, [game.coverPath, loadedUrl]);

  // Glare only follows the cursor while this card is focused.
  useEffect(() => {
    if (!isFocused) setGlare(null);
  }, [isFocused]);

  const coverUrl = !imgError ? loadedUrl : "";
  // Deterministic colors derived from title/platform (no artwork needed).
  const theme = getGameTheme(game.title, game.platform);
  const monogram = getTitleMonogram(game.title);

  // Shared inner artwork: real cover image, or a styled fallback tile.
  const renderArtworkSurface = () => (
    <>
      {!coverUrl ? (
        <div className="flex h-full w-full flex-col justify-between p-4 text-white">
          <div className="flex items-center justify-between border-b border-white/15 pb-2">
            <span
              className="truncate rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase"
              style={{
                backgroundColor: theme.badgeBg,
                color: theme.badgeText,
              }}
            >
              {game.platform}
            </span>
            {game.releaseYear && (
              <span className="text-[10px] font-medium text-white/70">
                {game.releaseYear}
              </span>
            )}
          </div>

          <div className="relative my-auto flex items-center justify-center py-4">
            <div
              className="flex h-20 w-20 items-center justify-center rounded-2xl border border-white/20 bg-white/[0.08] backdrop-blur-xs"
              style={{
                boxShadow: `0 0 36px -6px ${theme.accent}88`,
              }}
            >
              <span className="text-2xl font-extrabold tracking-widest text-white">
                {monogram}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            {game.genre && (
              <div className="truncate text-[10px] font-medium tracking-wider uppercase text-white/65">
                {game.genre}
              </div>
            )}
            <div className="line-clamp-3 text-sm font-bold leading-snug text-white">
              {game.title}
            </div>
          </div>
        </div>
      ) : (
        <img
          src={coverUrl}
          alt={game.title}
          onError={() => setImgError(true)}
          loading="lazy"
          draggable={false}
          className="xero-hq-image h-full w-full object-cover"
        />
      )}
    </>
  );

  // Flat variant: simple rounded artwork tile used outside the 3D shelf.
  if (variant === "flat") {
    return (
      <div
        style={{ background: theme.coverGradient }}
        className="relative aspect-[2/3] w-full overflow-hidden rounded-[12px] ring-1 ring-black/[0.08] shadow-[0_10px_24px_-8px_rgba(15,23,42,0.22)]"
      >
        {renderArtworkSurface()}
        <div className="aurora-cover-sheen pointer-events-none absolute inset-0 opacity-50" />
        {game.isFavorite && (
          <div className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-black/55 ring-1 ring-white/30">
            <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
          </div>
        )}
      </div>
    );
  }

  // Map the cursor position to a 0-100% glare origin.
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isFocused) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const gx = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const gy = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setGlare({ gx, gy });
  };

  // Short platform tag printed on the 3D spine (e.g. "PLAYST").
  const shortPlatform =
    game.platform.length > 6
      ? game.platform.slice(0, 4).toUpperCase()
      : game.platform.toUpperCase();

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setGlare(null)}
      className="aurora-preserve-3d relative aspect-[2/3] w-full"
    >
      {/* Soft Studio Contact Shadow directly under the 3D Case */}
      <div
        aria-hidden
        style={{
          transform: `translate3d(${showDisc ? "10%" : "0%"}, 18px, -24px)`,
        }}
        className={`pointer-events-none absolute -bottom-3 inset-x-3 h-7 rounded-full blur-xl transition-all duration-500 ${
          isFocused
            ? "bg-slate-900/32 dark:bg-black/68"
            : "bg-slate-900/18 dark:bg-black/48"
        }`}
      />

      {/* 1. BACK POLYCARBONATE KEEP-CASE SHELL (exact inset-0 so corners align 1:1 with spine & front) */}
      <div
        aria-hidden
        style={{
          transform: `translateZ(-${HALF_DEPTH_PX}px)`,
        }}
        className={`xero-crisp-3d pointer-events-none absolute inset-0 bg-gradient-to-br from-[#2b3240] via-[#1c212b] to-[#12161d] shadow-[0_20px_42px_-12px_rgba(15,23,42,0.38)] ${
          mirrored
            ? "rounded-l-[11px] rounded-r-[3px]"
            : "rounded-l-[3px] rounded-r-[11px]"
        }`}
      />

      {/* 2. TOP & BOTTOM POLYCARBONATE CASE CAPS (closes the 3D box seamlessly with zero corner notches) */}
      <div
        aria-hidden
        style={{
          height: `${CASE_DEPTH_PX}px`,
          top: `-${HALF_DEPTH_PX}px`,
          transform: "rotateX(90deg)",
        }}
        className={`xero-crisp-3d pointer-events-none absolute inset-x-0 bg-gradient-to-b from-[#3b4454] to-[#232935] ${
          mirrored
            ? "rounded-l-[8px] rounded-r-[2px]"
            : "rounded-l-[2px] rounded-r-[8px]"
        }`}
      />
      <div
        aria-hidden
        style={{
          height: `${CASE_DEPTH_PX}px`,
          bottom: `-${HALF_DEPTH_PX}px`,
          transform: "rotateX(-90deg)",
        }}
        className={`xero-crisp-3d pointer-events-none absolute inset-x-0 bg-gradient-to-b from-[#1e232e] to-[#141820] ${
          mirrored
            ? "rounded-l-[8px] rounded-r-[2px]"
            : "rounded-l-[2px] rounded-r-[8px]"
        }`}
      />

      {/* 3. ULTRA-CRISP VECTOR-MASKED 3D OPTICAL GAME DISC (Z = 0px, emerges out right edge of case) */}
      {!hideDisc && (
      <div
        aria-hidden
        style={{
          transform: showDisc
            ? "translate3d(42%, -50%, 0px)"
            : "translate3d(2%, -50%, 0px)",
          transition: "transform 560ms cubic-bezier(0.16, 1, 0.3, 1)",
        }}
        className="pointer-events-none absolute top-1/2 right-1 aspect-square w-[84%] drop-shadow-[0_12px_22px_rgba(15,23,42,0.28)]"
      >
        <div
          className={`relative h-full w-full ${
            isSpinningFast
              ? "xero-disc-spin-fast"
              : showDisc
                ? "xero-disc-spin-idle"
                : ""
          }`}
        >
          <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
            <defs>
              <mask id={`disc-hole-${svgUid}`}>
                <rect width="200" height="200" fill="white" />
                <circle cx="100" cy="100" r="21" fill="black" />
              </mask>
              <clipPath id={`disc-outer-${svgUid}`}>
                <circle cx="100" cy="100" r="97" />
              </clipPath>
              <linearGradient
                id={`disc-sheen-${svgUid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="rgba(255,255,255,0.48)" />
                <stop offset="28%" stopColor="rgba(125,211,252,0.24)" />
                <stop offset="50%" stopColor="rgba(255,255,255,0.02)" />
                <stop offset="74%" stopColor="rgba(244,114,182,0.22)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.42)" />
              </linearGradient>
            </defs>

            <g mask={`url(#disc-hole-${svgUid})`}>
              <circle cx="100" cy="100" r="97" fill="#1e2430" />

              {coverUrl && (
                <image
                  href={coverUrl}
                  x="0"
                  y="0"
                  width="200"
                  height="200"
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#disc-outer-${svgUid})`}
                />
              )}

              <circle
                cx="100"
                cy="100"
                r="97"
                fill={`url(#disc-sheen-${svgUid})`}
              />

              <circle
                cx="100"
                cy="100"
                r="34"
                fill="rgba(241, 245, 249, 0.34)"
                stroke="rgba(255, 255, 255, 0.72)"
                strokeWidth="1.5"
              />
              <circle
                cx="100"
                cy="100"
                r="25"
                fill="rgba(226, 232, 240, 0.45)"
                stroke="rgba(100, 116, 139, 0.45)"
                strokeWidth="1"
              />
            </g>

            <circle
              cx="100"
              cy="100"
              r="97"
              fill="none"
              stroke="rgba(255, 255, 255, 0.92)"
              strokeWidth="2.5"
            />
            <circle
              cx="100"
              cy="100"
              r="94"
              fill="none"
              stroke="rgba(15, 23, 42, 0.22)"
              strokeWidth="1"
            />
            <circle
              cx="100"
              cy="100"
              r="21"
              fill="none"
              stroke="rgba(255, 255, 255, 0.8)"
              strokeWidth="1.4"
            />
          </svg>
        </div>
      </div>
      )}

      {/* 4. SEAMLESS 3D EXTRUDED SPINE (0.5px overlap prevents white seam lines).
          Mirrored cards put the spine on the right (inner) edge instead. */}
      <div
        aria-hidden
        style={{
          width: `${CASE_DEPTH_PX + 1}px`,
          ...(mirrored
            ? {
                right: `-${HALF_DEPTH_PX + 0.5}px`,
                transform: "rotateY(90deg)",
              }
            : {
                left: `-${HALF_DEPTH_PX + 0.5}px`,
                transform: "rotateY(-90deg)",
              }),
          background: theme.coverGradient,
        }}
        className="xero-crisp-3d pointer-events-none absolute inset-y-0 overflow-hidden"
      >
        {coverUrl && (
          <img
            src={coverUrl}
            alt=""
            draggable={false}
            className={`absolute inset-0 h-full w-full scale-150 object-cover opacity-45 blur-[2px] ${
              mirrored ? "object-right" : "object-left"
            }`}
          />
        )}
        <div
          className={`absolute inset-0 ${
            mirrored
              ? "bg-gradient-to-l from-[#1c222d]/85 via-[#171c26]/70 to-[#262d3b]/80"
              : "bg-gradient-to-r from-[#1c222d]/85 via-[#171c26]/70 to-[#262d3b]/80"
          }`}
        />

        <div className="relative z-10 flex h-full w-full flex-col items-center justify-between py-3">
          <span className="rounded-[2px] bg-white/90 px-0.5 py-[1px] text-[6px] font-black tracking-tighter text-slate-900">
            {shortPlatform}
          </span>
          <span
            style={{ writingMode: "vertical-rl" }}
            className="max-h-[70%] truncate text-[8px] font-bold tracking-wider uppercase text-white/90"
          >
            {game.title}
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#f06252]" />
        </div>
      </div>

      {/* 5. FRONT KEEP-CASE ARTWORK SLEEVE (Z = +8px, clean bevel without outer notch) */}
      <div
        style={{
          transform: `translateZ(${HALF_DEPTH_PX}px)`,
          backfaceVisibility: "hidden",
          background: theme.coverGradient,
        }}
        className={`xero-crisp-3d relative h-full w-full overflow-hidden transition-shadow duration-300 ${
          mirrored
            ? "rounded-l-[11px] rounded-r-[3px]"
            : "rounded-l-[3px] rounded-r-[11px]"
        } ${isFocused ? "shadow-[0_8px_28px_rgba(240,98,82,0.24)]" : ""}`}
      >
        {renderArtworkSurface()}

        {/* Subtle Dark-Plastic Hinge Fold Line on the spine-facing edge */}
        <div
          className={`pointer-events-none absolute inset-y-0 w-[5px] ${
            mirrored
              ? "right-0 bg-gradient-to-l from-black/35 via-white/15 to-transparent"
              : "left-0 bg-gradient-to-r from-black/35 via-white/15 to-transparent"
          }`}
        />

        {/* Glossy Polycarbonate Outer Glare */}
        {glare ? (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at ${glare.gx}% ${glare.gy}%, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.07) 38%, transparent 68%)`,
            }}
          />
        ) : (
          <div
            className={`aurora-cover-sheen pointer-events-none absolute inset-0 transition-opacity duration-300 ${
              isFocused ? "opacity-85" : "opacity-40"
            }`}
          />
        )}

        {/* Crisp Inner Glass Rim */}
        <div
          className={`pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/30 ${
            mirrored
              ? "rounded-l-[11px] rounded-r-[3px]"
              : "rounded-l-[3px] rounded-r-[11px]"
          }`}
        />

        {game.isFavorite && (
          <div
            className={`absolute top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 shadow-sm ring-1 ring-white/35 backdrop-blur-xs ${
              mirrored ? "left-2.5" : "right-2.5"
            }`}
          >
            <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
          </div>
        )}
      </div>
    </div>
  );
};
