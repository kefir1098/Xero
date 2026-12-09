import React from "react";
import { Check } from "lucide-react";

import { XeroFolderIcon } from "@/components/ui";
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

const FIELD_CLASS =
  "rounded-lg border border-slate-200 bg-white focus:border-xero-accent focus:outline-none dark:border-white/[0.10] dark:bg-[#101319] dark:placeholder-slate-500 dark:focus:border-xero-accent";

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
  return (
    <div className="space-y-4 lg:col-span-8">
      {/* ---- Executable / ROM path ----------------------------------------- */}
      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          Executable (.exe, .lnk, .bat) or ROM File *
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            type="text"
            required
            value={form.executablePath}
            onChange={(e) =>
              setForm((p) => ({ ...p, executablePath: e.target.value }))
            }
            placeholder="D:\Games\Hades\Hades.exe or E:\ROMs\PS2\Burnout 3.iso"
            className={`flex-1 px-3.5 py-2 font-mono text-xs text-slate-800 placeholder-slate-400 dark:text-slate-100 ${FIELD_CLASS}`}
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
      </div>

      {/* ---- Title & release year ------------------------------------------ */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Display Title *
          </label>
          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Hades"
            className={`mt-1.5 w-full px-3.5 py-2 text-sm font-medium text-slate-900 placeholder-slate-400 dark:text-white ${FIELD_CLASS}`}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Release Year
          </label>
          <input
            type="number"
            min={1970}
            max={2100}
            value={form.releaseYear ?? ""}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                releaseYear: e.target.value ? Number(e.target.value) : null,
              }))
            }
            placeholder="2020"
            className={`mt-1.5 w-full px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 dark:text-white ${FIELD_CLASS}`}
          />
        </div>
      </div>

      {/* ---- Launch mode, platform & genre --------------------------------- */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Launch Mode / Emulator
          </label>
          <select
            value={form.emulatorId ?? ""}
            onChange={(e) => onEmulatorChange(e.target.value)}
            className={`mt-1.5 w-full px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 ${FIELD_CLASS}`}
          >
            <option value="">Native Windows PC (.exe / .bat)</option>
            {emulators.map((emu) => (
              <option key={emu.id} value={emu.id}>
                {emu.name} ({emu.platform})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Platform Badge
          </label>
          <input
            type="text"
            value={form.platform}
            onChange={(e) => setForm((p) => ({ ...p, platform: e.target.value }))}
            placeholder="PC, PlayStation 2, Xbox 360..."
            className={`mt-1.5 w-full px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 dark:text-slate-100 ${FIELD_CLASS}`}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Genre</label>
          <input
            type="text"
            value={form.genre}
            onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}
            placeholder="Roguelike, Action RPG..."
            className={`mt-1.5 w-full px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 dark:text-slate-100 ${FIELD_CLASS}`}
          />
        </div>
      </div>

      {/* ---- Working directory & CLI arguments ----------------------------- */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Working Directory (Optional)
          </label>
          <div className="mt-1.5 flex gap-1.5">
            <input
              type="text"
              value={form.workingDir}
              onChange={(e) =>
                setForm((p) => ({ ...p, workingDir: e.target.value }))
              }
              placeholder="Defaults to game folder"
              className={`flex-1 px-3 py-2 font-mono text-xs text-slate-700 placeholder-slate-400 dark:text-slate-200 ${FIELD_CLASS}`}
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
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Extra CLI Arguments (Optional)
          </label>
          <input
            type="text"
            value={form.launchArgs}
            onChange={(e) =>
              setForm((p) => ({ ...p, launchArgs: e.target.value }))
            }
            placeholder="-fullscreen -skipintro"
            className={`mt-1.5 w-full px-3 py-2 font-mono text-xs text-slate-700 placeholder-slate-400 dark:text-slate-200 ${FIELD_CLASS}`}
          />
        </div>
      </div>

      {/* ---- Collections ---------------------------------------------------- */}
      {categories.length > 0 && (
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Collections
          </label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {categories.map((cat) => {
              const checked = form.categoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onToggleCategory(cat.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] px-3 py-1 text-xs font-semibold transition ${
                    checked
                      ? "bg-xero-accent/14 text-xero-accent-text ring-1 ring-xero-accent/40 dark:bg-xero-accent/20 dark:text-xero-accent-text-dark"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900 dark:bg-[#1c2029] dark:text-slate-300 dark:ring-white/[0.10] dark:hover:text-white"
                  }`}
                >
                  {checked && <Check className="h-3 w-3 text-xero-accent-text dark:text-xero-accent-text-dark" />}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ---- Description ---------------------------------------------------- */}
      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          Description
        </label>
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) =>
            setForm((p) => ({ ...p, description: e.target.value }))
          }
          placeholder="Notes, synopsis, controller settings..."
          className={`mt-1.5 w-full resize-none px-3.5 py-2 text-xs leading-relaxed text-slate-700 placeholder-slate-400 dark:text-slate-200 ${FIELD_CLASS}`}
        />
      </div>
    </div>
  );
};
