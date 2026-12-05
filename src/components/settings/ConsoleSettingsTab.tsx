import React from "react";
import { FolderOpen, Sparkles } from "lucide-react";

import { Button, cn, SURFACE_CLASS, Toggle } from "@/components/ui";
import { api, windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { AutoCoverPolicy } from "@/types/models";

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
  const replayBootIntro = useLibraryStore((s) => s.replayBootIntro);
  const games = useLibraryStore((s) => s.games);
  const requestCoverLookup = useLibraryStore((s) => s.requestCoverLookup);
  const isFullscreen = useLibraryStore((s) => s.isFullscreen);
  const setIsFullscreen = useLibraryStore((s) => s.setIsFullscreen);
  const appDataDir = useLibraryStore((s) => s.appDataDir);
  const closeSettingsModal = useLibraryStore((s) => s.closeSettingsModal);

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
