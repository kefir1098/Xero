import React from "react";

import { XeroImportIcon } from "@/components/ui";
import { useLibraryStore } from "@/store/useLibraryStore";

/** Full-window hint shown while a native file is dragged over the app. */
export const DragDropOverlay: React.FC = () => {
  const isDraggingExternalFile = useLibraryStore((s) => s.isDraggingExternalFile);
  const editorOpen = useLibraryStore((s) => s.editorModal.open);

  if (!isDraggingExternalFile) return null;

  return (
    <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-[10px] border border-dashed border-xero-accent bg-[#f8f9fb]/96 dark:bg-[#14171e]/96">
      <div className="flex flex-col items-center text-center">
        <XeroImportIcon className="h-7 w-7 text-xero-accent" />
        <div className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
          {editorOpen
            ? "Drop Image on Cover or Banner Zone"
            : "Drop Executable or ROM to Import"}
        </div>
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {editorOpen
            ? "Supported: .png, .jpg, .webp"
            : "Supports .exe, .lnk, .bat, .iso, .chd, .rvz, .xex, .nsp & more"}
        </div>
      </div>
    </div>
  );
};
