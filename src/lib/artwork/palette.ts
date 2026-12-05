/**
 * Dominant-color extraction for procedural backdrop washes.
 *
 * Colours are deliberately pastel/vivid so dark box art still produces a
 * pleasant aurora tint instead of muddy grey.
 */

const paletteMemoryCache = new Map<string, [string, string, string]>();

const FALLBACK_PALETTE: [string, string, string] = [
  "hsla(10, 84%, 64%, 0.36)",
  "hsla(202, 72%, 66%, 0.30)",
  "hsla(28, 86%, 70%, 0.24)",
];

/** Converts 0-255 RGB to HSL (hue 0-360, saturation/lightness 0-100). */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

/**
 * Extracts 3 luminous, pastel-vivid HSL colour strings from a cover/banner
 * data URL so dark covers never produce muddy grey-black smudges.
 */
export function extractVibrantPalette(imageSrc: string): Promise<[string, string, string]> {
  if (!imageSrc) {
    return Promise.resolve(FALLBACK_PALETTE);
  }
  const cached = paletteMemoryCache.get(imageSrc);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 24;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(FALLBACK_PALETTE);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        const buckets: { h: number; s: number; weight: number }[] = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 128) continue;
          const [h, s, l] = rgbToHsl(r, g, b);
          // Prefer chromatic pixels over near-black or near-white pixels
          const weight = (s + 18) * (1 - Math.abs(l - 50) / 65);
          if (weight > 8) {
            buckets.push({ h, s, weight });
          }
        }

        if (buckets.length === 0) {
          paletteMemoryCache.set(imageSrc, FALLBACK_PALETTE);
          resolve(FALLBACK_PALETTE);
          return;
        }

        buckets.sort((a, b) => b.weight - a.weight);
        const primary = buckets[0];
        // Pick a contrasting secondary hue at least 45deg apart if present, else complement offset
        const secondary =
          buckets.find((b) => {
            const diff = Math.abs(b.h - primary.h);
            return Math.min(diff, 360 - diff) >= 42;
          }) ?? { h: (primary.h + 195) % 360, s: 68, weight: 1 };

        const tertiaryHue = (primary.h + 32) % 360;
        const pSat = Math.max(66, Math.min(88, primary.s + 22));
        const sSat = Math.max(58, Math.min(82, secondary.s + 18));

        const result: [string, string, string] = [
          `hsla(${primary.h}, ${pSat}%, 63%, 0.36)`,
          `hsla(${secondary.h}, ${sSat}%, 66%, 0.30)`,
          `hsla(${tertiaryHue}, 78%, 70%, 0.22)`,
        ];
        paletteMemoryCache.set(imageSrc, result);
        resolve(result);
      } catch {
        resolve(FALLBACK_PALETTE);
      }
    };
    img.onerror = () => resolve(FALLBACK_PALETTE);
    img.src = imageSrc;
  });
}
