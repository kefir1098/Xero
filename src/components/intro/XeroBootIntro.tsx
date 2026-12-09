import React, { useCallback, useEffect, useRef, useState } from "react";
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
 * Synthesizes a stereo console startup signature (~0.95s):
 * 1. Quiet airy lead-in sweep (ties into Xero's menu swoosh)
 * 2. Tactile mechanical lock click at t = 0.28s
 * 3. Warm, stereo-detuned felt perfect fifth (F4 -> C5) with soft air harmonic
 *
 * Returns a cleanup handle that smoothly fades out and closes the AudioContext
 * if the user skips early or React StrictMode unmounts.
 */
function playXeroHardwareBootSound(): () => void {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let autoCloseTimer: number | null = null;
  let disposed = false;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return () => {};

    ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const lockTime = now + 0.28;

    master = ctx.createGain();
    master.gain.setValueAtTime(0.82, now);
    master.connect(ctx.destination);

    // 1. Subtle stereo air-draw sweeping into the 0.28s optical lock
    const airDur = 0.29;
    const sampleCount = Math.floor(ctx.sampleRate * airDur);
    const noiseBuffer = ctx.createBuffer(2, sampleCount, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuffer.getChannelData(ch);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    const airSrc = ctx.createBufferSource();
    airSrc.buffer = noiseBuffer;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = "bandpass";
    airFilter.Q.setValueAtTime(2.6, now);
    airFilter.frequency.setValueAtTime(380, now + 0.02);
    airFilter.frequency.exponentialRampToValueAtTime(1950, lockTime);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, now);
    airGain.gain.linearRampToValueAtTime(0.026, now + 0.22);
    airGain.gain.exponentialRampToValueAtTime(0.0001, lockTime + 0.03);

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(master);
    airSrc.start(now + 0.01);
    airSrc.stop(lockTime + 0.04);

    // 2. Crisp tactile lock transient (sub-body thock + tiny matte click)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = "sine";
    bodyOsc.frequency.setValueAtTime(195, lockTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(64, lockTime + 0.034);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.setValueAtTime(0.095, lockTime);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, lockTime + 0.042);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);
    bodyOsc.start(lockTime);
    bodyOsc.stop(lockTime + 0.05);

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = "triangle";
    clickOsc.frequency.setValueAtTime(1450, lockTime);
    clickOsc.frequency.exponentialRampToValueAtTime(420, lockTime + 0.012);
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.setValueAtTime(0.028, lockTime);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, lockTime + 0.015);
    clickOsc.connect(clickGain);
    clickGain.connect(master);
    clickOsc.start(lockTime);
    clickOsc.stop(lockTime + 0.02);

    // 3. Stereo warm felt perfect fifth (F4 -> C5) with gentle upper shimmer
    const notes = [
      { freq: 349.23, start: lockTime + 0.008, peak: 0.088, dur: 0.52, pan: -0.14 },
      { freq: 523.25, start: lockTime + 0.088, peak: 0.082, dur: 0.66, pan: 0.14 },
    ];

    for (const note of notes) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1950, note.start);
      filter.frequency.exponentialRampToValueAtTime(580, note.start + note.dur);

      const envGain = ctx.createGain();
      envGain.gain.setValueAtTime(0.0001, now);
      envGain.gain.setValueAtTime(0.0001, note.start);
      envGain.gain.linearRampToValueAtTime(note.peak, note.start + 0.014);
      envGain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.dur);

      // Pair slightly detuned oscillators L/R for hardware stereo width
      const detunes = [-2.5, 2.5];
      for (const cents of detunes) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(note.freq, note.start);
        osc.detune.setValueAtTime(cents, note.start);

        const voiceGain = ctx.createGain();
        voiceGain.gain.setValueAtTime(0.55, note.start);

        if (typeof ctx.createStereoPanner === "function") {
          const panner = ctx.createStereoPanner();
          panner.pan.setValueAtTime(
            Math.max(-1, Math.min(1, note.pan + (cents < 0 ? -0.18 : 0.18))),
            note.start
          );
          osc.connect(voiceGain);
          voiceGain.connect(panner);
          panner.connect(filter);
        } else {
          osc.connect(voiceGain);
          voiceGain.connect(filter);
        }

        osc.start(note.start);
        osc.stop(note.start + note.dur + 0.04);
      }

      // Soft octave harmonic for glassy warmth
      const harmonic = ctx.createOscillator();
      const harmGain = ctx.createGain();
      harmonic.type = "triangle";
      harmonic.frequency.setValueAtTime(note.freq * 2, note.start);
      harmGain.gain.setValueAtTime(0.11, note.start);
      harmonic.connect(harmGain);
      harmGain.connect(filter);
      harmonic.start(note.start);
      harmonic.stop(note.start + note.dur + 0.04);

      filter.connect(envGain);
      envGain.connect(master);
    }

    autoCloseTimer = window.setTimeout(() => {
      if (!disposed && ctx) {
        disposed = true;
        void ctx.close().catch(() => {});
      }
    }, 1300);
  } catch {
    // Audio output is optional
  }

  return () => {
    if (autoCloseTimer !== null) {
      window.clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
    if (disposed || !ctx) return;
    disposed = true;

    try {
      if (master && ctx.state === "running") {
        const t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), t);
        master.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        const closingCtx = ctx;
        window.setTimeout(() => {
          void closingCtx.close().catch(() => {});
        }, 60);
        return;
      }
    } catch {
      // Fall through to immediate close
    }
    void ctx.close().catch(() => {});
  };
}

