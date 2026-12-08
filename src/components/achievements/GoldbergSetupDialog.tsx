import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  FolderOpen,
  Loader2,
  Settings,
  ShieldCheck,
  Wand2,
  X,
} from "lucide-react";

import { Button, cn, Modal, MODAL_PANEL_CLASS } from "@/components/ui";
import type { GameRecord, SteamApiInspection } from "@/types/models";

const ANTI_CHEAT_WARNING =
  "Do not enable for games with active anti-cheat (e.g. Easy Anti-Cheat, BattlEye, VAC) or online modes.";

interface GoldbergSetupDialogProps {
  open: boolean;
  game: GameRecord;
  inspection: SteamApiInspection;
  sourceDir: string;
  busy: boolean;
  onOpenSettings: () => void;
  onCancel: () => void;
  onConfirm: (appId: string) => void;
}

/**
 * Explicit opt-in confirmation dialog for backing up a game's original
 * `steam_api(64).dll` as `.xero_backup` and copying the user's local Goldberg DLL.
 */
export const GoldbergSetupDialog: React.FC<GoldbergSetupDialogProps> = ({
  open,
  game,
  inspection,
  sourceDir,
  busy,
  onOpenSettings,
  onCancel,
  onConfirm,
}) => {
  const [appId, setAppId] = useState(inspection.appId);

  useEffect(() => {
    if (open) {
      setAppId(inspection.appId);
    }
  }, [open, inspection.appId]);

  if (!open) return null;

  const trimmedAppId = appId.trim();
  const validAppId = /^\d+$/.test(trimmedAppId);
  const hasBackupCollision = inspection.dlls.some((dll) => dll.backupExists);
  const missingSource = inspection.dlls.some((dll) => !dll.sourceAvailable);
  const canConfirm =
    !busy &&
    validAppId &&
    !missingSource &&
    !hasBackupCollision &&
    Boolean(sourceDir.trim());

  return (
    <Modal open onClose={busy ? () => {} : onCancel}>
      <div className={cn(MODAL_PANEL_CLASS, "w-full max-w-xl overflow-hidden p-7")}>
        <Button
          variant="iconMuted"
          onClick={onCancel}
          disabled={busy}
          className="absolute top-4 right-4 h-8 w-8"
          title="Cancel"
        >
          <X className="h-4 w-4" />
        </Button>

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f06252]/12 text-[#eb5747]">
          <Wand2 className="h-6 w-6" />
        </div>

        <h2 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          Enable Auto-Tracking?
        </h2>

        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          XERO will back up the original Steam API DLL for <b>“{game.title}”</b> as{" "}
          <code className="font-mono text-[11px]">.xero_backup</code>, copy your
          local Goldberg or CODEX DLL, and configure{" "}
          <code className="font-mono text-[11px]">steam_settings/steam_appid.txt</code>{" "}
          or <code className="font-mono text-[11px]">steam_emu.ini</code>.
          You can restore the original state anytime in 1 click.
        </p>

        <div className="mt-4 space-y-2">
          <label className="text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            Steam App ID (digits only)
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={appId}
            disabled={busy}
            onChange={(event) => setAppId(event.target.value.replace(/[^\d]/g, ""))}
            placeholder="e.g. 286690"
            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 font-mono text-sm font-semibold text-slate-900 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none dark:border-white/[0.10] dark:bg-[#12151b] dark:text-slate-100 dark:placeholder-slate-500"
          />
          {!validAppId && (
            <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
              Please enter the numeric Steam App ID for this game.
            </p>
          )}
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Original DLL Backup (.xero_backup)</span>
          </div>
          <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-white/80 p-3 dark:border-white/[0.08] dark:bg-[#12151b]/85">
            {inspection.dlls.map((dll) => (
              <div key={dll.path} className="min-w-0">
                <div className="truncate font-mono text-[10px] text-slate-600 dark:text-slate-300">
                  {dll.path}
                </div>
                <div className="truncate font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                  → {dll.backupPath}
                </div>
                {dll.backupExists && (
                  <div className="mt-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                    Backup already exists — XERO never overwrites existing .xero_backup files.
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
              <FolderOpen className="h-3.5 w-3.5 text-[#eb5747]" />
              <span>Local Source Folder</span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#eb5747] hover:underline disabled:opacity-50"
            >
              <Settings className="h-3 w-3" />
              <span>Change in Settings</span>
            </button>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-white/80 p-3 dark:border-white/[0.08] dark:bg-[#12151b]/85">
            <div className="truncate font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              {sourceDir || "No local Goldberg / CODEX folder selected"}
            </div>
            {inspection.dlls.map((dll) => (
              <div key={dll.path} className="min-w-0">
                <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  Source: {dll.sourcePath || dll.fileName}
                </div>
                {!dll.sourceAvailable && (
                  <div className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                    {dll.fileName} is missing from the selected folder.
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex gap-2.5 rounded-2xl border border-amber-300/70 bg-amber-50/80 p-3.5 dark:border-amber-500/35 dark:bg-amber-500/10">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="text-[11px] leading-relaxed font-semibold text-amber-800 dark:text-amber-200">
            {ANTI_CHEAT_WARNING}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <Button
            onClick={onCancel}
            disabled={busy}
            className="px-5 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            Cancel
          </Button>

          <Button
            variant="primary"
            disabled={!canConfirm}
            onClick={() => onConfirm(trimmedAppId)}
            className="inline-flex items-center gap-1.5 px-6 py-2 shadow-[0_8px_20px_rgba(239,90,74,0.36)]"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            <span>{busy ? "Enabling..." : "Enable"}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
