import React from "react";
import { Disc, Download, FileUp, Loader2, Sparkles, Trophy } from "lucide-react";

import { Button } from "@/components/ui";
import type { GameRecord } from "@/types/models";

interface AchievementStatusPanelProps {
  selectedGame: GameRecord;
  isSteamDetected: boolean;
  isConsoleRom: boolean;
  fetchingRemote: boolean;
  confirmCatalogLookup: boolean;
  onSetConfirmCatalogLookup: (value: boolean) => void;
  onLoadAchievements: (allowTitleLookup: boolean) => void;
  onImportFromFile: () => void;
}

/** Empty-state / call-to-action shown when a game has no loaded achievements. */
export const AchievementStatusPanel: React.FC<AchievementStatusPanelProps> = ({
  selectedGame,
  isSteamDetected,
  isConsoleRom,
  fetchingRemote,
  confirmCatalogLookup,
  onSetConfirmCatalogLookup,
  onLoadAchievements,
  onImportFromFile,
}) => {
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
      <div
        className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
          isSteamDetected
            ? "bg-sky-500/12 text-sky-600"
            : "bg-slate-200/80 text-slate-500"
        }`}
      >
        {isSteamDetected ? (
          <Trophy className="h-7 w-7" />
        ) : (
          <Disc className="h-7 w-7" />
        )}
      </div>

      {isConsoleRom ? (
        <>
          <h4 className="mt-4 text-base font-extrabold text-slate-900">
            Console / Emulator Title
          </h4>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            “{selectedGame.title}” runs via a local console emulator ({selectedGame.platform}). You can still load a custom achievement file (`.json`, `.ini`, or `.csv`) anytime using <b>Load from File</b>.
          </p>
        </>
      ) : isSteamDetected ? (
        <>
          <h4 className="mt-4 text-base font-extrabold text-slate-900">
            Steam Installation Detected
          </h4>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Load official Steam achievements for “{selectedGame.title}” or import a local `achievements.json` / `achievements.ini` file so the Achievement Watcher can monitor unlocks live.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={fetchingRemote}
              onClick={() => void onLoadAchievements(false)}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#f67665] to-[#e95242] px-6 py-2.5 text-xs font-extrabold tracking-wider uppercase text-white shadow-[0_10px_24px_rgba(239,90,74,0.38)] transition hover:brightness-105 disabled:opacity-50"
            >
              {fetchingRemote ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Load Steam Achievements</span>
                </>
              )}
            </button>

            <Button
              disabled={fetchingRemote}
              onClick={() => void onImportFromFile()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-slate-700"
            >
              <FileUp className="h-4 w-4 text-[#eb5747]" />
              <span>Load from File</span>
            </Button>
          </div>
        </>
      ) : (
        <>
          <h4 className="mt-4 text-base font-extrabold text-slate-900">
            {selectedGame.achievementStatus === "unsupported"
              ? "No Built-In Achievements (PC Disc / Standalone)"
              : "Standalone PC Disc / Local Executable"}
          </h4>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Physical PC discs and DRM-free builds don&apos;t include built-in Steamworks achievements, unless you load a local `achievements.json` / `achievements.ini` file (Goldberg, RUNE/CODEX, SSE, or custom `.csv`) or match a Steam release.
          </p>

          {!confirmCatalogLookup ? (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={fetchingRemote}
                onClick={() => void onImportFromFile()}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#f67665] to-[#e95242] px-5 py-2 text-xs font-bold tracking-wider uppercase text-white shadow-[0_8px_20px_rgba(239,90,74,0.34)] transition hover:brightness-105"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Load from File (.json / .ini)</span>
              </button>

              <Button
                disabled={fetchingRemote}
                onClick={() => onSetConfirmCatalogLookup(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#eb5747]" />
                <span>Search Steam Catalog</span>
              </Button>

              {selectedGame.achievementStatus !== "unsupported" && (
                <Button
                  disabled={fetchingRemote}
                  onClick={() => void onLoadAchievements(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-500"
                >
                  No Achievements (Disc)
                </Button>
              )}
            </div>
          ) : (
            <div className="mt-5 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
              <span className="text-xs text-slate-700">
                Query Steam catalog for <b>“{selectedGame.title}”</b> achievements?
              </span>
              <button
                type="button"
                onClick={() => onSetConfirmCatalogLookup(false)}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void onLoadAchievements(true)}
                className="rounded-full bg-[#eb5747] px-3.5 py-1 text-xs font-bold text-white"
              >
                Yes, Load
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
