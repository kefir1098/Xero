import React, { useEffect, useState } from "react";
import { AlertCircle, Eye } from "lucide-react";

import {
  cn,
  Toggle,
  XeroBellIcon,
  XeroCheckIcon,
  XeroFolderIcon,
  XeroImageIcon,
} from "@/components/ui";
import { api, isTauriRuntime, pickFolder, windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type {
  AutoCoverPolicy,
  GoldbergSourceValidation,
  WatcherMode,
  WatcherStatus,
} from "@/types/models";
import { ROW_ACTION_BTN_CLASS, SettingsRow, SettingsSection } from "./SettingsPrimitives";

const EMPTY_GOLDBERG: GoldbergSourceValidation = {
  dir: "",
  exists: false,
  valid: false,
  hasApi32: false,
  hasApi64: false,
  statusLabel: "No steam_api DLL found",
};

const WATCHER_TOAST: Record<WatcherMode, string> = {
  always: "Achievement Watcher set to Always On",
  running_only: "Achievement Watcher active automatically while playing",
  off: "Achievement Watcher paused",
};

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
    mode: "always",
    active: false,
    watchedCount: 0,
  });
  const [goldbergValidation, setGoldbergValidation] =
    useState<GoldbergSourceValidation>(EMPTY_GOLDBERG);

  useEffect(() => {
    void api.getWatcherStatus().then(setWatcherStatus).catch(() => {});
  }, []);

  useEffect(() => {
    const trimmed = goldbergSourceDir.trim();
    if (!trimmed || !isTauriRuntime()) {
      setGoldbergValidation({ ...EMPTY_GOLDBERG, dir: trimmed });
      return;
    }
    let cancelled = false;
    void api
      .validateGoldbergSourceDir(trimmed)
      .then((res) => !cancelled && setGoldbergValidation(res))
      .catch(() => !cancelled && setGoldbergValidation({ ...EMPTY_GOLDBERG, dir: trimmed }));
    return () => {
      cancelled = true;
    };
  }, [goldbergSourceDir]);

  const handlePickGoldbergFolder = async () => {
    const picked = await pickFolder(
      "Select local Goldberg or CODEX folder (containing steam_api.dll / steam_api64.dll)"
    );
    if (!picked) return;
    setGoldbergSourceDir(picked);
    try {
      const check = await api.validateGoldbergSourceDir(picked);
      setGoldbergValidation(check);
      showToast(
        check.valid
          ? `Local emulator folder linked: ${check.statusLabel}`
          : "Folder saved — no steam_api DLL found.",
        check.valid ? "success" : "info"
      );
    } catch {
      showToast("Local emulator folder saved", "success");
    }
  };

  const handleWatcherModeChange = async (mode: WatcherMode) => {
    localStorage.setItem("xero.watcherMode", mode);
    try {
      setWatcherStatus(await api.setWatcherMode(mode));
      showToast(WATCHER_TOAST[mode], "info");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const hasGoldbergPath = Boolean(goldbergSourceDir.trim());
  const missingCovers = games.filter((g) => !g.coverPath.trim());

  return (
    <div className="space-y-6 pb-2">
      <SettingsSection title="Startup">
        <SettingsRow title="Boot Intro" description="Play startup animation on launch">
          <div className="flex items-center gap-3">
            <button type="button" onClick={replayBootIntro} className={ROW_ACTION_BTN_CLASS}>
              Replay Intro
            </button>
            <Toggle
              checked={bootIntroEnabled}
              onToggle={() => setBootIntroEnabled(!bootIntroEnabled)}
              title="Toggle Startup Intro"
            />
          </div>
        </SettingsRow>
        <SettingsRow title="Startup Chime">
          <Toggle checked={bootSoundEnabled} onToggle={() => setBootSoundEnabled(!bootSoundEnabled)} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title="Achievements"
        footer={
          <p className="px-3 pt-2 text-[11px] text-slate-400 dark:text-slate-500">
            Do not enable for games with active anti-cheat (e.g. Easy Anti-Cheat, BattlEye, VAC) or online modes.
          </p>
        }
      >
        <SettingsRow title="Watcher Mode" description="Track unlocked achievements in real time">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-900/[0.10] bg-white px-3 py-1.5 dark:border-white/[0.09] dark:bg-[#1d212b]">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  watcherStatus.mode === "always"
                    ? "bg-emerald-500"
                    : watcherStatus.mode === "running_only"
                      ? "bg-amber-400"
                      : "bg-slate-300 dark:bg-slate-600"
                )}
              />
              <Eye className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <select
                value={watcherStatus.mode}
                onChange={(e) => void handleWatcherModeChange(e.target.value as WatcherMode)}
                aria-label="Achievement Watcher Mode"
                className="cursor-pointer bg-transparent text-xs font-bold text-slate-800 focus:outline-none dark:bg-[#1d212b] dark:text-slate-100"
              >
                <option value="running_only">Auto While Playing</option>
                <option value="always">Always Watching ({watcherStatus.watchedCount})</option>
                <option value="off">Off</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void api.testAchievementToast("XERO")}
              className={ROW_ACTION_BTN_CLASS}
            >
              <XeroBellIcon className="h-3.5 w-3.5 text-xero-accent" />
              <span>Test Popup</span>
            </button>
          </div>
        </SettingsRow>

        <SettingsRow
          title="Local Emulator Folder (Goldberg / CODEX)"
          description={
            <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
              <span
                className={cn(
                  "max-w-xs truncate font-mono text-[11px]",
                  hasGoldbergPath
                    ? "text-slate-600 dark:text-slate-300"
                    : "text-slate-400 dark:text-slate-500"
                )}
                title={goldbergSourceDir || undefined}
              >
                {goldbergSourceDir || "No local Goldberg / CODEX folder selected"}
              </span>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold",
                  goldbergValidation.valid
                    ? "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : hasGoldbergPath
                      ? "bg-rose-500/12 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                      : "bg-slate-900/[0.05] text-slate-500 dark:bg-white/[0.06] dark:text-slate-400"
                )}
              >
                {goldbergValidation.valid ? (
                  <XeroCheckIcon className="h-3 w-3 shrink-0" />
                ) : (
                  <AlertCircle className="h-3 w-3 shrink-0" />
                )}
                <span>{goldbergValidation.statusLabel}</span>
              </span>
            </div>
          }
        >
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePickGoldbergFolder()}
              className={ROW_ACTION_BTN_CLASS}
            >
              <XeroFolderIcon className="h-3.5 w-3.5 text-xero-accent" />
              <span>{hasGoldbergPath ? "Change Folder" : "Select Folder"}</span>
            </button>
            {hasGoldbergPath && (
              <button
                type="button"
                onClick={() => setGoldbergSourceDir("")}
                className="xero-btn-ghost cursor-pointer px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Library & Performance">
        <SettingsRow title="Cover Finder" description="Auto-fetch missing box art">
          <select
            value={autoCoverPolicy}
            onChange={(e) => setAutoCoverPolicy(e.target.value as AutoCoverPolicy)}
            className="rounded-lg border border-slate-900/[0.10] bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 focus:border-xero-accent focus:outline-none dark:border-white/[0.09] dark:bg-[#1d212b] dark:text-slate-100"
          >
            <option value="ask">Ask me first (Default)</option>
            <option value="always">Always find covers automatically</option>
            <option value="never">Never search online</option>
          </select>
        </SettingsRow>

        <SettingsRow
          title="Cover Artwork"
          description={
            missingCovers.length === 0
              ? "All titles have cover artwork"
              : `${missingCovers.length} ${missingCovers.length === 1 ? "title is" : "titles are"} missing artwork`
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={games.length === 0}
              onClick={() => {
                closeSettingsModal();
                requestCoverLookup(games, "manual", true);
              }}
              className={ROW_ACTION_BTN_CLASS}
            >
              <XeroImageIcon className="h-3.5 w-3.5 text-xero-accent" />
              <span>Upgrade to HD ({games.length})</span>
            </button>
            <button
              type="button"
              disabled={missingCovers.length === 0}
              onClick={() => {
                closeSettingsModal();
                requestCoverLookup(missingCovers, "manual", false);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border border-xero-accent/30 bg-xero-accent/12 px-3.5 py-1.5 text-xs font-bold text-xero-accent-text transition-colors hover:border-xero-accent/50 hover:bg-xero-accent/20 disabled:opacity-40 dark:bg-xero-accent/16 dark:text-xero-accent-text-dark dark:hover:bg-xero-accent/24"
            >
              <XeroImageIcon className="h-3.5 w-3.5" />
              <span>Find Missing ({missingCovers.length})</span>
            </button>
          </div>
        </SettingsRow>

        <SettingsRow title="Background Mode" description="Suspend UI animations while playing">
          <Toggle checked={minimizeOnLaunch} onToggle={() => setMinimizeOnLaunch(!minimizeOnLaunch)} />
        </SettingsRow>

        <SettingsRow title="Fullscreen Mode" description="F11 / Alt+Enter">
          <button
            type="button"
            onClick={async () => setIsFullscreen(await windowControls.toggleFullscreen())}
            className={ROW_ACTION_BTN_CLASS}
          >
            {isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
          </button>
        </SettingsRow>

        <SettingsRow
          title="Storage Location"
          description={
            <span className="block truncate font-mono text-[11px]">
              {appDataDir || "%APPDATA%\\AuroraDesk"}
            </span>
          }
        >
          {appDataDir && (
            <button
              type="button"
              onClick={() => void api.openContainingFolder(appDataDir)}
              className={ROW_ACTION_BTN_CLASS}
            >
              <XeroFolderIcon className="h-3.5 w-3.5 text-xero-accent" />
              <span>Open Folder</span>
            </button>
          )}
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};
