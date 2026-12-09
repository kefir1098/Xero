import React from "react";
import { Loader2 } from "lucide-react";
import { XeroAutoTrackIcon, XeroRestoreIcon } from "@/components/ui";

interface AutoTrackingButtonProps {
  /** True when a `.xero_backup` already exists (emulator DLLs are installed). */
  active: boolean;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Hardware-console key button for opt-in Goldberg/CODEX auto-tracking,
 * or 1-click restoration of the original Steam API DLL.
 */
export const AutoTrackingButton: React.FC<AutoTrackingButtonProps> = ({
  active,
  busy = false,
  disabled = false,
  onClick,
}) => {
  const className = active
    ? "inline-flex h-9 cursor-pointer items-center gap-2 rounded-[6px] border border-xero-accent/40 bg-xero-accent/12 px-4 text-[11px] font-bold tracking-[0.12em] uppercase text-xero-accent-text transition-colors hover:border-xero-accent/55 hover:bg-xero-accent/18 active:translate-y-[1px] disabled:opacity-50 dark:bg-xero-accent/16 dark:text-xero-accent-text-dark dark:hover:bg-xero-accent/22"
    : "xero-btn-secondary inline-flex h-9 cursor-pointer items-center gap-2 px-4 text-[11px] font-bold tracking-[0.12em] uppercase disabled:opacity-50";

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onClick}
      className={className}
      title={
        active
          ? "Restore the original Steam API DLL from .xero_backup in 1 click"
          : "Back up the original steam_api(64).dll and use your local Goldberg or CODEX folder"
      }
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : active ? (
        <XeroRestoreIcon className="h-3.5 w-3.5" />
      ) : (
        <XeroAutoTrackIcon className="h-3.5 w-3.5 text-xero-accent" />
      )}
      <span>{active ? "RESTORE ORIGINAL" : "AUTO-TRACKING"}</span>
    </button>
  );
};
