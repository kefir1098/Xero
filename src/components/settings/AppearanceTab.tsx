import React, { useEffect, useState } from "react";
import { Check, Pipette, RotateCcw } from "lucide-react";

import {
  cn,
  Toggle,
  XeroCoverflowIcon,
  XeroMonitorIcon,
  XeroMoonIcon,
  XeroShelfIcon,
  XeroSunIcon,
} from "@/components/ui";
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_COLOR,
  deriveAccentPalette,
  normalizeAccentHex,
} from "@/lib/accent";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { UiDensity } from "@/lib/uiSound";
import type { CoverflowStyle, ThemeMode } from "@/types/models";
import { BackgroundSettingsSection } from "./BackgroundSettingsSection";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives";

const SEGMENTED_SHELL =
  "inline-flex items-center gap-1 rounded-[6px] border border-slate-900/[0.08] bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]";
const segmentBtn = (active: boolean) =>
  cn(
    "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition-colors",
    active
      ? "bg-xero-accent text-xero-accent-fg"
      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
  );

export const AppearanceTab: React.FC = () => {
  const themeMode = useLibraryStore((s) => s.themeMode);
  const setThemeMode = useLibraryStore((s) => s.setThemeMode);
  const accentColor = useLibraryStore((s) => s.accentColor);
  const setAccentColor = useLibraryStore((s) => s.setAccentColor);
  const resetAccentColor = useLibraryStore((s) => s.resetAccentColor);
  const coverflowStyle = useLibraryStore((s) => s.coverflowStyle);
  const setCoverflowStyle = useLibraryStore((s) => s.setCoverflowStyle);
  const uiDensity = useLibraryStore((s) => s.uiDensity);
  const setUiDensity = useLibraryStore((s) => s.setUiDensity);
  const uiSoundsEnabled = useLibraryStore((s) => s.uiSoundsEnabled);
  const setUiSoundsEnabled = useLibraryStore((s) => s.setUiSoundsEnabled);

  const [hexDraft, setHexDraft] = useState(accentColor.toUpperCase());

  useEffect(() => {
    setHexDraft(accentColor.toUpperCase());
  }, [accentColor]);

  const handleHexChange = (raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
    setHexDraft(cleaned.toUpperCase());
    const valid = normalizeAccentHex(cleaned);
    if (valid) setAccentColor(valid);
  };

  const handleHexBlur = () => {
    const valid = normalizeAccentHex(hexDraft);
    if (valid) {
      setAccentColor(valid);
      setHexDraft(valid.toUpperCase());
    } else {
      setHexDraft(accentColor.toUpperCase());
    }
  };

  const isDefault = accentColor.toLowerCase() === DEFAULT_ACCENT_COLOR;
  const themes: Array<{ id: ThemeMode; label: string; Icon: typeof XeroSunIcon }> = [
    { id: "light", label: "Light", Icon: XeroSunIcon },
    { id: "dark", label: "Dark", Icon: XeroMoonIcon },
    { id: "system", label: "System", Icon: XeroMonitorIcon },
  ];
  const densities: Array<{ id: UiDensity; label: string }> = [
    { id: "comfortable", label: "Comfortable" },
    { id: "compact", label: "Compact" },
  ];
  const coverflows: Array<{ id: CoverflowStyle; label: string; Icon: typeof XeroShelfIcon }> = [
    { id: "xero", label: "3D Cases", Icon: XeroShelfIcon },
    { id: "aurora", label: "Aurora Strip", Icon: XeroCoverflowIcon },
  ];

  return (
    <div className="space-y-6 pb-2">
      <SettingsSection title="Theme">
        <SettingsRow title="Color Mode">
          <div className={SEGMENTED_SHELL}>
            {themes.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setThemeMode(id)}
                className={segmentBtn(themeMode === id)}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Accent Color">
        <SettingsRow title="Console Presets">
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_PRESETS.map((preset) => {
              const selected = accentColor.toLowerCase() === preset.hex;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={`${preset.name} (${preset.hex.toUpperCase()})`}
                  aria-label={`${preset.name} (${preset.hex.toUpperCase()})`}
                  aria-pressed={selected}
                  onClick={() => setAccentColor(preset.hex)}
                  style={{ backgroundColor: preset.hex }}
                  className={cn(
                    "relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] border transition-transform active:scale-95",
                    selected
                      ? "border-slate-900 ring-2 ring-slate-900/25 ring-offset-2 ring-offset-[#f8f9fb] dark:border-white dark:ring-white/35 dark:ring-offset-[#14171e]"
                      : "border-black/15 hover:border-slate-900/50 dark:border-white/20 dark:hover:border-white/55"
                  )}
                >
                  {selected && (
                    <Check
                      className="h-3.5 w-3.5 stroke-[3]"
                      style={{ color: deriveAccentPalette(preset.hex).fg }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </SettingsRow>

        <SettingsRow title="Custom Color">
          <div className="flex flex-wrap items-center gap-2">
            <label className="xero-btn-secondary relative inline-flex h-8 cursor-pointer items-center gap-2 px-3 text-xs font-bold">
              <span
                aria-hidden="true"
                style={{ backgroundColor: accentColor }}
                className="h-4 w-4 shrink-0 rounded-[4px] border border-black/15 dark:border-white/20"
              />
              <Pipette className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>Color Picker</span>
              <input
                type="color"
                aria-label="Pick custom accent color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>

            <input
              type="text"
              value={hexDraft}
              maxLength={7}
              spellCheck={false}
              aria-label="Accent hex color code"
              onChange={(e) => handleHexChange(e.target.value)}
              onBlur={handleHexBlur}
              placeholder="#EB5848"
              className="h-8 w-24 rounded-[6px] border border-slate-200 bg-white px-2.5 text-center font-mono text-xs font-bold tracking-wider uppercase text-slate-800 focus:border-xero-accent focus:outline-none dark:border-white/[0.10] dark:bg-[#101319] dark:text-slate-100 dark:focus:border-xero-accent"
            />

            <button
              type="button"
              disabled={isDefault}
              onClick={resetAccentColor}
              title="Reset to default XERO Coral (#EB5848)"
              className="xero-btn-secondary inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-bold disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </SettingsRow>
      </SettingsSection>

      <BackgroundSettingsSection
        segmentedShellClass={SEGMENTED_SHELL}
        segmentBtn={segmentBtn}
      />

      <SettingsSection title="Interface">
        <SettingsRow title="Layout Density">
          <div className={SEGMENTED_SHELL}>
            {densities.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setUiDensity(id)}
                className={segmentBtn(uiDensity === id)}
              >
                {label}
              </button>
            ))}
          </div>
        </SettingsRow>

        <SettingsRow
          title="Coverflow Style"
          description="Choose between XERO 3D keep-cases with optical disc or the flat Aurora cover strip"
        >
          <div className={SEGMENTED_SHELL}>
            {coverflows.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setCoverflowStyle(id)}
                className={segmentBtn(coverflowStyle === id)}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </SettingsRow>

        <SettingsRow
          title="Navigation Sounds"
          description="Subtle mechanical ticks when moving focus or switching tabs"
        >
          <Toggle
            checked={uiSoundsEnabled}
            onToggle={() => setUiSoundsEnabled(!uiSoundsEnabled)}
            title="Toggle Navigation Sounds"
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};
