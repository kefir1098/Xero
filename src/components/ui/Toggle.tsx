import React from "react";

import { cn } from "./cn";

interface ToggleProps {
  /** Current on/off state (fully controlled). */
  checked: boolean;
  /** Called on click — the caller flips `checked`. */
  onToggle: () => void;
  /** Optional native tooltip describing the setting. */
  title?: string;
  /** Extra classes for the track (rarely needed). */
  className?: string;
}

/**
 * Pill switch used for boolean settings toggles.
 *
 * A single `<button type="button">`: the track changes from slate (off) to
 * coral (on), and the white thumb slides left/right via `translate-x`.
 * Used by Console Settings preferences (boot intro, minimize on launch, etc.).
 */
export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onToggle,
  title,
  className,
}) => (
  <button
    type="button"
    onClick={onToggle}
    title={title}
    className={cn(
      "h-6 w-11 shrink-0 rounded-full p-0.5 transition",
      checked ? "bg-xero-accent" : "bg-slate-300 dark:bg-white/18",
      className
    )}
  >
    {/* Sliding thumb: translated fully right when on. */}
    <div
      className={cn(
        "h-5 w-5 rounded-full bg-white shadow-xs transition-transform",
        checked ? "translate-x-5" : "translate-x-0"
      )}
    />
  </button>
);
