import React from "react";
import { Check } from "lucide-react";

import { cn } from "./cn";

interface CheckboxProps {
  /** Whether the box is ticked (fully controlled). */
  checked: boolean;
  /** Called on any click — the caller flips `checked`. */
  onToggle: () => void;
  /** Label text rendered to the right of the box. */
  children: React.ReactNode;
  /** Extra classes for the row (e.g. text color or width). */
  className?: string;
}

/**
 * Checkbox rendered as a text-aligned toggle row.
 *
 * The whole row is the click target (a real `<button type="button">`), which
 * keeps the hit area large and avoids native checkbox styling. The inner box
 * fills coral when checked and shows a check icon.
 *
 * Used by the cover-permission dialog ("remember my choice", "update titles").
 */
export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onToggle,
  children,
  className,
}) => (
  <button
    type="button"
    onClick={onToggle}
    className={cn("flex items-center gap-2 text-left text-xs", className)}
  >
    {/* The visual box: coral when checked, outlined when not. */}
    <span
      className={cn(
        "flex h-4 w-4 items-center justify-center rounded border transition",
        checked
          ? "border-xero-accent bg-xero-accent text-xero-accent-fg"
          : "border-slate-300 bg-white dark:border-white/20 dark:bg-[#151820]"
      )}
    >
      {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
    </span>
    <span>{children}</span>
  </button>
);
