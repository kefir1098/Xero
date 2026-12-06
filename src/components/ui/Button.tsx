import React from "react";

import { cn } from "./cn";

/**
 * Shared button base styles and visual variants.
 *
 * Variants preserve existing class parity for current callers.
 * Pass `size` on new call sites to standardize padding instead of
 * repeating spacing utilities via `className`.
 *
 * Rendering: a real `<button>` that defaults to `type="button"` (so it never
 * submits a form by accident). Pass `type="submit"` explicitly when needed.
 */

/** Always-applied classes: rounding, focus ring, disabled state, cursor. */
const BUTTON_BASE =
  "rounded-full cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea5545]/60 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";

/**
 * Visual variants:
 * - `primary`   coral gradient pill (main call-to-action: Launch, Save)
 * - `secondary` white bordered (default; neutral actions: Cancel)
 * - `danger`    soft rose tint (destructive icon actions)
 * - `subtle`    translucent coral chip with icon + label
 * - `icon`      borderless square icon button (medium gray)
 * - `iconMuted` like `icon` but lighter (secondary toolbar buttons)
 */
export const BUTTON_VARIANTS = {
  primary:
    "bg-gradient-to-b from-[#f57262] to-[#ea5545] text-xs font-bold tracking-wider uppercase text-white transition-[filter,opacity] hover:brightness-105",
  secondary:
    "border border-slate-200 bg-white transition-colors hover:bg-slate-50 dark:border-white/[0.10] dark:bg-[#222732] dark:text-slate-200 dark:hover:bg-[#2a303d]",
  danger:
    "bg-rose-50 p-2 text-rose-600 transition-colors hover:bg-rose-100 dark:bg-rose-500/12 dark:text-rose-400 dark:hover:bg-rose-500/20",
  subtle:
    "inline-flex items-center gap-1.5 bg-[#f06252]/12 px-3.5 py-1.5 text-xs font-bold text-[#df4d3d] transition-colors hover:bg-[#f06252]/20 dark:bg-[#f06252]/16 dark:text-[#ff7a6b] dark:hover:bg-[#f06252]/24",
  icon: "flex items-center justify-center text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white",
  iconMuted:
    "flex items-center justify-center text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-500 dark:hover:bg-white/[0.08] dark:hover:text-slate-200",
} as const;

/**
 * Optional size presets. Intentionally *not* applied by default so existing
 * call sites keep their hand-written padding/size classes unchanged.
 * - `sm` / `md` / `lg` → text-button padding
 * - `icon`            → fixed 36×36 square for icon-only buttons
 */
export const BUTTON_SIZES = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-5 py-2.5 text-sm",
  icon: "h-9 w-9",
} as const;

/** One of the keys of `BUTTON_VARIANTS`. */
export type ButtonVariant = keyof typeof BUTTON_VARIANTS;
/** One of the keys of `BUTTON_SIZES`. */
export type ButtonSize = keyof typeof BUTTON_SIZES;

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style; defaults to `secondary`. */
  variant?: ButtonVariant;
  /** Optional size preset; omitted by default to preserve caller class parity. */
  size?: ButtonSize;
}

/**
 * Builds the final className for a button without rendering one.
 * Handy for making non-`<button>` elements (e.g. `<a>`) look like a button.
 */
export function buttonVariants({
  variant = "secondary",
  size,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    BUTTON_BASE,
    BUTTON_VARIANTS[variant],
    size && BUTTON_SIZES[size],
    className
  );
}

/**
 * Shared button component. Forwards its ref to the underlying `<button>` and
 * spreads all native attributes (`onClick`, `disabled`, `aria-*`, …).
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "secondary", size, className, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  )
);

Button.displayName = "Button";