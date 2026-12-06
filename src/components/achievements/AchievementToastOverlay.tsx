import React, { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Trophy } from "lucide-react";
import { applyThemeToDocument, readSavedThemeMode } from "@/lib/theme";
import type { AchievementUnlockNotice } from "@/types/models";

/**
 * Synthesizes the achievement unlock chime with the Web Audio API (no asset
 * file needed). Failures are ignored because audio is optional.
 */
function playAchievementUnlockChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
    master.connect(ctx.destination);

    // Crisp Xbox/XERO-inspired ascending two-stage arpeggio chime (G5 -> B5 -> D6 -> G6)
    const notes = [783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? "triangle" : "sine";

      const start = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, start);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.setValueAtTime(0.0001, start);
      noteGain.gain.exponentialRampToValueAtTime(idx === 3 ? 0.42 : 0.25, start + 0.025);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.95);

      osc.connect(noteGain);
      noteGain.connect(master);

      osc.start(start);
      osc.stop(start + 1.0);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1600);
  } catch {
    // Audio optional
  }
}

/**
 * Rendered inside the separate transparent toast window (`?overlay=toast`).
 *
 * Listens for Rust's `show-achievement-toast` event, animates the card in,
 * plays the chime, then fades it out after ~4 seconds.
 */
export const AchievementToastOverlay: React.FC = () => {
  const [notice, setNotice] = useState<AchievementUnlockNotice | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // The toast window must be fully transparent so only the card is visible.
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    let hideTimer = 0;
    let unlistenFn: (() => void) | null = null;

    // Rust emits this event when an achievement is unlocked or test-fired.
    void listen<AchievementUnlockNotice>("show-achievement-toast", (event) => {
      // Re-read latest theme preference each time the toast pops up.
      applyThemeToDocument(readSavedThemeMode());
      setNotice(event.payload);
      setVisible(true);
      playAchievementUnlockChime();
      // Reset the auto-hide timer if another unlock arrives quickly.
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        setVisible(false);
      }, 4200);
    }).then((fn) => {
      unlistenFn = fn;
    });

    return () => {
      window.clearTimeout(hideTimer);
      if (unlistenFn) unlistenFn();
    };
  }, []);

  if (!notice) return null;

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent p-2.5">
      <div
        className={`flex w-full items-center gap-3.5 rounded-2xl border border-white/95 bg-[#fbfcfd]/95 px-4 py-3 text-slate-900 shadow-[0_14px_34px_rgba(15,23,42,0.24)] backdrop-blur-xl transition-all duration-300 ease-out dark:border-white/[0.11] dark:bg-[#181b22]/96 dark:text-slate-100 dark:shadow-[0_16px_38px_rgba(0,0,0,0.65)] ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-95 opacity-0"
        }`}
      >
        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#f67665] to-[#e95242] text-white shadow-[0_6px_16px_rgba(239,90,74,0.38)]">
          {notice.iconUrl ? (
            <img
              src={notice.iconUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <Trophy className="h-6 w-6" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#e45040] dark:text-[#ff7868]">
              Achievement Unlocked
            </span>
            <span className="truncate text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              {notice.gameTitle}
            </span>
          </div>
          <div className="mt-0.5 truncate text-sm font-extrabold text-slate-900 dark:text-white">
            {notice.achievementTitle}
          </div>
          {notice.description && (
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {notice.description}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
