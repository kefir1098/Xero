import React, { useState } from "react";
import { Maximize2, Minimize2, Minus, Square, X } from "lucide-react";
import { windowControls } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";

/**
 * Custom window caption bar (the native title bar is disabled in
 * `tauri.conf.json`).
 *
 * The left portion is a drag strip; the right pill hosts minimize / maximize /
 * fullscreen / close. In fullscreen with a controller, the bar auto-hides and
 * only reappears when the mouse moves over the top edge.
 */
export const TitleBar: React.FC = () => {
  const isFullscreen = useLibraryStore((s) => s.isFullscreen);
  const setIsFullscreen = useLibraryStore((s) => s.setIsFullscreen);
  const lastInputDevice = useLibraryStore((s) => s.lastInputDevice);
  const dashboardStyle = useLibraryStore((s) => s.dashboardStyle);
  const [hoverReveal, setHoverReveal] = useState(false);

  // Hide the bar in fullscreen unless the user is on keyboard or hovering.
  const shouldAutoFade =
    isFullscreen && (lastInputDevice !== "keyboard" || !hoverReveal);

  return (
    <div
      onMouseEnter={() => setHoverReveal(true)}
      onMouseLeave={() => setHoverReveal(false)}
      className={`fixed top-0 inset-x-0 z-40 flex h-8 items-center justify-between transition-opacity duration-300 ${
        shouldAutoFade ? "opacity-0 hover:opacity-100" : "opacity-100"
      }`}
    >
      {/* Invisible drag strip: mousedown asks Tauri to start moving the window. */}
      <div
        onMouseDown={(e) => {
          if (e.button === 0) void windowControls.startDragging();
        }}
        className="h-full flex-1"
      />

      {/* Windows-style caption controls (minimize / maximize / fullscreen / close). */}
      <div
        className={`flex h-8 items-center rounded-bl-lg border-b border-l ${
          dashboardStyle === "aurora"
            ? "border-white/[0.10] bg-[#121420]/75 text-slate-300"
            : "border-slate-900/[0.08] bg-[#eceef2] dark:border-white/[0.08] dark:bg-[#181c24]"
        }`}
      >
        <button
          type="button"
          onClick={() => void windowControls.minimize()}
          className="flex h-8 w-11 items-center justify-center text-slate-600 transition hover:bg-black/[0.06] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
          title="Minimize"
        >
          <Minus className="h-3.5 w-3.5 stroke-[1.75]" />
        </button>

        <button
          type="button"
          onClick={() => void windowControls.toggleMaximize()}
          className="flex h-8 w-11 items-center justify-center text-slate-600 transition hover:bg-black/[0.06] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
          title="Maximize / Restore"
        >
          <Square className="h-3 w-3 stroke-[1.75]" />
        </button>

        <button
          type="button"
          onClick={async () => {
            const next = await windowControls.toggleFullscreen();
            setIsFullscreen(next);
          }}
          className={`flex h-8 w-10 items-center justify-center transition hover:bg-black/[0.06] dark:hover:bg-white/[0.08] ${
            isFullscreen
              ? "text-xero-accent"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          }`}
          title="Toggle Fullscreen (F11 / Alt+Enter)"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5 stroke-[1.75]" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5 stroke-[1.75]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void windowControls.close()}
          className="flex h-8 w-11 items-center justify-center text-slate-600 transition hover:bg-[#e81123] hover:text-white dark:text-slate-400 dark:hover:bg-[#e81123] dark:hover:text-white"
          title="Close"
        >
          <X className="h-4 w-4 stroke-[1.75]" />
        </button>
      </div>
    </div>
  );
};
