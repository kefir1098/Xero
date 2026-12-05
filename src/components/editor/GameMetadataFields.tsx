import React from "react";
import { Check, FolderOpen } from "lucide-react";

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
        <label className="block text-xs font-bold text-slate-700">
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
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-800 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
          />
          <button
            type="button"
            onClick={onBrowseExecutable}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#f06252]" />
            Browse
          </button>
        </div>
      </div>

      {/* ---- Title & release year ------------------------------------------ */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-slate-700">
            Display Title *
          </label>
          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Hades"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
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
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
          />
        </div>
      </div>

      {/* ---- Launch mode, platform & genre --------------------------------- */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-bold text-slate-700">
            Launch Mode / Emulator
          </label>
          <select
            value={form.emulatorId ?? ""}
            onChange={(e) => onEmulatorChange(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs focus:border-[#f06252] focus:outline-none"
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
          <label className="block text-xs font-bold text-slate-700">
            Platform Badge
          </label>
          <input
            type="text"
            value={form.platform}
            onChange={(e) => setForm((p) => ({ ...p, platform: e.target.value }))}
            placeholder="PC, PlayStation 2, Xbox 360..."
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">Genre</label>
          <input
            type="text"
            value={form.genre}
            onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}
            placeholder="Roguelike, Action RPG..."
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
          />
        </div>
      </div>

      {/* ---- Working directory & CLI arguments ----------------------------- */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-bold text-slate-700">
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
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
            />
            <button
              type="button"
              onClick={onBrowseWorkingDir}
              className="rounded-xl border border-slate-200 bg-white px-2.5 text-slate-600 shadow-2xs hover:bg-slate-50"
              title="Select Working Directory"
            >
              <FolderOpen className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            Extra CLI Arguments (Optional)
          </label>
          <input
            type="text"
            value={form.launchArgs}
            onChange={(e) =>
              setForm((p) => ({ ...p, launchArgs: e.target.value }))
            }
            placeholder="-fullscreen -skipintro"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
          />
        </div>
      </div>

      {/* ---- Collections ---------------------------------------------------- */}
      {categories.length > 0 && (
        <div>
          <label className="block text-xs font-bold text-slate-700">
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    checked
                      ? "bg-[#f06252]/14 text-[#df4d3d] ring-1 ring-[#f06252]/40"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900"
                  }`}
                >
                  {checked && <Check className="h-3 w-3 text-[#e04f3f]" />}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ---- Description ---------------------------------------------------- */}
      <div>
        <label className="block text-xs font-bold text-slate-700">
          Description
        </label>
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) =>
            setForm((p) => ({ ...p, description: e.target.value }))
          }
          placeholder="Notes, synopsis, controller settings..."
          className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs leading-relaxed text-slate-700 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none"
        />
      </div>
    </div>
  );
};
