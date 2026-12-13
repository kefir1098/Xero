import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Terminal } from "lucide-react";
import {
  Button,
  XeroChevronRightIcon,
  XeroCloseIcon,
  XeroEditIcon,
  XeroFolderIcon,
  XeroImageIcon,
  XeroStarIcon,
  XeroStartIcon,
  XeroTrashIcon,
  XeroTrophyIcon,
} from "@/components/ui";
import {
  formatLastPlayed,
  formatPlaytime,
  getGameTheme,
  useArtworkUrl,
} from "@/lib/artwork";
import { api } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import { CoverCard } from "@/components/library/CoverCard";

/**
 * Right-side "quick details" slide-over for the focused game.
 *
 * Opened with I / Y or the Details hint. Shows artwork, playtime, metadata,
 * launch actions, and a two-step remove confirmation.
 */
export const QuickDetailsDrawer: React.FC = () => {
  const isDetailsOpen = useLibraryStore((s) => s.isDetailsOpen);
  const setDetailsOpen = useLibraryStore((s) => s.setDetailsOpen);
  const getFocusedGame = useLibraryStore((s) => s.getFocusedGame);
  const emulators = useLibraryStore((s) => s.emulators);
  const categories = useLibraryStore((s) => s.categories);
  const launchGame = useLibraryStore((s) => s.launchGame);
  const toggleFavorite = useLibraryStore((s) => s.toggleFavorite);
  const openEditGameModal = useLibraryStore((s) => s.openEditGameModal);
  const requestCoverLookup = useLibraryStore((s) => s.requestCoverLookup);
  const removeGame = useLibraryStore((s) => s.removeGame);
  const showToast = useLibraryStore((s) => s.showToast);
  const openAchievementsForGame = useLibraryStore(
    (s) => s.openAchievementsForGame
  );

  // Subscribe to the game list so the drawer refreshes after edits.
  useLibraryStore((s) => s.games);

  // First click on Remove switches to an inline "are you sure?" row.
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showFileInfo, setShowFileInfo] = useState(false);

  const game = getFocusedGame();
  const bannerUrl = useArtworkUrl(game ? game.bannerPath || game.coverPath : "");

  useEffect(() => {
    setShowFileInfo(false);
    setConfirmDelete(false);
  }, [game?.id, isDetailsOpen]);

  if (!isDetailsOpen || !game) return null;

  const metadataCells = [
    { label: "Playtime", value: formatPlaytime(game.playtimeSeconds), extra: "uppercase tracking-wide" },
    { label: "Last Played", value: formatLastPlayed(game.lastPlayed) },
    ...(game.releaseYear ? [{ label: "Release Year", value: game.releaseYear }] : []),
    ...(game.genre.trim() ? [{ label: "Genre", value: game.genre.trim(), extra: "truncate" }] : []),
  ];

  // Resolve relations and a deterministic fallback theme for the banner.
  const emulator = game.emulatorId
    ? emulators.find((e) => e.id === game.emulatorId) ?? null
    : null;
  const assignedCategories = categories.filter((c) => game.categoryIds.includes(c.id));
  const theme = getGameTheme(game.title, game.platform);
  const hasAchievementsLoaded =
    game.achievementStatus === "loaded" && game.achievementsTotal > 0;
  const achPct = hasAchievementsLoaded
    ? Math.round((game.achievementsUnlocked / game.achievementsTotal) * 100)
    : 0;

  // Opens Windows Explorer at the game/ROM file.
  const handleOpenFolder = async () => {
    try {
      await api.openContainingFolder(game.executablePath);
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        onClick={() => {
          setConfirmDelete(false);
          setDetailsOpen(false);
        }}
        className="absolute inset-0 bg-slate-900/35 transition-opacity dark:bg-black/68"
      />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col overflow-hidden border-l border-slate-200 bg-[#f8f9fb] text-slate-800 shadow-[0_0_48px_rgba(15,23,42,0.16)] dark:border-white/[0.08] dark:bg-[#14171e] dark:text-slate-200 dark:shadow-[0_0_60px_rgba(0,0,0,0.65)]">
        {/* Banner header with gradient overlay and close button. */}
        <div
          className="relative h-44 w-full shrink-0 overflow-hidden"
          style={{ background: theme.coverGradient }}
        >
          {bannerUrl && (
            <img
              src={bannerUrl}
              alt=""
              className="h-full w-full object-cover opacity-80"
              draggable={false}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#f8f9fb] via-[#f8f9fb]/40 to-transparent dark:from-[#14171e] dark:via-[#14171e]/45" />

          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              setDetailsOpen(false);
            }}
            className="xero-btn-secondary absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center"
            title="Close Details (Esc / B)"
          >
            <XeroCloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Cover thumbnail, platform label, and title. */}
        <div className="-mt-16 relative z-10 flex items-end gap-4 px-6">
          <div className="w-24 shrink-0">
            <CoverCard game={game} isFocused={false} variant="flat" />
          </div>
          <div className="min-w-0 flex-1 pb-1">
            <div className="text-[11px] font-bold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
              {game.platform}
              {emulator ? ` · ${emulator.name}` : ""}
            </div>
            <h2 className="mt-1 line-clamp-2 text-xl font-extrabold uppercase tracking-tight text-slate-900 dark:text-white">
              {game.title}
            </h2>
          </div>
        </div>

        {/* Launch, favorite, edit, cover lookup, and open-folder actions. */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-b border-slate-200/80 px-6 pb-5 dark:border-white/[0.08]">
          <Button
            variant="primary"
            onClick={() => {
              setDetailsOpen(false);
              void launchGame(game.id);
            }}
            className="flex flex-1 items-center justify-center gap-2 px-5 py-2.5"
          >
            <XeroStartIcon className="h-3.5 w-3.5" />
            <span>Launch</span>
          </Button>

          <button
            type="button"
            onClick={() => void toggleFavorite(game.id)}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border transition-colors ${
              game.isFavorite
                ? "border-xero-accent/45 bg-xero-accent/14 text-xero-accent-text dark:border-xero-accent/45 dark:bg-xero-accent/16 dark:text-xero-accent-text-dark"
                : "xero-btn-secondary text-slate-500 dark:text-slate-300"
            }`}
            title="Toggle Favorite"
          >
            <XeroStarIcon
              filled={game.isFavorite}
              className="h-4 w-4"
            />
          </button>

          <Button
            onClick={() => {
              setDetailsOpen(false);
              openEditGameModal(game);
            }}
            className="flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold"
          >
            <XeroEditIcon className="h-3.5 w-3.5" />
            <span>Edit</span>
          </Button>

          <button
            type="button"
            onClick={() => {
              setDetailsOpen(false);
              requestCoverLookup([game], "manual", true);
            }}
            className="xero-btn-secondary flex h-9 w-9 cursor-pointer items-center justify-center hover:text-xero-accent-text dark:hover:text-xero-accent-text-dark"
            title="Find Cover Art"
          >
            <XeroImageIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleOpenFolder}
            className="xero-btn-secondary flex h-9 w-9 cursor-pointer items-center justify-center"
            title="Open Containing Folder in Explorer"
          >
            <XeroFolderIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Clean divider-separated metadata list + overview + paths. */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-slate-200/80 py-3.5 dark:border-white/[0.07]">
            {metadataCells.map((cell) => (
              <div key={cell.label}>
                <div className="text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                  {cell.label}
                </div>
                <div className={`mt-0.5 text-xs font-bold text-slate-800 dark:text-slate-100 ${cell.extra ?? ""}`}>
                  {cell.value}
                </div>
              </div>
            ))}
          </div>

          {/* Direct jump into this title's Achievements page */}
          <button
            type="button"
            onClick={() => openAchievementsForGame(game.id)}
            className="w-full cursor-pointer rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-slate-300 dark:border-white/[0.07] dark:bg-[#181c24] dark:hover:border-white/[0.15]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <XeroTrophyIcon className="h-3.5 w-3.5 text-xero-accent" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Achievements
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {hasAchievementsLoaded ? (
                  <>
                    <span>
                      {game.achievementsUnlocked} / {game.achievementsTotal}
                    </span>
                    <span className="font-bold text-xero-accent-text dark:text-xero-accent-text-dark">
                      {achPct}%
                    </span>
                  </>
                ) : (
                  <span>
                    {game.achievementSource.toLowerCase().includes("steam")
                      ? "Steam Ready"
                      : "Not loaded"}
                  </span>
                )}
                <XeroChevronRightIcon className="h-3.5 w-3.5 text-slate-400" />
              </div>
            </div>
            {hasAchievementsLoaded && (
              <div className="mt-2 h-[3px] w-full overflow-hidden rounded-[2px] bg-slate-900/[0.08] dark:bg-white/[0.08]">
                <div
                  style={{ width: `${achPct}%` }}
                  className="h-full rounded-[2px] bg-xero-accent"
                />
              </div>
            )}
          </button>

          {game.description.trim() && (
            <div>
              <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                Overview
              </h3>
              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {game.description}
              </p>
            </div>
          )}

          {assignedCategories.length > 0 && (
            <div>
              <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                Collections
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {assignedCategories.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:border-white/[0.08] dark:bg-[#181c24] dark:text-slate-200"
                  >
                    {c.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowFileInfo((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-slate-400 transition-colors hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
            >
              {showFileInfo ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>File &amp; Launch Info</span>
            </button>

            {showFileInfo && (
              <div className="mt-2.5 space-y-3 rounded-lg border border-slate-200/90 bg-slate-100/75 p-4 dark:border-white/[0.07] dark:bg-[#101319]">
                <div>
                  <div className="text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                    Target File Path
                  </div>
                  <div className="mt-1 break-all font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {game.executablePath}
                  </div>
                </div>

                {game.workingDir && (
                  <div>
                    <div className="text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                      Working Directory
                    </div>
                    <div className="mt-1 break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {game.workingDir}
                    </div>
                  </div>
                )}

                {(game.launchArgs || emulator) && (
                  <div>
                    <div className="flex items-center gap-1 text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                      <Terminal className="h-3 w-3" />
                      <span>Launch Arguments</span>
                    </div>
                    <div className="mt-1 break-all font-mono text-[11px] text-xero-accent-text dark:text-xero-accent-text-dark">
                      {emulator
                        ? `${emulator.argsTemplate} ${game.launchArgs}`.trim()
                        : game.launchArgs}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer remove: first click asks, second confirms. */}
        <div className="border-t border-slate-200/80 bg-white px-6 py-3.5 dark:border-white/[0.08] dark:bg-[#14171e]">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-rose-500/25 bg-rose-500/10 py-2 text-xs font-semibold text-rose-600 transition-colors hover:border-rose-500/40 hover:bg-rose-500/18 active:translate-y-[0.5px] dark:text-rose-400"
            >
              <XeroTrashIcon className="h-3.5 w-3.5" />
              <span>Remove from Library</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="flex-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                Remove from library? (Disk files stay untouched)
              </span>
              <Button
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </Button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  void removeGame(game.id);
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                Confirm
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
