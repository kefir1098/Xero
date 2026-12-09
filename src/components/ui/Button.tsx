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

/** Always-applied classes: keycap radius, cursor, focus-reset, disabled state. */
const BUTTON_BASE =
  "rounded-[6px] cursor-pointer select-none focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50";

/**
 * Visual variants:
 * - `primary`   chamfered matte coral key (main CTA: Launch, Save)
 * - `secondary` crisp anodized keycap button (Cancel, Sync, Settings actions)
 * - `danger`    restrained rose key (destructive icon actions)
 * - `subtle`    low-emphasis coral key with border + icon
 * - `icon`      ghost hardware icon key (reveals hairline border on hover)
 * - `iconMuted` lighter ghost icon key (close/secondary toolbar buttons)
 */
export const BUTTON_VARIANTS = {
  primary:
    "xero-btn-primary text-xs font-extrabold tracking-[0.12em] uppercase text-xero-accent-fg",
  secondary:
    "xero-btn-secondary text-xs font-bold focus-visible:ring-2 focus-visible:ring-xero-accent/55",
  danger:
    "rounded-[6px] border border-rose-500/25 bg-rose-500/10 p-2 text-rose-600 transition-colors hover:border-rose-500/40 hover:bg-rose-500/18 active:translate-y-[0.5px] focus-visible:ring-2 focus-visible:ring-rose-500/50 dark:text-rose-400",
  subtle:
    "inline-flex items-center gap-1.5 rounded-[6px] border border-xero-accent/30 bg-xero-accent/10 px-3.5 py-1.5 text-xs font-bold text-xero-accent-text transition-colors hover:border-xero-accent/50 hover:bg-xero-accent/18 active:translate-y-[0.5px] focus-visible:ring-2 focus-visible:ring-xero-accent/50 dark:text-xero-accent-text-dark",
  icon: "xero-btn-ghost flex items-center justify-center text-slate-500 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-xero-accent/55 dark:text-slate-400 dark:hover:text-white",
  iconMuted:
    "xero-btn-ghost flex items-center justify-center text-slate-400 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-xero-accent/55 dark:text-slate-500 dark:hover:text-slate-200",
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