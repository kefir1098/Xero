import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  FolderOpen,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Wand2,
  X,
} from "lucide-react";

import { Button, cn, Modal, MODAL_PANEL_CLASS } from "@/components/ui";
import type { GameRecord, SteamApiInspection } from "@/types/models";

const ANTI_CHEAT_WARNING =
  "Nicht bei Spielen mit aktivem Anti-Cheat (z. B. Easy Anti-Cheat, BattlEye, VAC) oder Online-Modi aktivieren.";

interface GoldbergSetupDialogProps {
  open: boolean;
  mode: "enable" | "restore";
  game: GameRecord;
  inspection: SteamApiInspection;
  sourceDir: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (appId: string) => void;
}

/**
 * Explicit opt-in dialog for replacing a game's Steam API DLL with the user's
 * own Goldberg DLL. Also used as a confirmation step for restoring the backup.
 */
export const GoldbergSetupDialog: React.FC<GoldbergSetupDialogProps> = ({
  open,
  mode,
  game,
  inspection,
  sourceDir,
  busy,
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
  const missingSource =
    mode === "enable" && inspection.dlls.some((dll) => !dll.sourceAvailable);
  const canConfirm =
    !busy &&
    (mode === "restore" || (validAppId && !missingSource && Boolean(sourceDir.trim())));

  return (
    <Modal open onClose={busy ? () => {} : onCancel}>
      <div className={cn(MODAL_PANEL_CLASS, "w-full max-w-xl overflow-hidden p-7")}>
        <Button
          variant="iconMuted"
          onClick={onCancel}
          disabled={busy}
          className="absolute top-4 right-4 h-8 w-8"
          title="Abbrechen"
        >
          <X className="h-4 w-4" />
        </Button>

        <div
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-2xl",
            mode === "enable"
              ? "bg-[#f06252]/12 text-[#eb5747]"
              : "bg-amber-500/12 text-amber-600"
          )}
        >
          {mode === "enable" ? (
            <Wand2 className="h-6 w-6" />
          ) : (
            <RotateCcw className="h-6 w-6" />
          )}
        </div>

        <h2 className="mt-4 text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          {mode === "enable"
            ? "Enable Automatic Achievement Tracking?"
            : "Restore the Original Steam API DLL?"}
        </h2>

        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {mode === "enable" ? (
            <>
              Xero will back up the original DLL and copy your own Goldberg DLL
              for <b>“{game.title}”</b>. The original is kept as{" "}
              <code className="font-mono text-[11px]">.xero_backup</code> and can
              be restored at any time.
            </>
          ) : (
            <>
              Xero will remove the copied Goldberg DLL and rename every{" "}
              <code className="font-mono text-[11px]">.xero_backup</code> back to
              its original name for <b>“{game.title}”</b>.
            </>
          )}
        </p>

        {mode === "enable" ? (
          <div className="mt-4 space-y-2">
            <label className="text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
              Steam App ID (ASCII digits)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={appId}
              disabled={busy}
              onChange={(event) => setAppId(event.target.value.replace(/[^\d]/g, ""))}
              placeholder="e.g. 480"
              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 font-mono text-sm font-semibold text-slate-900 placeholder-slate-400 shadow-2xs focus:border-[#f06252] focus:outline-none dark:border-white/[0.10] dark:bg-[#12151b] dark:text-slate-100 dark:placeholder-slate-500"
            />
            {!validAppId && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                Enter the numeric Steam App ID used by this game's Goldberg saves.
              </p>
            )}
          </div>
        ) : null}

        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{mode === "enable" ? "DLL Backup" : "Backups to restore"}</span>
          </div>
          <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-white/80 p-3 dark:border-white/[0.08] dark:bg-[#12151b]/85">
            {inspection.dlls.map((dll) => (
              <div key={dll.path} className="min-w-0">
                <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-300">
                  {mode === "enable" ? dll.path : dll.backupPath}
                </div>
                <div className="truncate font-mono text-[10px] text-slate-400 dark:text-slate-500">
                  → {mode === "enable" ? dll.backupPath : dll.path}
                </div>
                {mode === "enable" && dll.backupExists && (
                  <div className="mt-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                    A backup already exists — Xero will refuse to overwrite it.
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {mode === "enable" ? (
          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
              <FolderOpen className="h-3.5 w-3.5 text-[#eb5747]" />
              <span>Source DLLs</span>
            </div>
            <div className="space-y-1 rounded-2xl border border-slate-200 bg-white/80 p-3 dark:border-white/[0.08] dark:bg-[#12151b]/85">
              {inspection.dlls.map((dll) => (
                <div key={dll.path} className="min-w-0">
                  <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-300">
                    {dll.sourcePath || "No Goldberg folder selected"}
                  </div>
                  {!dll.sourceAvailable && (
                    <div className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                      {dll.fileName} was not found in your Goldberg folder.
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}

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
            Abbrechen
          </Button>

          <Button
            variant="primary"
            disabled={!canConfirm}
            onClick={() => onConfirm(trimmedAppId)}
            className="inline-flex items-center gap-1.5 px-6 py-2 shadow-[0_8px_20px_rgba(239,90,74,0.36)]"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : mode === "enable" ? (
              <Wand2 className="h-3.5 w-3.5" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            <span>
              {busy
                ? "Working..."
                : mode === "enable"
                  ? "Aktivieren"
                  : "Wiederherstellen"}
            </span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
