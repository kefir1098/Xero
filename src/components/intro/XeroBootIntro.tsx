import React, { useEffect, useRef, useState } from "react";
import { XeroMark, XeroWordmark } from "@/components/layout/XeroLogo";

interface XeroBootIntroProps {
  /** When false the intro is skipped immediately (setting is off). */
  enabled: boolean;
  /** Play the tactile startup sound. */
  soundEnabled: boolean;
  /** Called once the intro has finished dissolving out. */
  onComplete: () => void;
}

/**
 * Synthesizes a short, dry, tactile two-note console click + fifth interval
 * (~0.65s total) timed to the diagonal lock of the XERO mark.
 */
function playXeroHardwareBootSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.85, now);
    master.connect(ctx.destination);

    // 1. Subtle mechanical snap transient when the two diagonal ribbons lock (t = 0.28s)
    const snapTime = now + 0.28;
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = "sine";
    bodyOsc.frequency.setValueAtTime(185, snapTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(68, snapTime + 0.032);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.setValueAtTime(0.09, snapTime);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, snapTime + 0.038);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);
    bodyOsc.start(snapTime);
    bodyOsc.stop(snapTime + 0.045);

    // 2. Clean, warm felt two-note interval (F4 -> C5) with quick natural decay
    const notes = [
      { freq: 349.23, start: now + 0.29, peak: 0.095, dur: 0.46 },
      { freq: 523.25, start: now + 0.365, peak: 0.085, dur: 0.56 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const harmGain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, note.start);

      harmonic.type = "triangle";
      harmonic.frequency.setValueAtTime(note.freq * 2, note.start);
      harmGain.gain.setValueAtTime(0.14, note.start);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1650, note.start);
      filter.frequency.exponentialRampToValueAtTime(620, note.start + note.dur);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.setValueAtTime(0.0001, note.start);
      gain.gain.linearRampToValueAtTime(note.peak, note.start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.dur);

      osc.connect(filter);
      harmonic.connect(harmGain);
      harmGain.connect(filter);
      filter.connect(gain);
      gain.connect(master);

      osc.start(note.start);
      harmonic.start(note.start);
      osc.stop(note.start + note.dur + 0.03);
      harmonic.stop(note.start + note.dur + 0.03);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1150);
  } catch {
    // Audio output is optional
  }
}

/**
 * Minimal, tactile console startup screen.
 *
 * Uses the same matte alabaster surface (#f6f7f9) as the dashboard:
 * the stadium `0` settles into place while the flat-cut slash glides cleanly
 * through its negative-space channel alongside a masked wordmark reveal.
 */
export const XeroBootIntro: React.FC<XeroBootIntroProps> = ({
  enabled,
  soundEnabled,
  onComplete,
}) => {
  const [stage, setStage] = useState<"playing" | "fadeout" | "done">(
    enabled ? "playing" : "done"
  );
  const finishedRef = useRef(false);

  const finishIntro = (immediate = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;

    setStage("fadeout");
    window.setTimeout(
      () => {
        setStage("done");
        onComplete();
      },
      immediate ? 180 : 280
    );
  };

  useEffect(() => {
    if (!enabled) {
      onComplete();
      return;
    }

    if (soundEnabled) {
      playXeroHardwareBootSound();
    }

    const doneTimer = window.setTimeout(() => {
      finishIntro(false);
    }, 1380);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11") return;
      finishIntro(true);
    };

    // Allow skipping with gamepad face/start buttons as well
    let rafId = 0;
    const pollSkipButton = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const pad of pads) {
        if (!pad) continue;
        if (
          pad.buttons[0]?.pressed ||
          pad.buttons[1]?.pressed ||
          pad.buttons[9]?.pressed
        ) {
          finishIntro(true);
          return;
        }
      }
      rafId = window.requestAnimationFrame(pollSkipButton);
    };
    rafId = window.requestAnimationFrame(pollSkipButton);

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(doneTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  if (stage === "done") return null;

  return (
    <div
      onClick={() => finishIntro(true)}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#f6f7f9] transition-opacity duration-300 cursor-pointer ${
        stage === "fadeout" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="xero-boot-lockup flex items-center gap-4">
        <XeroMark className="h-[54px] w-[54px] shrink-0" animated />

        <div className="xero-boot-wordmark-clip overflow-hidden py-1">
          <XeroWordmark
            className="xero-boot-wordmark-slide h-[26px] w-auto block"
            color="#3d424c"
          />
        </div>
      </div>
    </div>
  );
};
