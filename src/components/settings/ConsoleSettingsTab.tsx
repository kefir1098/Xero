import React, { useEffect, useState } from "react";
import { Bell, Eye, FolderOpen, Sparkles, Wand2 } from "lucide-react";

import { Button, cn, SURFACE_CLASS, Toggle } from "@/components/ui";
import { api, pickFolder, windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { AutoCoverPolicy, WatcherMode, WatcherStatus } from "@/types/models";

/** Settings → Console Settings: boot intro, cover policy, window & storage. */
export const ConsoleSettingsTab: React.FC = () => {
  const minimizeOnLaunch = useLibraryStore((s) => s.minimizeOnLaunch);
  const setMinimizeOnLaunch = useLibraryStore((s) => s.setMinimizeOnLaunch);
  const autoCoverPolicy = useLibraryStore((s) => s.autoCoverPolicy);
  const setAutoCoverPolicy = useLibraryStore((s) => s.setAutoCoverPolicy);
  const bootIntroEnabled = useLibraryStore((s) => s.bootIntroEnabled);
  const setBootIntroEnabled = useLibraryStore((s) => s.setBootIntroEnabled);
  const bootSoundEnabled = useLibraryStore((s) => s.bootSoundEnabled);
  const setBootSoundEnabled = useLibraryStore((s) => s.setBootSoundEnabled);
  const goldbergSourceDir = useLibraryStore((s) => s.goldbergSourceDir);
  const setGoldbergSourceDir = useLibraryStore((s) => s.setGoldbergSourceDir);
  const replayBootIntro = useLibraryStore((s) => s.replayBootIntro);
  const games = useLibraryStore((s) => s.games);
  const requestCoverLookup = useLibraryStore((s) => s.requestCoverLookup);
  const isFullscreen = useLibraryStore((s) => s.isFullscreen);
  const setIsFullscreen = useLibraryStore((s) => s.setIsFullscreen);
  const appDataDir = useLibraryStore((s) => s.appDataDir);
  const closeSettingsModal = useLibraryStore((s) => s.closeSettingsModal);
  const showToast = useLibraryStore((s) => s.showToast);

  const [watcherStatus, setWatcherStatus] = useState<WatcherStatus>({
    mode: "running_only",
    active: false,
    watchedCount: 0,
  });

  useEffect(() => {
    void api
      .getWatcherStatus()
      .then((status) => setWatcherStatus(status))
      .catch(() => {});
  }, []);

  const handlePickGoldbergFolder = async () => {
    const picked = await pickFolder("Select a folder containing your steam_api.dll / steam_api64.dll");
    if (!picked) return;
    setGoldbergSourceDir(picked);
    showToast("Local Goldberg source folder saved", "success");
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

  return (
    <div className="space-y-4">
      {/* ---- Boot intro ------------------------------------------------------ */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900">
              XERO Startup Boot Intro
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              Play the console startup animation and synthesized harmonic chime when XERO launches.
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={replayBootIntro}
              className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Replay Intro
            </button>

            <Toggle
              checked={bootIntroEnabled}
              onToggle={() => setBootIntroEnabled(!bootIntroEnabled)}
              title="Toggle Startup Intro"
            />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
          <span className="text-xs font-medium text-slate-600">
            Startup Console Chime Sound
          </span>
          <Toggle
            checked={bootSoundEnabled}
            onToggle={() => setBootSoundEnabled(!bootSoundEnabled)}
          />
        </div>
      </div>

      {/* ---- Achievement Watcher -------------------------------------------- */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900">
              Achievement Watcher
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              Monitor imported achievement files in real time and trigger corner unlock popups.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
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
              <select
                value={watcherStatus.mode}
                onChange={(e) =>
                  void handleWatcherModeChange(e.target.value as WatcherMode)
                }
                aria-label="Achievement Watcher Mode"
                className="cursor-pointer bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
              >
                <option value="running_only">Auto While Playing</option>
                <option value="always">
                  Always Watching ({watcherStatus.watchedCount})
                </option>
                <option value="off">Off</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void api.testAchievementToast("XERO")}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <Bell className="h-3.5 w-3.5 text-[#eb5747]" />
              <span>Test Popup</span>
            </button>
          </div>
        </div>
      </div>

      {/* ---- Bring-Your-Own Goldberg ---------------------------------------- */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Wand2 className="h-4 w-4 text-[#eb5747]" />
              <span>Bring Your Own Goldberg (Optional)</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              Point XERO at your own local folder containing steam_api.dll and/or steam_api64.dll.
              XERO ships no emulator files; nothing is copied until you confirm it per game.
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePickGoldbergFolder()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#eb5747]" />
              <span>{goldbergSourceDir ? "Change Folder" : "Choose Folder"}</span>
            </button>
            {goldbergSourceDir && (
              <button
                type="button"
                onClick={() => setGoldbergSourceDir("")}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-50"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-[11px] text-slate-600">
          {goldbergSourceDir || "No Goldberg folder selected"}
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          Not for games with active anti-cheat (e.g. Easy Anti-Cheat, BattlEye, VAC) or online modes.
        </p>
      </div>

      {/* ---- Automatic cover finder ----------------------------------------- */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900">
              Automatic Game Cover Finder
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              Choose whether Aurora Desk asks before finding missing box art covers online, fetches them automatically, or stays 100% offline.
            </div>
          </div>

          <select
            value={autoCoverPolicy}
            onChange={(e) => setAutoCoverPolicy(e.target.value as AutoCoverPolicy)}
            className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 focus:border-[#f06252] focus:outline-none"
          >
            <option value="ask">Ask me first (Default)</option>
            <option value="always">Always find covers automatically</option>
            <option value="never">Never search online</option>
          </select>
        </div>

        {(() => {
          const missing = games.filter((g) => !g.coverPath.trim());
          return (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500">
                {missing.length === 0
                  ? "All games in your library currently have cover artwork."
                  : `${missing.length} ${
                      missing.length === 1 ? "game is" : "games are"
                    } currently missing cover artwork.`}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  disabled={games.length === 0}
                  onClick={() => {
                    closeSettingsModal();
                    requestCoverLookup(games, "manual", true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#eb5747]" />
                  <span>Upgrade Covers to HD ({games.length})</span>
                </Button>
                <button
                  type="button"
                  disabled={missing.length === 0}
                  onClick={() => {
                    closeSettingsModal();
                    requestCoverLookup(missing, "manual", false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f06252]/12 px-4 py-1.5 text-xs font-bold text-[#df4d3d] transition hover:bg-[#f06252]/20 disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Find Missing Covers ({missing.length})</span>
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ---- Background mode ------------------------------------------------- */}
      <div className={cn(SURFACE_CLASS, "flex items-center justify-between p-4")}>
        <div>
          <div className="text-sm font-bold text-slate-900">
            Low-Resource Background Mode on Launch
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Automatically minimize Aurora Desk and suspend animations while a game or emulator is running, then restore focus on exit.
          </div>
        </div>
        <Toggle
          checked={minimizeOnLaunch}
          onToggle={() => setMinimizeOnLaunch(!minimizeOnLaunch)}
        />
      </div>

      {/* ---- Fullscreen ------------------------------------------------------ */}
      <div className={cn(SURFACE_CLASS, "flex items-center justify-between p-4")}>
        <div>
          <div className="text-sm font-bold text-slate-900">
            Console Fullscreen Mode (F11 / Alt+Enter)
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Expands Aurora Desk edge-to-edge and auto-hides the window controls during controller navigation.
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            const next = await windowControls.toggleFullscreen();
            setIsFullscreen(next);
          }}
          className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          {isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
        </button>
      </div>

      {/* ---- Storage location ------------------------------------------------ */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="text-sm font-bold text-slate-900">
          Offline Storage Location
        </div>
        <div className="mt-1 font-mono text-xs text-slate-600">
          {appDataDir || "%APPDATA%\\AuroraDesk"}
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Contains library.db (SQLite WAL) and managed cover/banner assets.
        </p>
        {appDataDir && (
          <button
            type="button"
            onClick={() => void api.openContainingFolder(appDataDir)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#f06252]" />
            Open AppData Folder
          </button>
        )}
      </div>
    </div>
  );
};
