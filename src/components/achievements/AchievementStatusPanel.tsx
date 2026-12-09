import React from "react";
import { Loader2 } from "lucide-react";

import {
  XeroDownloadIcon,
  XeroImportIcon,
  XeroSearchIcon,
} from "@/components/ui";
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
  "xero-btn-primary inline-flex h-10 cursor-pointer items-center justify-center gap-2 px-6 text-[12px] font-extrabold tracking-[0.12em] uppercase text-xero-accent-fg disabled:opacity-60";

const SECONDARY_PILL =
  "xero-btn-secondary inline-flex h-10 cursor-pointer items-center justify-center gap-2 px-5 text-[12px] font-bold tracking-[0.12em] uppercase disabled:opacity-60";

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
                    <XeroDownloadIcon className="h-3.5 w-3.5" />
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
                <XeroImportIcon className="h-3.5 w-3.5 text-xero-accent" />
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
                <XeroImportIcon className="h-3.5 w-3.5" />
                <span>LOAD FILE</span>
              </button>

              {!isConsoleRom && (
                <button
                  type="button"
                  disabled={fetchingRemote}
                  onClick={() => onSetConfirmCatalogLookup(true)}
                  className={SECONDARY_PILL}
                >
                  <XeroSearchIcon className="h-3.5 w-3.5 text-xero-accent" />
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
            className="xero-btn-primary inline-flex h-9 cursor-pointer items-center px-5 text-[11px] font-extrabold tracking-wider uppercase text-xero-accent-fg"
          >
            Yes, Load
          </button>
          <button
            type="button"
            onClick={() => onSetConfirmCatalogLookup(false)}
            className="xero-btn-secondary inline-flex h-9 cursor-pointer items-center px-4 text-[11px] font-bold"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};
