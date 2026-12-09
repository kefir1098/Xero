import React, { useEffect, useState } from "react";
import {
  extractVibrantPalette,
  getGameTheme,
  resolveArtworkSrc,
} from "@/lib/artwork";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";

interface BackdropLayerProps {
  /** Focused game whose colors drive the ambient wash, or null for the default. */
  game: GameRecord | null;
}

/** One rendered backdrop frame; two are kept so they can crossfade. */
interface BackdropVisual {
  /** Identity + artwork paths, used to skip redundant repaints. */
  key: string;
  washGradient: string;
}

/** Quiet neutral top-horizon wash used when no game is focused. */
const DEFAULT_WASH =
  "linear-gradient(180deg, rgba(148, 163, 184, 0.10) 0%, transparent 44%)";

/**
 * Restrained console background behind the shelf.
 *
 * Uses a solid matte canvas with one subtle, single-tone radial tint sampled
 * from the focused game's cover. Two frames crossfade smoothly when switching games.
 */
export const BackdropLayer: React.FC<BackdropLayerProps> = ({ game }) => {
  const isDark = useLibraryStore((s) => s.isDark);

  const [slots, setSlots] = useState<[BackdropVisual, BackdropVisual | null]>(() => [
    {
      key: "default",
      washGradient: DEFAULT_WASH,
    },
    null,
  ]);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);

  useEffect(() => {
    let cancelled = false;

    const applyVisual = (nextVisual: BackdropVisual) => {
      if (cancelled) return;
      setSlots((prev) => {
        const current = prev[activeSlot];
        if (
          current &&
          current.key === nextVisual.key &&
          current.washGradient === nextVisual.washGradient
        ) {
          return prev;
        }
        if (activeSlot === 0) {
          setActiveSlot(1);
          return [prev[0], nextVisual];
        } else {
          setActiveSlot(0);
          return [nextVisual, prev[1]];
        }
      });
    };

    if (!game) {
      applyVisual({
        key: "empty-xero-light",
        washGradient: DEFAULT_WASH,
      });
      return;
    }

    const artPath = game.coverPath || game.bannerPath;
    const fallbackWash = `linear-gradient(180deg, ${getGameTheme(game.title, game.platform).accent}24 0%, transparent 46%)`;
    const visualKey = `${game.id}::${game.bannerPath}::${game.coverPath}`;

    void (async () => {
      const coverSrc = await resolveArtworkSrc(artPath);

      if (!coverSrc) {
        applyVisual({
          key: visualKey,
          washGradient: fallbackWash,
        });
        return;
      }

      const [c1] = await extractVibrantPalette(coverSrc);
      const dynamicWash = `linear-gradient(180deg, ${c1} 0%, transparent 48%)`;

      applyVisual({
        key: visualKey,
        washGradient: dynamicWash,
      });
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, game?.bannerPath, game?.coverPath, game?.title, game?.platform]);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f4f5f7] dark:bg-[#111318]">
      {/* Two stacked single-tone wash frames; only `activeSlot` is opaque. */}
      {[0, 1].map((idx) => {
        const item = slots[idx];
        if (!item) return null;
        const visible = activeSlot === idx;
        return (
          <div
            key={idx}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              visible ? "opacity-100" : "opacity-0"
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
