import React, { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Award, CheckCircle2 } from "lucide-react";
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

    // Rust emits this event when an achievement is unlocked or test-fired.
    // Ignore the immediate 260ms cold-start repeat if already displayed cleanly.
    void listen<AchievementUnlockNotice>("show-achievement-toast", (event) => {
      const payload = event.payload;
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

      // Re-read latest theme preference each time the toast pops up.
      applyThemeToDocument(readSavedThemeMode());
      setImgError(false);
      setNotice(payload);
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

  const showIcon = Boolean(notice.iconUrl.trim()) && !imgError;

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-transparent p-2.5">
      <div
        className={`flex w-full items-center gap-3.5 rounded-2xl border border-slate-900/[0.08] bg-[#fbfcfd]/96 px-3.5 py-3 text-slate-900 shadow-[0_14px_34px_rgba(15,23,42,0.20)] backdrop-blur-xl transition-all duration-300 ease-out dark:border-white/[0.09] dark:bg-[#161921]/96 dark:text-slate-100 dark:shadow-[0_16px_38px_rgba(0,0,0,0.65)] ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-95 opacity-0"
        }`}
      >
        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200/70 dark:bg-white/[0.07]">
          {showIcon ? (
            <img
              src={notice.iconUrl}
              alt=""
              onError={() => setImgError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <Award className="h-5 w-5 text-amber-500" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-bold text-slate-900 dark:text-slate-100">
            {notice.achievementTitle}
          </div>
          {notice.description && (
            <div className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-500 dark:text-slate-400">
              {notice.description}
            </div>
          )}
        </div>

        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
      </div>
    </div>
  );
};
