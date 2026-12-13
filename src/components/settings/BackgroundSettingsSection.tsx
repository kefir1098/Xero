import React, { useEffect, useState } from "react";
import { Check, Pipette } from "lucide-react";

import { cn, XeroImageIcon, XeroTrashIcon } from "@/components/ui";
import { normalizeAccentHex } from "@/lib/accent";
import { useArtworkUrl } from "@/lib/artwork";
import { pickArtworkImage } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { BackgroundMode } from "@/types/models";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives";

const BACKGROUND_MODES: Array<{ id: BackgroundMode; label: string }> = [
  { id: "aurora", label: "Aurora" },
  { id: "game_art", label: "Game Art" },
  { id: "custom", label: "Image" },
  { id: "solid", label: "Solid" },
  { id: "clean", label: "Minimal" },
];

const SOLID_BG_PRESETS = [
  { name: "XERO Dark", hex: "#10121b" },
  { name: "Midnight", hex: "#0b1120" },
  { name: "Violet", hex: "#1b142d" },
  { name: "Forest", hex: "#0c1c18" },
  { name: "Crimson", hex: "#1f1016" },
  { name: "Mist Light", hex: "#eef1f6" },
];

const MODE_DESCRIPTIONS: Record<BackgroundMode, string> = {
  aurora: "Flowing ambient aurora ribbons over the theme canvas",
  game_art: "Dynamically blends the focused game's banner or cover artwork behind the stage",
  custom: "Use any image from your PC as the stage wallpaper",
  solid: "Flat custom background color behind covers and HUD",
  clean: "Pure theme canvas with subtle per-game palette wash",
};

interface BackgroundSettingsSectionProps {
  segmentedShellClass: string;
  segmentBtn: (active: boolean) => string;
}

