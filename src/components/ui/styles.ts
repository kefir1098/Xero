/**
 * Shared Tailwind class presets so surfaces, modals, and inputs stay visually
 * consistent. Component-specific sizing/padding is appended by each caller.
 *
 * Keeping these as plain strings (rather than a component) means they can be
 * dropped straight into `className={cn(MODAL_PANEL_CLASS, "w-[520px]", ...)}`.
 */

/**
 * Panel shell shared by every centered modal.
 * Solid matte surface with a hairline border and clean console rounding.
 */
export const MODAL_PANEL_CLASS =
  "relative z-10 rounded-[10px] border border-slate-200 bg-[#f8f9fb] text-slate-800 shadow-[0_14px_36px_rgba(15,23,42,0.16)] dark:border-white/[0.08] dark:bg-[#14171e] dark:text-[#e6e9ef] dark:shadow-[0_20px_48px_rgba(0,0,0,0.60)]";

/** Solid matte card used inside settings panels and lists. */
export const SURFACE_CLASS =
  "rounded-lg border border-slate-200/80 bg-white dark:border-white/[0.07] dark:bg-[#181c24]";

/**
 * Base styling for text inputs (padding/width/colors added by callers).
 * Includes the coral focus border used across forms.
 */
export const TEXT_INPUT_CLASS =
  "rounded-lg border border-slate-200 bg-white text-xs placeholder-slate-400 focus:border-xero-accent focus:outline-none dark:border-white/[0.09] dark:bg-[#101319] dark:text-[#eef0f5] dark:placeholder-slate-500 dark:focus:border-xero-accent";
