import React, { useEffect, useState } from "react";
import { Check, Pipette, RotateCcw } from "lucide-react";

import { XeroMark } from "@/components/layout/XeroLogo";
import {
  cn,
  SURFACE_CLASS,
  Toggle,
  XeroAutoTrackIcon,
  XeroMonitorIcon,
  XeroMoonIcon,
  XeroStartIcon,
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
import type { ThemeMode } from "@/types/models";

const SECTION_LABEL_CLASS =
  "px-3 pb-2 text-[10px] font-bold tracking-[0.16em] uppercase text-slate-400 dark:text-slate-500";

const LIST_GROUP_CLASS =
  "divide-y divide-slate-900/[0.06] border-y border-slate-900/[0.06] dark:divide-white/[0.05] dark:border-white/[0.05]";

const ROW_CLASS =
  "flex flex-wrap items-center justify-between gap-4 px-3 py-3.5 transition-colors hover:bg-slate-900/[0.035] focus-within:bg-slate-900/[0.035] dark:hover:bg-white/[0.035] dark:focus-within:bg-white/[0.035]";

/** Settings -> Appearance: theme mode, live accent color picker, and hardware preview. */
export const AppearanceTab: React.FC = () => {
  const themeMode = useLibraryStore((s) => s.themeMode);
  const setThemeMode = useLibraryStore((s) => s.setThemeMode);
  const accentColor = useLibraryStore((s) => s.accentColor);
  const setAccentColor = useLibraryStore((s) => s.setAccentColor);
  const resetAccentColor = useLibraryStore((s) => s.resetAccentColor);
  const uiDensity = useLibraryStore((s) => s.uiDensity);
  const setUiDensity = useLibraryStore((s) => s.setUiDensity);
  const uiSoundsEnabled = useLibraryStore((s) => s.uiSoundsEnabled);
  const setUiSoundsEnabled = useLibraryStore((s) => s.setUiSoundsEnabled);

  const [hexDraft, setHexDraft] = useState(accentColor.toUpperCase());
  const [previewToggle, setPreviewToggle] = useState(true);

  useEffect(() => {
    setHexDraft(accentColor.toUpperCase());
  }, [accentColor]);

  const handleHexChange = (raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, "").slice(0, 7);
    setHexDraft(cleaned.toUpperCase());
    const valid = normalizeAccentHex(cleaned);
    if (valid) {
      setAccentColor(valid);
    }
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

  return (
    <div className="space-y-6 pb-2">
      {/* ---- THEME ---------------------------------------------------------- */}
      <section>
        <h3 className={SECTION_LABEL_CLASS}>Theme</h3>
        <div className={LIST_GROUP_CLASS}>
          <div className={ROW_CLASS}>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Color Mode
            </div>

            <div className="inline-flex items-center gap-1 rounded-[6px] border border-slate-900/[0.08] bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
              {(
                [
                  { id: "light", label: "Light", Icon: XeroSunIcon },
                  { id: "dark", label: "Dark", Icon: XeroMoonIcon },
                  { id: "system", label: "System", Icon: XeroMonitorIcon },
                ] as Array<{ id: ThemeMode; label: string; Icon: typeof XeroSunIcon }>
              ).map(({ id, label, Icon }) => {
                const active = themeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setThemeMode(id)}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-bold transition-colors",
                      active
                        ? "bg-xero-accent text-xero-accent-fg"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ---- ACCENT COLOR --------------------------------------------------- */}
      <section>
        <h3 className={SECTION_LABEL_CLASS}>Accent Color</h3>
        <div className={LIST_GROUP_CLASS}>
          {/* Presets row */}
          <div className={ROW_CLASS}>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Console Presets
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const selected = accentColor.toLowerCase() === preset.hex;
                const checkColor = deriveAccentPalette(preset.hex).fg;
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
                        style={{ color: checkColor }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Color Picker + Hex Input + Reset */}
          <div className={ROW_CLASS}>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Custom Color
            </div>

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
          </div>
        </div>
      </section>

      {/* ---- INTERFACE ------------------------------------------------------ */}
      <section>
        <h3 className={SECTION_LABEL_CLASS}>Interface</h3>
        <div className={LIST_GROUP_CLASS}>
          <div className={ROW_CLASS}>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Layout Density
            </div>

            <div className="inline-flex items-center gap-1 rounded-[6px] border border-slate-900/[0.08] bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
              {(
                [
                  { id: "comfortable", label: "Comfortable" },
                  { id: "compact", label: "Compact" },
                ] as Array<{ id: UiDensity; label: string }>
              ).map(({ id, label }) => {
                const active = uiDensity === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setUiDensity(id)}
                    className={cn(
                      "inline-flex cursor-pointer items-center rounded-md px-3 py-1 text-xs font-bold transition-colors",
                      active
                        ? "bg-xero-accent text-xero-accent-fg"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={ROW_CLASS}>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Navigation Sounds
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Subtle mechanical ticks when moving focus or switching tabs
              </div>
            </div>

            <Toggle
              checked={uiSoundsEnabled}
              onToggle={() => setUiSoundsEnabled(!uiSoundsEnabled)}
              title="Toggle Navigation Sounds"
            />
          </div>
        </div>
      </section>

      {/* ---- PREVIEW -------------------------------------------------------- */}
      <section>
        <h3 className={SECTION_LABEL_CLASS}>Preview</h3>
        <div className={cn(SURFACE_CLASS, "space-y-4 p-4")}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <XeroMark className="h-8 w-8 shrink-0" />
              <div>
                <div className="text-xs font-extrabold tracking-[0.14em] uppercase text-slate-900 dark:text-slate-100">
                  XERO CONSOLE
                </div>
                <div className="text-[11px] font-semibold text-xero-accent-text dark:text-xero-accent-text-dark">
                  Accent Highlight · {accentColor.toUpperCase()}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                className="xero-btn-primary inline-flex h-8 cursor-pointer items-center gap-1.5 px-4 text-[11px] font-extrabold tracking-[0.12em] uppercase text-xero-accent-fg"
              >
                <XeroStartIcon className="h-3 w-3" />
                <span>Launch</span>
              </button>

              <span className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-xero-accent/40 bg-xero-accent/12 px-3 text-[11px] font-bold tracking-[0.08em] uppercase text-xero-accent-text dark:bg-xero-accent/16 dark:text-xero-accent-text-dark">
                <XeroAutoTrackIcon className="h-3.5 w-3.5 text-xero-accent" />
                <span>Auto-Track</span>
              </span>

              <Toggle
                checked={previewToggle}
                onToggle={() => setPreviewToggle((v) => !v)}
                title="Preview toggle"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.12em] uppercase">
              <span className="text-slate-500 dark:text-slate-400">
                Achievement Progress
              </span>
              <span className="tabular-nums text-xero-accent-text dark:text-xero-accent-text-dark">
                68%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-slate-900/[0.08] dark:bg-white/[0.08]">
              <div className="h-full w-[68%] rounded-[2px] bg-xero-accent" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
