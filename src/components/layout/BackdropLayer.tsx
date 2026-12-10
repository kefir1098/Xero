import React, { useEffect, useState } from "react";
import {
  extractVibrantPalette,
  getGameTheme,
  resolveArtworkSrc,
} from "@/lib/artwork";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";

interface BackdropLayerProps {
  game: GameRecord | null;
}

interface BackdropVisual {
  key: string;
  washGradient: string;
}

const DEFAULT_WASH =
  "linear-gradient(180deg, rgba(148, 163, 184, 0.10) 0%, transparent 44%)";

/** Experimental cosmic aurora sky + glossy floor + giant iridescent `XERO` background wordmark. */
const AuroraStageBackdrop: React.FC<{ muted: boolean }> = ({ muted }) => (
  <div
    className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    style={{
      background:
        "linear-gradient(180deg, #171429 0%, #231b3d 46%, #2b2345 68%, #181a28 100%)",
    }}
  >
    {/* Soft ambient cosmic clouds & subtle accent bloom */}
    <div
      className="absolute -inset-24 opacity-90"
      style={{
        background: [
          "radial-gradient(ellipse 68% 48% at 16% 68%, rgba(168, 128, 255, 0.42), transparent 64%)",
          "radial-gradient(ellipse 56% 44% at 86% 24%, rgba(139, 92, 246, 0.38), transparent 62%)",
          "radial-gradient(ellipse 52% 40% at 50% 42%, color-mix(in srgb, var(--xero-accent) 18%, transparent), transparent 68%)",
        ].join(","),
      }}
    />

    {/* Flowing luminous aurora ribbons */}
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      className="xero-aurora-wave-a absolute -inset-12 h-[calc(100%+6rem)] w-[calc(100%+6rem)] opacity-90"
      aria-hidden="true"
    >
      <defs>
        <filter id="xero-aurora-blur-lg" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="28" />
        </filter>
        <filter id="xero-aurora-blur-sm" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <linearGradient id="xero-ribbon-a" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.1" />
          <stop offset="32%" stopColor="#a78bfa" stopOpacity="0.85" />
          <stop offset="68%" stopColor="#e9d5ff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <path
        d="M-120 790 C 180 650, 410 730, 680 510 C 910 320, 1140 120, 1520 80"
        fill="none"
        stroke="url(#xero-ribbon-a)"
        strokeWidth="92"
        filter="url(#xero-aurora-blur-lg)"
      />
      <path
        d="M-80 760 C 200 630, 420 705, 690 495 C 920 315, 1150 135, 1500 95"
        fill="none"
        stroke="#f5f3ff"
        strokeOpacity="0.6"
        strokeWidth="12"
        filter="url(#xero-aurora-blur-sm)"
      />
    </svg>

    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      className="xero-aurora-wave-b absolute -inset-12 h-[calc(100%+6rem)] w-[calc(100%+6rem)] opacity-75"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="xero-ribbon-b" x1="0%" y1="0%" x2="100%" y2="85%">
          <stop offset="0%" stopColor="#c084fc" stopOpacity="0.15" />
          <stop offset="45%" stopColor="#a855f7" stopOpacity="0.72" />
          <stop offset="80%" stopColor="#f3e8ff" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path
        d="M-100 120 C 240 240, 480 40, 820 260 C 1090 435, 1260 660, 1540 760"
        fill="none"
        stroke="url(#xero-ribbon-b)"
        strokeWidth="76"
        filter="url(#xero-aurora-blur-lg)"
      />
      <path
        d="M120 920 C 310 730, 520 680, 740 740 C 980 805, 1210 560, 1520 340"
        fill="none"
        stroke="#e0e7ff"
        strokeOpacity="0.48"
        strokeWidth="10"
        filter="url(#xero-aurora-blur-sm)"
      />
    </svg>

    {/* Giant iridescent XERO wordmark behind the coverflow shelf */}
    <div
      className={`absolute inset-x-0 top-[15%] flex justify-center transition-opacity duration-300 ${
        muted ? "opacity-15" : "opacity-92"
      }`}
    >
      <svg
        viewBox="0 0 1000 220"
        className="w-[76vw] max-w-[1060px] select-none drop-shadow-[0_0_30px_rgba(167,139,250,0.42)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="xero-aurora-word-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffe4c4" />
            <stop offset="36%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#e5d8ff" />
            <stop offset="100%" stopColor="#a8dcff" />
          </linearGradient>
        </defs>
        <g
          fill="none"
          stroke="url(#xero-aurora-word-grad)"
          strokeWidth="30"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* X */}
          <path d="M90 36 L220 184 M220 36 L90 184" />
          {/* E */}
          <path d="M442 36 H330 V184 H442 M330 110 H424" />
          {/* R */}
          <path d="M554 184 V36 H634 C672 36 694 56 694 84 C694 112 672 132 634 132 H554 M636 132 L696 184" />
          {/* O */}
          <rect x="784" y="36" width="128" height="148" rx="64" />
        </g>
      </svg>
    </div>

    {/* Subtle glossy horizon shelf plane */}
    <div
      className="absolute inset-x-0 bottom-0 h-[39%] border-t border-white/[0.12]"
      style={{
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(25,21,46,0.34) 24%, rgba(12,14,22,0.72) 100%)",
      }}
    />
  </div>
);

