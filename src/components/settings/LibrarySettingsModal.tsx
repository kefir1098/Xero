import React from "react";

import {
  Button,
  cn,
  Modal,
  MODAL_PANEL_CLASS,
  XeroChipIcon,
  XeroCloseIcon,
  XeroDriveIcon,
  XeroLayersIcon,
  XeroPaletteIcon,
  XeroSlidersIcon,
  XeroSyncIcon,
} from "@/components/ui";
import { type SettingsTab, useLibraryStore } from "@/store/useLibraryStore";
import { AppearanceTab } from "./AppearanceTab";
import { CollectionsTab } from "./CollectionsTab";
import { ConsoleSettingsTab } from "./ConsoleSettingsTab";
import { EmulatorsTab } from "./EmulatorsTab";
import { WatchedFoldersTab } from "./WatchedFoldersTab";

const NAV_ITEMS: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  { id: "folders", label: "Watched Folders", icon: <XeroDriveIcon className="h-4 w-4" /> },
  { id: "emulators", label: "Emulators", icon: <XeroChipIcon className="h-4 w-4" /> },
  { id: "categories", label: "Collections", icon: <XeroLayersIcon className="h-4 w-4" /> },
  { id: "appearance", label: "Appearance", icon: <XeroPaletteIcon className="h-4 w-4" /> },
  { id: "preferences", label: "Console Settings", icon: <XeroSlidersIcon className="h-4 w-4" /> },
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
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-white px-6 py-4 dark:border-white/[0.08] dark:bg-[#14171e]">
          <h2 className="text-sm font-extrabold tracking-[0.16em] uppercase text-slate-900 dark:text-slate-100">
            SETTINGS
          </h2>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isScanning || scanFolders.length === 0}
              onClick={() => void runLibraryScan(null)}
              className="xero-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold disabled:opacity-40"
            >
              <XeroSyncIcon className={`h-3.5 w-3.5 text-xero-accent ${isScanning ? "animate-spin" : ""}`} />
              <span>{isScanning ? "Scanning..." : "Scan All Folders"}</span>
            </button>

            <Button
              variant="icon"
              onClick={closeSettingsModal}
              className="h-8 w-8"
            >
              <XeroCloseIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* ---- Body layout ---------------------------------------------------- */}
        <div className="flex flex-1 overflow-hidden">
          <nav className="flex w-52 shrink-0 flex-col gap-1 border-r border-slate-200/80 bg-slate-100/70 p-3 dark:border-white/[0.08] dark:bg-[#101319]">
            {NAV_ITEMS.map((item) => {
              const active = settingsModal.tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-left text-xs font-bold transition-colors ${
                    active
                      ? "bg-slate-900/[0.06] text-xero-accent-text dark:bg-white/[0.07] dark:text-xero-accent-text-dark"
                      : "text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-white"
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
            {settingsModal.tab === "appearance" && <AppearanceTab />}
            {settingsModal.tab === "preferences" && <ConsoleSettingsTab />}
          </div>
        </div>
      </div>
    </Modal>
  );
};
