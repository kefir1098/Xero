import React, { useEffect, useRef, useState } from "react";

interface XeroBootIntroProps {
  /** When false the intro is skipped immediately (setting is off / replay flow). */
  enabled: boolean;
  /** Play the synthesized startup chime. */
  soundEnabled: boolean;
  /** Called once the intro has fully faded out. */
  onComplete: () => void;
}

/**
 * Synthesizes a short console "power-on" sound with the Web Audio API:
 * a rising sub-bass swell plus a bright major-9th chord.
 */
function playXeroStartupChime() {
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
    master.gain.exponentialRampToValueAtTime(0.16, now + 0.52);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 2.45);
    master.connect(ctx.destination);

    // Sub-bass warm console power-on swell + crystalline major-9th lock chime at t = 0.48s
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(87.31, now); // F2
    subOsc.frequency.exponentialRampToValueAtTime(174.61, now + 0.52); // F3
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.exponentialRampToValueAtTime(0.32, now + 0.46);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
    subOsc.connect(subGain);
    subGain.connect(master);
    subOsc.start(now);
    subOsc.stop(now + 2.0);

    const chord = [349.23, 440.0, 523.25, 659.25, 783.99];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = idx < 2 ? "sine" : "triangle";
      const start = now + 0.46 + idx * 0.045;
      osc.frequency.setValueAtTime(freq, start);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(2800, start);
      filter.frequency.exponentialRampToValueAtTime(750, now + 2.3);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.setValueAtTime(0.0001, start);
      noteGain.gain.exponentialRampToValueAtTime(0.26 / (idx * 0.3 + 1), start + 0.08);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);

      osc.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(master);

      osc.start(start);
      osc.stop(now + 2.4);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 2650);
  } catch {
    // Audio optional
  }
}

/** Letters animated in one-by-one under the emblem. */
const BRAND_LETTERS = ["X", "E", "R", "O"];

/**
 * Full-screen XERO boot animation.
 *
 * Stages: `booting` (emblem + letters) → `bloom` (white iris expands) →
 * `fadeout` → `done`. Any key or click skips it (F11 is excluded so fullscreen
 * still works). Runs once per launch unless disabled in Console Settings.
 */
export const XeroBootIntro: React.FC<XeroBootIntroProps> = ({
  enabled,
  soundEnabled,
  onComplete,
}) => {
  const [stage, setStage] = useState<"booting" | "bloom" | "fadeout" | "done">(
    enabled ? "booting" : "done"
  );
  // Guards against calling `onComplete` twice (timeout + user skip).
  const finishedRef = useRef(false);

  /** Skip (click/key) or run the normal bloom → fade-out sequence. */
  const triggerSkipOrFinish = (immediate = false) => {
    if (finishedRef.current) return;
    finishedRef.current = true;

    if (immediate) {
      setStage("fadeout");
      window.setTimeout(() => {
        setStage("done");
        onComplete();
      }, 260);
      return;
    }

    // Radial pearl-white iris bloom expands from the X emblem into the light dashboard
    setStage("bloom");
    window.setTimeout(() => {
      setStage("fadeout");
      window.setTimeout(() => {
        setStage("done");
        onComplete();
      }, 320);
    }, 520);
  };

  useEffect(() => {
    if (!enabled) {
      onComplete();
      return;
    }

    if (soundEnabled) {
      playXeroStartupChime();
    }

    // Auto-finish after the full animation; any key can skip early.
    const bloomTimer = window.setTimeout(() => {
      triggerSkipOrFinish(false);
    }, 1850);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11") return; // keep fullscreen shortcut working
      triggerSkipOrFinish(true);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(bloomTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  if (stage === "done") return null;

  return (
    <div
      onClick={() => triggerSkipOrFinish(true)}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#090c14] transition-opacity duration-300 cursor-pointer ${
        stage === "fadeout" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Coral/sky nebula glow behind the emblem. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 46%, rgba(240, 98, 82, 0.22) 0%, rgba(56, 189, 248, 0.08) 34%, transparent 65%)",
        }}
      />

      {/* Orbiting halo, impact ring, and the animated XERO emblem. */}
      <div className="relative flex items-center justify-center">
        <div className="xero-impact-ring pointer-events-none absolute h-36 w-36 rounded-full border-2 border-[#f47564]/60 shadow-[0_0_40px_rgba(240,98,82,0.5)]" />

        <svg
          viewBox="0 0 160 160"
          className="xero-orbit-arc pointer-events-none absolute h-44 w-44"
          fill="none"
        >
          <circle
            cx="80"
            cy="80"
            r="72"
            stroke="url(#xeroOrbitGrad)"
            strokeWidth="1.5"
            strokeDasharray="150 320"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="xeroOrbitGrad" x1="0" y1="0" x2="160" y2="160">
              <stop stopColor="#f67c6a" />
              <stop offset="0.5" stopColor="#7dd3fc" />
              <stop offset="1" stopColor="transparent" />
            </linearGradient>
          </defs>
        </svg>

        {/* XERO emblem: rounded oval body + diagonal slash. */}
        <svg
          viewBox="0 0 80 80"
          className="relative z-10 h-24 w-24 drop-shadow-[0_0_28px_rgba(240,98,82,0.55)]"
          fill="none"
        >
          {/* Oval body scaling in. */}
          <ellipse
            cx="40"
            cy="40"
            rx="16.4"
            ry="26.4"
            stroke="url(#xeroBootMark)"
            strokeWidth="8.4"
            className="xero-oval-in"
          />
          {/* Diagonal slash drawing across the oval. */}
          <path
            d="M20.8 68L59.2 12"
            stroke="url(#xeroBootMark)"
            strokeWidth="8.4"
            strokeLinecap="round"
            className="xero-slash-draw"
          />
          <defs>
            <linearGradient
              id="xeroBootMark"
              x1="20"
              y1="12"
              x2="60"
              y2="68"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#ff8a78" />
              <stop offset="1" stopColor="#e64838" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* X E R O letters fade/stagger in. */}
      <div className="relative z-10 mt-7 flex items-center gap-4">
        {BRAND_LETTERS.map((ch, idx) => (
          <span
            key={ch}
            style={{ animationDelay: `${0.56 + idx * 0.065}s` }}
            className="xero-char-in text-3xl font-bold tracking-widest text-white"
          >
            {ch}
          </span>
        ))}
      </div>

      <div
        style={{ animationDelay: "0.86s" }}
        className="xero-char-in relative z-10 mt-2 text-[10px] font-semibold tracking-[0.34em] uppercase text-slate-400"
      >
        CONSOLE SYSTEM
      </div>

      {/* Pearl-white iris that expands to reveal the dashboard. */}
      {(stage === "bloom" || stage === "fadeout") && (
        <div
          className="xero-iris-bloom pointer-events-none absolute h-24 w-24 rounded-full bg-[#f6f7fa]"
          style={{
            boxShadow: "0 0 80px 40px #f6f7fa",
          }}
        />
      )}
    </div>
  );
};
