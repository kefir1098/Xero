import React, { useState } from "react";

import { pickEmulatorExecutable } from "@/lib/tauri";
import {
  Button,
  cn,
  SURFACE_CLASS,
  TextInput,
  XeroCheckIcon,
  XeroFolderIcon,
  XeroPlusIcon,
  XeroSaveIcon,
  XeroTrashIcon,
} from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";
import type { EmulatorProfile } from "@/types/models";
import { FieldGroup } from "./SettingsPrimitives";

const EMPTY_FORM = {
  name: "",
  platform: "",
  executablePath: "",
  argsTemplate: '"{rom}"',
  extensions: ".iso,.chd",
};

export const EmulatorsTab: React.FC = () => {
  const emulators = useLibraryStore((s) => s.emulators);
  const saveEmulator = useLibraryStore((s) => s.saveEmulator);
  const removeEmulator = useLibraryStore((s) => s.removeEmulator);
  const showToast = useLibraryStore((s) => s.showToast);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const startEdit = (emu: EmulatorProfile) => {
    setEditingId(emu.id);
    setShowForm(true);
    setForm({
      name: emu.name,
      platform: emu.platform,
      executablePath: emu.executablePath,
      argsTemplate: emu.argsTemplate,
      extensions: emu.extensions,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setForm(EMPTY_FORM);
  };

  const handleQuickLocate = async (emu: EmulatorProfile) => {
    const exe = await pickEmulatorExecutable();
    if (!exe) return;
    try {
      await saveEmulator({ ...emu, executablePath: exe });
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveEmulator({ id: editingId, ...form });
      resetForm();
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  return (
    <div className="space-y-6 pb-2">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
              Emulator Profiles ({emulators.length})
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Point any preset to your local emulator .exe to activate it
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (showForm && !editingId) {
                resetForm();
              } else {
                setEditingId(null);
                setForm(EMPTY_FORM);
                setShowForm(true);
              }
            }}
            className="xero-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
          >
            <XeroPlusIcon className="h-3.5 w-3.5 text-xero-accent" />
            <span>Add Custom</span>
          </button>
        </div>

        <div className="divide-y divide-slate-900/[0.06] border-y border-slate-900/[0.06] dark:divide-white/[0.06] dark:border-white/[0.06]">
          {emulators.map((emu) => {
            const ready = Boolean(emu.executablePath.trim());
            return (
              <div
                key={emu.id}
                className="flex flex-wrap items-center justify-between gap-3 px-2 py-3 transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.025]"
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
                        <XeroCheckIcon className="h-3 w-3" />
                        Configured
                      </span>
                    ) : (
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                        Needs .exe Path
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {ready ? emu.executablePath : "No executable configured yet"}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                    Args:{" "}
                    <span className="font-semibold text-xero-accent-text dark:text-xero-accent-text-dark">
                      {emu.argsTemplate}
                    </span>{" "}
                    • Exts: {emu.extensions}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="subtle" onClick={() => void handleQuickLocate(emu)}>
                    <XeroFolderIcon className="h-3.5 w-3.5" />
                    Set .exe
                  </Button>
                  <Button onClick={() => startEdit(emu)} className="px-3.5 py-1.5 text-xs font-semibold">
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => void removeEmulator(emu.id)}
                    title="Delete Emulator Profile"
                  >
                    <XeroTrashIcon className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className={cn(SURFACE_CLASS, "space-y-4 p-5")}>
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? `Edit Profile: ${form.name}` : "Add Custom Emulator Profile"}
            </h4>
            <button
              type="button"
              onClick={resetForm}
              className="cursor-pointer text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldGroup label="Emulator Name *">
              <TextInput
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. DuckStation, Ryujinx"
                className="mt-1 w-full px-3 py-2 text-slate-800 dark:text-slate-100"
              />
            </FieldGroup>
            <FieldGroup label="Platform Tag *">
              <TextInput
                required
                value={form.platform}
                onChange={(e) => setForm((p) => ({ ...p, platform: e.target.value }))}
                placeholder="e.g. PlayStation, Switch"
                className="mt-1 w-full px-3 py-2 text-slate-800 dark:text-slate-100"
              />
            </FieldGroup>
          </div>

          <FieldGroup label="Emulator Executable (.exe) Path">
            <div className="mt-1 flex gap-2">
              <TextInput
                value={form.executablePath}
                onChange={(e) => setForm((p) => ({ ...p, executablePath: e.target.value }))}
                placeholder="C:\Emulators\PCSX2\pcsx2-qt.exe"
                className="flex-1 px-3 py-2 font-mono text-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={async () => {
                  const exe = await pickEmulatorExecutable();
                  if (exe) setForm((p) => ({ ...p, executablePath: exe }));
                }}
                className="xero-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs font-semibold"
              >
                <XeroFolderIcon className="h-3.5 w-3.5 text-xero-accent" />
                Browse
              </button>
            </div>
          </FieldGroup>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldGroup label="CLI Argument Template (use {rom} placeholder)">
              <TextInput
                value={form.argsTemplate}
                onChange={(e) => setForm((p) => ({ ...p, argsTemplate: e.target.value }))}
                placeholder='-batch -fullscreen "{rom}"'
                className="mt-1 w-full px-3 py-2 font-mono text-xero-accent-text dark:text-xero-accent-text-dark"
              />
            </FieldGroup>
            <FieldGroup label="Supported File Extensions">
              <TextInput
                value={form.extensions}
                onChange={(e) => setForm((p) => ({ ...p, extensions: e.target.value }))}
                placeholder=".iso,.chd,.cue,.bin"
                className="mt-1 w-full px-3 py-2 font-mono text-slate-700 dark:text-slate-200"
              />
            </FieldGroup>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" className="inline-flex items-center gap-2 px-4 py-2">
              <XeroSaveIcon className="h-3.5 w-3.5" />
              <span>{editingId ? "Update Emulator" : "Save Emulator"}</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};
