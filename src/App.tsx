import React, { useEffect, useRef } from "react";
import { AchievementsView } from "@/components/achievements/AchievementsView";
import { ActiveSessionOverlay } from "@/components/overlays/ActiveSessionOverlay";
import { BackdropLayer } from "@/components/layout/BackdropLayer";
import { CleanGridView } from "@/components/library/CleanGridView";
import { ControlBarHints } from "@/components/layout/ControlBarHints";
import { AuroraCoverStrip } from "@/components/library/AuroraCoverStrip";
import { CoverCarousel3D } from "@/components/library/CoverCarousel3D";
import { CoverPermissionModal } from "@/components/overlays/CoverPermissionModal";
import { EmptyLibraryState } from "@/components/library/EmptyLibraryState";
import { FocusedGameHud } from "@/components/library/FocusedGameHud";
import { GameEditorModal } from "@/components/editor/GameEditorModal";
import { notifyEditorArtworkDrop } from "@/components/editor/editorArtworkDrop";
import { LibrarySettingsModal } from "@/components/settings/LibrarySettingsModal";
import { QuickDetailsDrawer } from "@/components/details/QuickDetailsDrawer";
import { TitleBar } from "@/components/layout/TitleBar";
import { TopFilterBar } from "@/components/layout/TopFilterBar";
import { XeroBootIntro } from "@/components/intro/XeroBootIntro";
import { AppContextMenu } from "@/components/overlays/AppContextMenu";
import { DragDropOverlay } from "@/components/overlays/DragDropOverlay";
import { ToastPill } from "@/components/feedback/ToastPill";
import { useInputManager } from "@/hooks/useInputManager";
import {
  api,
  isTauriRuntime,
  onAchievementUnlocked,
  onGameSessionChanged,
  onNativeFileDrop,
  windowControls,
} from "@/lib/tauri";
import type { WatcherMode } from "@/types/models";
import { useLibraryStore } from "@/store/useLibraryStore";

/**
 * Application shell.
 *
 * Responsibilities:
 * - start `useInputManager` (keyboard + gamepad)
 * - bootstrap the store from SQLite and subscribe to Rust events
 * - choose which main stage to render (achievements / empty / carousel / grid)
 * - mount every overlay and modal once, on top of the stage
 */
