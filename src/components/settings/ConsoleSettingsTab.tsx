import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Eye,
  FolderOpen,
  Monitor,
  Moon,
  Sparkles,
  Sun,
  Wand2,
} from "lucide-react";

import { Button, cn, SURFACE_CLASS, Toggle } from "@/components/ui";
import { api, isTauriRuntime, pickFolder, windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type {
  AutoCoverPolicy,
  GoldbergSourceValidation,
  ThemeMode,
  WatcherMode,
  WatcherStatus,
} from "@/types/models";

const EMPTY_GOLDBERG_VALIDATION: GoldbergSourceValidation = {
  dir: "",
  exists: false,
  valid: false,
  hasApi32: false,
  hasApi64: false,
  statusLabel: "No steam_api DLL found",
};

/** Settings → Console Settings: appearance, boot intro, achievements/Goldberg, cover policy, window & storage. */
export const ConsoleSettingsTab: React.FC = () => {
  const themeMode = useLibraryStore((s) => s.themeMode);
  const setThemeMode = useLibraryStore((s) => s.setThemeMode);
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
  const [goldbergValidation, setGoldbergValidation] =
    useState<GoldbergSourceValidation>(EMPTY_GOLDBERG_VALIDATION);

  useEffect(() => {
    void api
      .getWatcherStatus()
      .then((status) => setWatcherStatus(status))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const trimmed = goldbergSourceDir.trim();
    if (!trimmed || !isTauriRuntime()) {
      setGoldbergValidation({
        ...EMPTY_GOLDBERG_VALIDATION,
        dir: trimmed,
      });
      return;
    }

    let cancelled = false;
    void api
      .validateGoldbergSourceDir(trimmed)
      .then((res) => {
        if (!cancelled) setGoldbergValidation(res);
      })
      .catch(() => {
        if (!cancelled) {
          setGoldbergValidation({
            ...EMPTY_GOLDBERG_VALIDATION,
            dir: trimmed,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [goldbergSourceDir]);

  const handlePickGoldbergFolder = async () => {
    const picked = await pickFolder(
      "Select local Goldberg folder (containing steam_api.dll / steam_api64.dll)"
    );
    if (!picked) return;
    setGoldbergSourceDir(picked);
    try {
      const check = await api.validateGoldbergSourceDir(picked);
      setGoldbergValidation(check);
      showToast(
        check.valid
          ? `Local Goldberg folder linked: ${check.statusLabel}`
          : "Folder saved — no steam_api DLL found.",
        check.valid ? "success" : "info"
      );
    } catch {
      showToast("Local Goldberg folder saved", "success");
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

  const hasGoldbergPath = Boolean(goldbergSourceDir.trim());

  return (
    <div className="space-y-4">
      {/* ---- Appearance / Dark Mode ------------------------------------------ */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Console Appearance
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Switch between Ceramic Light, Matte Console Graphite Dark, or match Windows system theme.
            </div>
          </div>

          <div className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100/85 p-1 dark:border-white/[0.09] dark:bg-[#12151b]">
            {(
              [
                { id: "light", label: "Light", Icon: Sun },
                { id: "dark", label: "Dark", Icon: Moon },
                { id: "system", label: "System", Icon: Monitor },
              ] as Array<{ id: ThemeMode; label: string; Icon: typeof Sun }>
            ).map(({ id, label, Icon }) => {
              const active = themeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setThemeMode(id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                    active
                      ? "bg-[#eb5747] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ---- Boot intro ------------------------------------------------------ */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              XERO Startup Boot Intro
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Play the console startup animation and synthesized harmonic chime when XERO launches.
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={replayBootIntro}
              className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-200 dark:hover:bg-[#2a303d]"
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

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-white/[0.07]">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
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
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Achievement Watcher
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Monitor imported achievement files in real time and trigger corner unlock popups.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-white/[0.10] dark:bg-[#12151b]">
              <span
                className={`h-2 w-2 rounded-full ${
                  watcherStatus.mode === "always"
                    ? "bg-emerald-500 animate-pulse"
                    : watcherStatus.mode === "running_only"
                      ? "bg-amber-400"
                      : "bg-slate-300 dark:bg-slate-600"
                }`}
              />
              <Eye className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <select
                value={watcherStatus.mode}
                onChange={(e) =>
                  void handleWatcherModeChange(e.target.value as WatcherMode)
                }
                aria-label="Achievement Watcher Mode"
                className="cursor-pointer bg-transparent text-xs font-bold text-slate-800 focus:outline-none dark:bg-[#12151b] dark:text-slate-100"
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
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-200 dark:hover:bg-[#2a303d]"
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
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Wand2 className="h-4 w-4 text-[#eb5747]" />
              <span>Local Goldberg Folder (Bring Your Own Goldberg)</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Link your own local folder containing{" "}
              <code className="font-mono text-[11px]">steam_api.dll</code> and/or{" "}
              <code className="font-mono text-[11px]">steam_api64.dll</code>. XERO ships no DLLs and only modifies game files after explicit confirmation.
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePickGoldbergFolder()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-200 dark:hover:bg-[#2a303d]"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#eb5747]" />
              <span>{hasGoldbergPath ? "Change Folder" : "Select Folder"}</span>
            </button>
            {hasGoldbergPath && (
              <button
                type="button"
                onClick={() => setGoldbergSourceDir("")}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:border-white/[0.10] dark:bg-[#161920] dark:text-slate-400 dark:hover:bg-[#1e222c]"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-white/[0.08] dark:bg-[#12151b]">
          <span
            className={cn(
              "min-w-0 flex-1 truncate font-mono text-[11px]",
              hasGoldbergPath
                ? "text-slate-700 dark:text-slate-200"
                : "text-slate-400 dark:text-slate-500"
            )}
            title={goldbergSourceDir || undefined}
          >
            {goldbergSourceDir || "No local Goldberg folder selected"}
          </span>

          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold",
              goldbergValidation.valid
                ? "bg-emerald-500/12 text-emerald-700 ring-1 ring-emerald-500/25 dark:bg-emerald-500/16 dark:text-emerald-300 dark:ring-emerald-500/35"
                : hasGoldbergPath
                  ? "bg-rose-500/12 text-rose-700 ring-1 ring-rose-500/25 dark:bg-rose-500/16 dark:text-rose-300 dark:ring-rose-500/35"
                  : "bg-slate-200/70 text-slate-600 dark:bg-white/[0.07] dark:text-slate-400"
            )}
          >
            {goldbergValidation.valid ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{goldbergValidation.statusLabel}</span>
          </span>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
          Do not enable for games with active anti-cheat (e.g. Easy Anti-Cheat, BattlEye, VAC) or online modes.
        </p>
      </div>

      {/* ---- Automatic cover finder ----------------------------------------- */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Automatic Game Cover Finder
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Choose whether XERO asks before finding missing box art covers online, fetches them automatically, or stays 100% offline.
            </div>
          </div>

          <select
            value={autoCoverPolicy}
            onChange={(e) => setAutoCoverPolicy(e.target.value as AutoCoverPolicy)}
            className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 focus:border-[#f06252] focus:outline-none dark:border-white/[0.10] dark:bg-[#12151b] dark:text-slate-100"
          >
            <option value="ask">Ask me first (Default)</option>
            <option value="always">Always find covers automatically</option>
            <option value="never">Never search online</option>
          </select>
        </div>

        {(() => {
          const missing = games.filter((g) => !g.coverPath.trim());
          return (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-white/[0.07]">
              <span className="text-xs text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-40 dark:text-slate-200"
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
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f06252]/12 px-4 py-1.5 text-xs font-bold text-[#df4d3d] transition hover:bg-[#f06252]/20 disabled:opacity-40 dark:bg-[#f06252]/18 dark:text-[#ff7868] dark:hover:bg-[#f06252]/26"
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
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Low-Resource Background Mode on Launch
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Automatically minimize XERO and suspend animations while a game or emulator is running, then restore focus on exit.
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
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Console Fullscreen Mode (F11 / Alt+Enter)
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Expands XERO edge-to-edge and auto-hides the window controls during controller navigation.
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            const next = await windowControls.toggleFullscreen();
            setIsFullscreen(next);
          }}
          className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-200 dark:hover:bg-[#2a303d]"
        >
          {isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
        </button>
      </div>

      {/* ---- Storage location ------------------------------------------------ */}
      <div className={cn(SURFACE_CLASS, "p-4")}>
        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Offline Storage Location
        </div>
        <div className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
          {appDataDir || "%APPDATA%\\AuroraDesk"}
        </div>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
          Contains library.db (SQLite WAL) and managed cover/banner assets.
        </p>
        {appDataDir && (
          <button
            type="button"
            onClick={() => void api.openContainingFolder(appDataDir)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-200 dark:hover:bg-[#2a303d]"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#f06252]" />
            Open AppData Folder
          </button>
        )}
      </div>
    </div>
  );
};
