import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import { formatLastPlayed } from "@/lib/artwork";
import {
  Button,
  cn,
  SURFACE_CLASS,
  TextInput,
  XeroFolderIcon,
  XeroPlusIcon,
  XeroSyncIcon,
  XeroTrashIcon,
} from "@/components/ui";
import { pickFolder } from "@/lib/tauri";
import { useLibraryStore } from "@/store/useLibraryStore";
import { FieldGroup, SETTINGS_SELECT_CLASS } from "./SettingsPrimitives";

export const WatchedFoldersTab: React.FC = () => {
  const emulators = useLibraryStore((s) => s.emulators);
  const scanFolders = useLibraryStore((s) => s.scanFolders);
  const saveScanFolder = useLibraryStore((s) => s.saveScanFolder);
  const removeScanFolder = useLibraryStore((s) => s.removeScanFolder);
  const runLibraryScan = useLibraryStore((s) => s.runLibraryScan);
  const isScanning = useLibraryStore((s) => s.isScanning);
  const categories = useLibraryStore((s) => s.categories);
  const addCategory = useLibraryStore((s) => s.addCategory);
  const removeCategory = useLibraryStore((s) => s.removeCategory);
  const showToast = useLibraryStore((s) => s.showToast);

  const [folderPath, setFolderPath] = useState("");
  const [scanMode, setScanMode] = useState<"pc" | "emulator">("pc");
  const [selectedEmuId, setSelectedEmuId] = useState("");
  const [folderExts, setFolderExts] = useState(".exe,.lnk,.bat");
  const [recursiveDepth, setRecursiveDepth] = useState(2);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const saved = await saveScanFolder({
        id: null,
        folderPath,
        scanMode,
        emulatorId: scanMode === "emulator" ? selectedEmuId || null : null,
        extensions: folderExts,
        recursiveDepth,
      });
      setFolderPath("");
      await runLibraryScan(saved.id);
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleModeChange = (mode: "pc" | "emulator") => {
    setScanMode(mode);
    if (mode === "pc") {
      setFolderExts(".exe,.lnk,.bat");
    } else if (emulators[0]) {
      setSelectedEmuId(emulators[0].id);
      setFolderExts(emulators[0].extensions);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await addCategory(newCategoryName);
      setNewCategoryName("");
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  return (
    <div className="space-y-6 pb-2">
      <form onSubmit={handleAdd} className={cn(SURFACE_CLASS, "space-y-4 p-5")}>
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
          <XeroFolderIcon className="h-4 w-4 text-xero-accent" />
          <span>Add Watched Folder</span>
        </div>

        <div className="flex gap-2">
          <TextInput
            required
            value={folderPath}
            onChange={(e) => setFolderPath(e.target.value)}
            placeholder="e.g. D:\Games or E:\ROMs\PS2"
            className="flex-1 px-3.5 py-2 font-mono text-slate-800 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={async () => {
              const picked = await pickFolder("Select Game or ROM Folder");
              if (picked) setFolderPath(picked);
            }}
            className="xero-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
          >
            <XeroFolderIcon className="h-3.5 w-3.5 text-xero-accent" />
            Browse
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FieldGroup label="Content Type">
            <select
              value={scanMode}
              onChange={(e) => handleModeChange(e.target.value as "pc" | "emulator")}
              className={SETTINGS_SELECT_CLASS}
            >
              <option value="pc">PC Games (.exe / .lnk / .bat)</option>
              <option value="emulator">Emulator ROMs</option>
            </select>
          </FieldGroup>

          {scanMode === "emulator" && (
            <FieldGroup label="Target Emulator Profile">
              <select
                value={selectedEmuId}
                onChange={(e) => {
                  setSelectedEmuId(e.target.value);
                  const found = emulators.find((x) => x.id === e.target.value);
                  if (found?.extensions) setFolderExts(found.extensions);
                }}
                className={SETTINGS_SELECT_CLASS}
              >
                {emulators.map((emu) => (
                  <option key={emu.id} value={emu.id}>
                    {emu.name} ({emu.platform})
                  </option>
                ))}
              </select>
            </FieldGroup>
          )}
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 gap-4 border-t border-slate-900/[0.06] pt-3 sm:grid-cols-2 dark:border-white/[0.06]">
            <FieldGroup label="File Extensions">
              <TextInput
                value={folderExts}
                onChange={(e) => setFolderExts(e.target.value)}
                className="mt-1 w-full px-3 py-2 font-mono text-slate-700 dark:text-slate-200"
              />
            </FieldGroup>

            <FieldGroup label={`Subfolder Depth (${recursiveDepth})`}>
              <input
                type="range"
                min={0}
                max={6}
                value={recursiveDepth}
                onChange={(e) => setRecursiveDepth(Number(e.target.value))}
                className="mt-2.5 w-full accent-xero-accent"
              />
            </FieldGroup>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {showAdvanced ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <span>Advanced options</span>
          </button>

          <Button
            type="submit"
            variant="primary"
            disabled={isScanning}
            className="inline-flex items-center gap-2 px-4 py-2 disabled:opacity-50"
          >
            <XeroPlusIcon className="h-3.5 w-3.5" />
            <span>Add & Scan</span>
          </Button>
        </div>
      </form>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
            Watched Folders ({scanFolders.length})
          </h3>
          {scanFolders.length > 0 && (
            <button
              type="button"
              disabled={isScanning}
              onClick={() => void runLibraryScan(null)}
              className="xero-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 text-xs font-semibold disabled:opacity-45"
            >
              <XeroSyncIcon className={`h-3.5 w-3.5 text-xero-accent ${isScanning ? "animate-spin" : ""}`} />
              <span>{isScanning ? "Scanning..." : "Scan All"}</span>
            </button>
          )}
        </div>

        {scanFolders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white/50 p-6 text-center text-xs text-slate-500 dark:border-white/[0.12] dark:bg-[#101319] dark:text-slate-400">
            No watched folders configured yet. Add a games or ROM directory above to discover titles automatically.
          </div>
        ) : (
          <div className="divide-y divide-slate-900/[0.06] border-y border-slate-900/[0.06] dark:divide-white/[0.06] dark:border-white/[0.06]">
            {scanFolders.map((folder) => {
              const mappedEmu = folder.emulatorId
                ? emulators.find((e) => e.id === folder.emulatorId)
                : null;
              return (
                <div
                  key={folder.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-2 py-3 transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.025]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                      {folder.folderPath}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="rounded-md bg-slate-900/[0.05] px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-white/[0.07] dark:text-slate-200">
                        {folder.scanMode === "pc"
                          ? "PC Games"
                          : mappedEmu
                            ? `${mappedEmu.name} (${mappedEmu.platform})`
                            : "Emulator"}
                      </span>
                      <span>Depth: {folder.recursiveDepth}</span>
                      <span className="font-mono text-slate-400 dark:text-slate-500">
                        {folder.extensions}
                      </span>
                      <span>• Last scan: {formatLastPlayed(folder.lastScanned)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => void runLibraryScan(folder.id)}
                      className="xero-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                    >
                      <XeroSyncIcon className="h-3.5 w-3.5 text-xero-accent" />
                      Scan
                    </button>
                    <Button
                      variant="danger"
                      onClick={() => void removeScanFolder(folder.id)}
                      title="Remove Watched Folder"
                    >
                      <XeroTrashIcon className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Custom Collections */}
      <div className="space-y-3">
        <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
          Collections ({categories.length})
        </h3>

        <form onSubmit={handleCreateCategory} className="flex gap-2">
          <TextInput
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New collection name (e.g. Couch Co-op, Completed...)"
            className="flex-1 px-3.5 py-2 text-slate-800 dark:text-slate-100"
          />
          <Button
            type="submit"
            variant="secondary"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
          >
            <XeroPlusIcon className="h-3.5 w-3.5 text-xero-accent" />
            <span>Create</span>
          </Button>
        </form>

        {categories.length > 0 && (
          <div className="divide-y divide-slate-900/[0.06] border-y border-slate-900/[0.06] dark:divide-white/[0.06] dark:border-white/[0.06]">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between px-2 py-2.5 transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.025]"
              >
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {cat.name}
                </span>
                <Button
                  variant="danger"
                  onClick={() => void removeCategory(cat.id)}
                  title="Delete Collection"
                >
                  <XeroTrashIcon className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
