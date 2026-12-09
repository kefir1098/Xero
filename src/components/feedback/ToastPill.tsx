import React from "react";

import { useLibraryStore } from "@/store/useLibraryStore";

/** Small transient toast in the top-right corner. */
export const ToastPill: React.FC = () => {
  const toast = useLibraryStore((s) => s.toast);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed top-14 right-8 z-50">
      <div
        className={`rounded-lg border px-4 py-2 text-xs font-semibold shadow-[0_8px_24px_rgba(15,23,42,0.10)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] ${
          toast.kind === "error"
            ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-[#261519] dark:text-rose-300"
            : toast.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-[#13231e] dark:text-emerald-300"
              : "border-slate-200 bg-white text-slate-700 dark:border-white/[0.08] dark:bg-[#181c24] dark:text-slate-200"
        }`}
      >
        {toast.message}
      </div>
    </div>
  );
};