/**
 * Minimal, tactile console startup screen ("Optical Lock").
 *
 * The Xero mark wakes dead-center inside a contracting disc ring, triggers a
 * faint coral pulse on lock (synced with audio at 0.28s), then glides left as
 * the wordmark unveils cleanly before dissolving forward into the library.
 */
export const XeroBootIntro: React.FC<XeroBootIntroProps> = ({
  enabled,
  soundEnabled,
  onComplete,
}) => {
  const [stage, setStage] = useState<"playing" | "fadeout" | "done">(
    enabled ? "playing" : "done"
  );
  const [fadeDurationMs, setFadeDurationMs] = useState(320);

  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const finishIntro = useCallback((immediate = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;

    if (immediate) {
      stopAudioRef.current?.();
      stopAudioRef.current = null;
    }

    const duration = immediate ? 180 : 320;
    setFadeDurationMs(duration);
    setStage("fadeout");

    fadeTimerRef.current = window.setTimeout(() => {
      setStage("done");
      onCompleteRef.current();
    }, duration);
  }, []);

  useEffect(() => {
    if (!enabled) {
      onCompleteRef.current();
      return;
    }

    finishedRef.current = false;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (soundEnabled) {
      stopAudioRef.current = playXeroHardwareBootSound();
    }

    const totalDuration = prefersReducedMotion ? 700 : 1420;
    const doneTimer = window.setTimeout(() => {
      finishIntro(false);
    }, totalDuration);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11" || e.repeat) return;
      finishIntro(true);
    };

    // Gamepad skip with rising-edge detection so holding 'A' at launch
    // doesn't accidentally skip the intro on frame one.
    let rafId = 0;
    const mountedAt = performance.now();
    const skipIndices = [0, 1, 9]; // A, B, Start
    const prevPressed = new Map<string, boolean>();
    let primed = false;

    const pollSkipButton = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pastGrace = performance.now() - mountedAt > 180;

      for (const pad of pads) {
        if (!pad) continue;
        for (const idx of skipIndices) {
          const key = `${pad.index}:${idx}`;
          const isPressed = Boolean(pad.buttons[idx]?.pressed);
          const wasPressed = prevPressed.get(key) ?? false;
          prevPressed.set(key, isPressed);

          if (primed && pastGrace && isPressed && !wasPressed) {
            finishIntro(true);
            return;
          }
        }
      }

      primed = true;
      rafId = window.requestAnimationFrame(pollSkipButton);
    };
    rafId = window.requestAnimationFrame(pollSkipButton);

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(doneTimer);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      stopAudioRef.current?.();
      stopAudioRef.current = null;
    };
  }, [enabled, soundEnabled, finishIntro]);

  if (stage === "done") return null;

  return (
    <div
      onClick={() => finishIntro(true)}
      style={{ transitionDuration: `${fadeDurationMs}ms` }}
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#f6f7f9] cursor-pointer select-none transition-[opacity,transform] ease-out dark:bg-[#111318] ${
        stage === "fadeout"
          ? "opacity-0 scale-[1.022] pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      <style>{`
        @keyframes xeroMarkWake {
          0% {
            opacity: 0;
            transform: scale(0.84) rotate(-6deg);
            filter: blur(4px);
          }
          72% {
            opacity: 1;
            transform: scale(1.025) rotate(0.4deg);
            filter: blur(0px);
          }
          100% {
            opacity: 1;
            transform: scale(1) rotate(0deg);
            filter: blur(0px);
          }
        }

        @keyframes xeroSpindleRing {
          0% {
            opacity: 0;
            transform: scale(1.52) rotate(-25deg);
          }
          45% {
            opacity: 0.42;
          }
          78% {
            opacity: 0.55;
            transform: scale(1) rotate(0deg);
          }
          100% {
            opacity: 0;
            transform: scale(0.96) rotate(4deg);
          }
        }

        @keyframes xeroLockPulse {
          0% {
            opacity: 0;
            transform: scale(0.92);
          }
          20% {
            opacity: 0.65;
          }
          100% {
            opacity: 0;
            transform: scale(1.95);
          }
        }

        @keyframes xeroLockupShift {
          0% {
            transform: translateX(48px);
          }
          100% {
            transform: translateX(0px);
          }
        }

        @keyframes xeroWordmarkUnveil {
          0% {
            opacity: 0;
            clip-path: inset(0 100% 0 0);
            transform: translateX(-10px);
          }
          20% {
            opacity: 1;
          }
          100% {
            opacity: 1;
            clip-path: inset(0 0% 0 0);
            transform: translateX(0px);
          }
        }

        @keyframes xeroAmbientBloom {
          0% {
            opacity: 0;
            transform: scale(0.75);
          }
          100% {
            opacity: 1;
            transform: scale(1);
          }
        }

        .xero-boot-ambient {
          animation: xeroAmbientBloom 900ms cubic-bezier(0.22, 1, 0.36, 1) 240ms both;
        }
        .xero-boot-lockup-v2 {
          animation: xeroLockupShift 520ms cubic-bezier(0.22, 1, 0.36, 1) 340ms both;
        }
        .xero-boot-mark-v2 {
          animation: xeroMarkWake 320ms cubic-bezier(0.16, 1, 0.3, 1) 0ms both;
        }
        .xero-boot-spindle {
          animation: xeroSpindleRing 460ms cubic-bezier(0.22, 1, 0.36, 1) 0ms both;
        }
        .xero-boot-pulse {
          animation: xeroLockPulse 560ms cubic-bezier(0.16, 1, 0.3, 1) 280ms both;
        }
        .xero-boot-wordmark-v2 {
          animation: xeroWordmarkUnveil 500ms cubic-bezier(0.22, 1, 0.36, 1) 365ms both;
        }

        @media (prefers-reduced-motion: reduce) {
          .xero-boot-ambient,
          .xero-boot-lockup-v2,
          .xero-boot-mark-v2,
          .xero-boot-spindle,
          .xero-boot-pulse,
          .xero-boot-wordmark-v2 {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
            clip-path: none !important;
            filter: none !important;
          }
          .xero-boot-spindle,
          .xero-boot-pulse {
            display: none !important;
          }
        }
      `}</style>

      {/* Whisper-quiet ambient glow matching the dashboard's atmosphere */}
      <div
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--xero-accent) 12%, transparent) 0%, transparent 70%)",
        }}
        className="xero-boot-ambient pointer-events-none absolute h-[420px] w-[420px] rounded-full"
      />

      <div className="xero-boot-lockup-v2 relative flex items-center gap-4">
        {/* Mark + optical disc spindle lock rings */}
        <div className="relative flex h-[54px] w-[54px] shrink-0 items-center justify-center">
          {/* Contracting optical ring */}
          <span
            aria-hidden="true"
            className="xero-boot-spindle pointer-events-none absolute -inset-2 rounded-full border border-[#3d424c]/25 dark:border-[#eef1f7]/25"
          />

          {/* Accent lock pulse synced to t = 0.28s */}
          <span
            aria-hidden="true"
            className="xero-boot-pulse pointer-events-none absolute -inset-1 rounded-full border border-xero-accent/75"
          />

          <div className="xero-boot-mark-v2">
            <XeroMark className="h-[54px] w-[54px] shrink-0" animated />
          </div>
        </div>

        {/* Masked wordmark shutter reveal */}
        <div className="overflow-hidden py-1">
          <XeroWordmark className="xero-boot-wordmark-v2 block h-[26px] w-auto text-[#3d424c] dark:text-[#eef1f7]" />
        </div>
      </div>
    </div>
  );
};