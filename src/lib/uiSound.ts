export const UI_SOUNDS_STORAGE_KEY = "xero.uiSoundsEnabled";
export const UI_DENSITY_STORAGE_KEY = "xero.uiDensity";

export type UiDensity = "comfortable" | "compact";

/** Reads persisted navigation sound toggle (defaults to `false`). */
export function readSavedUiSounds(): boolean {
  if (typeof localStorage === "undefined") return false;
  return localStorage.getItem(UI_SOUNDS_STORAGE_KEY) === "true";
}

/** Reads persisted UI density mode (defaults to `"comfortable"`). */
export function readSavedUiDensity(): UiDensity {
  if (typeof localStorage === "undefined") return "comfortable";
  const raw = localStorage.getItem(UI_DENSITY_STORAGE_KEY);
  return raw === "compact" ? "compact" : "comfortable";
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/** Soft felt-damped mechanical tick for focus / tab navigation. */
export function playUiTick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.016);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  } catch {
    // Audio optional
  }
}

/** Warm tactile lock click for confirm / action triggers. */
export function playUiConfirm(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.028);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.034);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  } catch {
    // Audio optional
  }
}