/** Stage background controls: mode switcher, wallpaper picker, solid color & blur/dim sliders. */
export const BackgroundSettingsSection: React.FC<BackgroundSettingsSectionProps> = ({
  segmentedShellClass,
  segmentBtn,
}) => {
  const backgroundMode = useLibraryStore((s) => s.backgroundMode);
  const setBackgroundMode = useLibraryStore((s) => s.setBackgroundMode);
  const backgroundImagePath = useLibraryStore((s) => s.backgroundImagePath);
  const setBackgroundImagePath = useLibraryStore((s) => s.setBackgroundImagePath);
  const backgroundColor = useLibraryStore((s) => s.backgroundColor);
  const setBackgroundColor = useLibraryStore((s) => s.setBackgroundColor);
  const backgroundBlur = useLibraryStore((s) => s.backgroundBlur);
  const setBackgroundBlur = useLibraryStore((s) => s.setBackgroundBlur);
  const backgroundDim = useLibraryStore((s) => s.backgroundDim);
  const setBackgroundDim = useLibraryStore((s) => s.setBackgroundDim);

  const [bgHexDraft, setBgHexDraft] = useState(backgroundColor.toUpperCase());
  const previewUrl = useArtworkUrl(backgroundImagePath);

  useEffect(() => {
    setBgHexDraft(backgroundColor.toUpperCase());
  }, [backgroundColor]);

  const handleChooseImage = async () => {
    const picked = await pickArtworkImage("Select Stage Background Image");
    if (picked) setBackgroundImagePath(picked);
  };

  const handleHexChange = (raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
    setBgHexDraft(cleaned.toUpperCase());
    const valid = normalizeAccentHex(cleaned);
    if (valid) setBackgroundColor(valid);
  };

  const handleHexBlur = () => {
    const valid = normalizeAccentHex(bgHexDraft);
    if (valid) {
      setBackgroundColor(valid);
      setBgHexDraft(valid.toUpperCase());
    } else {
      setBgHexDraft(backgroundColor.toUpperCase());
    }
  };

  const fileName = backgroundImagePath
    ? backgroundImagePath.split(/[\\/]/).pop() || backgroundImagePath
    : "No image selected";

  return (
    <SettingsSection title="Background">
      <SettingsRow title="Stage Backdrop" description={MODE_DESCRIPTIONS[backgroundMode]}>
        <div className={cn(segmentedShellClass, "flex-wrap")}>
          {BACKGROUND_MODES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setBackgroundMode(id)}
              className={segmentBtn(backgroundMode === id)}
            >
              {label}
            </button>
          ))}
        </div>
      </SettingsRow>

      {backgroundMode === "custom" && (
        <SettingsRow title="Custom Image" description={fileName}>
          <div className="flex flex-wrap items-center gap-2">
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Custom background preview"
                className="h-8 w-14 rounded-[5px] border border-slate-300/70 object-cover dark:border-white/15"
              />
            )}
            <button
              type="button"
              onClick={() => void handleChooseImage()}
              className="xero-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-bold"
            >
              <XeroImageIcon className="h-3.5 w-3.5" />
              <span>{backgroundImagePath ? "Change" : "Choose Image"}</span>
            </button>
            {backgroundImagePath && (
              <button
                type="button"
                onClick={() => setBackgroundImagePath("")}
                title="Clear background image"
                className="xero-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-bold text-rose-500"
              >
                <XeroTrashIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </SettingsRow>
      )}

      {(backgroundMode === "game_art" || backgroundMode === "custom") && (
        <SettingsRow title="Image Adjustments" description="Balance artwork detail and HUD legibility">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Blur</span>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={backgroundBlur}
                onChange={(e) => setBackgroundBlur(Number(e.target.value))}
                className="w-24 cursor-pointer accent-[var(--xero-accent)]"
              />
              <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {backgroundBlur}px
              </span>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Dim</span>
              <input
                type="range"
                min={0}
                max={85}
                step={5}
                value={backgroundDim}
                onChange={(e) => setBackgroundDim(Number(e.target.value))}
                className="w-24 cursor-pointer accent-[var(--xero-accent)]"
              />
              <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {backgroundDim}%
              </span>
            </label>
          </div>
        </SettingsRow>
      )}

      {backgroundMode === "solid" && (
        <SettingsRow title="Background Color">
          <div className="flex flex-wrap items-center gap-2">
            {SOLID_BG_PRESETS.map((preset) => {
              const selected = backgroundColor.toLowerCase() === preset.hex;
              return (
                <button
                  key={preset.hex}
                  type="button"
                  title={`${preset.name} (${preset.hex.toUpperCase()})`}
                  aria-label={`${preset.name} (${preset.hex.toUpperCase()})`}
                  onClick={() => setBackgroundColor(preset.hex)}
                  style={{ backgroundColor: preset.hex }}
                  className={cn(
                    "flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] border transition-transform active:scale-95",
                    selected
                      ? "border-xero-accent ring-2 ring-xero-accent/35"
                      : "border-black/20 hover:border-slate-900/50 dark:border-white/25 dark:hover:border-white/60"
                  )}
                >
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 stroke-[3]"
                      style={{ color: preset.hex === "#eef1f6" ? "#1e293b" : "#ffffff" }}
                    />
                  )}
                </button>
              );
            })}

            <label className="xero-btn-secondary relative inline-flex h-7 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-bold">
              <Pipette className="h-3 w-3 text-slate-500 dark:text-slate-400" />
              <input
                type="color"
                aria-label="Pick custom background color"
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>

            <input
              type="text"
              value={bgHexDraft}
              maxLength={7}
              spellCheck={false}
              aria-label="Background hex color code"
              onChange={(e) => handleHexChange(e.target.value)}
              onBlur={handleHexBlur}
              placeholder="#10121B"
              className="h-7 w-22 rounded-[6px] border border-slate-200 bg-white px-2 text-center font-mono text-xs font-bold tracking-wider uppercase text-slate-800 focus:border-xero-accent focus:outline-none dark:border-white/[0.10] dark:bg-[#101319] dark:text-slate-100 dark:focus:border-xero-accent"
            />
          </div>
        </SettingsRow>
      )}
    </SettingsSection>
  );
};
