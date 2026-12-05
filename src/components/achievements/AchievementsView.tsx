import React, { useEffect, useState } from "react";
import { Bell, Eye, FileUp, Loader2, RefreshCw, Trophy } from "lucide-react";

import { CoverCard } from "@/components/library/CoverCard";
import { Button } from "@/components/ui";
import { api, pickAchievementFile } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type {
  AchievementItem,
  GameRecord,
  WatcherMode,
  WatcherStatus,
} from "@/types/models";
import { AchievementGameList } from "./AchievementGameList";
import { AchievementListPanel } from "./AchievementListPanel";
import { AchievementStatusPanel } from "./AchievementStatusPanel";

/**
 * Achievements hub.
 *
 * Orchestrates selection, local/remote loading and watcher mode; the two
 * columns are delegated to `AchievementGameList` and
 * `AchievementListPanel` / `AchievementStatusPanel`.
 */
export const AchievementsView: React.FC = () => {
  const games = useLibraryStore((s) => s.games);
  const syncGameRecord = useLibraryStore((s) => s.syncGameRecord);
  const showToast = useLibraryStore((s) => s.showToast);
  const setActiveTab = useLibraryStore((s) => s.setActiveTab);

  const [selectedGameId, setSelectedGameId] = useState<string | null>(
    games[0]?.id ?? null
  );
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [fetchingRemote, setFetchingRemote] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "unlocked" | "locked">("all");
  const [query, setQuery] = useState("");
  const [confirmCatalogLookup, setConfirmCatalogLookup] = useState(false);
  const [watcherStatus, setWatcherStatus] = useState<WatcherStatus>({
    mode: "running_only",
    active: false,
    watchedCount: 0,
  });

  const selectedGame: GameRecord | null =
    games.find((g) => g.id === selectedGameId) ?? games[0] ?? null;

  useEffect(() => {
    void api
      .getWatcherStatus()
      .then((status) => setWatcherStatus(status))
      .catch(() => {});
  }, [games]);

  useEffect(() => {
    if (!selectedGame && games.length > 0) {
      setSelectedGameId(games[0].id);
    }
  }, [games, selectedGame]);

  // Reload the achievement list whenever the selected game or its counters change.
  useEffect(() => {
    setConfirmCatalogLookup(false);
    setQuery("");
    if (!selectedGame) {
      setAchievements([]);
      return;
    }

    let cancelled = false;
    setLoadingList(true);
    void api
      .getGameAchievements(selectedGame.id)
      .then((items) => {
        if (!cancelled) {
          setAchievements(items);
          setLoadingList(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAchievements([]);
          setLoadingList(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGame?.id, selectedGame?.achievementsUnlocked, selectedGame?.achievementsTotal]);

  // ---- Data actions ------------------------------------------------------------
  const handleLoadAchievements = async (allowTitleLookup: boolean) => {
    if (!selectedGame || fetchingRemote) return;
    setConfirmCatalogLookup(false);
    setFetchingRemote(true);
    try {
      const res = await api.loadGameAchievements(
        selectedGame.id,
        allowTitleLookup
      );
      syncGameRecord(res.game);
      setAchievements(res.achievements);
      if (res.achievements.length > 0) {
        showToast(
          `Loaded ${res.achievements.length} achievements for "${res.game.title}"`,
          "success"
        );
      } else {
        showToast(
          `"${res.game.title}" does not expose Steam achievements (${res.game.achievementSource}).`,
          "info"
        );
      }
    } catch (err) {
      showToast(`Failed to load achievements: ${String(err)}`, "error");
    } finally {
      setFetchingRemote(false);
    }
  };

  const handleImportFromFile = async () => {
    if (!selectedGame || fetchingRemote) return;
    const picked = await pickAchievementFile();
    if (!picked) return;

    setFetchingRemote(true);
    try {
      const res = await api.importAchievementsFromFile(selectedGame.id, picked);
      syncGameRecord(res.game);
      setAchievements(res.achievements);
      showToast(
        `Loaded ${res.achievements.length} achievements from file & linked to Watcher`,
        "success"
      );
      const status = await api.getWatcherStatus();
      setWatcherStatus(status);
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setFetchingRemote(false);
    }
  };

  const handleWatcherModeChange = async (mode: WatcherMode) => {
    localStorage.setItem("xero.watcherMode", mode);
    try {
      const status = await api.setWatcherMode(mode);
      setWatcherStatus(status);
      showToast(
        mode === "always"
          ? "Achievement Watcher set to Always On"
          : mode === "running_only"
            ? "Achievement Watcher active automatically while playing"
            : "Achievement Watcher paused",
        "info"
      );
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleToggleItem = async (achId: string) => {
    try {
      const res = await api.toggleAchievement(achId);
      syncGameRecord(res.game);
      setAchievements(res.achievements);
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  // ---- Empty library ------------------------------------------------------------
  if (games.length === 0) {
    return (
      <div className="relative z-20 flex flex-1 items-center justify-center px-6">
        <div className="max-w-md rounded-3xl border border-white bg-white/85 p-8 text-center shadow-[0_20px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f06252]/12 text-[#eb5747]">
            <Trophy className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900">
            No Games in Library Yet
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Add your Steam or PC games first — XERO will detect achievements or let you load them from any local `.json`, `.ini`, or `.csv` file.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className="mt-5 rounded-full bg-gradient-to-b from-[#f67665] to-[#e95242] px-6 py-2 text-xs font-bold tracking-wider uppercase text-white shadow-[0_8px_20px_rgba(239,90,74,0.34)]"
          >
            Go to Shelf
          </button>
        </div>
      </div>
    );
  }

  // ---- Derived totals ------------------------------------------------------------
  const totalUnlockedAll = games.reduce(
    (sum, g) => sum + (g.achievementsUnlocked || 0),
    0
  );
  const totalPossibleAll = games.reduce(
    (sum, g) => sum + (g.achievementsTotal || 0),
    0
  );

  const unlockedCount = selectedGame?.achievementsUnlocked ?? 0;
  const totalCount = selectedGame?.achievementsTotal ?? 0;
  const completionPct =
    totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  const isSteamDetected =
    selectedGame?.achievementSource.toLowerCase().includes("steam") ?? false;
  const isConsoleRom =
    selectedGame?.achievementSource.toLowerCase().includes("console") ?? false;

  return (
    <div className="relative z-20 mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 overflow-hidden px-8 pb-3 pt-1 md:px-12">
      {/* ---- Top overview + watcher strip ------------------------------------ */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white bg-white/82 px-5 py-3 shadow-[0_10px_30px_rgba(15,23,42,0.05)] backdrop-blur-xl">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#f67665] to-[#e95242] text-white shadow-[0_6px_16px_rgba(239,90,74,0.35)]">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold tracking-wide uppercase text-slate-900">
                XERO Achievements Hub
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                {totalUnlockedAll}
                {totalPossibleAll > 0 ? ` / ${totalPossibleAll}` : ""} Unlocked
              </span>
            </div>
            <div className="text-xs text-slate-500">
              Load achievements from local files (`.json`, `.ini`, `.csv`) or Steam, and watch live unlocks while playing.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 shadow-2xs">
            <span
              className={`h-2 w-2 rounded-full ${
                watcherStatus.mode === "always"
                  ? "bg-emerald-500 animate-pulse"
                  : watcherStatus.mode === "running_only"
                    ? "bg-amber-400"
                    : "bg-slate-300"
              }`}
            />
            <Eye className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-[11px] font-bold text-slate-600">Watcher:</span>
            <select
              value={watcherStatus.mode}
              onChange={(e) =>
                void handleWatcherModeChange(e.target.value as WatcherMode)
              }
              aria-label="Achievement Watcher Mode"
              className="cursor-pointer bg-transparent text-[11px] font-extrabold text-slate-900 focus:outline-none"
            >
              <option value="running_only">Auto While Playing</option>
              <option value="always">Always Watching ({watcherStatus.watchedCount})</option>
              <option value="off">Off</option>
            </select>
          </div>

          <Button
            onClick={() =>
              void api.testAchievementToast(selectedGame?.title ?? "XERO")
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-bold text-slate-700 shadow-2xs"
            title="Preview corner achievement unlock popup & chime"
          >
            <Bell className="h-3.5 w-3.5 text-[#eb5747]" />
            <span>Test Popup</span>
          </Button>
        </div>
      </div>

      {/* ---- Two-column layout ---------------------------------------------- */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
        <AchievementGameList
          games={games}
          selectedGameId={selectedGame?.id ?? null}
          onSelect={setSelectedGameId}
        />

        {selectedGame && (
          <div className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-white bg-white/82 shadow-[0_14px_38px_rgba(15,23,42,0.06)] backdrop-blur-xl lg:col-span-8">
            {/* Selected game header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/75 bg-white/60 px-6 py-4">
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <div className="w-14 shrink-0">
                  <CoverCard game={selectedGame} isFocused={false} variant="flat" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        isSteamDetected
                          ? "bg-sky-500/12 text-sky-700"
                          : "bg-slate-200/80 text-slate-600"
                      }`}
                    >
                      {selectedGame.achievementSource}
                    </span>
                    {selectedGame.achievementStatus === "loaded" && (
                      <span className="text-xs font-bold text-[#df4d3d]">
                        {unlockedCount} / {totalCount} ({completionPct}%)
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 truncate text-lg font-extrabold uppercase tracking-tight text-slate-900">
                    {selectedGame.title}
                  </h3>
                  {selectedGame.achievementFilePath && (
                    <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                      Watching: {selectedGame.achievementFilePath}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  disabled={fetchingRemote}
                  onClick={() => void handleImportFromFile()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs disabled:opacity-50"
                  title="Import achievements.json, achievements.ini, .csv, or .txt and watch it live"
                >
                  <FileUp className="h-3.5 w-3.5 text-[#eb5747]" />
                  <span>Load from File</span>
                </Button>

                {selectedGame.achievementStatus === "loaded" && (
                  <Button
                    disabled={fetchingRemote}
                    onClick={() => void handleLoadAchievements(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-[#eb5747] ${
                        fetchingRemote ? "animate-spin" : ""
                      }`}
                    />
                    <span>{fetchingRemote ? "Syncing..." : "Sync"}</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Panel body */}
            {loadingList ? (
              <div className="flex flex-1 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-[#eb5747]" />
              </div>
            ) : selectedGame.achievementStatus === "loaded" &&
              achievements.length > 0 ? (
              <AchievementListPanel
                achievements={achievements}
                unlockedCount={unlockedCount}
                totalCount={totalCount}
                filterMode={filterMode}
                onFilterModeChange={setFilterMode}
                query={query}
                onQueryChange={setQuery}
                onToggleItem={handleToggleItem}
              />
            ) : (
              <AchievementStatusPanel
                selectedGame={selectedGame}
                isSteamDetected={isSteamDetected}
                isConsoleRom={isConsoleRom}
                fetchingRemote={fetchingRemote}
                confirmCatalogLookup={confirmCatalogLookup}
                onSetConfirmCatalogLookup={setConfirmCatalogLookup}
                onLoadAchievements={handleLoadAchievements}
                onImportFromFile={handleImportFromFile}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
