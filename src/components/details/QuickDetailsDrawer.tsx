import React, { useState } from "react";
import {
  Calendar,
  Clock,
  Cpu,
  Edit3,
  FolderOpen,
  Play,
  Sparkles,
  Star,
  Tag,
  Terminal,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui";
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

  // Subscribe to the game list so the drawer refreshes after edits.
  useLibraryStore((s) => s.games);

  // First click on Remove switches to an inline "are you sure?" row.
  const [confirmDelete, setConfirmDelete] = useState(false);

  const game = getFocusedGame();
  const bannerUrl = useArtworkUrl(game ? game.bannerPath || game.coverPath : "");
  if (!isDetailsOpen || !game) return null;

  // Resolve relations and a deterministic fallback theme for the banner.
  const emulator = game.emulatorId
    ? emulators.find((e) => e.id === game.emulatorId) ?? null
    : null;
  const assignedCategories = categories.filter((c) => game.categoryIds.includes(c.id));
  const theme = getGameTheme(game.title, game.platform);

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
        className="absolute inset-0 bg-slate-900/20 backdrop-blur-xs transition-opacity dark:bg-black/55"
      />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col overflow-hidden border-l border-white bg-[#f9fafb]/95 text-slate-800 shadow-[0_0_60px_rgba(15,23,42,0.16)] backdrop-blur-2xl dark:border-white/[0.08] dark:bg-[#161920]/96 dark:text-slate-200 dark:shadow-[0_0_70px_rgba(0,0,0,0.68)]">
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
          <div className="absolute inset-0 bg-gradient-to-t from-[#f9fafb] via-[#f9fafb]/35 to-transparent dark:from-[#161920] dark:via-[#161920]/45" />

          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              setDetailsOpen(false);
            }}
            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/85 text-slate-700 shadow-sm ring-1 ring-black/[0.06] transition hover:bg-white hover:text-black dark:bg-[#1c2029]/90 dark:text-slate-300 dark:ring-white/[0.12] dark:hover:bg-[#252a36] dark:hover:text-white"
            title="Close Details (Esc / B)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cover thumbnail, platform/emulator badges, and title. */}
        <div className="-mt-16 relative z-10 flex items-end gap-4 px-6">
          <div className="w-24 shrink-0">
            <CoverCard game={game} isFocused={false} />
          </div>
          <div className="min-w-0 flex-1 pb-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-[#f06252]/12 px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-[#e04f3f] dark:bg-[#f06252]/18 dark:text-[#ff7868]">
                {game.platform}
              </span>
              {emulator && (
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/12 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/18 dark:text-sky-300">
                  <Cpu className="h-3 w-3" />
                  {emulator.name}
                </span>
              )}
            </div>
            <h2 className="mt-1.5 line-clamp-2 text-xl font-extrabold uppercase tracking-tight text-slate-900 dark:text-white">
              {game.title}
            </h2>
          </div>
        </div>

        {/* Launch, favorite, edit, auto-cover, and open-folder actions. */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-b border-slate-200/80 px-6 pb-5 dark:border-white/[0.08]">
          <Button
            variant="primary"
            onClick={() => {
              setDetailsOpen(false);
              void launchGame(game.id);
            }}
            className="flex flex-1 items-center justify-center gap-2 px-5 py-2.5 shadow-[0_8px_20px_rgba(239,90,74,0.35)]"
          >
            <Play className="h-3.5 w-3.5 fill-white" />
            <span>Launch</span>
          </Button>

          <button
            type="button"
            onClick={() => void toggleFavorite(game.id)}
            className={`flex h-10 w-10 items-center justify-center rounded-full border transition ${
              game.isFavorite
                ? "border-amber-300 bg-amber-50 text-amber-500 dark:border-amber-500/40 dark:bg-amber-500/14 dark:text-amber-300"
                : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-300 dark:hover:bg-[#2a303d] dark:hover:text-white"
            }`}
            title="Toggle Favorite"
          >
            <Star className={`h-4 w-4 ${game.isFavorite ? "fill-amber-400 text-amber-400" : ""}`} />
          </button>

          <Button
            onClick={() => {
              setDetailsOpen(false);
              openEditGameModal(game);
            }}
            className="flex h-10 items-center gap-1.5 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit</span>
          </Button>

          <button
            type="button"
            onClick={() => {
              setDetailsOpen(false);
              requestCoverLookup([game], "manual", true);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-[#eb5747] transition hover:bg-[#f06252]/10 dark:border-white/[0.10] dark:bg-[#222732] dark:hover:bg-[#f06252]/18"
            title="Auto-Find Cover Art"
          >
            <Sparkles className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleOpenFolder}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-300 dark:hover:bg-[#2a303d] dark:hover:text-white"
            title="Open Containing Folder in Explorer"
          >
            <FolderOpen className="h-4 w-4" />
          </button>
        </div>

        {/* Playtime / last played / year / genre cards plus description. */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs dark:border-white/[0.08] dark:bg-[#1c2029]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Timer className="h-3.5 w-3.5 text-[#eb5747]" />
                <span>Playtime</span>
              </div>
              <div className="mt-1 text-xs font-bold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                {formatPlaytime(game.playtimeSeconds)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs dark:border-white/[0.08] dark:bg-[#1c2029]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5 text-sky-500" />
                <span>Last Played</span>
              </div>
              <div className="mt-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                {formatLastPlayed(game.lastPlayed)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs dark:border-white/[0.08] dark:bg-[#1c2029]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Calendar className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                <span>Release Year</span>
              </div>
              <div className="mt-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                {game.releaseYear ?? "—"}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs dark:border-white/[0.08] dark:bg-[#1c2029]">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Tag className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                <span>Genre</span>
              </div>
              <div className="mt-1 truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                {game.genre || "—"}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
              Overview
            </h3>
            <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {game.description ||
                "No description added yet. Click Edit to customize description, box art cover, background banner, or launch parameters."}
            </p>
          </div>

          {assignedCategories.length > 0 && (
            <div>
              <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                Collections
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {assignedCategories.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 dark:border-white/[0.10] dark:bg-[#1c2029] dark:text-slate-200"
                  >
                    {c.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3 rounded-xl border border-slate-200/90 bg-slate-100/75 p-4 dark:border-white/[0.08] dark:bg-[#12151b]">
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
                <div className="mt-1 break-all font-mono text-[11px] text-[#d94838] dark:text-[#ff7868]">
                  {emulator
                    ? `${emulator.argsTemplate} ${game.launchArgs}`.trim()
                    : game.launchArgs}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer remove: first click asks, second confirms. */}
        <div className="border-t border-slate-200/80 bg-white/80 px-6 py-3.5 dark:border-white/[0.08] dark:bg-[#14171f]/85">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-rose-200 bg-rose-50 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-500/12 dark:text-rose-400 dark:hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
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
                className="rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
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