export const App: React.FC = () => {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  useInputManager(searchInputRef);

  const bootstrap = useLibraryStore((s) => s.bootstrap);
  const isLoading = useLibraryStore((s) => s.isLoading);
  const games = useLibraryStore((s) => s.games);
  const viewMode = useLibraryStore((s) => s.viewMode);
  const dashboardStyle = useLibraryStore((s) => s.dashboardStyle);
  const bootIntroEnabled = useLibraryStore((s) => s.bootIntroEnabled);
  const bootSoundEnabled = useLibraryStore((s) => s.bootSoundEnabled);
  const bootCompleted = useLibraryStore((s) => s.bootCompleted);
  const markBootCompleted = useLibraryStore((s) => s.markBootCompleted);
  const activeGameId = useLibraryStore((s) => s.activeGameId);
  const contextMenu = useLibraryStore((s) => s.contextMenu);
  const closeContextMenu = useLibraryStore((s) => s.closeContextMenu);

  const activeTabId = useLibraryStore((s) => s.activeTabId);
  const tabTransitionDir = useLibraryStore((s) => s.tabTransitionDir);
  const tabTransitionSeq = useLibraryStore((s) => s.tabTransitionSeq);
  useLibraryStore((s) => s.searchQuery);
  useLibraryStore((s) => s.sortBy);
  useLibraryStore((s) => s.focusedIndex);

  const getFilteredGames = useLibraryStore((s) => s.getFilteredGames);
  const getFocusedGame = useLibraryStore((s) => s.getFocusedGame);

  // One-time startup: load SQLite data, restore preferences, subscribe to Rust
  // events. The returned cleanup unsubscribes all listeners on unmount.
  useEffect(() => {
    void bootstrap();

    // Restore the achievement-watcher mode saved by a previous session.
    const savedWatcher = localStorage.getItem("xero.watcherMode") as WatcherMode | null;
    if (savedWatcher === "always" || savedWatcher === "running_only" || savedWatcher === "off") {
      void api.setWatcherMode(savedWatcher).catch(() => {});
    }

    // Sync the window's real fullscreen state on first paint.
    void windowControls
      .isFullscreen()
      .then((fs) => useLibraryStore.getState().setIsFullscreen(fs))
      .catch(() => {});

    let unlistenSession: (() => void) | null = null;
    let unlistenDrop: (() => void) | null = null;
    let unlistenAch: (() => void) | null = null;

    // Rust watcher: refresh counters silently; the floating toast overlay shows the achievement.
    void onAchievementUnlocked((notice) => {
      if (notice.gameId) {
        void useLibraryStore.getState().bootstrap();
      }
    })
      .then((fn) => {
        unlistenAch = fn;
      })
      .catch(() => {});

    // Rust launcher: started / ended / error, including recorded playtime.
    void onGameSessionChanged((payload) => {
      useLibraryStore.getState().handleGameSessionEvent(payload);
    })
      .then((fn) => {
        unlistenSession = fn;
      })
      .catch(() => {});

    // Native drag-and-drop from Windows Explorer (Tauri event, not HTML5 DnD).
    void onNativeFileDrop(async (payload) => {
      const store = useLibraryStore.getState();
      if (payload.type === "enter") {
        store.setIsDraggingExternalFile(true);
      } else if (payload.type === "leave") {
        store.setIsDraggingExternalFile(false);
      } else if (payload.type === "drop") {
        store.setIsDraggingExternalFile(false);
        const firstPath = payload.paths[0];
        if (!firstPath) return;

        try {
          const info = await api.inspectDroppedFile(firstPath);

          // Images dropped over the open editor are routed to the cover/banner
          // zone under the cursor (see `editorArtworkDrop`).
          if (info.kind === "image" && store.editorModal.open) {
            const scale = window.devicePixelRatio || 1;
            const cssX = payload.position.x / scale;
            const cssY = payload.position.y / scale;
            if (notifyEditorArtworkDrop(info.filePath, cssX, cssY)) {
              return;
            }
          }

          if (info.kind === "image") {
            store.showToast(
              "Open a game's Edit Metadata window to drop cover or banner images.",
              "info"
            );
            return;
          }

          // Executables/ROMs open the Add Game modal with inferred metadata.
          store.openAddGameModal({
            title: info.inferredTitle,
            executablePath: info.filePath,
            workingDir: info.workingDir,
            emulatorId: info.matchedEmulatorId,
            platform: info.inferredPlatform,
          });
        } catch (err) {
          store.showToast(`Could not inspect dropped file: ${String(err)}`, "error");
        }
      }
    })
      .then((fn) => {
        unlistenDrop = fn;
      })
      .catch(() => {});

    return () => {
      if (unlistenSession) unlistenSession();
      if (unlistenDrop) unlistenDrop();
      if (unlistenAch) unlistenAch();
    };
  }, [bootstrap]);

  // Reveal the native window only after initial mount + paint so WebView2 never
  // flashes an unstyled white background before the theme/intro is painted.
  useEffect(() => {
    let shown = false;
    let raf1 = 0;
    let raf2 = 0;
    const reveal = () => {
      if (shown) return;
      shown = true;
      void windowControls.show().catch(() => {});
    };

    const fallbackTimer = window.setTimeout(reveal, 120);
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(reveal);
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  // Derived on each render; the store getters read the latest state.
  const filteredGames = getFilteredGames();
  const focusedGame = getFocusedGame();

  // Used to show a hint when running under a plain browser (Vite only).
  const nativeWindow = isTauriRuntime();
  const stageAnimClass =
    tabTransitionDir > 0
      ? "xero-tab-enter-right"
      : tabTransitionDir < 0
        ? "xero-tab-enter-left"
        : "xero-stage-enter";

  return (
    <div
      onClick={() => {
        if (contextMenu) closeContextMenu();
      }}
      className={`relative flex h-screen w-screen flex-col overflow-hidden ${
        dashboardStyle === "aurora"
          ? "dark bg-[#12101f] text-[#eef0f6]"
          : "bg-[#f6f7f9] text-[#2b303a] dark:bg-[#111318] dark:text-[#e6e9ef]"
      } ${activeGameId ? "aurora-paused" : ""}`}
    >
      {/* Ambient palette wash derived from the focused game. */}
      <BackdropLayer game={focusedGame} />

      {/* Custom window caption buttons (native decorations are off). */}
      <TitleBar />

      {/* Logo, category tabs, search, sort, view toggle, clock. */}
      <TopFilterBar searchInputRef={searchInputRef} />

      {/* Helpful banner if opened in a regular browser instead of the native Tauri window */}
      {!nativeWindow && (
        <div className="relative z-30 mx-auto mt-2 rounded-[6px] border border-amber-300/80 bg-amber-50 px-3.5 py-1 text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          Browser preview detected — launch the native desktop app via{" "}
          <code className="font-mono font-bold">npm run tauri dev</code> or{" "}
          <code className="font-mono font-bold">aurora-desk.exe</code>.
        </div>
      )}

      {/* Main stage: exactly one of loading / achievements / empty / carousel / grid. */}
      {isLoading ? (
        <div className="relative z-20 flex flex-1 items-center justify-center">
          <div className="text-xs font-bold tracking-widest uppercase text-slate-400">
            Loading Library...
          </div>
        </div>
      ) : (
        <div
          key={`${activeTabId}::${viewMode}::${tabTransitionSeq}`}
          className={`relative z-20 flex min-h-0 flex-1 flex-col ${stageAnimClass}`}
        >
          {activeTabId === "achievements" ? (
            <AchievementsView />
          ) : filteredGames.length === 0 ? (
            <EmptyLibraryState hasTotalGames={games.length > 0} />
          ) : viewMode === "carousel" ? (
            dashboardStyle === "aurora" ? (
              <AuroraCoverStrip games={filteredGames} />
            ) : (
              /* Carousel + title are centered together as one group so the scrubber
                 sits directly above the game title (no leftover gap). */
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
                <CoverCarousel3D games={filteredGames} />
                <FocusedGameHud game={focusedGame} />
              </div>
            )
          ) : (
            <>
              <CleanGridView games={filteredGames} />
              <FocusedGameHud game={focusedGame} compact />
            </>
          )}
        </div>
      )}

      {/* Bottom controller legend (Xbox/PlayStation face buttons). */}
      <ControlBarHints />

      {/* Right-click per-game context menu. */}
      <AppContextMenu />

      {/* Full-screen hint while dragging a file over the window. */}
      <DragDropOverlay />

      {/* Overlays/modals are mounted once and self-hide via store flags. */}
      <QuickDetailsDrawer />
      <GameEditorModal />
      <LibrarySettingsModal />
      <CoverPermissionModal />
      <ActiveSessionOverlay />

      {/* XERO Console Boot Intro */}
      {!bootCompleted && (
        <XeroBootIntro
          enabled={bootIntroEnabled}
          soundEnabled={bootSoundEnabled}
          onComplete={markBootCompleted}
        />
      )}

      {/* Toast Notification Pill */}
      <ToastPill />
    </div>
  );
};

export default App;
