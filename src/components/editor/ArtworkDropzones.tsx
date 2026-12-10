import React from "react";
import { Loader2 } from "lucide-react";

import type { UpsertGamePayload } from "@/types/models";
import {
  TextInput,
  XeroImageIcon,
  XeroImportIcon,
  XeroSearchIcon,
  XeroTrashIcon,
} from "@/components/ui";

interface ArtworkDropzonesProps {
  form: UpsertGamePayload;
  setForm: React.Dispatch<React.SetStateAction<UpsertGamePayload>>;
  coverPreview: string;
  bannerPreview: string;
  onPickCover: () => void;
  onPickBanner: () => void;
  confirmAutoArt: boolean;
  setConfirmAutoArt: (value: boolean) => void;
  coverSearchQuery: string;
  setCoverSearchQuery: (value: string) => void;
  findingArt: boolean;
  onAutoFindClick: () => void;
  onRunAutoArtwork: (overrideQuery?: string) => void;
}

const ArtworkSlot: React.FC<{
  zone: "cover" | "banner";
  label: string;
  hasValue: boolean;
  preview: string;
  alt: string;
  emptyTitle: string;
  emptySubtitle: string;
  chooseLabel: string;
  boxClass: string;
  accentIcon?: boolean;
  onClear: () => void;
  onPick: () => void;
  children?: React.ReactNode;
}> = ({
  zone,
  label,
  hasValue,
  preview,
  alt,
  emptyTitle,
  emptySubtitle,
  chooseLabel,
  boxClass,
  accentIcon,
  onClear,
  onPick,
  children,
}) => (
  <div data-artwork-zone={zone} className="space-y-1.5">
    <div className="flex items-center justify-between">
      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">{label}</label>
      {hasValue && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
        >
          <XeroTrashIcon className="h-3 w-3" />
          Clear
        </button>
      )}
    </div>

    <div
      onClick={onPick}
      className={`group relative cursor-pointer overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white transition hover:border-xero-accent dark:border-white/[0.14] dark:bg-[#101319] ${boxClass}`}
    >
      {preview ? (
        <img src={preview} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center p-4 text-center">
          <XeroImageIcon
            className={
              accentIcon
                ? "h-6 w-6 text-xero-accent"
                : "h-5 w-5 text-slate-400 dark:text-slate-500"
            }
          />
          <span className="mt-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            {emptyTitle}
          </span>
          <span className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
            {emptySubtitle}
          </span>
        </div>
      )}
      <div className="absolute inset-0 flex items-center justify-center bg-slate-900/45 opacity-0 transition group-hover:opacity-100 dark:bg-black/60">
        <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 dark:border-white/[0.12] dark:bg-[#181c24] dark:text-white">
          <XeroImportIcon className="h-3.5 w-3.5 text-xero-accent" />
          {chooseLabel}
        </span>
      </div>
    </div>
    {children}
  </div>
);

/** Left column of the game editor: click/drop cover & banner zones plus auto-find cover search. */
export const ArtworkDropzones: React.FC<ArtworkDropzonesProps> = ({
  form,
  setForm,
  coverPreview,
  bannerPreview,
  onPickCover,
  onPickBanner,
  confirmAutoArt,
  setConfirmAutoArt,
  coverSearchQuery,
  setCoverSearchQuery,
  findingArt,
  onAutoFindClick,
  onRunAutoArtwork,
}) => (
  <div className="space-y-4 lg:col-span-4">
    <ArtworkSlot
      zone="cover"
      label="Box Art Cover (2:3)"
      hasValue={Boolean(form.coverPath)}
      preview={coverPreview}
      alt="Cover preview"
      emptyTitle="Click or Drop Cover"
      emptySubtitle="PNG, JPG, WEBP"
      chooseLabel="Choose Cover"
      boxClass="mx-auto aspect-[2/3] w-44"
      accentIcon
      onClear={() => setForm((p) => ({ ...p, coverPath: "" }))}
      onPick={onPickCover}
    >
      {!confirmAutoArt ? (
        <button
          type="button"
          disabled={findingArt}
          onClick={onAutoFindClick}
          className="mx-auto mt-2 flex w-44 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-xero-accent/35 bg-xero-accent/10 py-1.5 text-xs font-bold text-xero-accent-text transition hover:border-xero-accent/55 hover:bg-xero-accent/18 disabled:opacity-50 dark:border-xero-accent/40 dark:bg-xero-accent/14 dark:text-xero-accent-text-dark dark:hover:bg-xero-accent/22"
        >
          {findingArt ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Searching...</span>
            </>
          ) : (
            <>
              <XeroSearchIcon className="h-3.5 w-3.5" />
              <span>Auto-Find Cover</span>
            </>
          )}
        </button>
      ) : (
        <div className="mx-auto mt-2 w-56 rounded-lg border border-xero-accent/35 bg-white p-3 text-left dark:border-xero-accent/40 dark:bg-[#181c24]">
          <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            Game Name to Search
          </label>
          <TextInput
            autoFocus
            value={coverSearchQuery}
            onChange={(e) => setCoverSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void onRunAutoArtwork(coverSearchQuery);
              }
            }}
            placeholder="e.g. Resident Evil 4"
            className="mt-1.5 w-full px-2.5 py-1.5 font-semibold text-slate-900 dark:text-white"
          />
          <div className="mt-2.5 flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setConfirmAutoArt(false)}
              className="xero-btn-secondary cursor-pointer px-2.5 py-1 text-[11px] font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void onRunAutoArtwork(coverSearchQuery)}
              className="xero-btn-primary cursor-pointer px-3 py-1 text-[11px] font-extrabold tracking-wider uppercase text-xero-accent-fg"
            >
              Search
            </button>
          </div>
        </div>
      )}
    </ArtworkSlot>

    <ArtworkSlot
      zone="banner"
      label="Ambient Banner (16:9)"
      hasValue={Boolean(form.bannerPath)}
      preview={bannerPreview}
      alt="Banner preview"
      emptyTitle="Click or Drop 16:9 Banner"
      emptySubtitle="Tints ambient backdrop wash"
      chooseLabel="Choose Banner"
      boxClass="aspect-video w-full"
      onClear={() => setForm((p) => ({ ...p, bannerPath: "" }))}
      onPick={onPickBanner}
    />
  </div>
);
