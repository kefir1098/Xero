import React from "react";

import { cn } from "@/components/ui";

export const SECTION_LABEL_CLASS =
  "px-3 pb-2 text-[10px] font-bold tracking-[0.16em] uppercase text-slate-400 dark:text-slate-500";

export const LIST_GROUP_CLASS =
  "divide-y divide-slate-900/[0.06] border-y border-slate-900/[0.06] dark:divide-white/[0.05] dark:border-white/[0.05]";

export const ROW_CLASS =
  "flex flex-wrap items-center justify-between gap-4 px-3 py-3.5 transition-colors hover:bg-slate-900/[0.035] focus-within:bg-slate-900/[0.035] dark:hover:bg-white/[0.035] dark:focus-within:bg-white/[0.035]";

export const ROW_ACTION_BTN_CLASS =
  "xero-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold disabled:opacity-40";

export const SETTINGS_SELECT_CLASS =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-xero-accent focus:outline-none dark:border-white/[0.09] dark:bg-[#101319] dark:text-slate-100";

export const FIELD_LABEL_CLASS =
  "block text-[11px] font-bold text-slate-500 dark:text-slate-400";

export const SettingsSection: React.FC<{
  title: React.ReactNode;
  footer?: React.ReactNode;
  bare?: boolean;
  children: React.ReactNode;
}> = ({ title, footer, bare = false, children }) => (
  <section>
    <h3 className={SECTION_LABEL_CLASS}>{title}</h3>
    {bare ? children : <div className={LIST_GROUP_CLASS}>{children}</div>}
    {footer}
  </section>
);

export const SettingsRow: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, description, children }) => (
  <div className={ROW_CLASS}>
    <div className={typeof description === "string" || description ? "min-w-0 flex-1" : undefined}>
      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</div>
      {description && (
        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</div>
      )}
    </div>
    {children}
  </div>
);

export const FieldGroup: React.FC<{
  label: string;
  className?: string;
  children: React.ReactNode;
}> = ({ label, className, children }) => (
  <div className={className}>
    <label className={cn(FIELD_LABEL_CLASS)}>{label}</label>
    {children}
  </div>
);
