import React, { useEffect, useRef, useState } from "react";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { GameRecord } from "@/types/models";
import { CoverCard } from "@/components/library/CoverCard";

interface CleanGridViewProps {
  /** Already filtered/sorted games to render. */
  games: GameRecord[];
}

/**
 * "Clean Grid" library view (toggle with the toolbar grid button / V key).
 *
 * Renders 3D cover cases in a responsive grid, wires keyboard focus to the
 * store's `focusedIndex`, and supports click, double-click, and right-click.
 */
export const CleanGridView: React.FC<CleanGridViewProps> = ({ games }) => {
  const focusedIndex = useLibraryStore((s) => s.focusedIndex);
  const setFocusedIndex = useLibraryStore((s) => s.setFocusedIndex);
  const setGridColumns = useLibraryStore((s) => s.setGridColumns);
  const triggerLaunchWithEffect = useLibraryStore((s) => s.triggerLaunchWithEffect);
  const launchingGameId = useLibraryStore((s) => s.launchingGameId);
  const openContextMenu = useLibraryStore((s) => s.openContextMenu);
  const closeContextMenu = useLibraryStore((s) => s.closeContextMenu);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const focusedCardRef = useRef<HTMLDivElement | null>(null);

  // Keep the pointer inside the list even if the store index is stale.
  const clampedFocus =
    games.length === 0 ? 0 : Math.max(0, Math.min(focusedIndex, games.length - 1));

  // Report the real column count to the store so arrow-key navigation can move
  // up/down by a row regardless of window size.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;

    const updateCols = () => {
      const style = window.getComputedStyle(el);
      const template = style.getPropertyValue("grid-template-columns");
      if (template) {
        const count = template.split(" ").filter(Boolean).length;
        if (count > 0) setGridColumns(count);
      }
    };

    updateCols();
    const ro = new ResizeObserver(updateCols);
    ro.observe(el);
    return () => ro.disconnect();
  }, [setGridColumns]);

  // Scroll the focused card into view when keyboard navigation moves it.
  useEffect(() => {
    focusedCardRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [clampedFocus]);

  if (games.length === 0) return null;

  return (
    <div
      onClick={() => closeContextMenu()}
      className="relative z-20 flex-1 overflow-y-auto px-10 py-5"
    >
      <div
        ref={gridRef}
        className="mx-auto grid max-w-7xl grid-cols-2 gap-x-10 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
      >
        {games.map((game, index) => {
          const isFocused = index === clampedFocus;
          const showDisc = isFocused || hoveredId === game.id;
          return (
            <div
              key={game.id}
              ref={isFocused ? focusedCardRef : undefined}
              onMouseEnter={() => setHoveredId(game.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={(e) => {
                e.stopPropagation();
                closeContextMenu();
                // First click focuses a card; clicking the focused card launches.
                if (isFocused) {
                  void triggerLaunchWithEffect(game.id);
                } else {
                  setFocusedIndex(index);
                }
              }}
              onDoubleClick={() => void triggerLaunchWithEffect(game.id)}
              onContextMenu={(e) => {
                // Suppress the native menu and open the custom one at the cursor.
                e.preventDefault();
                e.stopPropagation();
                openContextMenu(e.clientX, e.clientY, game.id);
              }}
              className="aurora-stage-3d group cursor-pointer pr-5"
            >
              <div
                style={{
                  transform: `rotateY(${showDisc ? "14deg" : "16deg"}) rotateX(2deg)`,
                  transition: "transform 300ms cubic-bezier(0.16, 1, 0.3, 1)",
                }}
                className={`aurora-preserve-3d ${
                  isFocused ? "-translate-y-1.5 scale-[1.03]" : "group-hover:-translate-y-1"
                }`}
              >
                <CoverCard
                  game={game}
                  isFocused={isFocused}
                  variant="case3d"
                  showDisc={showDisc}
                  isSpinningFast={launchingGameId === game.id}
                />
              </div>

              <div className="mt-4 px-0.5 text-center">
                <div
                  className={`truncate text-xs font-bold tracking-wide uppercase transition-colors ${
                    isFocused
                      ? "text-[#e65040] dark:text-[#ff6e5e]"
                      : "text-[#2d323d] group-hover:text-black dark:text-[#e2e6ef] dark:group-hover:text-white"
                  }`}
                >
                  {game.title}
                </div>
                <div className="truncate text-[10px] font-semibold tracking-wider uppercase text-[#767f8f] dark:text-[#8892a4]">
                  {game.platform}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
