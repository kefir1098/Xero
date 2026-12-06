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
  bannerUrl: string;
  washGradient: string;
}

/** Neutral coral/sky watercolor used when no game is focused. */
const DEFAULT_WASH =
  "radial-gradient(ellipse 42% 38% at 42% 65%, hsla(10, 86%, 64%, 0.30), transparent 72%), radial-gradient(ellipse 40% 36% at 59% 61%, hsla(202, 74%, 66%, 0.26), transparent 72%), radial-gradient(ellipse 48% 30% at 50% 42%, hsla(28, 88%, 72%, 0.18), transparent 76%)";

/**
 * Ambient background behind the whole app.
 *
 * Extracts a vibrant palette from the focused game's cover, then renders it as
 * soft radial "watercolor" gradients. Two slots are used so switching games
 * fades smoothly instead of flashing.
 */
export const BackdropLayer: React.FC<BackdropLayerProps> = ({ game }) => {
  const isDark = useLibraryStore((s) => s.isDark);

  // Double-buffer: `activeSlot` points at the frame currently faded in.
  const [slots, setSlots] = useState<[BackdropVisual, BackdropVisual | null]>(() => [
    {
      key: "default",
      bannerUrl: "",
      washGradient: DEFAULT_WASH,
    },
    null,
  ]);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);

  useEffect(() => {
    let cancelled = false;

    // Write the new frame into the inactive slot, then flip `activeSlot`.
    const applyVisual = (nextVisual: BackdropVisual) => {
      if (cancelled) return;
      setSlots((prev) => {
        const current = prev[activeSlot];
        if (
          current &&
          current.key === nextVisual.key &&
          current.washGradient === nextVisual.washGradient
        ) {
          return prev; // nothing changed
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
        bannerUrl: "",
        washGradient: DEFAULT_WASH,
      });
      return;
    }

    const artPath = game.coverPath || game.bannerPath;
    const bannerPath = game.bannerPath;
    // Hash-based theme colors are used if the cover can't be sampled.
    const fallbackWash = getGameTheme(game.title, game.platform).ambientWash;
    const visualKey = `${game.id}::${game.bannerPath}::${game.coverPath}`;

    void (async () => {
      const [coverSrc, bannerSrc] = await Promise.all([
        resolveArtworkSrc(artPath),
        bannerPath ? resolveArtworkSrc(bannerPath) : Promise.resolve(""),
      ]);

      if (!coverSrc) {
        applyVisual({
          key: visualKey,
          bannerUrl: "",
          washGradient: fallbackWash,
        });
        return;
      }

      // Three dominant cover colors become three overlapping radial glows.
      const [c1, c2, c3] = await extractVibrantPalette(coverSrc);
      const dynamicWash = `radial-gradient(ellipse 43% 40% at 42% 67%, ${c1}, transparent 72%), radial-gradient(ellipse 41% 38% at 59% 62%, ${c2}, transparent 72%), radial-gradient(ellipse 48% 32% at 50% 42%, ${c3}, transparent 76%)`;

      applyVisual({
        key: visualKey,
        bannerUrl: bannerSrc,
        washGradient: dynamicWash,
      });
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, game?.bannerPath, game?.coverPath, game?.title, game?.platform]);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f6f7fa] dark:bg-[#111318]">
      {/* Base surface gradient behind the colored wash. */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? "linear-gradient(180deg, #161922 0%, #111318 52%, #0c0e13 100%)"
            : "linear-gradient(180deg, #fbfcfd 0%, #f6f7fa 50%, #eff2f7 100%)",
        }}
      />

      {/* Two stacked wash frames; only `activeSlot` is opaque (crossfade). */}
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
            {/* Palette-derived radial gradient clouds. */}
            <div
              className={`absolute inset-0 transition-opacity duration-500 ${
                isDark ? "opacity-55" : "opacity-100"
              }`}
              style={{ background: item.washGradient }}
            />

            {/* Heavily blurred 16:9 banner for an atmospheric tint. */}
            {item.bannerUrl && (
              <div
                className={`absolute inset-x-[18%] top-[16%] h-[52%] overflow-hidden rounded-full saturate-150 blur-[64px] ${
                  isDark ? "opacity-[0.16]" : "opacity-[0.12]"
                }`}
              >
                <img
                  src={item.bannerUrl}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Vignette that fades the edges back into the console background. */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? "radial-gradient(ellipse 74% 66% at 50% 56%, rgba(17, 19, 24, 0.08) 0%, rgba(17, 19, 24, 0.72) 78%, rgba(17, 19, 24, 0.96) 100%)"
            : "radial-gradient(ellipse 72% 64% at 50% 56%, rgba(247, 248, 250, 0.04) 0%, rgba(247, 248, 250, 0.65) 78%, rgba(247, 248, 250, 0.94) 100%)",
        }}
      />
    </div>
  );
};
