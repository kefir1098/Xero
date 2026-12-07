import React from "react";
import { Loader2, RotateCcw, Wand2 } from "lucide-react";

interface AutoTrackingButtonProps {
  /** True when a `.xero_backup` already exists (Goldberg DLLs are installed). */
  active: boolean;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Subtle pill that offers the opt-in Goldberg setup, or restores the original
 * Steam API DLL when the setup is already active.
 */
export const AutoTrackingButton: React.FC<AutoTrackingButtonProps> = ({
  active,
  busy = false,
  disabled = false,
  onClick,
}) => {
  const className = active
    ? "inline-flex h-10 items-center gap-2 rounded-full bg-[#f06252]/12 px-5 text-[11px] font-bold tracking-[0.12em] uppercase text-[#df4d3d] shadow-xs ring-1 ring-[#f06252]/30 transition hover:bg-[#f06252]/20 disabled:opacity-50 dark:bg-[#f06252]/18 dark:text-[#ff7a6b] dark:ring-[#f06252]/40 dark:hover:bg-[#f06252]/26"
    : "inline-flex h-10 items-center gap-2 rounded-full bg-white/88 px-5 text-[11px] font-bold tracking-[0.12em] uppercase text-[#2b303b] shadow-xs ring-1 ring-slate-900/[0.09] transition hover:bg-white disabled:opacity-50 dark:bg-[#1e222c] dark:text-[#e6e9f2] dark:ring-white/[0.10] dark:hover:bg-[#262b38]";

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onClick}
      className={className}
      title={
        active
          ? "Restore the original Steam API DLL from .xero_backup in 1 click"
          : "Back up the original steam_api(64).dll and use your local Goldberg folder"
      }
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : active ? (
        <RotateCcw className="h-3.5 w-3.5" />
      ) : (
        <Wand2 className="h-3.5 w-3.5 text-[#eb5747]" />
      )}
      <span>{active ? "RESTORE ORIGINAL" : "AUTO-TRACKING"}</span>
    </button>
  );
};
