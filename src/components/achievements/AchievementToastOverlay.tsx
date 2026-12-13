import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { XeroCheckIcon, XeroTrophyIcon } from "@/components/ui";
import { applyAccentToDocument, readSavedAccentColor } from "@/lib/accent";
import { api } from "@/lib/tauri";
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
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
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
  const [imgError, setImgError] = useState(false);
  const lastShownRef = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    setImgError(false);
  }, [notice?.iconUrl, notice?.achievementTitle]);

  useEffect(() => {
    // The toast window must be fully transparent so only the card is visible.
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    let hideTimer = 0;
    let unlistenFn: (() => void) | null = null;
    let disposed = false;

    const showNotice = (payload: AchievementUnlockNotice) => {
      if (disposed) return;
      const key = `${payload.gameId}::${payload.achievementTitle}`;
      const now = Date.now();
      if (
        lastShownRef.current &&
        lastShownRef.current.key === key &&
        now - lastShownRef.current.at < 1000
      ) {
        return;
      }
      lastShownRef.current = { key, at: now };

      // Re-read latest theme & accent preferences each time the toast pops up.
      applyThemeToDocument(readSavedThemeMode());
      applyAccentToDocument(readSavedAccentColor());
      setImgError(false);
      setNotice(payload);
      setVisible(true);
      playAchievementUnlockChime();
      // Reset the auto-hide timer if another unlock arrives quickly.
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        setVisible(false);
      }, 4200);
    };

    // Rust emits this event when an achievement is unlocked or test-fired.
    // Also pull any active pending toast in case WebView2 finished mounting slightly after emit.
    void listen<AchievementUnlockNotice>("show-achievement-toast", (event) => {
      showNotice(event.payload);
    }).then((fn) => {
      unlistenFn = fn;
      void api
        .getPendingAchievementToast()
        .then((pending) => {
          if (pending) showNotice(pending);
        })
        .catch(() => {});
    });

    return () => {
      disposed = true;
      window.clearTimeout(hideTimer);
      if (unlistenFn) unlistenFn();
    };
  }, []);

  if (!notice) return null;

  const showIcon = Boolean(notice.iconUrl.trim()) && !imgError;

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent p-2.5">
      <div
        className={`relative flex w-full items-center gap-3.5 overflow-hidden rounded-lg border border-slate-900/[0.10] bg-[#fbfcfd] px-4 py-3 text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.16)] transition-all duration-300 ease-out dark:border-white/[0.10] dark:bg-[#161921] dark:text-slate-100 dark:shadow-[0_14px_34px_rgba(0,0,0,0.62)] ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-95 opacity-0"
        }`}
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-xero-accent" />
        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-200/70 dark:bg-white/[0.07]">
          {showIcon ? (
            <img
              src={notice.iconUrl}
              alt=""
              onError={() => setImgError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <XeroTrophyIcon className="h-5 w-5 text-amber-500" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold tracking-[0.12em] uppercase text-slate-400 dark:text-slate-500">
            <span className="truncate">Achievement Unlocked</span>
            {notice.totalCount > 0 && (
              <span className="shrink-0 tabular-nums text-xero-accent">
                {notice.unlockedCount}/{notice.totalCount}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[13px] font-bold text-slate-900 dark:text-slate-100">
            {notice.achievementTitle}
          </div>
          {notice.description && (
            <div className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-500 dark:text-slate-400">
              {notice.description}
            </div>
          )}
        </div>

        <XeroCheckIcon className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
      </div>
    </div>
  );
};
