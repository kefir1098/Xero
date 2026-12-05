/**
 * Procedural fallback themes shown when a game has no local cover artwork.
 * The theme is deterministic per title/platform so it stays stable across visits.
 */

export interface ProceduralArtTheme {
  accent: string;
  badgeBg: string;
  badgeText: string;
  ambientWash: string;
  coverGradient: string;
}

const LIGHT_AURORA_THEMES: ProceduralArtTheme[] = [
  {
    accent: "#f06252",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    badgeText: "#ffffff",
    ambientWash:
      "radial-gradient(ellipse 38% 36% at 44% 66%, rgba(242, 118, 92, 0.34), transparent 72%), radial-gradient(ellipse 36% 34% at 58% 62%, rgba(122, 168, 198, 0.30), transparent 72%), radial-gradient(ellipse 45% 28% at 50% 42%, rgba(251, 182, 148, 0.20), transparent 75%)",
    coverGradient: "linear-gradient(155deg, #99261f 0%, #3b171b 58%, #18131a 100%)",
  },
  {
    accent: "#3b82f6",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    badgeText: "#ffffff",
    ambientWash:
      "radial-gradient(ellipse 38% 36% at 45% 66%, rgba(96, 165, 250, 0.30), transparent 72%), radial-gradient(ellipse 36% 34% at 57% 62%, rgba(244, 134, 108, 0.24), transparent 72%), radial-gradient(ellipse 44% 28% at 50% 44%, rgba(147, 197, 253, 0.20), transparent 75%)",
    coverGradient: "linear-gradient(155deg, #1d4ed8 0%, #172554 58%, #0f172a 100%)",
  },
  {
    accent: "#10b981",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    badgeText: "#ffffff",
    ambientWash:
      "radial-gradient(ellipse 38% 36% at 44% 66%, rgba(52, 211, 153, 0.26), transparent 72%), radial-gradient(ellipse 36% 34% at 57% 62%, rgba(125, 211, 252, 0.28), transparent 72%), radial-gradient(ellipse 44% 28% at 50% 44%, rgba(253, 186, 116, 0.18), transparent 75%)",
    coverGradient: "linear-gradient(155deg, #047857 0%, #0f2f2e 58%, #09151a 100%)",
  },
  {
    accent: "#f59e0b",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    badgeText: "#ffffff",
    ambientWash:
      "radial-gradient(ellipse 38% 36% at 44% 66%, rgba(251, 191, 36, 0.28), transparent 72%), radial-gradient(ellipse 36% 34% at 58% 62%, rgba(244, 114, 94, 0.26), transparent 72%), radial-gradient(ellipse 44% 28% at 50% 44%, rgba(147, 197, 253, 0.20), transparent 75%)",
    coverGradient: "linear-gradient(155deg, #b45309 0%, #3b1d11 58%, #171212 100%)",
  },
  {
    accent: "#8b5cf6",
    badgeBg: "rgba(255, 255, 255, 0.18)",
    badgeText: "#ffffff",
    ambientWash:
      "radial-gradient(ellipse 38% 36% at 44% 66%, rgba(167, 139, 250, 0.28), transparent 72%), radial-gradient(ellipse 36% 34% at 58% 62%, rgba(244, 134, 112, 0.25), transparent 72%), radial-gradient(ellipse 44% 28% at 50% 44%, rgba(125, 211, 252, 0.20), transparent 75%)",
    coverGradient: "linear-gradient(155deg, #5b21b6 0%, #241744 58%, #110e1c 100%)",
  },
];

/** FNV-1a hash used to pick a stable theme for a title/platform pair. */
function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministically picks one of the built-in pastel themes. */
export function getGameTheme(title: string, platform: string): ProceduralArtTheme {
  const idx = hashString(`${title}::${platform}`) % LIGHT_AURORA_THEMES.length;
  return LIGHT_AURORA_THEMES[idx];
}

/** Builds the 2-letter monogram used on placeholder covers. */
export function getTitleMonogram(title: string): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "AD";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
