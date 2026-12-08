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
  /** Hinge the case slightly open and slide out the disc (focused shelf item). */
  showDisc?: boolean;
  /** Omit the protruding optical disc entirely (e.g. in dense Grid layouts). */
  hideDisc?: boolean;
  /** Spin the disc very fast while the game is launching. */
  isSpinningFast?: boolean;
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

      {/* 1. BACK POLYCARBONATE KEEP-CASE SHELL (z = -8px, left spine hinge, right opening clasp) */}
      <div
        aria-hidden
        style={{
          transform: `translateZ(-${HALF_DEPTH_PX}px)`,
        }}
        className="xero-crisp-3d pointer-events-none absolute inset-0 rounded-l-[3px] rounded-r-[8px] bg-gradient-to-br from-[#2b3240] via-[#1c212b] to-[#12161d] shadow-[0_20px_42px_-12px_rgba(15,23,42,0.38)]"
      />

      {/* 1b. INNER DISC TRAY SURFACE (z = -7px, visible through the open right clasp gap) */}
      <div
        aria-hidden
        style={{
          transform: "translateZ(-7px)",
        }}
        className="xero-crisp-3d pointer-events-none absolute inset-[2px] flex items-center justify-center rounded-l-[2px] rounded-r-[7px] bg-[#10131b] shadow-[inset_0_0_16px_rgba(0,0,0,0.75)]"
      >
        <div className="flex aspect-square w-[82%] items-center justify-center rounded-full border border-white/[0.06] bg-black/25">
          <div className="h-7 w-7 rounded-full border border-white/[0.08] bg-[#1a202c]/80" />
        </div>
      </div>

      {/* 2. BACK-HALF POLYCARBONATE WALLS (z ∈ [-8px, -2px], depth 6px centered at z = -5px) */}
      <div
        aria-hidden
        style={{
          height: "6px",
          top: "-3px",
          left: 0,
          right: "4px",
          transform: "translateZ(-5px) rotateX(90deg)",
        }}
        className="xero-crisp-3d pointer-events-none absolute bg-gradient-to-b from-[#343c4b] to-[#202632]"
      />
      <div
        aria-hidden
        style={{
          height: "6px",
          bottom: "-3px",
          left: 0,
          right: "4px",
          transform: "translateZ(-5px) rotateX(-90deg)",
        }}
        className="xero-crisp-3d pointer-events-none absolute bg-gradient-to-b from-[#1e232e] to-[#13171f]"
      />
      {/* Back-half right opening rim + rear thumb-notch recess */}
      <div
        aria-hidden
        style={{
          width: "6px",
          right: "-3px",
          top: "4px",
          bottom: "4px",
          transform: "translateZ(-5px) rotateY(90deg)",
        }}
        className="xero-crisp-3d pointer-events-none absolute overflow-hidden bg-gradient-to-r from-[#232935] to-[#161a23]"
      >
        <div className="absolute inset-x-0 top-1/2 h-14 -translate-y-1/2 border-y border-white/12 bg-gradient-to-b from-black/55 via-black/75 to-black/55" />
      </div>

      {/* 2b. RECESSED CENTER OPENING SEAM WALL (prevents light leak when box is closed) */}
      <div
        aria-hidden
        style={{
          width: "4px",
          right: "-1px",
          top: "5px",
          bottom: "5px",
          transform: "translateZ(-0.5px) rotateY(90deg)",
          opacity: showDisc ? 0 : 1,
          transition: "opacity 220ms ease",
        }}
        className="xero-crisp-3d pointer-events-none absolute overflow-hidden bg-[#07090e]"
      >
        <div className="absolute inset-x-0 top-1/2 h-14 -translate-y-1/2 bg-black/80" />
      </div>

      {/* 3. ULTRA-CRISP VECTOR-MASKED 3D OPTICAL GAME DISC (z = +0.5px, tucked inside closed box, glides out right opening when focused) */}
      {!hideDisc && (
      <div
        aria-hidden
        style={{
          transform: showDisc
            ? "translate3d(44%, -50%, 0.5px)"
            : "translate3d(-10%, -50%, 0.5px)",
          opacity: showDisc ? 1 : 0,
          transition:
            "transform 560ms cubic-bezier(0.16, 1, 0.3, 1), opacity 240ms ease",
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

      {/* 4. SEAMLESS 3D EXTRUDED LEFT SPINE (0.5px overlap prevents white seam lines) */}
      <div
        aria-hidden
        style={{
          width: `${CASE_DEPTH_PX + 1}px`,
          left: `-${HALF_DEPTH_PX + 0.5}px`,
          transform: "rotateY(-90deg)",
          background: theme.coverGradient,
        }}
        className="xero-crisp-3d pointer-events-none absolute inset-y-0 overflow-hidden"
      >
        {coverUrl && (
          <img
            src={coverUrl}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full scale-150 object-cover object-left opacity-45 blur-[2px]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#1c222d]/85 via-[#171c26]/70 to-[#262d3b]/80" />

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

      {/* 5. HINGED FRONT COVER DOOR (pivots around left spine hinge when focused so the right opening parts naturally) */}
      <div
        style={{
          transformOrigin: "0% 50%",
          transform: showDisc
            ? `translateZ(${HALF_DEPTH_PX}px) rotateY(-9deg)`
            : `translateZ(${HALF_DEPTH_PX}px) rotateY(0deg)`,
          transition: "transform 520ms cubic-bezier(0.16, 1, 0.3, 1)",
        }}
        className="aurora-preserve-3d relative h-full w-full"
      >
        {/* Front-half top lip */}
        <div
          aria-hidden
          style={{
            height: "7px",
            top: "-3.5px",
            left: 0,
            right: "4px",
            transform: "translateZ(-3.5px) rotateX(90deg)",
          }}
          className="xero-crisp-3d pointer-events-none absolute bg-gradient-to-b from-[#3b4454] to-[#272e3b]"
        />
        {/* Front-half bottom lip */}
        <div
          aria-hidden
          style={{
            height: "7px",
            bottom: "-3.5px",
            left: 0,
            right: "4px",
            transform: "translateZ(-3.5px) rotateX(-90deg)",
          }}
          className="xero-crisp-3d pointer-events-none absolute bg-gradient-to-b from-[#202632] to-[#161a23]"
        />
        {/* Front-half right opening rim + front thumb-notch recess */}
        <div
          aria-hidden
          style={{
            width: "7px",
            right: "-3.5px",
            top: "4px",
            bottom: "4px",
            transform: "translateZ(-3.5px) rotateY(90deg)",
          }}
          className="xero-crisp-3d pointer-events-none absolute overflow-hidden bg-gradient-to-r from-[#303848] to-[#1e2430]"
        >
          <div className="absolute inset-x-0 top-1/2 h-14 -translate-y-1/2 border-y border-white/15 bg-gradient-to-b from-black/50 via-black/70 to-black/50" />
        </div>

        {/* Front door interior plastic backface */}
        <div
          aria-hidden
          style={{
            transform: "translateZ(-0.5px) rotateY(180deg)",
            backfaceVisibility: "hidden",
          }}
          className="xero-crisp-3d pointer-events-none absolute inset-0 rounded-l-[3px] rounded-r-[8px] bg-[#12161f]"
        />

        {/* Front cover artwork sleeve */}
        <div
          style={{
            backfaceVisibility: "hidden",
            background: theme.coverGradient,
          }}
          className={`xero-crisp-3d relative h-full w-full overflow-hidden rounded-l-[3px] rounded-r-[8px] transition-shadow duration-300 ${
            isFocused ? "shadow-[0_8px_28px_rgba(240,98,82,0.24)]" : ""
          }`}
        >
          {renderArtworkSurface()}

          {/* Dark-Plastic Spine Hinge Fold Line on the left edge */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[5px] bg-gradient-to-r from-black/35 via-white/15 to-transparent" />

          {/* Subtle Molded Opening Bevel on the right edge */}
          <div className="pointer-events-none absolute inset-y-0 right-0 w-[3px] bg-gradient-to-l from-black/25 via-white/10 to-transparent" />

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
          <div className="pointer-events-none absolute inset-0 rounded-l-[3px] rounded-r-[8px] ring-1 ring-inset ring-white/30" />

          {game.isFavorite && (
            <div className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 shadow-sm ring-1 ring-white/35 backdrop-blur-xs">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
