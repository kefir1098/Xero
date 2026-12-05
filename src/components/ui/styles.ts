/**
 * Shared Tailwind class presets so surfaces, modals, and inputs stay visually
 * consistent. Component-specific sizing/padding is appended by each caller.
 *
 * Keeping these as plain strings (rather than a component) means they can be
 * dropped straight into `className={cn(MODAL_PANEL_CLASS, "w-[520px]", ...)}`.
 */

/**
 * Panel shell shared by every centered modal.
 * Rendered as the `children` of `<Modal>`; includes the raised shadow, frosted
 * backdrop blur, and the pearl/near-white background used across the app.
 */
export const MODAL_PANEL_CLASS =
  "relative z-10 rounded-3xl border border-white bg-[#f9fafb]/96 text-slate-800 shadow-[0_28px_70px_rgba(15,23,42,0.22)] backdrop-blur-2xl";

/** White rounded card used throughout settings panels (row containers, lists). */
export const SURFACE_CLASS =
  "rounded-2xl border border-slate-200/90 bg-white shadow-2xs";

/**
 * Base styling for text inputs (padding/width/colors added by callers).
 * Includes the coral focus ring/border used across forms.
 */
export const TEXT_INPUT_CLASS =
  "rounded-xl border border-slate-200 bg-slate-50/70 text-xs placeholder-slate-400 focus:border-[#f06252] focus:bg-white focus:outline-none";