/**
 * Restrained console background behind the shelf (with experimental Aurora mode).
 */
export const BackdropLayer: React.FC<BackdropLayerProps> = ({ game }) => {
  const isDark = useLibraryStore((s) => s.isDark);
  const dashboardStyle = useLibraryStore((s) => s.dashboardStyle);
  const activeTabId = useLibraryStore((s) => s.activeTabId);

  const [slots, setSlots] = useState<[BackdropVisual, BackdropVisual | null]>(() => [
    { key: "default", washGradient: DEFAULT_WASH },
    null,
  ]);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);

  useEffect(() => {
    if (dashboardStyle === "aurora") return;
    let cancelled = false;

    const applyVisual = (nextVisual: BackdropVisual) => {
      if (cancelled) return;
      setSlots((prev) => {
        const current = prev[activeSlot];
        if (current && current.key === nextVisual.key && current.washGradient === nextVisual.washGradient) {
          return prev;
        }
        if (activeSlot === 0) {
          setActiveSlot(1);
          return [prev[0], nextVisual];
        }
        setActiveSlot(0);
        return [nextVisual, prev[1]];
      });
    };

    if (!game) {
      applyVisual({ key: "empty-xero-light", washGradient: DEFAULT_WASH });
      return;
    }

    const artPath = game.coverPath || game.bannerPath;
    const fallbackWash = `linear-gradient(180deg, ${getGameTheme(game.title, game.platform).accent}24 0%, transparent 46%)`;
    const visualKey = `${game.id}::${game.bannerPath}::${game.coverPath}`;

    void (async () => {
      const coverSrc = await resolveArtworkSrc(artPath);
      if (!coverSrc) {
        applyVisual({ key: visualKey, washGradient: fallbackWash });
        return;
      }
      const [c1] = await extractVibrantPalette(coverSrc);
      applyVisual({
        key: visualKey,
        washGradient: `linear-gradient(180deg, ${c1} 0%, transparent 48%)`,
      });
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardStyle, game?.id, game?.bannerPath, game?.coverPath, game?.title, game?.platform]);

  if (dashboardStyle === "aurora") {
    return <AuroraStageBackdrop muted={activeTabId === "achievements"} />;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f4f5f7] dark:bg-[#111318]">
      {[0, 1].map((idx) => {
        const item = slots[idx];
        if (!item) return null;
        return (
          <div
            key={idx}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              activeSlot === idx ? "opacity-100" : "opacity-0"
            }`}
          >
            <div
              className={`absolute inset-0 transition-opacity duration-500 ${
                isDark ? "opacity-[0.12]" : "opacity-[0.14]"
              }`}
              style={{ background: item.washGradient }}
            />
          </div>
        );
      })}
    </div>
  );
};
