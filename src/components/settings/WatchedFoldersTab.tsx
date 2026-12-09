import React, { useState } from "react";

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

/**
 * Settings → Watched Folders.
 *
 * Registers local game/ROM directories, chooses PC vs emulator mapping, and
 * triggers per-folder or full-library scans.
 */
export const WatchedFoldersTab: React.FC = () => {
  const emulators = useLibraryStore((s) => s.emulators);
  const scanFolders = useLibraryStore((s) => s.scanFolders);
  const saveScanFolder = useLibraryStore((s) => s.saveScanFolder);
  const removeScanFolder = useLibraryStore((s) => s.removeScanFolder);
  const runLibraryScan = useLibraryStore((s) => s.runLibraryScan);
  const isScanning = useLibraryStore((s) => s.isScanning);
  const showToast = useLibraryStore((s) => s.showToast);

  const [folderPath, setFolderPath] = useState("");
  const [scanMode, setScanMode] = useState<"pc" | "emulator">("pc");
  const [selectedEmuId, setSelectedEmuId] = useState<string>("");
  const [folderExts, setFolderExts] = useState(".exe,.lnk,.bat");
  const [recursiveDepth, setRecursiveDepth] = useState(2);

  const handleAddWatchedFolder = async (e: React.FormEvent) => {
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

  const handleScanModeChange = (mode: "pc" | "emulator") => {
    setScanMode(mode);
    if (mode === "pc") {
      setFolderExts(".exe,.lnk,.bat");
    } else {
      const firstEmu = emulators[0];
      if (firstEmu) {
        setSelectedEmuId(firstEmu.id);
        setFolderExts(firstEmu.extensions);
      }
    }
  };

  const handleFolderEmulatorSelect = (id: string) => {
    setSelectedEmuId(id);
    const found = emulators.find((e) => e.id === id);
    if (found && found.extensions) {
      setFolderExts(found.extensions);
    }
  };

  return (
    <div className="space-y-6">
      {/* ---- Register new folder form ---------------------------------------- */}
      <form
        onSubmit={handleAddWatchedFolder}
        className={cn(SURFACE_CLASS, "space-y-4 p-5")}
      >
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
          <XeroFolderIcon className="h-4 w-4 text-xero-accent" />
          <span>Register Local Directory for Auto-Scan</span>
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
            Browse Folder
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Mapping Mode
            </label>
            <select
              value={scanMode}
              onChange={(e) =>
                handleScanModeChange(e.target.value as "pc" | "emulator")
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-xero-accent focus:outline-none dark:border-white/[0.09] dark:bg-[#101319] dark:text-slate-100"
            >
              <option value="pc">PC Executables (.exe / .lnk / .bat)</option>
              <option value="emulator">Emulator ROM Directory</option>
            </select>
          </div>

          {scanMode === "emulator" && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Target Emulator Profile
              </label>
              <select
                value={selectedEmuId}
                onChange={(e) => handleFolderEmulatorSelect(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-xero-accent focus:outline-none dark:border-white/[0.09] dark:bg-[#101319] dark:text-slate-100"
              >
                {emulators.map((emu) => (
                  <option key={emu.id} value={emu.id}>
                    {emu.name} ({emu.platform})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              File Extensions
            </label>
            <input
              type="text"
              value={folderExts}
              onChange={(e) => setFolderExts(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700 focus:border-xero-accent focus:outline-none dark:border-white/[0.09] dark:bg-[#101319] dark:text-slate-200"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Subfolder Depth ({recursiveDepth})
            </label>
            <input
              type="range"
              min={0}
              max={6}
              value={recursiveDepth}
              onChange={(e) => setRecursiveDepth(Number(e.target.value))}
              className="mt-2.5 w-full accent-xero-accent"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            disabled={isScanning}
            className="inline-flex items-center gap-2 px-4 py-2 disabled:opacity-50"
          >
            <XeroPlusIcon className="h-3.5 w-3.5" />
            <span>Add & Scan Folder</span>
          </Button>
        </div>
      </form>

      {/* ---- Registered folders list ----------------------------------------- */}
      <div className="space-y-2.5">
        <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
          Registered Watched Folders ({scanFolders.length})
        </h3>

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
                          ? "PC Executables"
                          : mappedEmu
                            ? `${mappedEmu.name} (${mappedEmu.platform})`
                            : "Emulator"}
                      </span>
                      <span>Depth: {folder.recursiveDepth}</span>
                      <span className="font-mono text-slate-400 dark:text-slate-500">
                        {folder.extensions}
                      </span>
                      <span>
                        • Last scan: {formatLastPlayed(folder.lastScanned)}
                      </span>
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
    </div>
  );
};
