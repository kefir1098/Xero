import React, { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronRight } from "lucide-react";

import { cn, TEXT_INPUT_CLASS, XeroFolderIcon } from "@/components/ui";
import type { Category, EmulatorProfile, UpsertGamePayload } from "@/types/models";

interface GameMetadataFieldsProps {
  form: UpsertGamePayload;
  setForm: React.Dispatch<React.SetStateAction<UpsertGamePayload>>;
  emulators: EmulatorProfile[];
  categories: Category[];
  onBrowseExecutable: () => void;
  onBrowseWorkingDir: () => void;
  onEmulatorChange: (emulatorId: string) => void;
  onToggleCategory: (categoryId: string) => void;
}

const Field: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({
  label,
  className,
  children,
}) => (
  <div className={className}>
    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">{label}</label>
    {children}
  </div>
);

const hasSecondaryDetails = (form: UpsertGamePayload) =>
  Boolean(
    form.releaseYear ||
      form.genre.trim() ||
      form.workingDir.trim() ||
      form.launchArgs.trim() ||
      form.description.trim()
  );

/** Right column of the game editor: executable path and metadata fields. */
export const GameMetadataFields: React.FC<GameMetadataFieldsProps> = ({
  form,
  setForm,
  emulators,
  categories,
  onBrowseExecutable,
  onBrowseWorkingDir,
  onEmulatorChange,
  onToggleCategory,
}) => {
  const [showMore, setShowMore] = useState(() => hasSecondaryDetails(form));

  useEffect(() => {
    setShowMore(hasSecondaryDetails(form));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.id]);

  const inp = (extra?: string) => cn(TEXT_INPUT_CLASS, "mt-1.5 w-full px-3.5 py-2", extra);

  return (
    <div className="space-y-4 lg:col-span-8">
      <Field label="Executable (.exe, .lnk, .bat) or ROM File *">
        <div className="mt-1.5 flex gap-2">
          <input
            type="text"
            required
            value={form.executablePath}
            onChange={(e) => setForm((p) => ({ ...p, executablePath: e.target.value }))}
            placeholder="D:\Games\Hades\Hades.exe or E:\ROMs\PS2\Burnout 3.iso"
            className={cn(TEXT_INPUT_CLASS, "flex-1 px-3.5 py-2 font-mono text-slate-800 dark:text-slate-100")}
          />
          <button
            type="button"
            onClick={onBrowseExecutable}
            className="xero-btn-secondary inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
          >
            <XeroFolderIcon className="h-3.5 w-3.5 text-xero-accent" />
            Browse
          </button>
        </div>
      </Field>

      <Field label="Display Title *">
        <input
          type="text"
          required
          value={form.title}
          onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          placeholder="Hades"
          className={inp("text-sm font-medium text-slate-900 dark:text-white")}
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Launch Mode / Emulator">
          <select
            value={form.emulatorId ?? ""}
            onChange={(e) => onEmulatorChange(e.target.value)}
            className={inp("px-3 font-medium text-slate-800 dark:text-slate-100")}
          >
            <option value="">Native Windows PC (.exe / .bat)</option>
            {emulators.map((emu) => (
              <option key={emu.id} value={emu.id}>
                {emu.name} ({emu.platform})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Platform">
          <input
            type="text"
            value={form.platform}
            onChange={(e) => setForm((p) => ({ ...p, platform: e.target.value }))}
            placeholder="PC, PlayStation 2, Xbox 360..."
            className={inp("text-slate-800 dark:text-slate-100")}
          />
        </Field>
      </div>

      {categories.length > 0 && (
        <Field label="Collections">
          <div className="mt-1.5 flex flex-wrap gap-2">
            {categories.map((cat) => {
              const checked = form.categoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onToggleCategory(cat.id)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] px-3 py-1 text-xs font-semibold transition",
                    checked
                      ? "bg-xero-accent/14 text-xero-accent-text ring-1 ring-xero-accent/40 dark:bg-xero-accent/20 dark:text-xero-accent-text-dark"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900 dark:bg-[#1c2029] dark:text-slate-300 dark:ring-white/[0.10] dark:hover:text-white"
                  )}
                >
                  {checked && (
                    <Check className="h-3 w-3 text-xero-accent-text dark:text-xero-accent-text-dark" />
                  )}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </Field>
      )}

      <div className="border-t border-slate-200/80 pt-3 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          {showMore ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
          <span>More Details &amp; Launch Options</span>
        </button>

        {showMore && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Release Year">
                <input
                  type="number"
                  min={1970}
                  max={2100}
                  value={form.releaseYear ?? ""}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, releaseYear: e.target.value ? Number(e.target.value) : null }))
                  }
                  placeholder="2020"
                  className={inp("text-sm text-slate-900 dark:text-white")}
                />
              </Field>
              <Field label="Genre">
                <input
                  type="text"
                  value={form.genre}
                  onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}
                  placeholder="Roguelike, Action RPG..."
                  className={inp("text-slate-800 dark:text-slate-100")}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Working Directory (Optional)">
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    type="text"
                    value={form.workingDir}
                    onChange={(e) => setForm((p) => ({ ...p, workingDir: e.target.value }))}
                    placeholder="Defaults to game folder"
                    className={cn(TEXT_INPUT_CLASS, "flex-1 px-3 py-2 font-mono text-slate-700 dark:text-slate-200")}
                  />
                  <button
                    type="button"
                    onClick={onBrowseWorkingDir}
                    className="xero-btn-secondary cursor-pointer px-2.5"
                    title="Select Working Directory"
                  >
                    <XeroFolderIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Field>
              <Field label="Extra CLI Arguments (Optional)">
                <input
                  type="text"
                  value={form.launchArgs}
                  onChange={(e) => setForm((p) => ({ ...p, launchArgs: e.target.value }))}
                  placeholder="-fullscreen -skipintro"
                  className={inp("px-3 font-mono text-slate-700 dark:text-slate-200")}
                />
              </Field>
            </div>

            <Field label="Description">
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Notes, synopsis, controller settings..."
                className={inp("resize-none leading-relaxed text-slate-700 dark:text-slate-200")}
              />
            </Field>
          </div>
        )}
      </div>
    </div>
  );
};
