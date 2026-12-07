import React, { useEffect, useRef, useState } from "react";
import { FileUp, Loader2, RefreshCw } from "lucide-react";

import { CoverCard } from "@/components/library/CoverCard";
import { extractVibrantPalette, useArtworkUrl } from "@/lib/artwork";
import { api, pickAchievementFile } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { AchievementItem, GameRecord, SteamApiInspection } from "@/types/models";
import { AchievementGameList } from "./AchievementGameList";
import { AchievementListPanel } from "./AchievementListPanel";
import { AchievementStatusPanel } from "./AchievementStatusPanel";
import { AutoTrackingButton } from "./AutoTrackingButton";
import { GoldbergSetupDialog } from "./GoldbergSetupDialog";

/**
 * Achievements hub.
 *
 * Floating console layout matching the 3D shelf: no enclosing white dashboard
 * boxes, a prominent 3D cover hero with ambient color wash, and signature
 * pill buttons.
 */
export const AchievementsView: React.FC = () => {
  const games = useLibraryStore((s) => s.games);
  const syncGameRecord = useLibraryStore((s) => s.syncGameRecord);
  const showToast = useLibraryStore((s) => s.showToast);
  const setActiveTab = useLibraryStore((s) => s.setActiveTab);
  const goldbergSourceDir = useLibraryStore((s) => s.goldbergSourceDir);
  const openSettingsModal = useLibraryStore((s) => s.openSettingsModal);

  const [selectedGameId, setSelectedGameId] = useState<string | null>(
    games[0]?.id ?? null
  );
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [fetchingRemote, setFetchingRemote] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "unlocked" | "locked">("all");
  const [query, setQuery] = useState("");
  const [confirmCatalogLookup, setConfirmCatalogLookup] = useState(false);
  const [heroGlow, setHeroGlow] = useState<string>("rgba(240, 98, 82, 0.20)");
  const [steamApiInspection, setSteamApiInspection] =
    useState<SteamApiInspection | null>(null);
  const [inspectionNonce, setInspectionNonce] = useState(0);
  const [goldbergDialogOpen, setGoldbergDialogOpen] = useState(false);
  const [goldbergGameId, setGoldbergGameId] = useState<string | null>(null);
  const [goldbergInspection, setGoldbergInspection] =
    useState<SteamApiInspection | null>(null);
  const [goldbergBusy, setGoldbergBusy] = useState(false);
  const [syncAllProgress, setSyncAllProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);

  const selectedGame: GameRecord | null =
    games.find((g) => g.id === selectedGameId) ?? games[0] ?? null;

  const selectedGameIdRef = useRef<string | null>(selectedGame?.id ?? null);
  selectedGameIdRef.current = selectedGame?.id ?? null;

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const selectedCoverUrl = useArtworkUrl(
    selectedGame?.bannerPath || selectedGame?.coverPath || ""
  );

  // Sample vibrant ambient glow from the selected game's artwork.
  useEffect(() => {
    let cancelled = false;
    if (!selectedCoverUrl) {
      setHeroGlow("rgba(240, 98, 82, 0.16)");
      return;
    }
    void extractVibrantPalette(selectedCoverUrl).then((palette) => {
      if (!cancelled) {
        setHeroGlow(palette[0]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedCoverUrl]);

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
  }, [
    selectedGame?.id,
    selectedGame?.achievementsUnlocked,
    selectedGame?.achievementsTotal,
  ]);

  // Inspect the selected PC game's folder for a replaceable Steam API DLL.
  useEffect(() => {
    if (
      !selectedGame ||
      selectedGame.emulatorId ||
      (!selectedGame.workingDir.trim() && !selectedGame.executablePath.trim())
    ) {
      setSteamApiInspection(null);
      return;
    }

    let cancelled = false;
    setSteamApiInspection(null);
    void api
      .inspectGameSteamApi(selectedGame.id, goldbergSourceDir)
      .then((inspection) => {
        if (!cancelled) setSteamApiInspection(inspection);
      })
      .catch(() => {
        if (!cancelled) setSteamApiInspection(null);
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedGame?.id,
    selectedGame?.emulatorId,
    selectedGame?.workingDir,
    selectedGame?.executablePath,
    goldbergSourceDir,
    inspectionNonce,
  ]);

  // ---- Data actions ------------------------------------------------------------
  const syncingAll = syncAllProgress !== null;

  const unloadedSyncTargets = games.filter((g) => {
    const isPc =
      !g.emulatorId &&
      (!g.platform.trim() || g.platform.trim().toLowerCase() === "pc");
    return (
      isPc &&
      g.achievementStatus !== "loaded" &&
      g.achievementStatus !== "unsupported"
    );
  });

  const handleLoadAchievements = async (allowTitleLookup: boolean) => {
    if (!selectedGame || fetchingRemote || syncingAll) return;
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

  const handleSyncAll = async () => {
    if (syncingAll || fetchingRemote || unloadedSyncTargets.length === 0) {
      return;
    }

    const targets = [...unloadedSyncTargets];
    let loadedCount = 0;

    setSyncAllProgress({ current: 0, total: targets.length });
    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (!mountedRef.current) return;
        const target = targets[i];
        setSyncAllProgress({ current: i + 1, total: targets.length });
        try {
          const res = await api.loadGameAchievements(target.id, true);
          if (!mountedRef.current) return;
          syncGameRecord(res.game);
          if (res.game.id === selectedGameIdRef.current) {
            setAchievements(res.achievements);
          }
          if (res.achievements.length > 0) {
            loadedCount += 1;
          }
        } catch {
          // Silently skip games without Steam achievements or lookup failures.
        }
      }

      if (!mountedRef.current) return;
      showToast(
        loadedCount > 0
          ? `Synced achievements for ${loadedCount} ${loadedCount === 1 ? "game" : "games"}.`
          : "All games checked.",
        loadedCount > 0 ? "success" : "info"
      );
    } finally {
      if (mountedRef.current) {
        setSyncAllProgress(null);
      }
    }
  };

  const handleImportFromFile = async () => {
    if (!selectedGame || fetchingRemote || syncingAll) return;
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
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setFetchingRemote(false);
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

  const handleResetStatus = async () => {
    if (!selectedGame || fetchingRemote || syncingAll) return;
    setFetchingRemote(true);
    try {
      const updated = await api.resetGameAchievementStatus(selectedGame.id);
      syncGameRecord(updated);
      setAchievements([]);
      showToast(`Reset achievement status for "${updated.title}"`, "info");
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setFetchingRemote(false);
    }
  };

  // ---- Opt-in Goldberg setup ----------------------------------------------------
  const goldbergActive = steamApiInspection?.isActive ?? false;
  const showGoldbergButton =
    (steamApiInspection?.dlls.length ?? 0) > 0 || goldbergActive;
  const goldbergTargetGame =
    games.find((game) => game.id === goldbergGameId) ?? selectedGame;

  const handleRestoreOneClick = async (gameId: string) => {
    if (goldbergBusy) return;
    setGoldbergBusy(true);
    try {
      const res = await api.restoreOriginalSteamApi(gameId);
      syncGameRecord(res.game);
      showToast("Original DLL restored.", "success");
      setInspectionNonce((value) => value + 1);
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setGoldbergBusy(false);
    }
  };

  const handleGoldbergAction = () => {
    if (!selectedGame || !steamApiInspection || goldbergBusy) return;

    // 1-click restore when Goldberg backup is currently active
    if (steamApiInspection.isActive) {
      void handleRestoreOneClick(selectedGame.id);
      return;
    }

    // Require a valid local Goldberg folder in Settings before opening the dialog
    const hasValidGoldbergDir =
      Boolean(goldbergSourceDir.trim()) &&
      (steamApiInspection.sourceApi32 || steamApiInspection.sourceApi64);

    if (!hasValidGoldbergDir) {
      showToast(
        "Please select a valid local Goldberg folder (containing steam_api.dll / steam_api64.dll) in Settings first.",
        "info"
      );
      openSettingsModal("preferences");
      return;
    }

    setGoldbergGameId(selectedGame.id);
    setGoldbergInspection(steamApiInspection);
    setGoldbergDialogOpen(true);
  };

  const handleGoldbergConfirm = async (appId: string) => {
    if (!goldbergGameId || !goldbergDialogOpen) return;
    setGoldbergBusy(true);
    try {
      const res = await api.enableGoldbergSetup(
        goldbergGameId,
        appId,
        goldbergSourceDir
      );
      syncGameRecord(res.game);
      showToast(
        `Goldberg auto-tracking enabled (App ID ${res.appId}). Watching: ${res.achievementFilePath}`,
        "success"
      );
      setGoldbergDialogOpen(false);
      setGoldbergGameId(null);
      setGoldbergInspection(null);
      setInspectionNonce((value) => value + 1);
    } catch (err) {
      showToast(String(err), "error");
    } finally {
      setGoldbergBusy(false);
    }
  };

  // ---- Empty library ------------------------------------------------------------
  if (games.length === 0) {
    return (
      <div className="relative z-20 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          No Games in Library Yet
        </h2>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Add your Steam or PC games first to manage and track achievements.
        </p>
        <button
          type="button"
          onClick={() => setActiveTab("all")}
          className="mt-5 rounded-full bg-[#ee5a4a] px-7 py-2.5 text-xs font-extrabold tracking-[0.14em] uppercase text-white shadow-md hover:bg-[#e65141]"
        >
          Go to Shelf
        </button>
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
  const hasLoaded =
    selectedGame?.achievementStatus === "loaded" && achievements.length > 0;

  return (
    <div className="relative z-20 flex w-full flex-1 flex-col gap-4 overflow-hidden px-8 pt-3 pb-3 md:px-12">
      {/* ---- Floating two-column stage (no enclosing white cards) ------------ */}
      <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row lg:gap-8">
        <AchievementGameList
          games={games}
          selectedGameId={selectedGame?.id ?? null}
          onSelect={setSelectedGameId}
          totalUnlockedAll={totalUnlockedAll}
          totalPossibleAll={totalPossibleAll}
          unloadedCount={unloadedSyncTargets.length}
          syncingAll={syncingAll}
          syncProgress={syncAllProgress}
          disabled={fetchingRemote}
          onSyncAll={() => void handleSyncAll()}
        />

        {selectedGame && (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* ---- Selected game Hero ---------------------------------------- */}
            <div className="relative flex flex-col gap-6 pt-2 pb-5 sm:flex-row sm:items-center md:gap-9">
              {/* Softly feathered cover-tinted wash behind the 3D cover & header */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-8 -top-10 bottom-0 opacity-35 transition-all duration-500 dark:opacity-28"
                style={{
                  background: `radial-gradient(ellipse 340px 210px at 110px 105px, ${heroGlow} 0%, transparent 72%)`,
                }}
              />

              {/* 3D Physical Keep-Case matching the Carousel look */}
              <div className="aurora-stage-3d relative z-10 w-36 shrink-0 md:w-44">
                <div
                  style={{ transform: "rotateY(10deg) rotateX(1deg)" }}
                  className="aurora-preserve-3d transition-transform duration-300"
                >
                  <CoverCard
                    game={selectedGame}
                    isFocused
                    variant="case3d"
                    showDisc={false}
                    hideDisc
                  />
                </div>
              </div>

              {/* Hero title, thin red accent bar, metadata, and actions */}
              <div className="relative z-10 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
                    {selectedGame.platform || "PC"} ·{" "}
                    {hasLoaded
                      ? `${unlockedCount} / ${totalCount} Unlocked (${completionPct}%)`
                      : isSteamDetected
                        ? "Steam Ready"
                        : selectedGame.achievementStatus === "unsupported"
                          ? "None"
                          : "Not Loaded"}
                  </span>

                  {!hasLoaded &&
                    !isSteamDetected &&
                    !isConsoleRom &&
                    (selectedGame.achievementStatus === "unsupported" ? (
                      <button
                        type="button"
                        disabled={fetchingRemote || syncingAll}
                        onClick={() => void handleResetStatus()}
                        className="ml-2 text-[11px] font-semibold text-slate-400 underline decoration-slate-300 underline-offset-4 transition hover:text-slate-700 hover:decoration-slate-500 disabled:opacity-50 dark:text-slate-400 dark:decoration-slate-600 dark:hover:text-slate-200 dark:hover:decoration-slate-400"
                      >
                        Reset Status
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={fetchingRemote || syncingAll}
                        onClick={() => void handleLoadAchievements(false)}
                        className="ml-2 text-[11px] font-semibold text-slate-400 underline decoration-slate-300 underline-offset-4 transition hover:text-slate-700 hover:decoration-slate-500 disabled:opacity-50 dark:text-slate-400 dark:decoration-slate-600 dark:hover:text-slate-200 dark:hover:decoration-slate-400"
                      >
                        Mark as None
                      </button>
                    ))}
                </div>

                <h3 className="mt-2 truncate text-2xl font-extrabold tracking-[0.04em] uppercase text-[#262b36] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)] md:text-[32px] leading-tight dark:text-[#f3f5f9] dark:drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
                  {selectedGame.title}
                </h3>

                {/* Signature thin coral accent rule */}
                <div className="mt-2 h-[2.5px] w-12 rounded-full bg-[#f06252] shadow-[0_2px_8px_rgba(240,98,82,0.45)]" />

                {selectedGame.achievementFilePath && (
                  <div className="mt-2 truncate font-mono text-[10px] text-slate-400 dark:text-slate-500">
                    Watching: {selectedGame.achievementFilePath}
                  </div>
                )}

                {loadingList ? (
                  <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-[#eb5747]" />
                    <span>Loading achievements...</span>
                  </div>
                ) : hasLoaded ? (
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={fetchingRemote || syncingAll}
                      onClick={() => void handleImportFromFile()}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-white/88 px-5 text-[11px] font-bold tracking-[0.12em] uppercase text-[#2b303b] shadow-xs ring-1 ring-slate-900/[0.09] transition hover:bg-white disabled:opacity-50 dark:bg-[#1e222c] dark:text-[#e6e9f2] dark:ring-white/[0.10] dark:hover:bg-[#262b38]"
                    >
                      <FileUp className="h-3.5 w-3.5 text-[#eb5747]" />
                      <span>Load File</span>
                    </button>
                    <button
                      type="button"
                      disabled={fetchingRemote || syncingAll}
                      onClick={() => void handleLoadAchievements(true)}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-white/88 px-5 text-[11px] font-bold tracking-[0.12em] uppercase text-[#2b303b] shadow-xs ring-1 ring-slate-900/[0.09] transition hover:bg-white disabled:opacity-50 dark:bg-[#1e222c] dark:text-[#e6e9f2] dark:ring-white/[0.10] dark:hover:bg-[#262b38]"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 text-[#eb5747] ${
                          fetchingRemote ? "animate-spin" : ""
                        }`}
                      />
                      <span>{fetchingRemote ? "Syncing..." : "Sync"}</span>
                    </button>
                    {showGoldbergButton && (
                      <AutoTrackingButton
                        active={goldbergActive}
                        busy={goldbergBusy}
                        disabled={fetchingRemote || syncingAll}
                        onClick={handleGoldbergAction}
                      />
                    )}
                  </div>
                ) : (
                  <AchievementStatusPanel
                    selectedGame={selectedGame}
                    isSteamDetected={isSteamDetected}
                    isConsoleRom={isConsoleRom}
                    fetchingRemote={fetchingRemote || syncingAll}
                    confirmCatalogLookup={confirmCatalogLookup}
                    onSetConfirmCatalogLookup={setConfirmCatalogLookup}
                    onLoadAchievements={handleLoadAchievements}
                    onImportFromFile={handleImportFromFile}
                    showAutoTracking={showGoldbergButton}
                    autoTrackingActive={goldbergActive}
                    autoTrackingBusy={goldbergBusy}
                    onAutoTracking={handleGoldbergAction}
                  />
                )}
              </div>
            </div>

            {/* ---- Loaded achievement rows (hairline list below Hero) -------- */}
            {!loadingList && hasLoaded && (
              <div className="mt-2 flex min-h-0 flex-1 flex-col overflow-hidden border-t border-slate-900/[0.07] dark:border-white/[0.07]">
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
              </div>
            )}
          </div>
        )}
      </div>

      {goldbergDialogOpen && goldbergInspection && goldbergTargetGame && (
        <GoldbergSetupDialog
          open
          game={goldbergTargetGame}
          inspection={goldbergInspection}
          sourceDir={goldbergSourceDir}
          busy={goldbergBusy}
          onOpenSettings={() => {
            if (goldbergBusy) return;
            setGoldbergDialogOpen(false);
            openSettingsModal("preferences");
          }}
          onCancel={() => {
            if (goldbergBusy) return;
            setGoldbergDialogOpen(false);
            setGoldbergGameId(null);
            setGoldbergInspection(null);
          }}
          onConfirm={(appId) => void handleGoldbergConfirm(appId)}
        />
      )}
    </div>
  );
};
