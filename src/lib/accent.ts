export const ACCENT_STORAGE_KEY = "xero.accentColor";
export const DEFAULT_ACCENT_COLOR = "#eb5848";

export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { id: "coral", name: "XERO Coral", hex: "#eb5848" },
  { id: "cobalt", name: "Cobalt", hex: "#3b82f6" },
  { id: "emerald", name: "Emerald", hex: "#10b981" },
  { id: "amber", name: "Amber", hex: "#f59e0b" },
  { id: "violet", name: "Violet", hex: "#8b5cf6" },
  { id: "crimson", name: "Crimson", hex: "#e11d48" },
  { id: "cyan", name: "Cyan", hex: "#06b6d4" },
  { id: "graphite", name: "Graphite", hex: "#64748b" },
] as const;

export interface DerivedAccentPalette {
  base: string;
  hover: string;
  active: string;
  fg: string;
  textLight: string;
  textDark: string;
}

/**
 * Normalizes `#RGB`, `RGB`, `#RRGGBB`, or `RRGGBB` into lowercase `#rrggbb`.
 * Returns `null` if the string is not a valid hex color.
 */
export function normalizeAccentHex(input: string): string | null {
  const trimmed = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split("")
      .map((ch) => ch + ch)
      .join("")
      .toLowerCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  return null;
}

/** Reads persisted accent hex from `localStorage`, defaulting to `#eb5848`. */
export function readSavedAccentColor(): string {
  if (typeof localStorage === "undefined") return DEFAULT_ACCENT_COLOR;
  const raw = localStorage.getItem(ACCENT_STORAGE_KEY);
  if (!raw) return DEFAULT_ACCENT_COLOR;
  return normalizeAccentHex(raw) ?? DEFAULT_ACCENT_COLOR;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  if (d === 0) return [0, 0, l];

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return [h / 6, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 1) + 1) % 1;
  const sat = clamp01(s);
  const lig = clamp01(l);

  const hueToRgb = (p: number, q: number, t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  let r: number;
  let g: number;
  let b: number;

  if (sat === 0) {
    r = g = b = lig;
  } else {
    const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
    const p = 2 * lig - q;
    r = hueToRgb(p, q, hue + 1 / 3);
    g = hueToRgb(p, q, hue);
    b = hueToRgb(p, q, hue - 1 / 3);
  }

  const toByte = (c: number) =>
    Math.round(clamp01(c) * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linearize = (c: number) => {
    const srgb = c / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/**
 * Derives interactive button states and accessible light/dark text colors
 * from any base `#rrggbb` accent.
 */
export function deriveAccentPalette(hex: string): DerivedAccentPalette {
  const normalized = normalizeAccentHex(hex) ?? DEFAULT_ACCENT_COLOR;
  if (normalized === DEFAULT_ACCENT_COLOR) {
    return {
      base: "#eb5848",
      hover: "#de4c3c",
      active: "#cf4233",
      fg: "#ffffff",
      textLight: "#df4d3d",
      textDark: "#ff7868",
    };
  }

  const [r, g, b] = hexToRgb(normalized);
  const lum = relativeLuminance(r, g, b);
  const [h, s, l] = rgbToHsl(r, g, b);

  const fg = lum > 0.4 ? "#111318" : "#ffffff";
  const hoverL = l < 0.22 ? clamp01(l + 0.06) : clamp01(l - 0.055);
  const activeL = l < 0.22 ? clamp01(l + 0.11) : clamp01(l - 0.105);
  const lightTextMax = s < 0.08 ? 0.36 : 0.46;

  return {
    base: normalized,
    hover: hslToHex(h, s, hoverL),
    active: hslToHex(h, s, activeL),
    fg,
    textLight: hslToHex(h, s, Math.min(l, lightTextMax)),
    textDark: hslToHex(h, s, Math.max(l, 0.66)),
  };
}

/** Applies derived `--xero-accent*` CSS variables to `<html>` and returns normalized hex. */
export function applyAccentToDocument(hex: string): string {
  const normalized = normalizeAccentHex(hex) ?? DEFAULT_ACCENT_COLOR;
  const palette = deriveAccentPalette(normalized);

  if (typeof document !== "undefined") {
    const root = document.documentElement.style;
    root.setProperty("--xero-accent", palette.base);
    root.setProperty("--xero-accent-hover", palette.hover);
    root.setProperty("--xero-accent-active", palette.active);
    root.setProperty("--xero-accent-fg", palette.fg);
    root.setProperty("--xero-accent-text", palette.textLight);
    root.setProperty("--xero-accent-text-dark", palette.textDark);
  }

  return normalized;
}

/**
 * Synchronously applies saved accent color before first React paint and keeps
 * cross-window updates (`localStorage` storage events) in sync.
 */
export function initAccentBootSync(onChange?: (hex: string) => void): () => void {
  const applyCurrent = () => {
    const applied = applyAccentToDocument(readSavedAccentColor());
    onChange?.(applied);
  };

  applyCurrent();

  if (typeof window === "undefined") return () => {};

  const onStorage = (e: StorageEvent) => {
    if (e.key === ACCENT_STORAGE_KEY || e.key === null) {
      applyCurrent();
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
  };
}
