import React from "react";
import { Upload } from "lucide-react";

import { useLibraryStore } from "@/store/useLibraryStore";

/** Full-window hint shown while a native file is dragged over the app. */
export const DragDropOverlay: React.FC = () => {
  const isDraggingExternalFile = useLibraryStore((s) => s.isDraggingExternalFile);
  const editorOpen = useLibraryStore((s) => s.editorModal.open);

  if (!isDraggingExternalFile) return null;

  return (
    <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-[#f06252] bg-white/85 backdrop-blur-md dark:bg-[#14171f]/90">
      <div className="flex flex-col items-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f06252]/12 text-[#eb5747] dark:bg-[#f06252]/18 dark:text-[#ff7868]">
          <Upload className="h-7 w-7" />
        </div>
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
