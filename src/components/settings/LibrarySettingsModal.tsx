import React from "react";
import { Cpu, FolderSync, HardDrive, Layers, Sliders, X } from "lucide-react";

import { Button, cn, Modal, MODAL_PANEL_CLASS } from "@/components/ui";
import { type SettingsTab, useLibraryStore } from "@/store/useLibraryStore";
import { CollectionsTab } from "./CollectionsTab";
import { ConsoleSettingsTab } from "./ConsoleSettingsTab";
import { EmulatorsTab } from "./EmulatorsTab";
import { WatchedFoldersTab } from "./WatchedFoldersTab";

const NAV_ITEMS: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  { id: "folders", label: "Watched Folders", icon: <HardDrive className="h-4 w-4" /> },
  { id: "emulators", label: "Emulators", icon: <Cpu className="h-4 w-4" /> },
  { id: "categories", label: "Collections", icon: <Layers className="h-4 w-4" /> },
  { id: "preferences", label: "Console Settings", icon: <Sliders className="h-4 w-4" /> },
];

/**
 * Library manager modal shell. The heavy per-section UI lives in:
 * `WatchedFoldersTab`, `EmulatorsTab`, `CollectionsTab`, `ConsoleSettingsTab`.
 */
export const LibrarySettingsModal: React.FC = () => {
  const settingsModal = useLibraryStore((s) => s.settingsModal);
  const openSettingsModal = useLibraryStore((s) => s.openSettingsModal);
  const closeSettingsModal = useLibraryStore((s) => s.closeSettingsModal);
  const scanFolders = useLibraryStore((s) => s.scanFolders);
  const runLibraryScan = useLibraryStore((s) => s.runLibraryScan);
  const isScanning = useLibraryStore((s) => s.isScanning);

  if (!settingsModal.open) return null;

  const setTab = (tab: SettingsTab) => openSettingsModal(tab);

  return (
    <Modal open={settingsModal.open} onClose={closeSettingsModal}>
      <div
        className={cn(
          MODAL_PANEL_CLASS,
          "flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden"
        )}
      >
        {/* ---- Header --------------------------------------------------------- */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/75 px-6 py-4 dark:border-white/[0.08] dark:bg-[#191d25]/85">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Library, Folder Scanner & Emulator Manager
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure local watched directories, emulator presets, and custom collections.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isScanning || scanFolders.length === 0}
              onClick={() => void runLibraryScan(null)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f06252]/12 px-4 py-2 text-xs font-bold text-[#df4d3d] ring-1 ring-[#f06252]/30 transition hover:bg-[#f06252]/20 disabled:opacity-40 dark:bg-[#f06252]/18 dark:text-[#ff7868] dark:ring-[#f06252]/40 dark:hover:bg-[#f06252]/26"
            >
              <FolderSync className={`h-3.5 w-3.5 ${isScanning ? "animate-spin" : ""}`} />
              <span>{isScanning ? "Scanning..." : "Scan All Folders"}</span>
            </button>

            <Button
              variant="icon"
              onClick={closeSettingsModal}
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* ---- Body layout ---------------------------------------------------- */}
        <div className="flex flex-1 overflow-hidden">
          <nav className="flex w-52 shrink-0 flex-col gap-1 border-r border-slate-200/80 bg-slate-100/60 p-3 dark:border-white/[0.08] dark:bg-[#13161d]">
            {NAV_ITEMS.map((item) => {
              const active = settingsModal.tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                    active
                      ? "bg-white text-[#df4d3d] shadow-2xs ring-1 ring-slate-200/90 dark:bg-[#1e232e] dark:text-[#ff7868] dark:ring-white/[0.10]"
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 overflow-y-auto p-6">
            {settingsModal.tab === "folders" && <WatchedFoldersTab />}
            {settingsModal.tab === "emulators" && <EmulatorsTab />}
            {settingsModal.tab === "categories" && <CollectionsTab />}
            {settingsModal.tab === "preferences" && <ConsoleSettingsTab />}
          </div>
        </div>
      </div>
    </Modal>
  );
};
