import React from "react";

import { useLibraryStore } from "@/store/useLibraryStore";

/** Small transient toast in the top-right corner. */
export const ToastPill: React.FC = () => {
  const toast = useLibraryStore((s) => s.toast);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed top-14 right-8 z-50">
      <div
        className={`rounded-full border px-4 py-2 text-xs font-semibold shadow-[0_12px_32px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:shadow-[0_14px_36px_rgba(0,0,0,0.55)] ${
          toast.kind === "error"
            ? "border-rose-200 bg-rose-50/95 text-rose-700 dark:border-rose-500/35 dark:bg-[#2a1519]/95 dark:text-rose-300"
            : toast.kind === "success"
              ? "border-emerald-200 bg-emerald-50/95 text-emerald-700 dark:border-emerald-500/35 dark:bg-[#132620]/95 dark:text-emerald-300"
              : "border-slate-200 bg-white/95 text-slate-700 dark:border-white/[0.10] dark:bg-[#1c2029]/95 dark:text-slate-200"
        }`}
      >
        {toast.message}
      </div>
    </div>
  );
};
