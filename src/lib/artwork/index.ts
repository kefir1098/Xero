/**
 * Artwork utilities: local image URL resolution, palette extraction,
 * procedural fallback themes, and display formatting.
 */
export { formatLastPlayed, formatPlaytime } from "@/lib/artwork/format";
export { extractVibrantPalette } from "@/lib/artwork/palette";
export { getGameTheme, getTitleMonogram, type ProceduralArtTheme } from "@/lib/artwork/themes";
export { resolveArtworkSrc, useArtworkUrl } from "@/lib/artwork/urls";
