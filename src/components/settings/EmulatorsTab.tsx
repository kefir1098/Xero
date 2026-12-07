import React, { useState } from "react";
import { CheckCircle2, FolderOpen, Save, Trash2 } from "lucide-react";

import { pickEmulatorExecutable } from "@/lib/tauri";
import { Button, cn, SURFACE_CLASS, TextInput } from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { EmulatorProfile } from "@/types/models";

/**
 * Settings → Emulators.
 *
 * Lists seeded/custom emulator profiles and provides a small create/edit form
 * with .exe picker, CLI argument template, and extension list.
 */
export const EmulatorsTab: React.FC = () => {
  const emulators = useLibraryStore((s) => s.emulators);
  const saveEmulator = useLibraryStore((s) => s.saveEmulator);
  const removeEmulator = useLibraryStore((s) => s.removeEmulator);
  const showToast = useLibraryStore((s) => s.showToast);

  const [editingEmu, setEditingEmu] = useState<EmulatorProfile | null>(null);
  const [emuName, setEmuName] = useState("");
  const [emuPlatform, setEmuPlatform] = useState("");
  const [emuExePath, setEmuExePath] = useState("");
  const [emuArgs, setEmuArgs] = useState('"{rom}"');
  const [emuExts, setEmuExts] = useState(".iso,.chd");

  const startEditEmulator = (emu: EmulatorProfile) => {
    setEditingEmu(emu);
    setEmuName(emu.name);
    setEmuPlatform(emu.platform);
    setEmuExePath(emu.executablePath);
    setEmuArgs(emu.argsTemplate);
    setEmuExts(emu.extensions);
  };

  const resetEmulatorForm = () => {
    setEditingEmu(null);
    setEmuName("");
    setEmuPlatform("");
    setEmuExePath("");
    setEmuArgs('"{rom}"');
    setEmuExts(".iso,.chd");
  };

  const handleQuickLocateEmulator = async (emu: EmulatorProfile) => {
    const exe = await pickEmulatorExecutable();
    if (!exe) return;
    try {
      await saveEmulator({
        id: emu.id,
        name: emu.name,
        platform: emu.platform,
        executablePath: exe,
        argsTemplate: emu.argsTemplate,
        extensions: emu.extensions,
      });
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleSaveEmulatorForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveEmulator({
        id: editingEmu?.id ?? null,
        name: emuName,
        platform: emuPlatform,
        executablePath: emuExePath,
        argsTemplate: emuArgs,
        extensions: emuExts,
      });
      resetEmulatorForm();
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* ---- Existing profiles ---------------------------------------------- */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
            Emulator Profiles ({emulators.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Point any preset to your local emulator .exe to activate it
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {emulators.map((emu) => {
            const ready = Boolean(emu.executablePath.trim());
            return (
              <div
                key={emu.id}
                className={cn(
                  SURFACE_CLASS,
                  "flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {emu.name}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                      {emu.platform}
                    </span>
                    {ready ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Configured
                      </span>
                    ) : (
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                        Needs .exe Path
                      </span>
                    )}
                  </div>

                  <div className="mt-1 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {ready
                      ? emu.executablePath
                      : "No executable configured yet"}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                    Args:{" "}
                    <span className="font-semibold text-[#df4d3d] dark:text-[#ff7868]">
                      {emu.argsTemplate}
                    </span>{" "}
                    • Exts: {emu.extensions}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="subtle"
                    onClick={() => void handleQuickLocateEmulator(emu)}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Set .exe
                  </Button>
                  <Button
                    onClick={() => startEditEmulator(emu)}
                    className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => void removeEmulator(emu.id)}
                    title="Delete Emulator Profile"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ---- Create / edit form --------------------------------------------- */}
      <form
        onSubmit={handleSaveEmulatorForm}
        className={cn(SURFACE_CLASS, "space-y-4 p-5")}
      >
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {editingEmu
              ? `Edit Profile: ${editingEmu.name}`
              : "Add Custom Emulator Profile"}
          </h4>
          {editingEmu && (
            <button
              type="button"
              onClick={resetEmulatorForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Emulator Name *
            </label>
            <TextInput
              required
              value={emuName}
              onChange={(e) => setEmuName(e.target.value)}
              placeholder="e.g. DuckStation, Ryujinx"
              className="mt-1 w-full px-3 py-2 text-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Platform Tag *
            </label>
            <TextInput
              required
              value={emuPlatform}
              onChange={(e) => setEmuPlatform(e.target.value)}
              placeholder="e.g. PlayStation, Switch"
              className="mt-1 w-full px-3 py-2 text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Emulator Executable (.exe) Path
          </label>
          <div className="mt-1 flex gap-2">
            <TextInput
              value={emuExePath}
              onChange={(e) => setEmuExePath(e.target.value)}
              placeholder="C:\Emulators\PCSX2\pcsx2-qt.exe"
              className="flex-1 px-3 py-2 font-mono text-slate-800 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={async () => {
                const exe = await pickEmulatorExecutable();
                if (exe) setEmuExePath(exe);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-200 dark:hover:bg-[#2a303d]"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#f06252]" />
              Browse
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              CLI Argument Template (use {"{rom}"} placeholder)
            </label>
            <TextInput
              value={emuArgs}
              onChange={(e) => setEmuArgs(e.target.value)}
              placeholder='-batch -fullscreen "{rom}"'
              className="mt-1 w-full px-3 py-2 font-mono text-[#df4d3d] dark:text-[#ff7868]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Supported File Extensions
            </label>
            <TextInput
              value={emuExts}
              onChange={(e) => setEmuExts(e.target.value)}
              placeholder=".iso,.chd,.cue,.bin"
              className="mt-1 w-full px-3 py-2 font-mono text-slate-700 dark:text-slate-200"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            className="inline-flex items-center gap-2 px-5 py-2 shadow-[0_8px_20px_rgba(239,90,74,0.3)]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{editingEmu ? "Update Emulator" : "Save Emulator"}</span>
          </Button>
        </div>
      </form>
    </div>
  );
};
