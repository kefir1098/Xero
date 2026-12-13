import React from "react";
import { windowControls } from "@/lib/tauri";

/**
 * Top-edge window drag handle (native decorations are disabled in `tauri.conf.json`).
 * Window caption buttons live inline on the right side of `TopFilterBar` so nothing
 * stacks above the header controls.
 */
export const TitleBar: React.FC = () => (
  <div
    onMouseDown={(e) => {
      if (e.button === 0) void windowControls.startDragging();
    }}
    className="fixed top-0 inset-x-0 z-40 h-2.5"
  />
);
