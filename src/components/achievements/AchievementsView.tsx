import React, { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, Loader2, RefreshCw } from "lucide-react";

import { CoverCard } from "@/components/library/CoverCard";
import { useArtworkUrl } from "@/lib/artwork";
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
 * Native PS5/SteamOS-inspired layout: left game sidebar, atmospheric Hero
 * header with cover-tinted backdrop & progress bar, flat filter bar, and a
 * responsive 3-column achievement tile grid with keyboard/gamepad navigation.
 */
export const AchievementsView: React.FC = () => {
  const games = useLibraryStore((s) => s.games);
  const syncGameRecord = useLibraryStore((s) => s.syncGameRecord);
  const showToast = useLibraryStore((s) => s.showToast);
  const setActiveTab = useLibraryStore((s) => s.setActiveTab);
  const goldbergSourceDir = useLibraryStore((s) => s.goldbergSourceDir);
  const openSettingsModal = useLibraryStore((s) => s.openSettingsModal);
  const settingsOpen = useLibraryStore((s) => s.settingsModal.open);
  const editorOpen = useLibraryStore((s) => s.editorModal.open);
  const activeGameId = useLibraryStore((s) => s.activeGameId);

  const [selectedGameId, setSelectedGameId] = useState<string | null>(
    games[0]?.id ?? null
  );
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [fetchingRemote, setFetchingRemote] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "unlocked" | "locked">("all");
  const [query, setQuery] = useState("");
  const [confirmCatalogLookup, setConfirmCatalogLookup] = useState(false);
  const [focusZone, setFocusZone] = useState<"sidebar" | "grid">("grid");
  const [focusedAchIndex, setFocusedAchIndex] = useState(0);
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

  const gridColsRef = useRef(3);
  const handleColumnsChange = useCallback((cols: number) => {
    gridColsRef.current = Math.max(1, cols);
  }, []);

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
        res.achievements.length > 0
          ? `Loaded ${res.achievements.length} achievements & linked file to Watcher`
          : "Linked achievement file to Watcher — waiting for unlocks",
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
        "Please select a valid local Goldberg or CODEX folder (containing steam_api.dll / steam_api64.dll) in Settings first.",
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
        `Auto-tracking enabled (App ID ${res.appId}). Watching: ${res.achievementFilePath}`,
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

  const filteredAchievements = achievements.filter((a) => {
    if (filterMode === "unlocked" && !a.unlocked) return false;
    if (filterMode === "locked" && a.unlocked) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const clampedTileIndex =
    filteredAchievements.length === 0
      ? 0
      : Math.max(0, Math.min(focusedAchIndex, filteredAchievements.length - 1));

  // Reset tile index to 0 whenever the game, filter tab, or search text changes.
  useEffect(() => {
    setFocusedAchIndex(0);
  }, [selectedGame?.id, filterMode, query]);

  // Fall back to sidebar focus when there is no achievement tile to highlight.
  useEffect(() => {
    if (!hasLoaded || filteredAchievements.length === 0) {
      setFocusZone("sidebar");
    }
  }, [hasLoaded, filteredAchievements.length]);

  // Snapshot latest navigation state for unified keyboard + gamepad zone listeners.
  const navRef = useRef({
    games,
    selectedId: selectedGame?.id ?? null,
    filtered: filteredAchievements,
    focusZone,
    tileIndex: clampedTileIndex,
    blocked: Boolean(settingsOpen || editorOpen || goldbergDialogOpen || activeGameId),
    toggleItem: handleToggleItem,
  });
  navRef.current = {
    games,
    selectedId: selectedGame?.id ?? null,
    filtered: filteredAchievements,
    focusZone,
    tileIndex: clampedTileIndex,
    blocked: Boolean(settingsOpen || editorOpen || goldbergDialogOpen || activeGameId),
    toggleItem: handleToggleItem,
  };

  useEffect(() => {
    const navigate = (dir: "left" | "right" | "up" | "down") => {
      const { games: list, selectedId, filtered, focusZone: zone, tileIndex, blocked } =
        navRef.current;
      if (blocked || list.length === 0) return;

      const gameIdx = Math.max(
        0,
        list.findIndex((g) => g.id === selectedId)
      );
      const cols = gridColsRef.current;

      if (zone === "sidebar") {
        if (dir === "up" && gameIdx > 0) {
          setSelectedGameId(list[gameIdx - 1].id);
        } else if (dir === "down" && gameIdx < list.length - 1) {
          setSelectedGameId(list[gameIdx + 1].id);
        } else if (dir === "right" && filtered.length > 0) {
          setFocusZone("grid");
        }
        return;
      }

      if (filtered.length === 0) {
        setFocusZone("sidebar");
        return;
      }

      if (dir === "left") {
        if (tileIndex % cols === 0) {
          setFocusZone("sidebar");
        } else {
          setFocusedAchIndex(Math.max(0, tileIndex - 1));
        }
      } else if (dir === "right") {
        setFocusedAchIndex(Math.min(filtered.length - 1, tileIndex + 1));
      } else if (dir === "up") {
        if (tileIndex - cols >= 0) {
          setFocusedAchIndex(tileIndex - cols);
        }
      } else if (dir === "down") {
        if (tileIndex + cols < filtered.length) {
          setFocusedAchIndex(tileIndex + cols);
        } else if (tileIndex < filtered.length - 1) {
          setFocusedAchIndex(filtered.length - 1);
        }
      }
    };

    const activateFocused = () => {
      const { filtered, focusZone: zone, tileIndex, blocked, toggleItem } = navRef.current;
      if (blocked) return;
      if (zone === "sidebar") {
        if (filtered.length > 0) setFocusZone("grid");
        return;
      }
      const target = filtered[tileIndex];
      if (target) {
        void toggleItem(target.id);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (navRef.current.blocked) return;
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName.toLowerCase();
        if (
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        navigate("left");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        navigate("right");
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        navigate("up");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        navigate("down");
      } else if (e.key === "Enter") {
        // Only intercept Enter when the DOM focus is not on another explicit control.
        const activeEl = document.activeElement;
        if (activeEl && activeEl !== document.body && activeEl.tagName.toLowerCase() === "button") {
          return;
        }
        e.preventDefault();
        activateFocused();
      }
    };

    let rafId = 0;
    const prevButtons: boolean[] = [];
    const held = {
      dir: null as "left" | "right" | "up" | "down" | null,
      startedAt: 0,
      lastFiredAt: 0,
    };

    const pollPad = (now: number) => {
      if (!navRef.current.blocked && typeof navigator.getGamepads === "function") {
        const pads = navigator.getGamepads();
        const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
        if (pad) {
          const buttons = pad.buttons.map((b) => b.pressed || b.value > 0.5);
          const axX = pad.axes[0] ?? 0;
          const axY = pad.axes[1] ?? 0;
          const DEADZONE = 0.38;

          let activeDir: "left" | "right" | "up" | "down" | null = null;
          if (buttons[14] || axX < -DEADZONE) activeDir = "left";
          else if (buttons[15] || axX > DEADZONE) activeDir = "right";
          else if (buttons[12] || axY < -DEADZONE) activeDir = "up";
          else if (buttons[13] || axY > DEADZONE) activeDir = "down";

          if (activeDir === null) {
            held.dir = null;
          } else if (held.dir !== activeDir) {
            held.dir = activeDir;
            held.startedAt = now;
            held.lastFiredAt = now;
            navigate(activeDir);
          } else {
            const heldMs = now - held.startedAt;
            const interval =
              heldMs > 1600 ? 38 : heldMs > 900 ? 65 : heldMs > 350 ? 125 : 275;
            if (now - held.lastFiredAt >= interval) {
              held.lastFiredAt = now;
              navigate(activeDir);
            }
          }

          if (buttons[0] && !prevButtons[0]) {
            activateFocused();
          }

          prevButtons.length = buttons.length;
          for (let i = 0; i < buttons.length; i += 1) {
            prevButtons[i] = buttons[i];
          }
        }
      }
      rafId = window.requestAnimationFrame(pollPad);
    };

    window.addEventListener("keydown", onKeyDown);
    rafId = window.requestAnimationFrame(pollPad);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="relative z-20 flex w-full flex-1 flex-col gap-4 overflow-hidden px-8 pt-3 pb-3 md:px-12">
      {/* ---- Two-column console stage ---------------------------------------- */}
      <div className="flex min-h-0 flex-1 flex-col gap-6 lg:flex-row lg:gap-8">
        <AchievementGameList
          games={games}
          selectedGameId={selectedGame?.id ?? null}
          onSelect={(id) => {
            setSelectedGameId(id);
            setFocusZone("sidebar");
          }}
          zoneActive={focusZone === "sidebar"}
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
            {/* ---- Atmospheric Hero Header ----------------------------------- */}
            <div className="relative overflow-hidden rounded-2xl px-6 py-5 md:px-7 md:py-6">
              {selectedCoverUrl && (
                <>
                  <img
                    src={selectedCoverUrl}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-[1.04] object-cover object-center opacity-22 blur-[2px] transition-opacity duration-500 dark:opacity-28"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#f6f7f9] via-[#f6f7f9]/78 to-[#f6f7f9]/30 dark:from-[#111318] dark:via-[#111318]/78 dark:to-[#111318]/35"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#f6f7f9] via-[#f6f7f9]/55 to-transparent dark:from-[#111318] dark:via-[#111318]/55 dark:to-transparent"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#f6f7f9]/85 via-transparent to-transparent dark:from-[#111318]/85"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#f6f7f9]/70 via-transparent to-transparent dark:from-[#111318]/75"
                  />
                </>
              )}

              <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center md:gap-7">
                {/* Left: flat vertical cover */}
                <div className="w-28 shrink-0 overflow-hidden rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/[0.08] sm:w-32 md:w-36 dark:shadow-[0_16px_38px_rgba(0,0,0,0.62)] dark:ring-white/[0.10]">
                  <CoverCard game={selectedGame} isFocused={false} variant="flat" />
                </div>

                {/* Right: title, progress bar, action buttons & Watching info */}
                <div className="min-w-0 flex-1">
                  {!hasLoaded && (
                    <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
                      <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-slate-500 dark:text-slate-400">
                        {selectedGame.platform || "PC"} ·{" "}
                        {isSteamDetected
                          ? "Steam Ready"
                          : selectedGame.achievementStatus === "unsupported"
                            ? "None"
                            : "Not Loaded"}
                      </span>

                      {!isSteamDetected &&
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
                  )}

                  <h3 className="truncate text-2xl font-extrabold tracking-[0.04em] uppercase text-[#1f242e] leading-tight md:text-[30px] dark:text-[#f3f5f9]">
                    {selectedGame.title}
                  </h3>

                  {hasLoaded && (
                    <div className="mt-3 max-w-md">
                      <div className="flex items-center justify-between gap-3 text-[11px] font-bold tracking-[0.12em] uppercase">
                        <span className="text-slate-600 dark:text-slate-300">
                          Progress · {unlockedCount} / {totalCount} Unlocked
                        </span>
                        <span
                          className={`tabular-nums ${
                            completionPct > 0
                              ? "text-[#eb5747] dark:text-[#ff7868]"
                              : "text-slate-400 dark:text-slate-500"
                          }`}
                        >
                          {completionPct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/[0.10] dark:bg-white/[0.10]">
                        <div
                          style={{ width: `${completionPct}%` }}
                          className="h-full rounded-full bg-[#eb5747] transition-[width] duration-300"
                        />
                      </div>
                    </div>
                  )}

                  {loadingList ? (
                    <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin text-[#eb5747]" />
                      <span>Loading achievements...</span>
                    </div>
                  ) : hasLoaded ? (
                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={fetchingRemote || syncingAll}
                        onClick={() => void handleImportFromFile()}
                        className="inline-flex h-9 items-center gap-2 rounded-full bg-[#ee5a4a] px-5 text-[11px] font-extrabold tracking-[0.12em] uppercase text-white transition hover:bg-[#e65141] disabled:opacity-50"
                      >
                        <FileUp className="h-3.5 w-3.5" />
                        <span>Load File</span>
                      </button>
                      <button
                        type="button"
                        disabled={fetchingRemote || syncingAll}
                        onClick={() => void handleLoadAchievements(true)}
                        className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-900/[0.12] bg-white/80 px-5 text-[11px] font-bold tracking-[0.12em] uppercase text-[#2b303b] transition hover:bg-white disabled:opacity-50 dark:border-white/[0.12] dark:bg-[#1a1e27]/90 dark:text-[#e6e9f2] dark:hover:bg-[#232835]"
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

                  {selectedGame.achievementFilePath && (
                    <div
                      title={selectedGame.achievementFilePath}
                      className="mt-2.5 max-w-xl truncate font-mono text-[10px] text-slate-500/90 dark:text-slate-400/80"
                    >
                      Watching: {selectedGame.achievementFilePath}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ---- Filter strip + 3-column achievement tile grid ------------- */}
            {!loadingList && hasLoaded && (
              <div className="mt-1 flex min-h-0 flex-1 flex-col overflow-hidden">
                <AchievementListPanel
                  achievements={filteredAchievements}
                  totalLoadedCount={achievements.length}
                  unlockedCount={unlockedCount}
                  totalCount={totalCount}
                  filterMode={filterMode}
                  onFilterModeChange={setFilterMode}
                  query={query}
                  onQueryChange={setQuery}
                  gridFocused={focusZone === "grid"}
                  focusedIndex={clampedTileIndex}
                  onFocusTile={(idx) => {
                    setFocusZone("grid");
                    setFocusedAchIndex(idx);
                  }}
                  onColumnsChange={handleColumnsChange}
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
