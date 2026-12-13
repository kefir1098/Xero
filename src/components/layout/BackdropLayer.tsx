import React, { useEffect, useState } from "react";
import { extractVibrantPalette, getGameTheme, resolveArtworkSrc } from "@/lib/artwork";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";

interface BackdropLayerProps {
  game: GameRecord | null;
}

interface BackdropVisual {
  key: string;
  washGradient: string;
  imageUrl: string;
  isPortraitFallback: boolean;
}

const DEFAULT_WASH =
  "linear-gradient(180deg, rgba(148, 163, 184, 0.12) 0%, transparent 46%)";

/**
 * Unified XERO console stage backdrop supporting Aurora ribbons, Game Art,
 * custom wallpapers, solid fills, and Minimal canvas across Light/Dark modes.
 */
export const BackdropLayer: React.FC<BackdropLayerProps> = ({ game }) => {
  const isDark = useLibraryStore((s) => s.isDark);
  const backgroundMode = useLibraryStore((s) => s.backgroundMode);
  const backgroundImagePath = useLibraryStore((s) => s.backgroundImagePath);
  const backgroundColor = useLibraryStore((s) => s.backgroundColor);
  const backgroundBlur = useLibraryStore((s) => s.backgroundBlur);
  const backgroundDim = useLibraryStore((s) => s.backgroundDim);
  const activeTabId = useLibraryStore((s) => s.activeTabId);

  const [buffer, setBuffer] = useState<{
    slots: [BackdropVisual, BackdropVisual | null];
    activeSlot: 0 | 1;
  }>(() => ({
    slots: [{ key: "default", washGradient: DEFAULT_WASH, imageUrl: "", isPortraitFallback: false }, null],
    activeSlot: 0,
  }));

  useEffect(() => {
    if (backgroundMode === "solid") {
      return;
    }
    let cancelled = false;

    const applyVisual = (nextVisual: BackdropVisual) => {
      if (cancelled) return;
      setBuffer((prev) => {
        const cur = prev.slots[prev.activeSlot];
        if (
          cur &&
          cur.key === nextVisual.key &&
          cur.washGradient === nextVisual.washGradient &&
          cur.imageUrl === nextVisual.imageUrl &&
          cur.isPortraitFallback === nextVisual.isPortraitFallback
        ) {
          return prev;
        }
        const nextSlot: 0 | 1 = prev.activeSlot === 0 ? 1 : 0;
        const nextSlots: [BackdropVisual, BackdropVisual | null] =
          nextSlot === 0 ? [nextVisual, prev.slots[1]] : [prev.slots[0], nextVisual];
        return { slots: nextSlots, activeSlot: nextSlot };
      });
    };

    const bannerArt = (game?.bannerPath || "").trim();
    const coverArt = (game?.coverPath || "").trim();
    const usingPortraitFallback = backgroundMode === "game_art" && !bannerArt && Boolean(coverArt);
    const targetBgArtPath =
      backgroundMode === "custom"
        ? backgroundImagePath.trim()
        : backgroundMode === "game_art"
          ? bannerArt || coverArt
          : "";

    if (!game && !targetBgArtPath) {
      applyVisual({
        key: `empty::${backgroundMode}`,
        washGradient: DEFAULT_WASH,
        imageUrl: "",
        isPortraitFallback: false,
      });
      return;
    }

    const washArtPath = game ? coverArt || bannerArt : targetBgArtPath;
    const fallbackWash = game
      ? `linear-gradient(180deg, ${getGameTheme(game.title, game.platform).accent}28 0%, transparent 48%)`
      : DEFAULT_WASH;
    const visualKey = `${backgroundMode}::${targetBgArtPath}::${game?.id ?? ""}::${washArtPath}`;

    void (async () => {
      const [washSrc, bgSrc] = await Promise.all([
        washArtPath ? resolveArtworkSrc(washArtPath) : Promise.resolve(""),
        targetBgArtPath
          ? targetBgArtPath === washArtPath
            ? Promise.resolve("")
            : resolveArtworkSrc(targetBgArtPath)
          : Promise.resolve(""),
      ]);
      const resolvedImage = targetBgArtPath === washArtPath ? washSrc : bgSrc;
      if (!washSrc) {
        applyVisual({
          key: visualKey,
          washGradient: fallbackWash,
          imageUrl: resolvedImage,
          isPortraitFallback: usingPortraitFallback,
        });
        return;
      }
      const [c1] = await extractVibrantPalette(washSrc);
      applyVisual({
        key: visualKey,
        washGradient: `linear-gradient(180deg, ${c1} 0%, transparent 50%)`,
        imageUrl: resolvedImage,
        isPortraitFallback: usingPortraitFallback,
      });
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    backgroundMode,
    backgroundImagePath,
    game?.id,
    game?.bannerPath,
    game?.coverPath,
    game?.title,
    game?.platform,
  ]);

  const showStageElements = activeTabId !== "achievements";
  const darkBackdrop = isDark;
  const isImageMode = backgroundMode === "game_art" || backgroundMode === "custom";
  const showAuroraWaves = backgroundMode === "aurora";
  const showDynamicWash = backgroundMode === "aurora" || backgroundMode === "clean";
  const activeHasImage = Boolean(buffer.slots[buffer.activeSlot]?.imageUrl);
  const dimAlpha = (backgroundDim / 100).toFixed(2);

  return (
    <div
      style={backgroundMode === "solid" ? { backgroundColor } : undefined}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f2f4f8] transition-colors duration-300 dark:bg-[#10121b]"
    >
      {/* Dynamic cross-fading slots (image wallpaper / game art or top palette wash) */}
      {backgroundMode !== "solid" &&
        [0, 1].map((idx) => {
          const item = buffer.slots[idx];
          if (!item) return null;
          // Portrait box-art fallbacks get extra atmospheric blur + slight zoom so box edges/logos melt cleanly behind the stage.
          const effectiveBlur = item.isPortraitFallback
            ? Math.max(backgroundBlur, 22)
            : backgroundBlur;
          const imgScale = item.isPortraitFallback
            ? "scale(1.18)"
            : effectiveBlur > 0
              ? "scale(1.08)"
              : "scale(1.02)";
          return (
            <div
              key={idx}
              className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                buffer.activeSlot === idx ? "opacity-100" : "opacity-0"
              }`}
            >
              {isImageMode && item.imageUrl && (
                <img
                  src={item.imageUrl}
                  alt=""
                  aria-hidden="true"
                  style={{
                    filter:
                      effectiveBlur > 0
                        ? `blur(${effectiveBlur}px) saturate(1.12)`
                        : "saturate(1.04)",
                    transform: imgScale,
                  }}
                  className="h-full w-full object-cover object-[50%_28%] transition-[filter,transform] duration-500"
                />
              )}
              {showDynamicWash && (
                <div
                  className={`absolute inset-0 transition-opacity duration-500 ${
                    isDark ? "opacity-[0.16]" : "opacity-[0.15]"
                  }`}
                  style={{ background: item.washGradient }}
                />
              )}
            </div>
          );
        })}

      {/* Atmospheric contrast scrim & top/bottom readability vignette over image wallpapers / game art */}
      {isImageMode && activeHasImage && (
        <>
          <div
            className="absolute inset-0 transition-colors duration-300"
            style={{
              background: darkBackdrop
                ? `rgba(9, 11, 17, ${dimAlpha})`
                : `rgba(242, 244, 248, ${dimAlpha})`,
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background: darkBackdrop
                ? [
                    "linear-gradient(180deg, rgba(10,12,18,0.72) 0%, rgba(10,12,18,0.16) 24%, rgba(10,12,18,0.18) 54%, rgba(9,11,17,0.88) 100%)",
                    "radial-gradient(ellipse 85% 75% at 50% 44%, transparent 32%, rgba(9,11,17,0.58) 100%)",
                  ].join(",")
                : [
                    "linear-gradient(180deg, rgba(242,244,248,0.78) 0%, rgba(242,244,248,0.20) 26%, rgba(242,244,248,0.22) 54%, rgba(242,244,248,0.88) 100%)",
                    "radial-gradient(ellipse 85% 75% at 50% 44%, transparent 35%, rgba(242,244,248,0.52) 100%)",
                  ].join(","),
            }}
          />
        </>
      )}

      {/* Accent-tinted soft ambient aurora glow */}
      {showAuroraWaves && (
        <div
          className={`absolute -inset-24 transition-opacity duration-500 ${
            isDark ? "opacity-75" : "opacity-35"
          }`}
          style={{
            background: [
              "radial-gradient(ellipse 64% 46% at 18% 66%, color-mix(in srgb, var(--xero-accent) 26%, transparent), transparent 64%)",
              "radial-gradient(ellipse 56% 42% at 84% 26%, rgba(139, 92, 246, 0.24), transparent 62%)",
            ].join(","),
          }}
        />
      )}

      {/* Flowing luminous SVG aurora energy ribbons */}
      {showAuroraWaves && (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className={`xero-aurora-wave-a absolute -inset-12 h-[calc(100%+6rem)] w-[calc(100%+6rem)] transition-opacity duration-500 ${
            isDark ? "opacity-60" : "opacity-30"
          }`}
          aria-hidden="true"
        >
          <defs>
            <filter id="xero-aurora-blur-lg" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="30" />
            </filter>
            <filter id="xero-aurora-blur-sm" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="10" />
            </filter>
            <linearGradient id="xero-ribbon-a" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--xero-accent)" stopOpacity="0.12" />
              <stop offset="38%" stopColor="var(--xero-accent)" stopOpacity="0.72" />
              <stop offset="72%" stopColor="#a78bfa" stopOpacity="0.78" />
              <stop offset="100%" stopColor="#818cf8" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <path
            d="M-120 790 C 180 650, 410 730, 680 510 C 910 320, 1140 120, 1520 80"
            fill="none"
            stroke="url(#xero-ribbon-a)"
            strokeWidth="88"
            filter="url(#xero-aurora-blur-lg)"
          />
          <path
            d="M-80 760 C 200 630, 420 705, 690 495 C 920 315, 1150 135, 1500 95"
            fill="none"
            stroke={isDark ? "#f5f3ff" : "var(--xero-accent)"}
            strokeOpacity={isDark ? "0.38" : "0.28"}
            strokeWidth="10"
            filter="url(#xero-aurora-blur-sm)"
          />
        </svg>
      )}

      {showAuroraWaves && (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className={`xero-aurora-wave-b absolute -inset-12 h-[calc(100%+6rem)] w-[calc(100%+6rem)] transition-opacity duration-500 ${
            isDark ? "opacity-45" : "opacity-22"
          }`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="xero-ribbon-b" x1="0%" y1="0%" x2="100%" y2="85%">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.12" />
              <stop offset="48%" stopColor="var(--xero-accent)" stopOpacity="0.6" />
              <stop offset="82%" stopColor="#c4b5fd" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.08" />
            </linearGradient>
          </defs>
          <path
            d="M-100 120 C 240 240, 480 40, 820 260 C 1090 435, 1260 660, 1540 760"
            fill="none"
            stroke="url(#xero-ribbon-b)"
            strokeWidth="72"
            filter="url(#xero-aurora-blur-lg)"
          />
        </svg>
      )}

      {/* Glossy horizon shelf plane (hidden in Achievements view) */}
      {showStageElements && (
        <div
          className="absolute inset-x-0 bottom-0 h-[39%] transition-colors duration-300"
          style={{
            background: darkBackdrop
              ? "linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.03) 14%, rgba(16,19,28,0.34) 48%, rgba(9,11,17,0.72) 100%)"
              : "linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.34) 16%, rgba(226,232,240,0.36) 50%, rgba(203,213,225,0.28) 100%)",
          }}
        />
      )}
    </div>
  );
};
