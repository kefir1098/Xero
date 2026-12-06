import React from "react";

interface ModalProps {
  /** When false, nothing is rendered (no DOM, no listeners). */
  open: boolean;
  /** Called when the dimmed backdrop is clicked. */
  onClose: () => void;
  /** The panel itself — render it with `MODAL_PANEL_CLASS`. */
  children: React.ReactNode;
}

/**
 * Centered modal viewport with the shared dimmed/blurred backdrop.
 *
 * Structure:
 * - fixed full-screen flex wrapper (`z-50`) that centers the children
 * - an absolutely positioned backdrop; clicking it calls `onClose`
 * - the actual panel supplied by the caller as `children`
 *
 * The wrapper does not trap focus or handle Escape — callers add those when
 * needed. Section-level modals live in `components/settings` and
 * `components/editor`.
 */
export const Modal: React.FC<ModalProps> = ({ open, onClose, children }) => {
  // Unmount entirely when closed so hidden modals can't hold focus or state.
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop: click-to-dismiss. Sits behind the children (panel z-10). */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-xs dark:bg-black/60"
      />
      {children}
    </div>
  );
};
