import React from "react";
import { Download, FileUp, Loader2, Search } from "lucide-react";

import type { GameRecord } from "@/types/models";
import { AutoTrackingButton } from "./AutoTrackingButton";

interface AchievementStatusPanelProps {
  selectedGame: GameRecord;
  isSteamDetected: boolean;
  isConsoleRom: boolean;
  fetchingRemote: boolean;
  confirmCatalogLookup: boolean;
  onSetConfirmCatalogLookup: (value: boolean) => void;
  onLoadAchievements: (allowTitleLookup: boolean) => void;
  onImportFromFile: () => void;
  showAutoTracking: boolean;
  autoTrackingActive: boolean;
  autoTrackingBusy: boolean;
  onAutoTracking: () => void;
}

const PRIMARY_PILL =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#ee5a4a] px-8 text-[12px] font-extrabold tracking-[0.14em] uppercase text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),inset_0_-2px_0_rgba(0,0,0,0.12),0_1px_2px_rgba(15,23,42,0.18),0_4px_10px_-2px_rgba(15,23,42,0.20)] transition-all hover:-translate-y-0.5 hover:bg-[#e65141] active:translate-y-0 active:scale-[0.99] disabled:opacity-60";

const SECONDARY_PILL =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white/88 px-6 text-[12px] font-bold tracking-[0.12em] uppercase text-[#2b303b] shadow-[0_2px_8px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/[0.09] backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white active:translate-y-0 disabled:opacity-60 dark:bg-[#1e222c] dark:text-[#e6e9f2] dark:ring-white/[0.10] dark:shadow-[0_4px_14px_rgba(0,0,0,0.35)] dark:hover:bg-[#262b38]";

/**
 * Console-native action row rendered inside the Hero when no achievements
 * are loaded yet: short neutral line + signature Pill-Buttons.
 */
export const AchievementStatusPanel: React.FC<AchievementStatusPanelProps> = ({
  selectedGame,
  isSteamDetected,
  isConsoleRom,
  fetchingRemote,
  confirmCatalogLookup,
  onSetConfirmCatalogLookup,
  onLoadAchievements,
  onImportFromFile,
  showAutoTracking,
  autoTrackingActive,
  autoTrackingBusy,
  onAutoTracking,
}) => {
  const subtitle = isConsoleRom
    ? "No achievements loaded yet. Import a local achievement file anytime."
    : isSteamDetected
      ? "Steam achievements are available for this title, or you can import a local file."
      : selectedGame.achievementStatus === "unsupported"
        ? "Marked as having no built-in achievements. You can still load a file or search Steam."
        : "No achievements loaded yet. Import a local file or search the Steam catalog.";

  return (
    <div className="mt-3 flex flex-col items-start">
      <p className="max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {subtitle}
      </p>

      {!confirmCatalogLookup ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {isSteamDetected ? (
            <>
              <button
                type="button"
                disabled={fetchingRemote}
                onClick={() => void onLoadAchievements(false)}
                className={PRIMARY_PILL}
              >
                {fetchingRemote ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>LOADING...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>LOAD STEAM</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={fetchingRemote}
                onClick={() => void onImportFromFile()}
                className={SECONDARY_PILL}
              >
                <FileUp className="h-3.5 w-3.5 text-[#eb5747]" />
                <span>LOAD FILE</span>
              </button>

              {showAutoTracking && (
                <AutoTrackingButton
                  active={autoTrackingActive}
                  busy={autoTrackingBusy}
                  disabled={fetchingRemote}
                  onClick={onAutoTracking}
                />
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={fetchingRemote}
                onClick={() => void onImportFromFile()}
                className={PRIMARY_PILL}
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>LOAD FILE</span>
              </button>

              {!isConsoleRom && (
                <button
                  type="button"
                  disabled={fetchingRemote}
                  onClick={() => onSetConfirmCatalogLookup(true)}
                  className={SECONDARY_PILL}
                >
                  <Search className="h-3.5 w-3.5 stroke-[2.1] text-[#eb5747]" />
                  <span>SEARCH STEAM</span>
                </button>
              )}

              {showAutoTracking && (
                <AutoTrackingButton
                  active={autoTrackingActive}
                  busy={autoTrackingBusy}
                  disabled={fetchingRemote}
                  onClick={onAutoTracking}
                />
              )}
            </>
          )}
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Search Steam for <b>“{selectedGame.title}”</b>?
          </span>
          <button
            type="button"
            disabled={fetchingRemote}
            onClick={() => void onLoadAchievements(true)}
            className="inline-flex h-9 items-center rounded-full bg-[#ee5a4a] px-5 text-[11px] font-extrabold tracking-wider uppercase text-white shadow-xs hover:bg-[#e65141]"
          >
            Yes, Load
          </button>
          <button
            type="button"
            onClick={() => onSetConfirmCatalogLookup(false)}
            className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[11px] font-bold text-slate-600 ring-1 ring-slate-900/[0.1] hover:bg-slate-50 dark:bg-[#1e222c] dark:text-slate-300 dark:ring-white/[0.12] dark:hover:bg-[#262b38]"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};
