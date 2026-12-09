/**
 * Shared UI primitives.
 *
 * Feature components should import from `@/components/ui` instead of repeating
 * button, modal, input, and surface markup:
 *
 *   import { Button, Modal, TextInput, cn, MODAL_PANEL_CLASS } from "@/components/ui";
 *
 * Each primitive only carries the classes that are common to every usage.
 * Callers still append their own sizing, width, or color classes via
 * `className` so existing layouts render exactly the same.
 */

// Button: variants + size presets (also exports the low-level class helper).
export { Button } from "./Button";
export type { ButtonProps, ButtonVariant } from "./Button";
// Checkbox: clickable label row with a coral check box.
export { Checkbox } from "./Checkbox";
// cn: tiny className joiner (filters out false/null/undefined).
export { cn } from "./cn";
// Modal: centered viewport + click-to-close blurred backdrop.
export { Modal } from "./Modal";
// TextInput: base-styled <input> that callers can extend.
export { TextInput } from "./TextInput";
export type { TextInputProps } from "./TextInput";
// Toggle switch used in preferences/settings panels.
export { Toggle } from "./Toggle";
// Shared class-string presets (modal panel, white surface, input base).
export { MODAL_PANEL_CLASS, SURFACE_CLASS, TEXT_INPUT_CLASS } from "./styles";
// Bespoke Swiss-stencil hardware symbols matching the XERO mark.
export * from "./XeroIcons";
